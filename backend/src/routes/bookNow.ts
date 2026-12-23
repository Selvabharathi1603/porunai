import crypto from "node:crypto";
import { Request, Response, Router } from "express";
import type { PoolClient } from "pg";
import { pool, query } from "../db";
import { getAuthenticatedUserId } from "./auth";
import { requireStaffPermission, AuthenticatedStaff } from "../middleware/staffAuth";
import { isFacilityVisitOnly, VISIT_ONLY_ERROR_BODY } from "../services/facilityCapabilities";
import {
  BookingConflictError,
  confirmBookingAndIssueQr,
  createUnifiedBookingTransaction,
  expireStalePendingBookings,
  formatTime12h,
  generateTimeWindows,
  getIstParts,
  isSlotPastIst,
  minutesToHHMM,
  normalizePhone,
  parseTimeToMinutes,
  computeSlotPrice,
} from "../services/bookingHelpers";
import {
  calculateFixedSlotPricePaise,
  getCanonicalTurfResource,
  getTurfConfig,
  getTurfSports,
  loadBlockedIntervalsForOperatingDate,
  offsetToIstTimestamp,
  resolveEffectiveDayRules,
} from "../services/turfEngine";

export const bookNowRouter = Router();

interface QuoteActivityInput {
  clientId?: string;
  service_slug: "turf" | "pool" | "coworking" | "banquet";
  resource_id?: string;
  sport_slug?: string;
  booking_date: string;
  start_time: string;
  end_time?: string;
  duration_mins?: number;
  participant_count?: number;
  occasion?: string;
  notes?: string;
}

function getStaffActor(req: Request): string {
  const staff = (req as Request & { staffUser?: AuthenticatedStaff }).staffUser;
  return staff?.full_name || staff?.username || "Super Admin";
}

async function expireStaleBookingGroups() {
  await expireStalePendingBookings();
  await query(
    `UPDATE booking_groups
     SET booking_status = 'EXPIRED', updated_at = NOW()
     WHERE booking_status = 'HOLD'
       AND expires_at IS NOT NULL
       AND expires_at < NOW()`
  );
  await query(
    `UPDATE booking_group_activities a
     SET fulfilment_status = 'EXPIRED', updated_at = NOW()
     FROM booking_groups g
     WHERE a.group_id = g.id
       AND g.booking_status = 'EXPIRED'
       AND a.fulfilment_status = 'HELD'`
  );
}

async function triggerRevalidate(paths: string[]) {
  const frontendUrl = (process.env.FRONTEND_URL || process.env.CORS_ORIGIN?.split(",")[0] || "http://localhost:3000")
    .trim()
    .replace(/\/+$/, "");
  if (!frontendUrl.startsWith("http")) return;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    await fetch(`${frontendUrl}/api/revalidate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.REVALIDATE_SECRET ? { "x-revalidate-secret": process.env.REVALIDATE_SECRET } : {}),
      },
      body: JSON.stringify({ paths, tags: ["book-now-cms"] }),
      signal: controller.signal,
    }).catch(() => {});
    clearTimeout(timer);
  } catch {}
}

async function listedServices() {
  const { rows } = await query(`
    SELECT DISTINCT r.service_slug FROM service_resources r
    JOIN facility_schedules f ON f.service_slug = r.service_slug
    WHERE r.is_active AND f.capability <> 'VISIT_ONLY'
      AND r.service_slug IN ('turf','pool','coworking','banquet')
      AND NOT EXISTS (
        SELECT 1 FROM cms_sections c WHERE c.page_key='book_now' AND c.section_key='hero'
        AND (c.content_json::jsonb -> 'hiddenServices') ? r.service_slug::text
      )`);
  return new Set(rows.map(row => String(row.service_slug)));
}

async function computeActivityQuote(item: QuoteActivityInput) {
  if (await isFacilityVisitOnly(item.service_slug)) {
    throw new BookingConflictError(VISIT_ONLY_ERROR_BODY.error, 400);
  }

  if (!(await listedServices()).has(item.service_slug)) {
    throw new BookingConflictError("This service is no longer available.", 409);
  }
  const bookingDate = String(item.booking_date || getIstParts().dateStr).slice(0, 10);
  const participantCount = Math.max(1, Number(item.participant_count || 1));

  if (item.service_slug === "banquet") {
    if (participantCount > 50) {
      throw new BookingConflictError("Banquet hall accommodates a maximum of 50 guests.", 400);
    }
    return {
      service_slug: "banquet" as const,
      resource_id: null,
      activity_title: `Banquet Hall Enquiry${item.occasion ? ` · ${item.occasion}` : ""}`,
      sport_slug: null,
      booking_date: bookingDate,
      start_time: item.start_time || "18:00",
      end_time: item.end_time || "22:00",
      duration_mins: Number(item.duration_mins || 240),
      participant_count: participantCount,
      subtotal_paise: 0,
      tax_paise: 0,
      total_paise: 0,
      is_enquiry: true,
      available: true,
    };
  }

  if (item.service_slug === "turf") {
    const cfg = await getTurfConfig("PUBLISHED");
    const turfRes = await getCanonicalTurfResource();
    if (!turfRes) throw new BookingConflictError("Turf resource not configured.", 500);
    const duration = Number(item.duration_mins || cfg.fixed_duration_mins || 75);
    const startMins = parseTimeToMinutes(item.start_time || "07:00");
    const endMins = startMins + duration;
    const endTime = item.end_time || minutesToHHMM(endMins);
    const rules = await resolveEffectiveDayRules(bookingDate, cfg, []);
    if (rules.isClosed) {
      throw new BookingConflictError(rules.closureReason || "Turf is closed on selected date.", 409);
    }

    const blocked = await loadBlockedIntervalsForOperatingDate(
      bookingDate,
      turfRes.id,
      rules.openTimeMins,
      rules.closeTimeMins,
      []
    );
    const sAt = offsetToIstTimestamp(bookingDate, startMins).epochMs;
    const eAt = offsetToIstTimestamp(bookingDate, endMins).epochMs;
    const conflict = blocked.find((b) => {
      const bs = new Date(b.startAtIso).getTime();
      const be = new Date(b.endAtIso).getTime();
      return sAt < be && eAt > bs;
    });

    const { pricePaise } = calculateFixedSlotPricePaise(startMins, endMins, rules);
    const sportLabel = item.sport_slug
      ? `${item.sport_slug.charAt(0).toUpperCase()}${item.sport_slug.slice(1)}`
      : "Football";

    return {
      service_slug: "turf" as const,
      resource_id: turfRes.id as string,
      activity_title: `FIFA Turf · ${sportLabel}`,
      sport_slug: (item.sport_slug || "football").toLowerCase(),
      booking_date: bookingDate,
      start_time: item.start_time || "07:00",
      end_time: endTime,
      duration_mins: duration,
      participant_count: participantCount,
      subtotal_paise: pricePaise,
      tax_paise: 0,
      total_paise: pricePaise,
      is_enquiry: false,
      available: !conflict,
      conflictReason: conflict ? `Turf already reserved or blocked (${conflict.label || "Booked"})` : undefined,
    };
  }

  // Pool or Coworking
  const { rows: resRows } = await query(
    `SELECT * FROM service_resources WHERE service_slug = $1 AND is_active = TRUE ORDER BY id ASC`,
    [item.service_slug]
  );
  const targetRes =
    item.resource_id ? resRows.find((r) => r.id === item.resource_id) : resRows[0];
  if (!targetRes) {
    throw new BookingConflictError(`No active ${item.service_slug} resource configured.`, 404);
  }

  const [schedRes, priceRes, slotsRes] = await Promise.all([
    query(`SELECT * FROM facility_schedules WHERE service_slug = $1 LIMIT 1`, [item.service_slug]),
    query(`SELECT * FROM pricing_configs WHERE service_slug = $1 LIMIT 1`, [item.service_slug]),
    query(
      `SELECT COALESCE(SUM(guest_count), 0)::int AS booked, BOOL_OR(slot_status = 'BLOCKED_ADMIN') AS blocked
       FROM booking_slots
       WHERE resource_id = $1 AND booking_date = $2::date AND start_time = $3
         AND slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'BLOCKED_ADMIN')`,
      [targetRes.id, bookingDate, item.start_time]
    ),
  ]);

  const schedule = schedRes.rows[0] || {
    open_hour: 6,
    close_hour: 22,
    slot_duration_mins: 60,
    peak_start_hour: 18,
    peak_end_hour: 22,
    weekend_is_peak: true,
  };
  const pricing = priceRes.rows[0] || { base_rate: 300, peak_rate: 400 };
  const cap = Number(targetRes.capacity || 1);
  const booked = Number(slotsRes.rows[0]?.booked || 0);
  const remaining = slotsRes.rows[0]?.blocked ? 0 : Math.max(0, cap - booked);

  const { unitPrice } = computeSlotPrice(targetRes, schedule, pricing, bookingDate, item.start_time);
  const totalPaise = Math.round(unitPrice * participantCount * 100);
  const duration = Number(item.duration_mins || schedule.slot_duration_mins || 60);
  const endTime = item.end_time || minutesToHHMM(parseTimeToMinutes(item.start_time) + duration);

  return {
    service_slug: item.service_slug,
    resource_id: targetRes.id as string,
    activity_title: `${targetRes.name}`,
    sport_slug: null,
    booking_date: bookingDate,
    start_time: item.start_time,
    end_time: endTime,
    duration_mins: duration,
    participant_count: participantCount,
    subtotal_paise: totalPaise,
    tax_paise: 0,
    total_paise: totalPaise,
    is_enquiry: false,
    available: remaining >= participantCount,
    conflictReason: remaining < participantCount ? `Only ${remaining} spots remaining at ${formatTime12h(item.start_time)}` : undefined,
  };
}

async function computeGroupQuote(activities: QuoteActivityInput[], packageId?: string | null, couponCode?: string | null) {
  const lines = [];
  for (let i = 0; i < activities.length; i++) {
    const q = await computeActivityQuote(activities[i]);
    lines.push({ index: i, ...q });
  }

  const subtotalPaise = lines.reduce((acc, l) => acc + l.subtotal_paise, 0);
  let discountPaise = 0;
  const adjustments: Array<{ label: string; amount_paise: number }> = [];

  if (packageId && lines.length >= 2) {
    const { rows: pkgRows } = await query(
      `SELECT * FROM combo_packages WHERE id = $1 AND is_published = TRUE AND is_paused = FALSE AND is_archived = FALSE LIMIT 1`,
      [packageId]
    );
    const pkg = pkgRows[0];
    if (pkg) {
      if (pkg.discount_type === "PERCENT" && Number(pkg.discount_value) > 0) {
        discountPaise = Math.round((subtotalPaise * Number(pkg.discount_value)) / 100);
      } else if (pkg.discount_type === "FIXED_PAISE" && Number(pkg.discount_value) > 0) {
        discountPaise = Math.min(subtotalPaise, Number(pkg.discount_value));
      }
      if (pkg.max_discount_paise) {
        discountPaise = Math.min(discountPaise, Number(pkg.max_discount_paise));
      }
      if (discountPaise > 0) {
        adjustments.push({ label: `${pkg.title} Package Savings`, amount_paise: -discountPaise });
      }
    }
  } else if (couponCode) {
    const { rows: cRows } = await query(
      `SELECT * FROM coupons WHERE UPPER(code) = UPPER($1) AND is_active = TRUE AND (expires_at IS NULL OR expires_at > NOW()) LIMIT 1`,
      [couponCode.trim()]
    );
    const c = cRows[0];
    if (c && subtotalPaise >= Number(c.min_amount || 0) * 100) {
      if (c.discount_type === "PERCENT") {
        discountPaise = Math.round((subtotalPaise * Number(c.discount_value)) / 100);
      } else {
        discountPaise = Math.round(Number(c.discount_value) * 100);
      }
      if (c.max_discount) {
        discountPaise = Math.min(discountPaise, Math.round(Number(c.max_discount) * 100));
      }
      discountPaise = Math.min(subtotalPaise, discountPaise);
      if (discountPaise > 0) {
        adjustments.push({ label: `Coupon ${c.code}`, amount_paise: -discountPaise });
      }
    }
  }

  // Deterministic proportional discount allocation across payable lines
  let remainingDisc = discountPaise;
  const payableLines = lines.filter((l) => l.subtotal_paise > 0);
  const allocatedLines = lines.map((l) => {
    if (l.subtotal_paise === 0 || discountPaise === 0 || subtotalPaise === 0) {
      return { ...l, discount_paise: 0, total_paise: l.subtotal_paise };
    }
    const isLastPayable = payableLines[payableLines.length - 1]?.index === l.index;
    const share = isLastPayable
      ? remainingDisc
      : Math.min(remainingDisc, Math.round((l.subtotal_paise / subtotalPaise) * discountPaise));
    remainingDisc -= share;
    return {
      ...l,
      discount_paise: share,
      total_paise: Math.max(0, l.subtotal_paise - share),
    };
  });

  const totalPaise = allocatedLines.reduce((acc, l) => acc + l.total_paise, 0);
  const hasConflict = allocatedLines.some((l) => !l.available);
  const hasEnquiry = allocatedLines.some((l) => l.is_enquiry);
  const hasPayable = allocatedLines.some((l) => !l.is_enquiry);

  return {
    currency: "INR",
    subtotal_paise: subtotalPaise,
    discount_paise: discountPaise,
    tax_paise: 0,
    fee_paise: 0,
    total_paise: totalPaise,
    adjustments,
    lines: allocatedLines,
    hasConflict,
    hasEnquiry,
    hasPayable,
  };
}

// =========================================================================
// 1. PUBLIC BOOK NOW SNAPSHOT & PLANNING ENDPOINTS
// =========================================================================

bookNowRouter.get("/book-now", async (_req: Request, res: Response) => {
  try {
    await expireStaleBookingGroups();
    const [secRes, schedRes, priceRes, resRes, sportsRes, combosRes, comboItemsRes, rulesRes, turfCfg] =
      await Promise.all([
        query(`SELECT section_key, content_json, is_visible FROM cms_sections WHERE page_key = 'book_now'`),
        query(`SELECT * FROM facility_schedules`),
        query(`SELECT * FROM pricing_configs`),
        query(`SELECT * FROM service_resources WHERE is_active = TRUE ORDER BY service_slug ASC, name ASC`),
        getTurfSports(false),
        query(`SELECT * FROM combo_packages WHERE is_published = TRUE AND is_paused = FALSE AND is_archived = FALSE ORDER BY sort_order ASC`),
        query(`SELECT * FROM combo_package_items ORDER BY sort_order ASC`),
        query(`SELECT * FROM book_now_rules WHERE id = 'default' LIMIT 1`),
        getTurfConfig("PUBLISHED"),
      ]);

    const sections: Record<string, unknown> = {};
    for (const r of secRes.rows) {
      sections[r.section_key] = { is_visible: r.is_visible !== false, ...(r.content_json || {}) };
    }

    const schedMap = new Map(schedRes.rows.map((s) => [s.service_slug, s]));
    const priceMap = new Map(priceRes.rows.map((p) => [p.service_slug, p]));
    const svcImages = ((sections.services as Record<string, unknown>)?.serviceImages as Record<string, string>) || {};

    const listed = await listedServices();
    const startingPrice = (slug: string) => {
      const cfg = priceMap.get(slug) ?? { base_rate: 300, peak_rate: 400 };
      const rates = resRes.rows.filter(r => r.service_slug === slug).flatMap(r => {
        const base = Number(r.metadata_json?.base_rate ?? cfg.base_rate ?? 300);
        return [base, Number(r.metadata_json?.peak_rate ?? cfg.peak_rate ?? base)];
      }).filter(Number.isFinite);
      return rates.length ? Math.round(Math.min(...rates) * 100) : null;
    };
    const services = [
      {
        slug: "turf",
        name: "FIFA Turf Arena",
        description: "Floodlit 7s football, box cricket & volleyball on one physical pitch.",
        actionLabel: "Book Slot",
        capability: "RESERVABLE",
        imageUrl: svcImages.turf || "",
        startingPricePaise: Number(turfCfg.fixed_day_price_paise || 80000),
        priceUnit: `${turfCfg.fixed_duration_mins || 75} mins`,
        horizonDays: Number(schedMap.get("turf")?.booking_horizon_days ?? turfCfg.advance_window_days ?? 30),
        sports: sportsRes,
        resources: resRes.rows.filter((r) => r.service_slug === "turf"),
      },
      {
        slug: "pool",
        name: "25m Saltwater Pool",
        description: "Zero-harsh-chlorine 6-lane lap swimming with open public sessions.",
        actionLabel: "Book Slot",
        capability: "RESERVABLE",
        imageUrl: svcImages.pool || "",
        startingPricePaise: startingPrice("pool"),
        priceUnit: "per swimmer",
        horizonDays: Number(schedMap.get("pool")?.booking_horizon_days ?? 30),
        resources: resRes.rows.filter((r) => r.service_slug === "pool"),
      },
      {
        slug: "coworking",
        name: "Tech Co-Work",
        description: "1 Gbps work desks, quiet study zones, and 4K meeting pods.",
        actionLabel: "Choose Workspace",
        capability: "RESERVABLE",
        imageUrl: svcImages.coworking || "",
        startingPricePaise: startingPrice("coworking"),
        priceUnit: "per pass",
        horizonDays: Number(schedMap.get("coworking")?.booking_horizon_days ?? 30),
        resources: resRes.rows.filter((r) => r.service_slug === "coworking"),
      },
      {
        slug: "banquet",
        name: "Grand Banquet Hall",
        description: "Intimate 50-guest multipurpose hall for celebrations and corporate meets.",
        actionLabel: "Enquire",
        capability: "ENQUIRY_ONLY",
        imageUrl: svcImages.banquet || "",
        startingPricePaise: null,
        priceUnit: "custom quote",
        horizonDays: Number(schedMap.get("banquet")?.booking_horizon_days ?? 90),
        maxGuests: 50,
        resources: resRes.rows.filter((r) => r.service_slug === "banquet"),
      },
    ].filter(service => listed.has(service.slug));

    const itemsByPkg = new Map<string, Array<Record<string, unknown>>>();
    for (const it of comboItemsRes.rows) {
      const arr = itemsByPkg.get(it.package_id) || [];
      arr.push(it);
      itemsByPkg.set(it.package_id, arr);
    }

    const combos = combosRes.rows.map((c) => ({
      ...c,
      items: itemsByPkg.get(c.id) || [],
    })).filter(combo => combo.items.length && combo.items.every(item => listed.has(String(item.service_slug))));

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      sections,
      services,
      cafeInfo: {
        capability: "VISIT_ONLY",
        href: "/cafe",
        label: "Visit Café",
        imageUrl: svcImages.cafe || "",
      },
      combos,
      rules: rulesRes.rows[0] || null,
    });
  } catch (err) {
    console.error("GET /api/book-now failed:", err);
    res.status(500).json({ error: "Failed to load Book Now experience." });
  }
});

bookNowRouter.post("/book-now/availability", async (req: Request, res: Response) => {
  try {
    const { service_slug, date, resource_id, participant_count = 1 } = req.body ?? {};
    if (await isFacilityVisitOnly(String(service_slug || ""))) {
      res.status(400).json(VISIT_ONLY_ERROR_BODY);
      return;
    }

    if (!(await listedServices()).has(service_slug)) {
      res.status(409).json({ error: "This service is no longer available." });
      return;
    }
    const requestedDate = String(date || getIstParts().dateStr).slice(0, 10);
    await expireStaleBookingGroups();

    if (service_slug === "banquet") {
      const { rows } = await query(
        `SELECT COUNT(*)::int AS cnt FROM banquet_enquiries WHERE event_date = $1::text AND UPPER(status) = 'CONFIRMED'`,
        [requestedDate]
      );
      res.json({
        service_slug: "banquet",
        date: requestedDate,
        capability: "ENQUIRY_ONLY",
        maxGuests: 50,
        slots: [
          { start_time: "10:00", end_time: "14:00", label: "Morning / Lunch (10 AM – 2 PM)", available: rows[0].cnt === 0 },
          { start_time: "18:00", end_time: "22:00", label: "Evening Reception (6 PM – 10 PM)", available: rows[0].cnt === 0 },
        ],
      });
      return;
    }

    if (service_slug === "turf") {
      const cfg = await getTurfConfig("PUBLISHED");
      const turfRes = await getCanonicalTurfResource();
      if (!turfRes) {
        res.status(500).json({ error: "Turf resource not configured." });
        return;
      }
      const rules = await resolveEffectiveDayRules(requestedDate, cfg, []);
      if (rules.isClosed) {
        res.json({ service_slug: "turf", date: requestedDate, closed: true, reason: rules.closureReason || "Closed", slots: [] });
        return;
      }
      const blocked = await loadBlockedIntervalsForOperatingDate(
        requestedDate,
        turfRes.id,
        rules.openTimeMins,
        rules.closeTimeMins,
        []
      );
      const duration = Number(cfg.fixed_duration_mins || 75);
      const slots = [];
      for (let start = rules.openTimeMins; start + duration <= rules.closeTimeMins; start += duration) {
        const end = start + duration;
        const sAt = offsetToIstTimestamp(requestedDate, start).epochMs;
        const eAt = offsetToIstTimestamp(requestedDate, end).epochMs;
        const conflict = blocked.find((b) => {
          const bs = new Date(b.startAtIso).getTime();
          const be = new Date(b.endAtIso).getTime();
          return sAt < be && eAt > bs;
        });
        const hhmm = minutesToHHMM(start);
        const isPast = start < 1440 && isSlotPastIst(requestedDate, hhmm);
        const { pricePaise } = calculateFixedSlotPricePaise(start, end, rules);
        slots.push({
          resource_id: turfRes.id,
          start_time: hhmm,
          end_time: minutesToHHMM(end),
          label: `${formatTime12h(hhmm)} – ${formatTime12h(minutesToHHMM(end))}${end > 1440 ? " (+1 day)" : ""}`,
          available: !conflict && !isPast,
          reason: conflict ? conflict.label || "Reserved" : isPast ? "Past" : null,
          price_paise: pricePaise,
        });
      }
      res.json({ service_slug: "turf", date: requestedDate, slots });
      return;
    }

    const { rows: resRows } = await query(
      `SELECT * FROM service_resources WHERE service_slug = $1 AND is_active = TRUE ORDER BY id ASC`,
      [service_slug]
    );
    const targetRes = resource_id ? resRows.find((r) => r.id === resource_id) : resRows[0];
    if (!targetRes) {
      res.status(404).json({ error: "Facility resource not found." });
      return;
    }

    const [schedRes, priceRes, activeRes] = await Promise.all([
      query(`SELECT * FROM facility_schedules WHERE service_slug = $1 LIMIT 1`, [service_slug]),
      query(`SELECT * FROM pricing_configs WHERE service_slug = $1 LIMIT 1`, [service_slug]),
      query(
        `SELECT start_time, slot_status, guest_count FROM booking_slots
         WHERE resource_id = $1 AND booking_date = $2::date
           AND slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'BLOCKED_ADMIN')`,
        [targetRes.id, requestedDate]
      ),
    ]);

    const schedule = schedRes.rows[0] || { open_hour: 6, close_hour: 22, slot_duration_mins: 60 };
    const pricing = priceRes.rows[0] || { base_rate: 300, peak_rate: 400 };
    const windows = generateTimeWindows(
      Number(schedule.open_hour ?? 6),
      Number(schedule.close_hour ?? 22),
      Number(schedule.slot_duration_mins ?? 60)
    );
    const cap = Number(targetRes.capacity || 1);
    const reqCount = Math.max(1, Number(participant_count || 1));

    const slots = windows.map((w) => {
      const matching = activeRes.rows.filter((r) => r.start_time === w.start_time);
      const blocked = matching.some((m) => m.slot_status === "BLOCKED_ADMIN");
      const booked = matching.filter((m) => m.slot_status !== "BLOCKED_ADMIN").reduce((a, b) => a + Number(b.guest_count || 1), 0);
      const remaining = blocked ? 0 : Math.max(0, cap - booked);
      const isPast = isSlotPastIst(requestedDate, w.start_time);
      const { unitPrice } = computeSlotPrice(targetRes, schedule, pricing, requestedDate, w.start_time);
      return {
        resource_id: targetRes.id,
        resource_name: targetRes.name,
        start_time: w.start_time,
        end_time: w.end_time,
        label: `${formatTime12h(w.start_time)} – ${formatTime12h(w.end_time)}`,
        remaining,
        available: remaining >= reqCount && !isPast,
        reason: blocked ? "Blocked" : isPast ? "Past" : remaining < reqCount ? "Full" : null,
        price_paise: Math.round(unitPrice * 100),
      };
    });

    res.json({ service_slug, date: requestedDate, resource: targetRes, resources: resRows, slots });
  } catch (err) {
    console.error("POST /api/book-now/availability failed:", err);
    res.status(500).json({ error: "Failed to check facility availability." });
  }
});

bookNowRouter.post("/book-now/recommendations", async (req: Request, res: Response) => {
  try {
    const {
      groupType = "Friends",
      activities = ["turf", "pool"],
      peopleCount = 4,
      budgetInr = null,
      stayMinutes = 180,
      date,
    } = req.body ?? {};

    const listed = await listedServices();
    const cleanActivities = (Array.isArray(activities) ? activities : [])
      .map((s) => String(s).toLowerCase())
      .filter((s) => listed.has(s));

    if (cleanActivities.length === 0) {
      res.json({
        matches: [],
        constraintMessage: "Select an available activity to get matches.",
      });
      return;
    }

    const visitDate = String(date || getIstParts().dateStr).slice(0, 10);
    const matches: Array<{
      id: string;
      title: string;
      activities: QuoteActivityInput[];
      estimated_total_paise: number;
      reason: string;
      is_enquiry: boolean;
    }> = [];

    // Check published combos matching user criteria first
    const { rows: pkgs } = await query(
      `SELECT * FROM combo_packages WHERE is_published = TRUE AND is_paused = FALSE AND is_archived = FALSE ORDER BY sort_order ASC`
    );
    for (const pkg of pkgs) {
      if (Number(peopleCount) < Number(pkg.min_participants) || Number(peopleCount) > Number(pkg.max_participants)) {
        continue;
      }
      if (Number(pkg.total_duration_mins) > Number(stayMinutes)) continue;
      const { rows: pItems } = await query(
        `SELECT * FROM combo_package_items WHERE package_id = $1 ORDER BY sort_order ASC`,
        [pkg.id]
      );
      const slugs = pItems.map((i) => i.service_slug);
      if (!slugs.every(slug => listed.has(slug)) || !slugs.some((s) => cleanActivities.includes(s))) continue;

      const draftActs: QuoteActivityInput[] = pItems.map((it, idx) => ({
        service_slug: it.service_slug,
        booking_date: visitDate,
        start_time: minutesToHHMM(9 * 60 + idx * (Number(it.default_duration_mins) + 15)),
        duration_mins: Number(it.default_duration_mins),
        participant_count: Number(peopleCount),
      }));
      try {
        const q = await computeGroupQuote(draftActs, pkg.id);
        if (budgetInr && q.total_paise > Number(budgetInr) * 100) continue;
        matches.push({
          id: pkg.id,
          title: pkg.title,
          activities: draftActs,
          estimated_total_paise: q.total_paise,
          reason: `Tailored for ${groupType}: includes ${slugs.join(" + ")} within your ${stayMinutes}-minute window.`,
          is_enquiry: q.hasEnquiry,
        });
      } catch {}
    }

    // Build deterministic single/custom recommendation if < 3 matches
    if (matches.length < 3) {
      const reservable = cleanActivities.filter((s) => s !== "banquet") as Array<"turf" | "pool" | "coworking">;
      if (reservable.length > 0) {
        const customActs: QuoteActivityInput[] = reservable.map((slug, idx) => ({
          service_slug: slug,
          booking_date: visitDate,
          start_time: minutesToHHMM(10 * 60 + idx * 90),
          duration_mins: slug === "turf" ? 75 : slug === "coworking" ? 120 : 60,
          participant_count: Number(peopleCount),
        }));
        try {
          const q = await computeGroupQuote(customActs);
          if (!budgetInr || q.total_paise <= Number(budgetInr) * 100) {
            matches.push({
              id: "custom-recommended",
              title: reservable.length > 1 ? "Custom Activity Day" : `${reservable[0].toUpperCase()} Session`,
              activities: customActs,
              estimated_total_paise: q.total_paise,
              reason: `Fits ${peopleCount} guest(s) on ${visitDate} with 15-min transitions.`,
              is_enquiry: false,
            });
          }
        } catch {}
      }
      if (cleanActivities.includes("banquet")) {
        matches.push({
          id: "banquet-enquiry",
          title: "Grand Banquet Hall (Enquiry)",
          activities: [
            {
              service_slug: "banquet",
              booking_date: visitDate,
              start_time: "18:00",
              duration_mins: 240,
              participant_count: Math.min(50, Number(peopleCount)),
            },
          ],
          estimated_total_paise: 0,
          reason:
            Number(peopleCount) > 50
              ? "Banquet hall holds up to 50 guests — submit an enquiry to review seating."
              : `Available for ${peopleCount} guests on ${visitDate} via coordinator approval.`,
          is_enquiry: true,
        });
      }
    }

    res.json({
      matches: matches.slice(0, 3),
      constraintMessage:
        matches.length === 0
          ? "No itinerary qualified under your budget and time limit. Try raising your budget, selecting fewer activities, or extending your stay."
          : null,
    });
  } catch (err) {
    console.error("POST /api/book-now/recommendations failed:", err);
    res.status(500).json({ error: "Failed to compute recommendations." });
  }
});

bookNowRouter.post("/book-now/suggest-timings", async (req: Request, res: Response) => {
  try {
    const { activities = [], startFrom = "09:00" } = req.body ?? {};
    const { rows: ruleRows } = await query(`SELECT walking_buffer_mins FROM book_now_rules WHERE id = 'default' LIMIT 1`);
    const bufferMins = Number(ruleRows[0]?.walking_buffer_mins ?? 15);

    let cursorMins = parseTimeToMinutes(startFrom);
    const suggested = [];
    for (const act of activities as QuoteActivityInput[]) {
      const dur = Number(act.duration_mins || (act.service_slug === "turf" ? 75 : 60));
      const startTime = minutesToHHMM(cursorMins);
      const endTime = minutesToHHMM(cursorMins + dur);
      suggested.push({
        ...act,
        start_time: startTime,
        end_time: endTime,
        duration_mins: dur,
      });
      cursorMins += dur + bufferMins;
    }

    res.json({ buffer_mins: bufferMins, activities: suggested });
  } catch (err) {
    console.error("POST /api/book-now/suggest-timings failed:", err);
    res.status(500).json({ error: "Failed to suggest timings." });
  }
});

bookNowRouter.post("/book-now/quote", async (req: Request, res: Response) => {
  try {
    const { activities = [], package_id = null, coupon_code = null } = req.body ?? {};
    if (!Array.isArray(activities) || activities.length === 0) {
      res.status(400).json({ error: "Select at least one activity to calculate a quote." });
      return;
    }
    const quote = await computeGroupQuote(activities, package_id, coupon_code);
    res.json(quote);
  } catch (err) {
    if (err instanceof BookingConflictError) {
      res.status(err.statusCode || 409).json({ error: err.message });
      return;
    }
    console.error("POST /api/book-now/quote failed:", err);
    res.status(500).json({ error: "Failed to compute quote." });
  }
});

// =========================================================================
// 2. ATOMIC HOLD, CHECKOUT, VERIFICATION & CANCELLATION
// =========================================================================

bookNowRouter.post("/book-now/hold", async (req: Request, res: Response) => {
  let client: PoolClient | null = null;
  try {
    const body = req.body ?? {};
    const authUserId = getAuthenticatedUserId(req);
    const userId = body.user_id || authUserId || null;

    let customerPhone = String(body.customer_phone || "").trim();
    let customerName = String(body.customer_name || "").trim() || "Porunai Guest";
    let customerEmail = body.customer_email ? String(body.customer_email).trim() : null;

    if (userId && !customerPhone) {
      const { rows: uRows } = await query(
        `SELECT full_name, phone, whatsapp_phone, email FROM users WHERE id = $1::uuid LIMIT 1`,
        [userId]
      );
      if (uRows[0]) {
        customerPhone = uRows[0].whatsapp_phone || uRows[0].phone || "";
        customerName = uRows[0].full_name || customerName;
        customerEmail = uRows[0].email || customerEmail;
      }
    }

    if (!customerPhone) {
      res.status(400).json({ error: "Customer phone is required to hold slots." });
      return;
    }

    if (body.terms_accepted !== true) {
      res.status(400).json({ error: "Please accept the Terms & Conditions to proceed." });
      return;
    }

    const activities: QuoteActivityInput[] = Array.isArray(body.activities) ? body.activities : [];
    if (activities.length === 0) {
      res.status(400).json({ error: "At least one activity is required." });
      return;
    }

    for (const act of activities) {
      if (await isFacilityVisitOnly(act.service_slug)) {
        res.status(400).json(VISIT_ONLY_ERROR_BODY);
        return;
      }
    }

    const quote = await computeGroupQuote(activities, body.package_id || null, body.coupon_code || null);
    if (quote.hasConflict) {
      const firstConflict = quote.lines.find((l) => !l.available);
      res.status(409).json({
        error: firstConflict?.conflictReason || "One or more selected activities are unavailable.",
        conflictActivityIndex: firstConflict?.index,
      });
      return;
    }

    const normalized = normalizePhone(customerPhone);
    const groupRef = `GRP-${getIstParts().dateStr.replace(/-/g, "").slice(2)}-${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`;

    const mode = body.package_id
      ? "COMBO"
      : activities.length > 1
      ? "CUSTOM_DAY"
      : "SINGLE";

    const groupStatus = !quote.hasPayable && quote.hasEnquiry ? "ENQUIRY_PENDING" : "HOLD";
    const holdMins = 10;

    client = await pool.connect();
    await client.query("BEGIN");

    const { rows: groupRows } = await client.query(
      `INSERT INTO booking_groups
         (group_reference, user_id, customer_name, customer_phone, customer_email, mode, source,
          package_id, subtotal_paise, discount_paise, tax_paise, fee_paise, total_paise,
          booking_status, payment_status, expires_at, notes)
       VALUES ($1, $2::uuid, $3, $4, $5, $6, 'WEBSITE', $7::uuid, $8, $9, 0, 0, $10, $11, 'NONE',
               ${groupStatus === "HOLD" ? `NOW() + INTERVAL '${holdMins} minutes'` : "NULL"}, $12)
       RETURNING *`,
      [
        groupRef,
        userId,
        customerName,
        normalized,
        customerEmail,
        mode,
        body.package_id || null,
        quote.subtotal_paise,
        quote.discount_paise,
        quote.total_paise,
        groupStatus,
        String(body.notes || ""),
      ]
    );
    const group = groupRows[0];

    // Sort deterministically by service_slug to prevent multi-lock deadlocks
    const orderedLines = [...quote.lines].sort((a, b) =>
      a.service_slug.localeCompare(b.service_slug)
    );

    const createdActivities = [];
    for (let i = 0; i < orderedLines.length; i++) {
      const line = orderedLines[i];
      let serviceBookingId: string | null = null;
      let banquetEnquiryId: number | null = null;

      if (line.service_slug === "banquet") {
        const { rows: enqRows } = await client.query(
          `INSERT INTO banquet_enquiries (customer_name, customer_phone, occasion, guest_count, event_date, notes, session_label, status)
           VALUES ($1, $2, $3, $4, $5::text, $6, $7, 'New')
           RETURNING id`,
          [
            customerName,
            normalized,
            activities[line.index]?.occasion || "Celebration",
            line.participant_count,
            line.booking_date,
            `${groupRef}: ${activities[line.index]?.notes || ""}`,
            line.start_time + " - " + line.end_time,
          ]
        );
        banquetEnquiryId = enqRows[0].id;
      } else {
        const child = await createUnifiedBookingTransaction(client, {
          source: "WEBSITE",
          user_id: userId,
          customer_name: customerName,
          customer_phone: normalized,
          customer_email: customerEmail,
          service_slug: line.service_slug,
          sport_slug: line.sport_slug,
          slots: [
            {
              resource_id: line.resource_id || "",
              booking_date: line.booking_date,
              start_time: line.start_time,
              end_time: line.end_time,
              duration_mins: line.duration_mins,
              guest_count: line.participant_count,
            },
          ],
          payment_method: "RAZORPAY",
          booking_notes: `Group ${groupRef}`,
        });
        serviceBookingId = child.booking.id;
      }

      const { rows: actRows } = await client.query(
        `INSERT INTO booking_group_activities
           (group_id, service_slug, resource_id, service_booking_id, banquet_enquiry_id,
            activity_title, sport_slug, booking_date, start_time, end_time, duration_mins,
            participant_count, subtotal_paise, discount_paise, tax_paise, total_paise,
            fulfilment_status, sort_order)
         VALUES ($1, $2, $3::uuid, $4::uuid, $5, $6, $7, $8::date, $9, $10, $11, $12, $13, $14, 0, $15, $16, $17)
         RETURNING *`,
        [
          group.id,
          line.service_slug,
          line.resource_id,
          serviceBookingId,
          banquetEnquiryId,
          line.activity_title,
          line.sport_slug,
          line.booking_date,
          line.start_time,
          line.end_time,
          line.duration_mins,
          line.participant_count,
          line.subtotal_paise,
          line.discount_paise,
          line.total_paise,
          line.is_enquiry ? "ENQUIRY_PENDING" : "HELD",
          line.index + 1,
        ]
      );
      createdActivities.push(actRows[0]);
    }

    await client.query(
      `INSERT INTO booking_group_audit_logs (group_id, actor, action, details_json)
       VALUES ($1, $2, 'HOLD_CREATED', $3::jsonb)`,
      [group.id, customerName, JSON.stringify({ activityCount: createdActivities.length, total_paise: quote.total_paise })]
    );

    await client.query("COMMIT");
    res.status(201).json({
      group,
      activities: createdActivities.sort((a, b) => a.sort_order - b.sort_order),
      quote,
    });
  } catch (err) {
    if (client) {
      await client.query("ROLLBACK").catch(() => {});
    }
    if (err instanceof BookingConflictError) {
      res.status(err.statusCode || 409).json({ error: err.message });
      return;
    }
    console.error("POST /api/book-now/hold failed:", err);
    res.status(500).json({ error: "Failed to hold booking activities." });
  } finally {
    client?.release();
  }
});

bookNowRouter.post("/book-now/release-hold", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const { group_id } = req.body ?? {};
    if (!group_id) {
      res.status(400).json({ error: "group_id is required." });
      return;
    }
    await client.query("BEGIN");
    const { rows: [held] } = await client.query(
      "SELECT user_id, booking_status, payment_status FROM booking_groups WHERE id = $1::uuid FOR UPDATE",
      [group_id]
    );
    if (!held || (held.user_id && held.user_id !== getAuthenticatedUserId(req))) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Booking hold not found for this account." });
      return;
    }
    if (held.payment_status === "PAID" || !["HOLD", "CANCELLED", "EXPIRED"].includes(held.booking_status)) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "This booking can no longer be released." });
      return;
    }
    await client.query(
      `UPDATE booking_groups SET booking_status = 'CANCELLED', updated_at = NOW()
       WHERE id = $1::uuid AND booking_status = 'HOLD'`,
      [group_id]
    );
    const { rows: acts } = await client.query<{ service_booking_id: string | null }>(
      `SELECT service_booking_id FROM booking_group_activities WHERE group_id = $1::uuid`,
      [group_id]
    );
    for (const a of acts) {
      if (a.service_booking_id) {
        await client.query(
          `UPDATE service_bookings SET booking_status = 'CANCELLED' WHERE id = $1::uuid AND booking_status = 'PENDING_PAYMENT'`,
          [a.service_booking_id]
        );
        await client.query(
          `UPDATE booking_slots SET slot_status = 'RELEASED' WHERE booking_id = $1::uuid AND slot_status = 'PENDING'`,
          [a.service_booking_id]
        );
      }
    }
    await client.query(
      `UPDATE booking_group_activities SET fulfilment_status = 'CANCELLED', updated_at = NOW()
       WHERE group_id = $1::uuid AND fulfilment_status = 'HELD'`,
      [group_id]
    );
    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/book-now/release-hold failed:", err);
    res.status(500).json({ error: "Failed to release hold." });
  } finally {
    client.release();
  }
});

bookNowRouter.post("/book-now/checkout/order", async (req: Request, res: Response) => {
  try {
    const { group_id } = req.body ?? {};
    if (!group_id) {
      res.status(400).json({ error: "group_id is required." });
      return;
    }
    await expireStaleBookingGroups();
    const { rows } = await query(`SELECT * FROM booking_groups WHERE id = $1::uuid LIMIT 1`, [group_id]);
    const group = rows[0];
    if (!group) {
      res.status(404).json({ error: "Booking group not found." });
      return;
    }
    if (group.booking_status === "EXPIRED") {
      res.status(409).json({ error: "Your hold expired. Please recheck availability and retry." });
      return;
    }
    if (group.booking_status === "ENQUIRY_PENDING") {
      res.json({ enquiryOnly: true, group });
      return;
    }

    if (group.booking_status !== "HOLD" || group.payment_status === "PAID") {
      res.status(409).json({ error: "This hold is no longer active." });
      return;
    }
    if (group.razorpay_order_id) {
      res.json({
        razorpayOrderId: group.razorpay_order_id,
        amountPaise: group.total_paise,
        currency: "INR",
        keyId: process.env.RAZORPAY_KEY_ID || "rzp_test_sandbox",
        sandboxMode: !process.env.RAZORPAY_KEY_ID,
        group,
      });
      return;
    }

    const rzpKey = process.env.RAZORPAY_KEY_ID;
    const rzpSecret = process.env.RAZORPAY_KEY_SECRET;
    let orderId = `order_test_${crypto.randomBytes(6).toString("hex")}`;
    let sandboxMode = true;

    if (rzpKey && rzpSecret) {
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Basic ${Buffer.from(`${rzpKey}:${rzpSecret}`).toString("base64")}`,
        },
        body: JSON.stringify({
          amount: Math.max(100, Number(group.total_paise)),
          currency: "INR",
          receipt: group.group_reference,
        }),
      });
      if (rzpRes.ok) {
        const orderJson = (await rzpRes.json()) as { id: string };
        orderId = orderJson.id;
        sandboxMode = false;
      }
    }

    const saved = await query(
      `UPDATE booking_groups SET razorpay_order_id = $1, payment_status = 'PENDING', updated_at = NOW()
       WHERE id = $2::uuid AND booking_status = 'HOLD' AND (expires_at IS NULL OR expires_at > NOW())
       RETURNING id`,
      [orderId, group.id]
    );
    if (!saved.rows.length) {
      res.status(409).json({ error: "This hold is no longer active." });
      return;
    }

    res.json({
      razorpayOrderId: orderId,
      amountPaise: group.total_paise,
      currency: "INR",
      keyId: rzpKey || "rzp_test_sandbox",
      sandboxMode,
      group: { ...group, razorpay_order_id: orderId },
    });
  } catch (err) {
    console.error("POST /api/book-now/checkout/order failed:", err);
    res.status(500).json({ error: "Failed to create payment order." });
  }
});

bookNowRouter.post("/book-now/checkout/verify", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const {
      group_id,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      sandbox_confirm = false,
    } = req.body ?? {};

    if (!group_id) {
      res.status(400).json({ error: "group_id is required." });
      return;
    }

    const rzpSecret = process.env.RAZORPAY_KEY_SECRET;
    if (!sandbox_confirm && rzpSecret && razorpay_order_id && razorpay_payment_id && razorpay_signature) {
      const expected = crypto
        .createHmac("sha256", rzpSecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest("hex");
      if (expected !== razorpay_signature) {
        res.status(400).json({ error: "Invalid payment signature." });
        return;
      }
    }

    await client.query("BEGIN");
    const { rows: gRows } = await client.query(`SELECT * FROM booking_groups WHERE id = $1::uuid FOR UPDATE`, [group_id]);
    const group = gRows[0];
    if (!group) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Booking group not found." });
      return;
    }

    if (group.booking_status === "CONFIRMED" && group.payment_status === "PAID") {
      const { rows: acts } = await client.query(
        `SELECT * FROM booking_group_activities WHERE group_id = $1::uuid ORDER BY booking_date ASC, start_time ASC`,
        [group.id]
      );
      await client.query("COMMIT");
      res.json({ ok: true, group, activities: acts });
      return;
    }

    if (group.booking_status !== "HOLD" || (group.expires_at && new Date(group.expires_at).getTime() <= Date.now())) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "This hold is no longer active. Check your booking status before retrying." });
      return;
    }

    const payId = razorpay_payment_id || `pay_test_${crypto.randomBytes(6).toString("hex")}`;
    const { rows: acts } = await client.query(
      `SELECT * FROM booking_group_activities WHERE group_id = $1::uuid ORDER BY sort_order ASC`,
      [group.id]
    );

    const updatedActs = [];
    for (const a of acts) {
      if (a.service_booking_id) {
        const confirmed = await confirmBookingAndIssueQr(client, a.service_booking_id, {
          razorpay_payment_id: `${payId}:${a.id}`,
          payment_method: "RAZORPAY",
        });
        const qrToken = confirmed?.qr_pass?.qr_token || null;
        const { rows: uAct } = await client.query(
          `UPDATE booking_group_activities
           SET fulfilment_status = 'CONFIRMED', qr_token = $1, updated_at = NOW()
           WHERE id = $2::uuid
           RETURNING *`,
          [qrToken, a.id]
        );
        updatedActs.push(uAct[0]);
      } else {
        updatedActs.push(a);
      }
    }

    const { rows: updatedGroup } = await client.query(
      `UPDATE booking_groups
       SET booking_status = 'CONFIRMED',
           payment_status = 'PAID',
           razorpay_payment_id = $1,
           expires_at = NULL,
           updated_at = NOW()
       WHERE id = $2::uuid
       RETURNING *`,
      [payId, group.id]
    );

    await client.query(
      `INSERT INTO booking_group_audit_logs (group_id, actor, action, details_json)
       VALUES ($1, $2, 'PAYMENT_VERIFIED', $3::jsonb)`,
      [group.id, group.customer_name, JSON.stringify({ paymentId: payId, total_paise: group.total_paise })]
    );

    await client.query("COMMIT");
    res.json({
      ok: true,
      group: updatedGroup[0],
      activities: updatedActs.sort((a, b) =>
        `${a.booking_date}:${a.start_time}`.localeCompare(`${b.booking_date}:${b.start_time}`)
      ),
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/book-now/checkout/verify failed:", err);
    res.status(500).json({ error: "Failed to verify checkout payment." });
  } finally {
    client.release();
  }
});

bookNowRouter.get("/users/me/booking-groups", async (req: Request, res: Response) => {
  try {
    const userId = getAuthenticatedUserId(req);
    if (!userId) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    await expireStaleBookingGroups();
    const { rows: groups } = await query(
      `SELECT * FROM booking_groups WHERE user_id = $1::uuid ORDER BY created_at DESC LIMIT 50`,
      [userId]
    );
    const groupIds = groups.map((g) => g.id);
    let activities: Array<Record<string, unknown>> = [];
    if (groupIds.length > 0) {
      const actRes = await query(
        `SELECT * FROM booking_group_activities WHERE group_id = ANY($1::uuid[]) ORDER BY booking_date ASC, start_time ASC`,
        [groupIds]
      );
      activities = actRes.rows;
    }

    const byGroup = new Map<string, Array<Record<string, unknown>>>();
    for (const a of activities) {
      const arr = byGroup.get(String(a.group_id)) || [];
      arr.push(a);
      byGroup.set(String(a.group_id), arr);
    }

    res.json({
      groups: groups.map((g) => ({
        ...g,
        activities: byGroup.get(String(g.id)) || [],
      })),
    });
  } catch (err) {
    console.error("GET /api/users/me/booking-groups failed:", err);
    res.status(500).json({ error: "Failed to load booking groups." });
  }
});

// =========================================================================
// 3. SUPER ADMIN BOOKINGS MODULE & BOOK NOW CMS
// =========================================================================

bookNowRouter.use("/admin/book-now", requireStaffPermission("bookings"));
bookNowRouter.use("/admin/cms/book-now", requireStaffPermission("cms"));

bookNowRouter.get("/admin/book-now/overview", async (req: Request, res: Response) => {
  try {
    await expireStaleBookingGroups();
    const today = String(req.query.date || getIstParts().dateStr).slice(0, 10);
    const [arrivalsRes, holdsRes, enqRes, revRes, auditRes] = await Promise.all([
      query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM booking_group_activities WHERE booking_date = $1::date AND fulfilment_status = 'CONFIRMED'`, [today]),
      query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM booking_groups WHERE booking_status = 'HOLD'`),
      query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM banquet_enquiries WHERE UPPER(status) = 'NEW'`),
      query<{ total: number }>(`SELECT COALESCE(SUM(total_paise), 0)::int AS total FROM booking_groups WHERE payment_status = 'PAID' AND DATE(created_at AT TIME ZONE 'Asia/Kolkata') = $1::date`, [today]),
      query(`SELECT * FROM booking_group_audit_logs ORDER BY created_at DESC LIMIT 20`),
    ]);
    res.json({
      date: today,
      upcomingArrivals: arrivalsRes.rows[0]?.cnt ?? 0,
      unpaidHolds: holdsRes.rows[0]?.cnt ?? 0,
      pendingEnquiries: enqRes.rows[0]?.cnt ?? 0,
      confirmedTotalPaise: revRes.rows[0]?.total ?? 0,
      recentAudit: auditRes.rows,
    });
  } catch (err) {
    console.error("GET /api/admin/book-now/overview failed:", err);
    res.status(500).json({ error: "Failed to load Today overview." });
  }
});

bookNowRouter.get("/admin/book-now/bookings", async (req: Request, res: Response) => {
  try {
    await expireStaleBookingGroups();
    const q = String(req.query.q || "").trim().toLowerCase();
    const status = String(req.query.status || "").trim();
    const { rows: groups } = await query(
      `SELECT * FROM booking_groups
       WHERE ($1 = '' OR LOWER(group_reference) LIKE '%' || $1 || '%' OR LOWER(customer_name) LIKE '%' || $1 || '%' OR customer_phone LIKE '%' || $1 || '%')
         AND ($2 = '' OR booking_status = $2)
       ORDER BY created_at DESC LIMIT 100`,
      [q, status]
    );
    const ids = groups.map((g) => g.id);
    const actRes = ids.length
      ? await query(`SELECT * FROM booking_group_activities WHERE group_id = ANY($1::uuid[]) ORDER BY booking_date ASC, start_time ASC`, [ids])
      : { rows: [] };
    const byGroup = new Map<string, Array<Record<string, unknown>>>();
    for (const a of actRes.rows) {
      const arr = byGroup.get(String(a.group_id)) || [];
      arr.push(a);
      byGroup.set(String(a.group_id), arr);
    }
    res.json({
      groups: groups.map((g) => ({ ...g, activities: byGroup.get(String(g.id)) || [] })),
    });
  } catch (err) {
    console.error("GET /api/admin/book-now/bookings failed:", err);
    res.status(500).json({ error: "Failed to load bookings." });
  }
});

bookNowRouter.get("/admin/book-now/combos", async (_req: Request, res: Response) => {
  try {
    const [pkgs, items] = await Promise.all([
      query(`SELECT * FROM combo_packages WHERE is_archived = FALSE ORDER BY sort_order ASC, created_at ASC`),
      query(`SELECT * FROM combo_package_items ORDER BY sort_order ASC`),
    ]);
    const byPkg = new Map<string, Array<Record<string, unknown>>>();
    for (const it of items.rows) {
      const arr = byPkg.get(it.package_id) || [];
      arr.push(it);
      byPkg.set(it.package_id, arr);
    }
    res.json({
      combos: pkgs.rows.map((p) => ({ ...p, items: byPkg.get(p.id) || [] })),
    });
  } catch (err) {
    console.error("GET /api/admin/book-now/combos failed:", err);
    res.status(500).json({ error: "Failed to list combos." });
  }
});

bookNowRouter.post("/admin/book-now/combos", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const { title = "New Combo", subtitle = "", description = "", items = [], is_published = false } = req.body ?? {};
    const slug = `${String(title).toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36)}`;
    await client.query("BEGIN");
    const { rows } = await client.query(
      `INSERT INTO combo_packages (slug, title, subtitle, description, is_published)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [slug, title, subtitle, description, Boolean(is_published)]
    );
    const pkg = rows[0];
    for (let i = 0; i < (items as Array<{ service_slug: string; title?: string; default_duration_mins?: number }>).length; i++) {
      const it = items[i];
      await client.query(
        `INSERT INTO combo_package_items (package_id, service_slug, title, default_duration_mins, sort_order)
         VALUES ($1, $2, $3, $4, $5)`,
        [pkg.id, it.service_slug, it.title || it.service_slug, Number(it.default_duration_mins || 60), i + 1]
      );
    }
    await client.query("COMMIT");
    res.status(201).json({ combo: pkg });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/book-now/combos failed:", err);
    res.status(500).json({ error: "Failed to create combo." });
  } finally {
    client.release();
  }
});

bookNowRouter.put("/admin/book-now/combos/:id", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const {
      title,
      subtitle,
      description,
      discount_type,
      discount_value,
      is_published,
      is_paused,
      allow_customise,
      min_participants,
      max_participants,
    } = req.body ?? {};
    const { rows } = await query(
      `UPDATE combo_packages
       SET title = COALESCE($1, title),
           subtitle = COALESCE($2, subtitle),
           description = COALESCE($3, description),
           discount_type = COALESCE($4, discount_type),
           discount_value = COALESCE($5, discount_value),
           is_published = COALESCE($6, is_published),
           is_paused = COALESCE($7, is_paused),
           allow_customise = COALESCE($8, allow_customise),
           min_participants = COALESCE($9, min_participants),
           max_participants = COALESCE($10, max_participants),
           revision = revision + 1,
           updated_at = NOW()
       WHERE id = $11::uuid
       RETURNING *`,
      [
        title,
        subtitle,
        description,
        discount_type,
        discount_value,
        is_published,
        is_paused,
        allow_customise,
        min_participants,
        max_participants,
        id,
      ]
    );
    await triggerRevalidate(["/book-now"]);
    res.json({ combo: rows[0] });
  } catch (err) {
    console.error("PUT /api/admin/book-now/combos/:id failed:", err);
    res.status(500).json({ error: "Failed to update combo." });
  }
});

bookNowRouter.get("/admin/book-now/rules", async (_req: Request, res: Response) => {
  const { rows } = await query(`SELECT * FROM book_now_rules WHERE id = 'default' LIMIT 1`);
  res.json({ rules: rows[0] || null });
});

bookNowRouter.put("/admin/book-now/rules", async (req: Request, res: Response) => {
  try {
    const { walking_buffer_mins, hold_duration_mins, max_discount_percent, allow_coupon_stacking, questions_json } = req.body ?? {};
    const { rows } = await query(
      `UPDATE book_now_rules
       SET walking_buffer_mins = COALESCE($1, walking_buffer_mins),
           hold_duration_mins = COALESCE($2, hold_duration_mins),
           max_discount_percent = COALESCE($3, max_discount_percent),
           allow_coupon_stacking = COALESCE($4, allow_coupon_stacking),
           questions_json = COALESCE($5::jsonb, questions_json),
           updated_by = $6,
           updated_at = NOW()
       WHERE id = 'default'
       RETURNING *`,
      [walking_buffer_mins, hold_duration_mins, max_discount_percent, allow_coupon_stacking, questions_json ? JSON.stringify(questions_json) : null, getStaffActor(req)]
    );
    res.json({ rules: rows[0] });
  } catch (err) {
    console.error("PUT /api/admin/book-now/rules failed:", err);
    res.status(500).json({ error: "Failed to update Book Now rules." });
  }
});

bookNowRouter.get("/admin/cms/book-now", async (_req: Request, res: Response) => {
  const { rows } = await query(`SELECT section_key, content_json, is_visible, updated_at FROM cms_sections WHERE page_key = 'book_now' ORDER BY section_key ASC`);
  const sections: Record<string, unknown> = {};
  for (const r of rows) {
    sections[r.section_key] = { is_visible: r.is_visible !== false, ...(r.content_json || {}) };
  }
  res.json({ sections });
});

bookNowRouter.put("/admin/cms/book-now/draft/section/:sectionKey", async (req: Request, res: Response) => {
  try {
    const { sectionKey } = req.params;
    const { content_json = {}, is_visible = true } = req.body ?? {};
    await query(
      `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, updated_by_name, updated_at)
       VALUES ('book_now', $1, $2::jsonb, $3, $4, NOW())
       ON CONFLICT (page_key, section_key) DO UPDATE
       SET content_json = EXCLUDED.content_json,
           is_visible = EXCLUDED.is_visible,
           updated_by_name = EXCLUDED.updated_by_name,
           updated_at = NOW()`,
      [sectionKey, JSON.stringify(content_json), Boolean(is_visible), getStaffActor(req)]
    );
    await triggerRevalidate(["/book-now"]);
    res.json({ ok: true });
  } catch (err) {
    console.error("PUT /api/admin/cms/book-now failed:", err);
    res.status(500).json({ error: "Failed to save Book Now CMS." });
  }
});

bookNowRouter.get("/admin/book-now/enquiries", async (_req: Request, res: Response) => {
  const { rows } = await query(`SELECT *, customer_name AS name, customer_phone AS phone, event_date AS preferred_date, notes AS message FROM banquet_enquiries ORDER BY created_at DESC LIMIT 100`);
  res.json({ enquiries: rows });
});

bookNowRouter.post("/admin/book-now/enquiries/:id/decision", async (req: Request, res: Response) => {
  const { id } = req.params;
  const { status = "CONFIRMED" } = req.body ?? {};
  const { rows } = await query(
    `UPDATE banquet_enquiries SET status = $1 WHERE id = $2::int RETURNING *`,
    [String(status).toUpperCase(), id]
  );
  res.json({ enquiry: rows[0] });
});

bookNowRouter.get("/admin/book-now/audit-logs", async (_req: Request, res: Response) => {
  const { rows } = await query(`SELECT * FROM booking_group_audit_logs ORDER BY created_at DESC LIMIT 100`);
  res.json({ logs: rows });
});
