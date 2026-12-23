import { Request, Response, Router } from "express";
import { query } from "../db";
import {
  expireStalePendingBookings,
  formatTime12h,
  generateTimeWindows,
  getIstParts,
  minutesToHHMM,
  parseTimeToMinutes,
} from "../services/bookingHelpers";
import {
  getCanonicalTurfResource,
  getTurfConfig,
  loadBlockedIntervalsForOperatingDate,
  offsetToIstTimestamp,
  resolveEffectiveDayRules,
} from "../services/turfEngine";

export const tvRouter = Router();

interface TvServiceFlag {
  mode: "LIVE" | "COMING_SOON";
  label?: string;
  note?: string;
}

interface TvDisplayConfig {
  animation: { enabled: boolean; url: string; seconds: number };
  boardTitle?: string;
  turfNote?: string;
  poolNote?: string;
  bookingQrUrl: string;
  bookingQrLabel: string;
  bookingQrSubtext: string;
  services: {
    turf: TvServiceFlag;
    pool: TvServiceFlag;
    coworking: TvServiceFlag;
    banquet: TvServiceFlag;
    cafe: TvServiceFlag;
  };
}

const DEFAULT_TV_CONFIG: TvDisplayConfig = {
  animation: {enabled:true,url:"/tv-mascot.webm",seconds:18},
  boardTitle: "Porunai Sports & Recreation Club · Tirunelveli",
  turfNote: "Football · Cricket · Volleyball · Non-marking shoes only",
  poolNote: "Shower & proper swimwear compulsory",
  bookingQrUrl: "/book-now",
  bookingQrLabel: "Scan to Book Online",
  bookingQrSubtext: "Book Turf & Pool Slots Instantly",
  services: {
    turf: { mode: "LIVE" },
    pool: { mode: "LIVE" },
    coworking: {
      mode: "COMING_SOON",
      label: "Coming Soon",
      note: "Premium desks, meeting rooms & high-speed Wi-Fi",
    },
    banquet: {
      mode: "COMING_SOON",
      label: "Coming Soon",
      note: "Grand events, private dining & acoustic hall",
    },
    cafe: {
      mode: "COMING_SOON",
      label: "Coming Soon",
      note: "Fresh menu, club lounge & viewing deck",
    },
  },
};

function validAnimation(a: TvDisplayConfig["animation"]) {
  if(typeof a.enabled !== "boolean" || !Number.isInteger(a.seconds) || a.seconds<8 || a.seconds>60 || typeof a.url!=="string" || a.url.length>2048) return false;
  if (!a.url) return !a.enabled;
  if(a.url==="/tv-mascot.webm") return true;
  if(!/\.webm$/i.test(a.url)) return false;
  try {
    const url=new URL(a.url,"https://local.invalid");
    return (a.url.startsWith("/uploads/") && url.pathname.startsWith("/uploads/") && url.origin==="https://local.invalid") ||
      (!!process.env.SUPABASE_URL && url.origin===new URL(process.env.SUPABASE_URL).origin && url.pathname.startsWith("/storage/v1/object/public/"));
  } catch { return false; }
}

function mergeTvConfig(raw: unknown): TvDisplayConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_TV_CONFIG;
  const r = raw as Partial<TvDisplayConfig>;
  return {
    animation: r.animation && validAnimation(r.animation) ? r.animation : DEFAULT_TV_CONFIG.animation,
    boardTitle: String(r.boardTitle || DEFAULT_TV_CONFIG.boardTitle),
    turfNote: String(r.turfNote || DEFAULT_TV_CONFIG.turfNote),
    poolNote: String(r.poolNote || DEFAULT_TV_CONFIG.poolNote),
    bookingQrUrl: String(r.bookingQrUrl || DEFAULT_TV_CONFIG.bookingQrUrl),
    bookingQrLabel: String(r.bookingQrLabel || DEFAULT_TV_CONFIG.bookingQrLabel),
    bookingQrSubtext: String(r.bookingQrSubtext || DEFAULT_TV_CONFIG.bookingQrSubtext),
    services: {
      turf: { ...DEFAULT_TV_CONFIG.services.turf, ...(r.services?.turf || {}) },
      pool: { ...DEFAULT_TV_CONFIG.services.pool, ...(r.services?.pool || {}) },
      coworking: { ...DEFAULT_TV_CONFIG.services.coworking, ...(r.services?.coworking || {}) },
      banquet: { ...DEFAULT_TV_CONFIG.services.banquet, ...(r.services?.banquet || {}) },
      cafe: { ...DEFAULT_TV_CONFIG.services.cafe, ...(r.services?.cafe || {}) },
    },
  };
}

// Public read-only Lobby TV status feed (no customer PII)
tvRouter.get("/tv", async (_req: Request, res: Response) => {
  try {
    await expireStalePendingBookings();
    const ist = getIstParts();
    const todayIso = ist.dateStr;
    const nowMins = ist.totalMinutes;

    const { rows: cfgRows } = await query<{ content_json: unknown }>(
      `SELECT content_json FROM cms_sections WHERE page_key = 'tv_display' AND section_key = 'config' LIMIT 1`
    );
    const config = mergeTvConfig(cfgRows[0]?.content_json);

    // 1. Turf Live Slots for today (includes ongoing slot + upcoming slots)
    const turfCfg = await getTurfConfig("PUBLISHED");
    const turfRes = await getCanonicalTurfResource();
    const turfRules = await resolveEffectiveDayRules(todayIso, turfCfg, []);
    const turfSlots: Array<{
      startTime: string;
      endTime: string;
      label: string;
      status: "AVAILABLE" | "ONGOING" | "HELD" | "BOOKED" | "CLOSED";
      isOngoing: boolean;
      remainingMins: number | null;
      reason: string | null;
    }> = [];

    if (!turfRules.isClosed && turfRes) {
      const blocked = await loadBlockedIntervalsForOperatingDate(
        todayIso,
        turfRes.id,
        turfRules.openTimeMins,
        turfRules.closeTimeMins,
        []
      );
      const duration = Math.max(1, Number(turfCfg.fixed_duration_mins || 75));
      for (
        let start = turfRules.openTimeMins;
        start + duration <= turfRules.closeTimeMins;
        start += duration
      ) {
        const end = start + duration;
        // Skip slots that have completely ended
        if (end <= nowMins) {
          continue;
        }
        const isOngoing = start <= nowMins && nowMins < end;
        const remainingMins = isOngoing ? Math.max(1, end - nowMins) : null;
        const hhmm = minutesToHHMM(start);
        const endHhmm = minutesToHHMM(end);

        const sAt = offsetToIstTimestamp(todayIso, start).epochMs;
        const eAt = offsetToIstTimestamp(todayIso, end).epochMs;
        const conflict = blocked.find((b) => {
          const bs = new Date(b.startAtIso).getTime();
          const be = new Date(b.endAtIso).getTime();
          return sAt < be && eAt > bs;
        });

        let status: "AVAILABLE" | "ONGOING" | "HELD" | "BOOKED" | "CLOSED" = "AVAILABLE";
        let reason: string | null = null;
        if (isOngoing) {
          status = "ONGOING";
          reason = conflict ? conflict.label || "In Play" : "Live Window";
        } else if (conflict) {
          const kind = String(conflict.source || "").toUpperCase();
          status = kind.includes("HOLD") || kind.includes("PENDING") ? "HELD" : "BOOKED";
          reason = conflict.label || (status === "HELD" ? "Held" : "Reserved");
        }

        turfSlots.push({
          startTime: hhmm,
          endTime: endHhmm,
          label: `${formatTime12h(hhmm)} – ${formatTime12h(endHhmm)}`,
          status,
          isOngoing,
          remainingMins,
          reason,
        });
      }
    }

    const currentTurfSlot = turfSlots.find((s) => s.isOngoing) || null;

    // 2. Swimming Pool Live Sessions for today (includes ongoing session + upcoming)
    const [poolResRows, poolSchedRows, poolSlotRows] = await Promise.all([
      query<{ id: string; capacity: number }>(
        `SELECT id, capacity FROM service_resources WHERE service_slug = 'pool' AND is_active = TRUE`
      ),
      query<{ open_hour: number; close_hour: number; slot_duration_mins: number }>(
        `SELECT open_hour, close_hour, slot_duration_mins FROM facility_schedules WHERE service_slug = 'pool' LIMIT 1`
      ),
      query<{ start_time: string; slot_status: string; guest_count: number }>(
        `SELECT bs.start_time, bs.slot_status, bs.guest_count
         FROM booking_slots bs
         JOIN service_resources sr ON sr.id = bs.resource_id
         WHERE sr.service_slug = 'pool'
           AND bs.booking_date = $1::date
           AND bs.slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'BLOCKED_ADMIN')`,
        [todayIso]
      ),
    ]);

    const totalPoolCapacity =
      poolResRows.rows.reduce((sum, r) => sum + Number(r.capacity || 0), 0);
    const sched = poolSchedRows.rows[0] || {
      open_hour: 6,
      close_hour: 21,
      slot_duration_mins: 60,
    };
    const poolWindows = generateTimeWindows(
      Number(sched.open_hour || 6),
      Number(sched.close_hour || 21),
      Number(sched.slot_duration_mins || 60)
    );

    const poolSessions = poolWindows
      .filter((w) => parseTimeToMinutes(w.end_time) > nowMins)
      .map((w) => {
        const startMins = parseTimeToMinutes(w.start_time);
        const endMins = parseTimeToMinutes(w.end_time);
        const isOngoing = startMins <= nowMins && nowMins < endMins;
        const remainingMins = isOngoing ? Math.max(1, endMins - nowMins) : null;

        const matching = poolSlotRows.rows.filter(
          (b) => String(b.start_time).slice(0, 5) === w.start_time
        );
        const isAdminBlocked = !totalPoolCapacity || matching.some((m) => m.slot_status === "BLOCKED_ADMIN");
        const bookedCount = matching.reduce((sum, m) => sum + Number(m.guest_count || 1), 0);
        const openSpots = isAdminBlocked ? 0 : Math.max(0, totalPoolCapacity - bookedCount);
        const hasPending = matching.some((m) => m.slot_status === "PENDING");
        const status: "AVAILABLE" | "ONGOING" | "HELD" | "BOOKED" | "CLOSED" = isAdminBlocked
          ? "CLOSED"
          : isOngoing
            ? "ONGOING"
            : openSpots === 0
              ? hasPending
                ? "HELD"
                : "BOOKED"
              : "AVAILABLE";

        return {
          startTime: w.start_time,
          endTime: w.end_time,
          label: `${formatTime12h(w.start_time)} – ${formatTime12h(w.end_time)}`,
          openSpots,
          totalCapacity: totalPoolCapacity,
          status,
          isOngoing,
          remainingMins,
        };
      });

    const currentSession = poolSessions.find((s) => s.isOngoing) || poolSessions[0] || null;
    const openSpotsNow = currentSession ? currentSession.openSpots : 0;

    // 3. Optional Phase-2 LIVE services (Coworking, Banquet, Cafe)
    let coworkingData: {
      spaces: Array<{
        name: string;
        totalCapacity: number;
        openCount: number;
        status: "AVAILABLE" | "BOOKED";
      }>;
    } | null = null;
    if (config.services.coworking.mode === "LIVE") {
      const { rows: cwRows } = await query<{ id: string; name: string; capacity: number }>(
        `SELECT id, name, capacity FROM service_resources WHERE service_slug = 'coworking' AND is_active = TRUE ORDER BY name ASC LIMIT 6`
      );
      const { rows: cwBooked } = await query<{ resource_id: string; used: number }>(
        `SELECT bs.resource_id, COALESCE(SUM(bs.guest_count), 0)::int AS used
         FROM booking_slots bs
         JOIN service_resources sr ON sr.id = bs.resource_id
         WHERE sr.service_slug = 'coworking'
           AND bs.booking_date = $1::date
           AND bs.slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN')
         GROUP BY bs.resource_id`,
        [todayIso]
      );
      const usedMap = new Map(cwBooked.map((r) => [r.resource_id, Number(r.used || 0)]));
      coworkingData = {
        spaces: cwRows.map((sp) => {
          const cap = Number(sp.capacity || 1);
          const openCount = Math.max(0, cap - (usedMap.get(sp.id) || 0));
          return {
            name: sp.name,
            totalCapacity: cap,
            openCount,
            status: openCount > 0 ? "AVAILABLE" : "BOOKED",
          };
        }),
      };
    }

    let banquetData: { todayReserved: boolean; sessionCount: number; headline: string } | null = null;
    if (config.services.banquet.mode === "LIVE") {
      const { rows: bqRows } = await query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM banquet_enquiries WHERE event_date = $1::text AND UPPER(status) = 'CONFIRMED'`,
        [todayIso]
      );
      const cnt = Number(bqRows[0]?.cnt || 0);
      banquetData = {
        todayReserved: cnt > 0,
        sessionCount: cnt,
        headline: cnt > 0 ? "Private Event Reserved Today" : "Available for Bookings & Walkthroughs",
      };
    }

    let cafeData: { statusLabel: string; hoursLabel: string; specialNote: string } | null = null;
    if (config.services.cafe.mode === "LIVE") {
      cafeData = {
        statusLabel: "OPEN NOW",
        hoursLabel: "6:00 AM – 10:30 PM",
        specialNote: "Match-day refreshments, cold brews & recovery bowls",
      };
    }

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      date: todayIso,
      generatedAt: new Date().toISOString(),
      config,
      turf: {
        closed: turfRules.isClosed,
        closureReason: turfRules.closureReason || null,
        arenaName: turfRes?.name || "Porunai Turf",
        availableCount: turfSlots.filter((s) => s.status === "AVAILABLE").length,
        totalCount: turfSlots.length,
        currentSlot: currentTurfSlot,
        slots: turfSlots,
      },
      pool: {
        totalCapacity: totalPoolCapacity,
        openSpotsNow,
        currentSession,
        currentSessionLabel: currentSession ? currentSession.label : "Next Session Tomorrow",
        sessions: poolSessions,
      },
      coworking: coworkingData,
      banquet: banquetData,
      cafe: cafeData,
    });
  } catch (err) {
    console.error("GET /api/tv failed:", err);
    res.status(500).json({ error: "Failed to load Lobby TV status." });
  }
});

// Admin: Update Lobby TV configuration
tvRouter.put("/admin/tv/config", async (req: Request, res: Response) => {
  try {
    const role=(req as Request & {staffUser?:{role:string}}).staffUser?.role || "";
    if(!/^super[\s_]*admin$/i.test(role)){res.status(403).json({error:"Super Admin access required."});return;}
    if(!req.body?.animation || !validAnimation(req.body.animation)){
      res.status(400).json({error:"Choose an uploaded WebM and a travel time between 8 and 60 seconds."});return;
    }
    const nextConfig = mergeTvConfig(req.body);
    const qrUrl = nextConfig.bookingQrUrl.trim();
    if (qrUrl.length>512 || !/^(https?:\/\/|\/(?!\/))/i.test(qrUrl)) {
      res.status(400).json({ error: "QR URL must start with https://, http://, or /." });
      return;
    }

    const { rows } = await query(
      `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, updated_at)
       VALUES ('tv_display', 'config', $1::jsonb, true, NOW())
       ON CONFLICT (page_key, section_key)
       DO UPDATE SET content_json = EXCLUDED.content_json, updated_at = NOW()
       RETURNING content_json, updated_at`,
      [JSON.stringify(nextConfig)]
    );

    res.json({ ok: true, config: rows[0]?.content_json || nextConfig });
  } catch (err) {
    console.error("PUT /api/admin/tv/config failed:", err);
    res.status(500).json({ error: "Failed to save Lobby TV config." });
  }
});
