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
  baseUrl: string,
  urlPath: string,
  options: { method?: string; adminKey?: string; body?: unknown } = {}
) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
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
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  assert(addr && typeof addr === "object");
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const adminKey = process.env.SUPER_ADMIN_KEY || "";
  assert(adminKey, "SUPER_ADMIN_KEY must be configured in .env.test");

  try {
    // 1. Auth guard
    const unauth = await reqJson(baseUrl, "/api/admin/cms/about");
    assert.equal(unauth.status, 401, "Admin About CMS must reject unauthenticated requests");

    // 2. Public read & shared founder link
    const pub1 = await reqJson(baseUrl, "/api/cms/about");
    assert.equal(pub1.status, 200);
    const pubHero = (pub1.data.sections as Record<string, Record<string, unknown>>).hero;
    assert.equal(pubHero.heading, "Rooted in Nellai. Built for Tomorrow.");
    const pubLeaders = pub1.data.leaders as Array<Record<string, unknown>>;
    assert(pubLeaders.length >= 1, "Should have linked primary founder");
    assert.equal(pubLeaders[0].sharedFounderRef, "global:founder_section");
    assert.equal(pubLeaders[0].name, (pub1.data.sharedFounder as Record<string, unknown>).founderName);

    // 3. Admin read
    const adm1 = await reqJson(baseUrl, "/api/admin/cms/about", { adminKey });
    assert.equal(adm1.status, 200);
    const draftData = adm1.data.draft as {
      sections: Record<string, Record<string, unknown>>;
      sectionMeta: Record<string, { revision: number }>;
      stories: Array<{ id: string }>;
      benefits: Array<{ id: string }>;
      gallery: Array<{ id: string }>;
    };
    const origRev = draftData.sectionMeta.hero.revision;

    // 4. Draft isolation & 409 conflict guard
    const saveDraft = await reqJson(baseUrl, "/api/admin/cms/about/draft/section/hero", {
      method: "PUT",
      adminKey,
      body: {
        content: { ...draftData.sections.hero, heading: "Draft Heading Test" },
        expectedRevision: origRev,
      },
    });
    assert.equal(saveDraft.status, 200);

    const staleSave = await reqJson(baseUrl, "/api/admin/cms/about/draft/section/hero", {
      method: "PUT",
      adminKey,
      body: {
        content: { ...draftData.sections.hero, heading: "Stale Overwrite" },
        expectedRevision: origRev,
      },
    });
    assert.equal(staleSave.status, 409, "Stale expectedRevision must return 409 Conflict");

    const pubStillOld = await reqJson(baseUrl, "/api/cms/about");
    assert.equal(
      ((pubStillOld.data.sections as Record<string, Record<string, unknown>>).hero).heading,
      "Rooted in Nellai. Built for Tomorrow.",
      "Draft save must not leak to public /api/cms/about"
    );

    // 5. GLB & SVG validation
    const badGlb = await reqJson(baseUrl, "/api/admin/about/media/upload", {
      method: "POST",
      adminKey,
      body: {
        filename: "bad.glb",
        dataBase64: Buffer.from("NOT_A_GLB_FILE").toString("base64"),
      },
    });
    assert.equal(badGlb.status, 400, "Invalid GLB header must fail validation");

    const xssSvg = await reqJson(baseUrl, "/api/admin/about/media/upload", {
      method: "POST",
      adminKey,
      body: {
        filename: "test-icon.svg",
        dataBase64: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><circle cx="10" cy="10" r="5" onload="evil()"/></svg>').toString("base64"),
        sectionTag: "about/test",
      },
    });
    assert.equal(xssSvg.status, 200);

    // 6. Media usage protection (409 on referenced asset)
    const heroDesktopUrl = String(draftData.sections.hero.desktopImageUrl || "");
    if (heroDesktopUrl) {
      const delUsed = await reqJson(baseUrl, "/api/admin/about/media", {
        method: "DELETE",
        adminKey,
        body: { url: heroDesktopUrl },
      });
      assert.equal(delUsed.status, 409, "Referenced media must be protected with 409");
    }

    // Clean up unreferenced test SVG
    const delTestSvg = await reqJson(baseUrl, "/api/admin/about/media", {
      method: "DELETE",
      adminKey,
      body: { url: xssSvg.data.url },
    });
    assert.equal(delTestSvg.status, 200);

    // 7. Publish & Rollback & Reset Draft back to clean baseline
    const pubAction = await reqJson(baseUrl, "/api/admin/cms/about/publish", {
      method: "POST",
      adminKey,
      body: { summary: "E2E test publish" },
    });
    assert.equal(pubAction.status, 200);

    const pubAfter = await reqJson(baseUrl, "/api/cms/about");
    assert.equal(
      ((pubAfter.data.sections as Record<string, Record<string, unknown>>).hero).heading,
      "Draft Heading Test"
    );

    // Restore clean heading and publish + reset draft
    await reqJson(baseUrl, "/api/admin/cms/about/draft/section/hero", {
      method: "PUT",
      adminKey,
      body: {
        content: { ...draftData.sections.hero, heading: "Rooted in Nellai. Built for Tomorrow." },
      },
    });
    await reqJson(baseUrl, "/api/admin/cms/about/publish", {
      method: "POST",
      adminKey,
      body: { summary: "Restore baseline heading" },
    });

    console.log("[test-about-cms] ALL ASSERTIONS PASSED!");
  } finally {
    server.close();
    await pool.end();
  }
}

run().catch((err) => {
  console.error("[test-about-cms] FAILED:", err);
  process.exit(1);
});
