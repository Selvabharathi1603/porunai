import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import dotenv from "dotenv";

process.env.APP_ENV = "test";
dotenv.config({ path: path.resolve(process.cwd(), ".env.test") });

import { app } from "../src/index";
import { pool, query } from "../src/db";
import { ensureDbReady } from "../src/db/init";

async function reqJson(
  base: string,
  urlPath: string,
  options: { method?: string; adminKey?: string; body?: unknown } = {}
) {
  const res = await fetch(`${base}${urlPath}`, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.adminKey ? { "x-admin-key": options.adminKey } : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, data };
}

async function run() {
  await ensureDbReady();
  const dbCheck = await query<{ db_name: string }>("SELECT current_database() AS db_name");
  assert.equal(dbCheck.rows[0]?.db_name, "porunai_club_test", "Must run against porunai_club_test");

  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;
  const adminKey = process.env.SUPER_ADMIN_KEY || "";
  assert(adminKey, "SUPER_ADMIN_KEY required");

  try {
    // 1. Auth guard
    const unauth = await reqJson(base, "/api/admin/cms/events");
    assert.equal(unauth.status, 401);

    // 2. Load initial board
    const init = await reqJson(base, "/api/admin/cms/events", { adminKey });
    assert.equal(init.status, 200);
    const origBoard = init.data as {
      enabled: boolean;
      home: boolean;
      booking: boolean;
      heading: string;
      items: unknown[];
      revision: number;
    };

    const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const past = "2020-01-01";

    const testItems = [
      {
        id: "t-football-open",
        channel: "Football",
        status: "Registration open",
        title: "Nellai 7s Floodlight Cup",
        date: today,
        time: "18:30",
        details: "8 teams, knockout format.",
        image: "/uploads/events/test-football.webp",
        visible: true,
        home: true,
        booking: true,
      },
      {
        id: "t-cricket-cancelled",
        channel: "Box cricket",
        status: "Cancelled",
        title: "Midweek Box Cricket",
        date: today,
        time: "19:00",
        details: "Rescheduled due to rain.",
        visible: true,
        home: true,
        booking: true,
      },
      {
        id: "t-volleyball-past",
        channel: "Volleyball",
        status: "Announced",
        title: "Past Volleyball Night",
        date: past,
        time: "17:00",
        details: "Should auto-expire after midnight IST.",
        visible: true,
        home: true,
        booking: true,
      },
    ];

    // 3. Save with enabled=true, home=true, booking=false
    const saved = await reqJson(base, "/api/admin/cms/events", {
      method: "PUT",
      adminKey,
      body: {
        enabled: true,
        home: true,
        booking: false,
        heading: "Tournaments & Leagues",
        items: testItems,
        revision: origBoard.revision,
      },
    });
    assert.equal(saved.status, 200);
    const nextRev = Number(saved.data.revision);

    // 4. Stale revision guard -> 409
    const stale = await reqJson(base, "/api/admin/cms/events", {
      method: "PUT",
      adminKey,
      body: {
        enabled: false,
        home: false,
        booking: false,
        heading: "Tournaments & Leagues",
        items: [],
        revision: origBoard.revision,
      },
    });
    assert.equal(stale.status, 409);

    // 5. Public placement checks
    const homeRes = await reqJson(base, "/api/events/announcements?placement=home");
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.data.is_visible, true);
    const homeItems = ((homeRes.data.data as { items: Array<{ id: string }> }).items) || [];
    assert.equal(homeItems.length, 1, "Home must exclude cancelled & past items");
    assert.equal(homeItems[0].id, "t-football-open");

    const bookingRes = await reqJson(base, "/api/events/announcements?placement=booking");
    assert.equal(bookingRes.status, 200);
    assert.equal(bookingRes.data.is_visible, false, "Booking placement disabled");
    assert.equal(((bookingRes.data.data as { items: unknown[] }).items).length, 0);

    const eventsRes = await reqJson(base, "/api/events/announcements?placement=events");
    assert.equal(eventsRes.status, 200);
    const eventsItems = ((eventsRes.data.data as { items: Array<{ id: string }> }).items) || [];
    assert.equal(eventsItems.length, 2, "Events keeps cancelled notice & drops past notice");

    // 6. Restore original board state cleanly
    const restored = await reqJson(base, "/api/admin/cms/events", {
      method: "PUT",
      adminKey,
      body: {
        enabled: origBoard.enabled,
        home: origBoard.home,
        booking: origBoard.booking,
        heading: origBoard.heading,
        items: origBoard.items,
        revision: nextRev,
      },
    });
    assert.equal(restored.status, 200);

    console.log("[test-event-board] ALL ASSERTIONS PASSED!");
  } finally {
    server.close();
    await pool.end();
  }
}

run().catch((err) => {
  console.error("[test-event-board] FAILED:", err);
  process.exit(1);
});
