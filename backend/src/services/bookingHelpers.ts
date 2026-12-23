import crypto from "node:crypto";
import { PoolClient } from "pg";
import { query } from "../db";
import {
  calculateFixedSlotPricePaise,
  calculateFlexiblePriceBreakdown,
  formatOffset12h,
  formatOffsetHHMM,
  getCanonicalTurfResource,
  getTurfConfig,
  getTurfSports,
  hhmmToOperatingOffset,
  isDateInBookingWindow,
  loadBlockedIntervalsForOperatingDate,
  offsetToIstTimestamp,
  resolveEffectiveDayRules,
  CalendarOverrideRow,
  MaintenanceBlockRow,
} from "./turfEngine";

export const QR_SECRET = process.env.QR_HMAC_SECRET || "porunai-dev-qr-secret";

export interface SlotRequestItem {
  resource_id: string;
  booking_date: string; // YYYY-MM-DD (Operating Date)
  start_time: string;   // HH:MM (24h)
  end_time?: string;    // HH:MM (24h)
  start_offset?: number;
  end_offset?: number;
  duration_mins?: number;
  guest_count?: number;
}

export function toDateIso(val: unknown): string {
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = String(val || "").trim();
  const isoMatch = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return s.slice(0, 10);
}

export function normalizePhone(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return `+91${digits.slice(2)}`;
  if (digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`;
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  if (digits.length >= 8) return `+${digits}`;
  return String(raw || "").trim();
}

export function getIstParts(now = new Date()) {
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  const dateStr = ist.toISOString().slice(0, 10);
  const hour = ist.getUTCHours();
  const minute = ist.getUTCMinutes();
  return { dateStr, hour, minute, totalMinutes: hour * 60 + minute };
}

export function parseTimeToMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  // Fallback for 12h format like "07:00 PM"
  const m12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(hhmm || "").trim());
  if (m12) {
    let h = Number(m12[1]);
    const min = Number(m12[2]);
    const ampm = m12[3].toUpperCase();
    if (ampm === "PM" && h !== 12) h += 12;
    if (ampm === "AM" && h === 12) h = 0;
    return h * 60 + min;
  }
  return 0;
}

export function minutesToHHMM(totalMins: number): string {
  const h = Math.floor(totalMins / 60) % 24;
  const m = totalMins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatTime12h(hhmm: string): string {
  const mins = parseTimeToMinutes(hhmm);
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

export function isSlotPastIst(dateStr: string, startTime: string): boolean {
  const ist = getIstParts();
  if (dateStr < ist.dateStr) return true;
  if (dateStr > ist.dateStr) return false;
  const slotMins = parseTimeToMinutes(startTime);
  return slotMins <= ist.totalMinutes;
}

export function hoursUntilSlotIst(dateStr: string, startTime: string): number {
  const slotMins = parseTimeToMinutes(startTime);
  const hh = String(Math.floor(slotMins / 60)).padStart(2, "0");
  const mm = String(slotMins % 60).padStart(2, "0");
  const slotIso = `${dateStr}T${hh}:${mm}:00+05:30`;
  const slotTime = new Date(slotIso).getTime();
  if (Number.isNaN(slotTime)) return 0;
  return (slotTime - Date.now()) / (1000 * 60 * 60);
}

export function generateTimeWindows(
  openHour: number,
  closeHour: number,
  durationMins: number
): Array<{ start_time: string; end_time: string; label: string; period: string }> {
  const windows: Array<{ start_time: string; end_time: string; label: string; period: string }> = [];
  const step = Math.max(30, durationMins || 60);
  const startMin = openHour * 60;
  const endMin = closeHour * 60;

  for (let cur = startMin; cur + step <= endMin; cur += step) {
    const s = minutesToHHMM(cur);
    const e = minutesToHHMM(cur + step);
    const h = Math.floor(cur / 60);
    const period = h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening";
    windows.push({
      start_time: s,
      end_time: e,
      label: `${formatTime12h(s)} – ${formatTime12h(e)}`,
      period,
    });
  }
  return windows;
}

export function isWeekendDate(dateStr: string): boolean {
  const d = new Date(`${dateStr}T12:00:00+05:30`);
  const day = d.getUTCDay();
  return day === 0 || day === 6;
}

export function computeSlotPrice(
  resource: { metadata_json?: Record<string, unknown> | null },
  schedule: { peak_start_hour?: number; peak_end_hour?: number; weekend_is_peak?: boolean } | null,
  pricingCfg: { base_rate?: number | string; peak_rate?: number | string } | null,
  dateStr: string,
  startTime: string
): { unitPrice: number; isPeak: boolean } {
  const meta = (resource?.metadata_json || {}) as Record<string, unknown>;
  const baseRate = Number(meta.base_rate ?? pricingCfg?.base_rate ?? 300);
  const peakRate = Number(meta.peak_rate ?? pricingCfg?.peak_rate ?? baseRate);

  const hour = Math.floor(parseTimeToMinutes(startTime) / 60);
  const peakStart = Number(schedule?.peak_start_hour ?? 18);
  const peakEnd = Number(schedule?.peak_end_hour ?? 22);
  const weekendPeak = schedule?.weekend_is_peak !== false;

  const isPeak =
    (weekendPeak && isWeekendDate(dateStr)) || (hour >= peakStart && hour < peakEnd);

  return {
    unitPrice: isPeak ? peakRate : baseRate,
    isPeak,
  };
}

export function computeInvoiceTotals(
  subtotal: number,
  discountAmount: number,
  gstMode: string,
  gstPercent: number
) {
  const discountedSubtotal = Math.max(0, Math.round(subtotal - discountAmount));
  if (gstMode === "NONE") {
    return {
      base_amount: discountedSubtotal,
      discount_amount: Math.round(discountAmount),
      gst_amount: 0,
      total_amount: discountedSubtotal,
    };
  }
  if (gstMode === "EXCLUSIVE") {
    const gst_amount = Math.round((discountedSubtotal * gstPercent) / 100);
    return {
      base_amount: discountedSubtotal,
      discount_amount: Math.round(discountAmount),
      gst_amount,
      total_amount: discountedSubtotal + gst_amount,
    };
  }
  // INCLUSIVE
  const base_amount = Math.round(discountedSubtotal / (1 + gstPercent / 100));
  return {
    base_amount,
    discount_amount: Math.round(discountAmount),
    gst_amount: discountedSubtotal - base_amount,
    total_amount: discountedSubtotal,
  };
}

export async function expireStalePendingBookings(client?: PoolClient) {
  const exec = client ? client.query.bind(client) : query;
  await exec(
    `UPDATE service_bookings
     SET booking_status = 'EXPIRED'
     WHERE booking_status IN ('PENDING', 'PENDING_PAYMENT')
       AND payment_status IN ('UNPAID', 'PENDING')
       AND expires_at IS NOT NULL
       AND expires_at < NOW()`
  );
  await exec(
    `UPDATE booking_slots bs
     SET slot_status = 'EXPIRED', updated_at = NOW()
     WHERE bs.slot_status = 'PENDING'
       AND (
         (bs.expires_at IS NOT NULL AND bs.expires_at < NOW())
         OR EXISTS (
           SELECT 1 FROM service_bookings sb
           WHERE sb.id = bs.booking_id
             AND sb.booking_status IN ('EXPIRED', 'CANCELLED')
         )
       )`
  );
  // Keep legacy service_slots table synced if used
  await exec(
    `UPDATE service_slots
     SET status = 'AVAILABLE', locked_by_user_id = NULL, lock_expires_at = NULL, updated_at = NOW()
     WHERE status = 'LOCKED' AND lock_expires_at < NOW()`
  );
}

export async function resolveOrCreateUserForPhone(
  client: PoolClient,
  rawPhone: string,
  fullName?: string,
  email?: string
): Promise<string | null> {
  const phone = normalizePhone(rawPhone);
  if (!phone) return null;

  const { rows: existing } = await client.query(
    `SELECT id FROM users WHERE whatsapp_phone = $1 OR phone = $1 LIMIT 1`,
    [phone]
  );
  if (existing.length > 0) return existing[0].id as string;

  const safeName = String(fullName || "Porunai Guest").trim() || "Porunai Guest";
  const { rows: inserted } = await client.query(
    `INSERT INTO users (full_name, phone, whatsapp_phone, email, is_profile_complete, is_verified)
     VALUES ($1, $2, $2, $3, FALSE, FALSE)
     ON CONFLICT (whatsapp_phone) DO NOTHING
     RETURNING id`,
    [safeName, phone, email || null]
  );
  if (inserted.length > 0) return inserted[0].id as string;

  const { rows: retry } = await client.query(
    `SELECT id FROM users WHERE whatsapp_phone = $1 OR phone = $1 LIMIT 1`,
    [phone]
  );
  return retry[0]?.id ?? null;
}

export function generateQrToken(bookingId: string, bookingRef: string): string {
  const qrRaw = `${bookingId}:${bookingRef}:${crypto.randomUUID()}`;
  const qrSig = crypto.createHmac("sha256", QR_SECRET).update(qrRaw).digest("hex").slice(0, 12);
  return `POR-QR-${bookingRef}-${qrSig.toUpperCase()}`;
}

async function createTurfBookingTransaction(
  client: PoolClient,
  params: UnifiedBookingParams,
  normalizedPhone: string,
  defaultDispatchMode: string
) {
  const canonicalTurf = await getCanonicalTurfResource(client);
  if (!canonicalTurf) {
    throw new BookingConflictError("Porunai Turf resource is not configured.", 500);
  }

  // Lock the single physical turf row for concurrency safety across ALL sports
  const { rows: lockedRes } = await client.query(
    `SELECT * FROM service_resources WHERE id = $1 FOR UPDATE`,
    [canonicalTurf.id]
  );
  const resource = lockedRes[0] || canonicalTurf;

  const config = await getTurfConfig("PUBLISHED", client);
  const isAdminSource =
    params.is_admin ||
    params.source === "WALK_IN" ||
    params.source === "MANUAL" ||
    params.source === "RECURRING" ||
    params.source === "PLAYSPOTS";

  if (!isAdminSource && !config.online_booking_enabled) {
    throw new BookingConflictError("Online turf booking is temporarily paused by management.", 403);
  }
  if ((params.source === "MANUAL" || params.source === "WALK_IN") && !config.manual_booking_enabled) {
    throw new BookingConflictError("Manual bookings are disabled in Turf settings.", 403);
  }

  const sportSlug = String(params.sport_slug || "football").toLowerCase();
  const allSports = await getTurfSports(isAdminSource, client);
  const matchedSport = allSports.find((s) => s.slug === sportSlug);
  if (!isAdminSource && !matchedSport) {
    throw new BookingConflictError(`Selected sport "${sportSlug}" is currently unavailable for booking.`, 400);
  }

  const { rows: priceRows } = await client.query(
    `SELECT * FROM pricing_configs WHERE service_slug = 'turf' LIMIT 1`
  );
  const pricingCfg = priceRows[0] || {
    gst_mode: "INCLUSIVE",
    gst_percentage: 18,
  };

  const holdMinutes = Number(config.hold_duration_mins ?? 10);
  const dispatchMode = config.whatsapp_confirmation_enabled ? defaultDispatchMode : "MANUAL";

  // Sort requested slots chronologically
  const firstItem = params.slots[0];
  const operatingDate = toDateIso(firstItem.booking_date);

  if (!isAdminSource) {
    const winCheck = isDateInBookingWindow(operatingDate, config);
    if (!winCheck.allowed) {
      throw new BookingConflictError(winCheck.reason || "Selected date is outside the booking window.", 400);
    }
  }

  const [overridesRes, maintRes] = await Promise.all([
    client.query(
      `SELECT * FROM turf_calendar_overrides
       WHERE is_visible = TRUE AND start_date <= $1::date AND end_date >= $1::date`,
      [operatingDate]
    ),
    client.query(
      `SELECT * FROM turf_maintenance_blocks
       WHERE is_active = TRUE AND start_date <= $1::date AND end_date >= $1::date`,
      [operatingDate]
    ),
  ]);

  const rules = resolveEffectiveDayRules(
    operatingDate,
    config,
    overridesRes.rows as CalendarOverrideRow[]
  );

  if (rules.isClosed && !isAdminSource) {
    throw new BookingConflictError(rules.closureReason || "Turf is closed on this date.", 409);
  }

  const minNoticeMs = Date.now() + (isAdminSource ? 0 : config.min_advance_notice_mins * 60_000);
  const blockedIntervals = await loadBlockedIntervalsForOperatingDate(
    operatingDate,
    resource.id,
    rules.openTimeMins,
    rules.closeTimeMins,
    maintRes.rows as MaintenanceBlockRow[],
    client
  );

  // If fixed_multi_select is OFF and customer picks >1 slot in FIXED mode, reject unless admin
  if (!isAdminSource && rules.bookingMode === "FIXED" && !rules.fixedMultiSelect && params.slots.length > 1) {
    throw new BookingConflictError("Multiple slot selection is currently disabled. Please pick one session.", 400);
  }

  let totalBasePaise = 0;
  let totalDurationMins = 0;
  const breakdownItems: unknown[] = [];
  const resolvedTurfSlots: Array<{
    resource_id: string;
    resource_name: string;
    booking_date: string;
    start_time: string;
    end_time: string;
    start_offset: number;
    end_offset: number;
    start_at: string;
    end_at: string;
    duration_mins: number;
    unit_price_paise: number;
  }> = [];

  for (const item of params.slots) {
    const slotDate = toDateIso(item.booking_date || operatingDate);
    if (slotDate !== operatingDate) {
      throw new BookingConflictError("All slots in a booking must belong to the same operating date.", 400);
    }

    const startOffset =
      typeof item.start_offset === "number"
        ? item.start_offset
        : hhmmToOperatingOffset(item.start_time, rules.openTimeMins, rules.closeTimeMins);

    let endOffset: number;
    if (typeof item.end_offset === "number") {
      endOffset = item.end_offset;
    } else if (typeof item.duration_mins === "number" && item.duration_mins > 0) {
      endOffset = startOffset + item.duration_mins;
    } else if (item.end_time) {
      endOffset = hhmmToOperatingOffset(item.end_time, rules.openTimeMins, rules.closeTimeMins);
      if (endOffset <= startOffset) endOffset += 1440;
    } else {
      endOffset =
        startOffset +
        (rules.bookingMode === "FIXED" ? rules.fixedDurationMins : rules.flexMinDurationMins);
    }

    const durationMins = endOffset - startOffset;
    if (startOffset < rules.openTimeMins || endOffset > rules.closeTimeMins || durationMins <= 0) {
      throw new BookingConflictError(
        `Requested time (${formatOffset12h(startOffset)} – ${formatOffset12h(endOffset)}) is outside operating hours (${formatOffset12h(rules.openTimeMins)} – ${formatOffset12h(rules.closeTimeMins)}).`,
        400
      );
    }

    if (!isAdminSource) {
      if (rules.bookingMode === "FIXED") {
        if (durationMins !== rules.fixedDurationMins) {
          throw new BookingConflictError(
            `Fixed slot bookings must be ${rules.fixedDurationMins} minutes.`,
            400
          );
        }
      } else {
        if (durationMins < rules.flexMinDurationMins || durationMins > rules.flexMaxDurationMins) {
          throw new BookingConflictError(
            `Flexible booking duration must be between ${rules.flexMinDurationMins} and ${rules.flexMaxDurationMins} minutes.`,
            400
          );
        }
        if ((durationMins - rules.flexMinDurationMins) % rules.flexExtensionIntervalMins !== 0) {
          throw new BookingConflictError(
            `Extensions must be in multiples of ${rules.flexExtensionIntervalMins} minutes.`,
            400
          );
        }
      }
    }

    const startTs = offsetToIstTimestamp(operatingDate, startOffset);
    const endTs = offsetToIstTimestamp(operatingDate, endOffset);

    if (!params.allow_past && !isAdminSource && startTs.epochMs < minNoticeMs) {
      throw new BookingConflictError(
        `Timing ${startTs.label12h} is in the past or within the ${config.min_advance_notice_mins}-minute advance notice cutoff.`,
        400
      );
    }

    // Check maintenance & existing active bookings using half-open [start, end)
    const maintOverlap = blockedIntervals.find(
      (b) => b.kind === "MAINTENANCE" && b.startOffset < endOffset && b.endOffset > startOffset
    );
    if (maintOverlap) {
      throw new BookingConflictError(
        `Turf is unavailable during ${startTs.label12h} – ${endTs.label12h}: ${maintOverlap.label}`,
        409
      );
    }

    const { rows: overlapRows } = await client.query(
      `SELECT bs.id, bs.slot_status, bs.sport_slug
       FROM booking_slots bs
       WHERE bs.resource_id = $1
         AND bs.slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'BLOCKED_ADMIN')
         AND bs.start_at IS NOT NULL
         AND bs.end_at IS NOT NULL
         AND bs.start_at < $3::timestamptz
         AND bs.end_at > $2::timestamptz
       LIMIT 1`,
      [resource.id, startTs.iso, endTs.iso]
    );

    if (overlapRows.length > 0) {
      throw new BookingConflictError(
        "This timing has just been booked. Please choose another available time.",
        409
      );
    }

    let slotPricePaise = 0;
    if (rules.bookingMode === "FLEXIBLE" || durationMins !== rules.fixedDurationMins) {
      const bd = calculateFlexiblePriceBreakdown(startOffset, durationMins, rules);
      slotPricePaise = bd.totalPaise;
      breakdownItems.push(bd);
    } else {
      const fx = calculateFixedSlotPricePaise(startOffset, endOffset, rules);
      slotPricePaise = fx.pricePaise;
      breakdownItems.push({
        totalPaise: fx.pricePaise,
        totalInr: Math.round(fx.pricePaise / 100),
        basePaise: fx.pricePaise,
        baseInr: Math.round(fx.pricePaise / 100),
        baseDurationMins: durationMins,
        baseRateType: fx.rateType,
        extensionMins: 0,
        dayExtensionCount: 0,
        dayExtensionPaise: 0,
        nightExtensionCount: 0,
        nightExtensionPaise: 0,
        totalExtensionPaise: 0,
        segments: [
          {
            label: `Standard Session (${durationMins} mins)`,
            startOffset,
            endOffset,
            startLabel: startTs.label12h,
            endLabel: endTs.label12h,
            durationMins,
            rateType: fx.rateType,
            amountPaise: fx.pricePaise,
          },
        ],
      });
    }

    totalBasePaise += slotPricePaise;
    totalDurationMins += durationMins;
    resolvedTurfSlots.push({
      resource_id: resource.id,
      resource_name: resource.name,
      booking_date: operatingDate,
      start_time: startTs.hhmm,
      end_time: endTs.hhmm,
      start_offset: startOffset,
      end_offset: endOffset,
      start_at: startTs.iso,
      end_at: endTs.iso,
      duration_mins: durationMins,
      unit_price_paise: slotPricePaise,
    });
  }

  // Coupon + Manual Discount (in paise)
  let discountPaise = Math.max(0, Number(params.manual_discount_paise || 0));
  let appliedCouponCode: string | null = null;
  if (params.coupon_code && params.coupon_code.trim()) {
    const code = params.coupon_code.trim().toUpperCase();
    const { rows: cRows } = await client.query(
      `SELECT * FROM coupons
       WHERE UPPER(code) = $1
         AND is_active = TRUE
         AND (expires_at IS NULL OR expires_at > NOW())
         AND (service_slug IS NULL OR service_slug = 'turf')
       LIMIT 1`,
      [code]
    );
    if (cRows.length === 0) {
      throw new BookingConflictError(`Coupon code "${code}" is invalid or expired.`, 400);
    }
    const coupon = cRows[0];
    const subtotalInr = Math.round(totalBasePaise / 100);
    if (subtotalInr < Number(coupon.min_amount || 0)) {
      throw new BookingConflictError(
        `Coupon "${code}" requires a minimum booking subtotal of ₹${coupon.min_amount}.`,
        400
      );
    }
    let couponDiscPaise = 0;
    if (coupon.discount_type === "PERCENT") {
      couponDiscPaise = Math.round((totalBasePaise * Number(coupon.discount_value)) / 100);
      if (coupon.max_discount != null) {
        couponDiscPaise = Math.min(couponDiscPaise, Math.round(Number(coupon.max_discount) * 100));
      }
    } else {
      couponDiscPaise = Math.round(Number(coupon.discount_value) * 100);
    }
    discountPaise += couponDiscPaise;
    appliedCouponCode = coupon.code;
  }
  discountPaise = Math.min(discountPaise, totalBasePaise);

  const gstMode = pricingCfg.gst_mode || "INCLUSIVE";
  const gstPct = Number(pricingCfg.gst_percentage ?? 18);
  const discountedPaise = Math.max(0, totalBasePaise - discountPaise);
  let taxablePaise = discountedPaise;
  let gstPaise = 0;
  let finalTotalPaise = discountedPaise;

  if (gstMode === "EXCLUSIVE") {
    gstPaise = Math.round((discountedPaise * gstPct) / 100);
    finalTotalPaise = discountedPaise + gstPaise;
  } else if (gstMode === "INCLUSIVE") {
    taxablePaise = Math.round(discountedPaise / (1 + gstPct / 100));
    gstPaise = discountedPaise - taxablePaise;
    finalTotalPaise = discountedPaise;
  }

  const userId =
    params.user_id ||
    (await resolveOrCreateUserForPhone(
      client,
      normalizedPhone,
      params.customer_name,
      params.customer_email || undefined
    ));

  const firstSlot = resolvedTurfSlots[0];
  const lastSlot = resolvedTurfSlots[resolvedTurfSlots.length - 1];
  const isImmediateConfirmed =
    params.source === "WALK_IN" ||
    params.source === "MANUAL" ||
    params.source === "PLAYSPOTS" ||
    params.source === "RECURRING" ||
    params.payment_method === "PAY_AT_VENUE";

  const isPaidNow =
    params.source === "WALK_IN" ||
    params.source === "MANUAL" ||
    params.source === "PLAYSPOTS" ||
    (params.source === "RECURRING" && Number(params.amount_paid_paise || 0) >= finalTotalPaise);

  const bookingStatus = isImmediateConfirmed ? "CONFIRMED" : "PENDING";
  const paymentStatus = isPaidNow
    ? "PAID"
    : params.payment_method === "PAY_AT_VENUE" || (params.amount_paid_paise && params.amount_paid_paise > 0)
    ? Number(params.amount_paid_paise || 0) > 0
      ? "PARTIAL"
      : "UNPAID"
    : "UNPAID";
  const slotStatus = isImmediateConfirmed ? "CONFIRMED" : "PENDING";

  const amountPaidPaise =
    typeof params.amount_paid_paise === "number"
      ? Math.min(finalTotalPaise, Math.max(0, params.amount_paid_paise))
      : isPaidNow
      ? finalTotalPaise
      : 0;
  const balancePaise = Math.max(0, finalTotalPaise - amountPaidPaise);

  const bookingRef = `POR-TUR-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  const { rows: bookingRows } = await client.query(
    `INSERT INTO service_bookings (
       booking_reference, user_id, service_slug, resource_id,
       source, external_booking_id, customer_name, customer_phone, customer_email,
       sport_slug, team_name, booking_notes, internal_notes, booking_mode,
       booking_date, start_time, end_time, start_minute_offset, end_minute_offset,
       start_at, end_at, duration_mins, guest_count,
       base_amount, discount_amount, coupon_code, gst_amount, total_amount,
       total_amount_paise, amount_paid_paise, balance_amount_paise, pricing_breakdown_json,
       recurring_id, booking_status, payment_status, payment_method,
       expires_at, whatsapp_dispatch_mode, whatsapp_sent_at
     )
     VALUES (
       $1, $2, 'turf', $3,
       $4, $5, $6, $7, $8,
       $9, $10, $11, $12, $13,
       $14::date, $15, $16, $17, $18,
       $19::timestamptz, $20::timestamptz, $21, 1,
       $22, $23, $24, $25, $26,
       $27, $28, $29, $30::jsonb,
       $31, $32, $33, $34,
       ${isImmediateConfirmed ? "NULL" : `NOW() + ($35 || ' minutes')::interval`},
       ${isImmediateConfirmed ? "$35" : "$36"},
       ${isImmediateConfirmed && dispatchMode === "AUTO" ? "NOW()" : "NULL"}
     )
     RETURNING *`,
    [
      bookingRef,
      userId,
      resource.id,
      params.source,
      params.external_booking_id || null,
      params.customer_name.trim() || "Porunai Guest",
      normalizedPhone,
      params.customer_email || null,
      sportSlug,
      params.team_name || null,
      params.booking_notes || null,
      params.internal_notes || null,
      rules.bookingMode,
      operatingDate,
      firstSlot.start_time,
      lastSlot.end_time,
      firstSlot.start_offset,
      lastSlot.end_offset,
      firstSlot.start_at,
      lastSlot.end_at,
      totalDurationMins,
      Number((taxablePaise / 100).toFixed(2)),
      Number((discountPaise / 100).toFixed(2)),
      appliedCouponCode,
      Number((gstPaise / 100).toFixed(2)),
      Number((finalTotalPaise / 100).toFixed(2)),
      finalTotalPaise,
      amountPaidPaise,
      balancePaise,
      JSON.stringify({
        mode: rules.bookingMode,
        operatingDate,
        actualStartDate: firstSlot.start_at.slice(0, 10),
        actualEndDate: lastSlot.end_at.slice(0, 10),
        crossesMidnight: lastSlot.end_offset >= 1440,
        subtotalPaise: totalBasePaise,
        discountPaise,
        gstMode,
        gstPct,
        gstPaise,
        totalPaise: finalTotalPaise,
        items: breakdownItems,
      }),
      params.recurring_id || null,
      bookingStatus,
      paymentStatus,
      params.payment_method,
      ...(isImmediateConfirmed ? [dispatchMode] : [String(holdMinutes), dispatchMode]),
    ]
  );

  const booking = bookingRows[0];
  const insertedSlots = [];

  for (const rs of resolvedTurfSlots) {
    try {
      const { rows: sRows } = await client.query(
        `INSERT INTO booking_slots (
           booking_id, service_slug, resource_id, sport_slug, booking_date,
           start_time, end_time, start_minute_offset, end_minute_offset,
           start_at, end_at, slot_status, is_exclusive, guest_count, unit_price,
           created_by, expires_at
         )
         VALUES (
           $1, 'turf', $2, $3, $4::date,
           $5, $6, $7, $8,
           $9::timestamptz, $10::timestamptz, $11, TRUE, 1, $12,
           $13, ${isImmediateConfirmed ? "NULL" : `NOW() + ($14 || ' minutes')::interval`}
         )
         RETURNING *`,
        [
          booking.id,
          rs.resource_id,
          sportSlug,
          rs.booking_date,
          rs.start_time,
          rs.end_time,
          rs.start_offset,
          rs.end_offset,
          rs.start_at,
          rs.end_at,
          slotStatus,
          Number((rs.unit_price_paise / 100).toFixed(2)),
          params.created_by || params.source,
          ...(isImmediateConfirmed ? [] : [String(holdMinutes)]),
        ]
      );
      insertedSlots.push({ ...sRows[0], resource_name: rs.resource_name });
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr?.code === "23505" || pgErr?.code === "23P01") {
        throw new BookingConflictError(
          "This timing has just been booked. Please choose another available time.",
          409
        );
      }
      throw err;
    }
  }

  let qrPass = null;
  if (isImmediateConfirmed && config.qr_confirmation_enabled) {
    const qrToken = generateQrToken(booking.id, booking.booking_reference);
    const { rows: qrRows } = await client.query(
      `INSERT INTO booking_qr_passes (booking_id, qr_token, qr_payload_json, qr_status)
       VALUES ($1, $2, $3::jsonb, 'ACTIVE')
       RETURNING *`,
      [
        booking.id,
        qrToken,
        JSON.stringify({
          booking_reference: booking.booking_reference,
          service_slug: "turf",
          sport_slug: sportSlug,
          booking_date: operatingDate,
          start_time: firstSlot.start_time,
          end_time: lastSlot.end_time,
          source: booking.source,
        }),
      ]
    );
    qrPass = qrRows[0];
  }
  if (isImmediateConfirmed && amountPaidPaise > 0) {
    await recordFinanceLedgerForBooking(client, booking, gstPct);
  }

  return {
    booking,
    qr_pass: qrPass,
    slots: insertedSlots,
    lock_minutes: holdMinutes,
    idempotent: false,
  };
}

export async function recordFinanceLedgerForBooking(
  client: PoolClient,
  booking: {
    booking_reference: string;
    service_slug: string;
    customer_name: string;
    base_amount: number | string;
    gst_amount: number | string;
    total_amount: number | string;
    payment_method?: string;
  },
  gstRate: number
) {
  const total = Number(booking.total_amount || 0);
  if (total <= 0) return;
  const gst = Number(booking.gst_amount || 0);
  const net = Number(booking.base_amount || total - gst);
  const halfGst = Number((gst / 2).toFixed(2));
  const hsnMap: Record<string, string> = {
    turf: "999652",
    pool: "999652",
    coworking: "997212",
    banquet: "997212",
    cafe: "996331",
  };
  await client.query(
    `INSERT INTO finance_ledger (
       invoice_no, facility, customer_name, hsn_sac,
       gross_amount, gst_rate, net_taxable, cgst_amount, sgst_amount, payment_mode, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Settled')
     ON CONFLICT (invoice_no) DO NOTHING`,
    [
      `INV-${booking.booking_reference}`,
      booking.service_slug.toUpperCase(),
      booking.customer_name || "Porunai Guest",
      hsnMap[booking.service_slug] || "999652",
      total,
      gstRate,
      net,
      halfGst,
      halfGst,
      booking.payment_method || "RAZORPAY",
    ]
  );
}

export async function confirmBookingAndIssueQr(
  client: PoolClient,
  bookingId: string,
  paymentInfo: {
    razorpay_payment_id?: string;
    razorpay_signature?: string;
    payment_method?: string;
  }
) {
  const { rows: bRows } = await client.query(
    `SELECT * FROM service_bookings WHERE id = $1 FOR UPDATE`,
    [bookingId]
  );
  if (bRows.length === 0) return null;

  const booking = bRows[0];
  if (booking.booking_status === "CONFIRMED" || booking.booking_status === "CHECKED_IN") {
    const { rows: existingQr } = await client.query(
      `SELECT * FROM booking_qr_passes WHERE booking_id = $1 LIMIT 1`,
      [booking.id]
    );
    return { booking, qr_pass: existingQr[0] || null, alreadyConfirmed: true };
  }
  if (booking.booking_status === "CANCELLED") {
    throw new BookingConflictError("This booking was cancelled and cannot be confirmed.", 409);
  }
  if (booking.booking_status === "EXPIRED" && booking.service_slug === "turf" && booking.start_at && booking.end_at) {
    const { rows: conflictRows } = await client.query(
      `SELECT id FROM booking_slots
       WHERE resource_id = $1
         AND booking_id != $2
         AND slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'BLOCKED_ADMIN')
         AND start_at < $4::timestamptz
         AND end_at > $3::timestamptz
       LIMIT 1`,
      [booking.resource_id, booking.id, booking.start_at, booking.end_at]
    );
    if (conflictRows.length > 0) {
      throw new BookingConflictError(
        "Your payment hold expired and this timing has just been booked by another player.",
        409
      );
    }
  }

  const qrToken = generateQrToken(booking.id, booking.booking_reference);

  const { rows: updatedBookings } = await client.query(
    `UPDATE service_bookings
     SET booking_status = 'CONFIRMED',
         payment_status = 'PAID',
         amount_paid_paise = COALESCE(total_amount_paise, ROUND(total_amount * 100)::int),
         balance_amount_paise = 0,
         payment_method = COALESCE($1, payment_method),
         razorpay_payment_id = COALESCE($2, razorpay_payment_id),
         razorpay_signature = COALESCE($3, razorpay_signature),
         expires_at = NULL,
         whatsapp_sent_at = CASE WHEN whatsapp_dispatch_mode = 'AUTO' THEN NOW() ELSE whatsapp_sent_at END
     WHERE id = $4
     RETURNING *`,
    [
      paymentInfo.payment_method || null,
      paymentInfo.razorpay_payment_id || null,
      paymentInfo.razorpay_signature || null,
      booking.id,
    ]
  );

  await client.query(
    `UPDATE booking_slots
     SET slot_status = 'CONFIRMED', expires_at = NULL, updated_at = NOW()
     WHERE booking_id = $1 AND slot_status IN ('PENDING', 'EXPIRED')`,
    [booking.id]
  );

  const { rows: qrRows } = await client.query(
    `INSERT INTO booking_qr_passes (booking_id, qr_token, qr_payload_json, qr_status)
     VALUES ($1, $2, $3::jsonb, 'ACTIVE')
     ON CONFLICT (booking_id) DO UPDATE SET qr_status = booking_qr_passes.qr_status
     RETURNING *`,
    [
      booking.id,
      qrToken,
      JSON.stringify({
        booking_reference: booking.booking_reference,
        service_slug: booking.service_slug,
        booking_date: booking.booking_date,
        start_time: booking.start_time,
        end_time: booking.end_time,
        guest_count: booking.guest_count,
        source: booking.source,
      }),
    ]
  );

  const { rows: priceRows } = await client.query(
    `SELECT gst_percentage FROM pricing_configs WHERE service_slug = $1 LIMIT 1`,
    [booking.service_slug]
  );
  const gstPct = Number(priceRows[0]?.gst_percentage ?? 18);
  await recordFinanceLedgerForBooking(client, updatedBookings[0], gstPct);

  return {
    booking: updatedBookings[0],
    qr_pass: qrRows[0],
    alreadyConfirmed: false,
  };
}

export interface UnifiedBookingParams {
  source: "WEBSITE" | "WALK_IN" | "PLAYSPOTS" | "MANUAL" | "RECURRING";
  external_booking_id?: string | null;
  user_id?: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  service_slug: string;
  sport_slug?: string | null;
  team_name?: string | null;
  booking_notes?: string | null;
  internal_notes?: string | null;
  slots: SlotRequestItem[];
  coupon_code?: string | null;
  manual_discount_paise?: number;
  amount_paid_paise?: number;
  recurring_id?: string | null;
  payment_method: "RAZORPAY" | "CASH" | "UPI" | "CARD" | "PLAYSPOTS" | "PAY_AT_VENUE";
  allow_past?: boolean;
  is_admin?: boolean;
  created_by?: string;
}

export class BookingConflictError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 409) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function createUnifiedBookingTransaction(
  client: PoolClient,
  params: UnifiedBookingParams
) {
  await expireStalePendingBookings(client);

  const normalizedPhone = normalizePhone(params.customer_phone);
  if (!normalizedPhone || normalizedPhone.replace(/\D/g, "").length < 8) {
    throw new BookingConflictError("A valid customer phone number is required.", 400);
  }

  if (!params.slots || params.slots.length === 0) {
    throw new BookingConflictError("Select at least one slot.", 400);
  }

  // Idempotency check for PlaySpots inbound webhook
  if (params.source === "PLAYSPOTS" && params.external_booking_id) {
    const { rows: dup } = await client.query(
      `SELECT * FROM service_bookings WHERE source = 'PLAYSPOTS' AND external_booking_id = $1 LIMIT 1`,
      [params.external_booking_id]
    );
    if (dup.length > 0) {
      const { rows: existingQr } = await client.query(
        `SELECT * FROM booking_qr_passes WHERE booking_id = $1 LIMIT 1`,
        [dup[0].id]
      );
      return { booking: dup[0], qr_pass: existingQr[0] || null, slots: [], lock_minutes: 10, idempotent: true };
    }
  }

  // Load integration settings
  const { rows: intRows } = await client.query(`SELECT * FROM integration_settings LIMIT 1`);
  const settings = intRows[0] || {};
  const lockMinutes = Number(settings.slot_lock_minutes ?? 10);
  const maxPendingPerPhone = Number(settings.max_pending_per_phone ?? 2);
  const dispatchMode = settings.whatsapp_dispatch_mode || "AUTO";

  // Limit open unpaid PENDING checkouts per phone number (only for WEBSITE unpaid holds)
  if (params.source === "WEBSITE") {
    const { rows: pendingRows } = await client.query(
      `SELECT COUNT(*)::int AS cnt
       FROM service_bookings
       WHERE customer_phone = $1
         AND booking_status IN ('PENDING', 'PENDING_PAYMENT')
         AND payment_status IN ('UNPAID', 'PENDING')
         AND (expires_at IS NULL OR expires_at > NOW())`,
      [normalizedPhone]
    );
    if (Number(pendingRows[0]?.cnt ?? 0) >= maxPendingPerPhone) {
      throw new BookingConflictError(
        `You already have ${maxPendingPerPhone} unpaid pending checkouts open. Please complete or cancel an existing pending checkout before starting a new one.`,
        429
      );
    }
  }

  // Turf uses the single physical turf engine with range-overlap & mode validation
  if (params.service_slug === "turf") {
    return createTurfBookingTransaction(client, params, normalizedPhone, dispatchMode);
  }

  const { rows: schedRows } = await client.query(
    `SELECT * FROM facility_schedules WHERE service_slug = $1 LIMIT 1`,
    [params.service_slug]
  );
  const schedule = schedRows[0] || null;

  const { rows: priceRows } = await client.query(
    `SELECT * FROM pricing_configs WHERE service_slug = $1 LIMIT 1`,
    [params.service_slug]
  );
  const pricingCfg = priceRows[0] || {
    base_rate: 300,
    peak_rate: 350,
    gst_mode: "INCLUSIVE",
    gst_percentage: 18,
  };

  let subtotal = 0;
  let totalGuests = 0;
  const resolvedSlots: Array<{
    resource_id: string;
    resource_name: string;
    booking_date: string;
    start_time: string;
    end_time: string;
    is_exclusive: boolean;
    guest_count: number;
    unit_price: number;
  }> = [];

  for (const item of params.slots) {
    if (!params.allow_past && isSlotPastIst(item.booking_date, item.start_time)) {
      throw new BookingConflictError(
        `Slot ${item.start_time} on ${item.booking_date} is in the past.`,
        400
      );
    }

    // Lock the resource row for concurrency safety (critical for CAPACITY facilities)
    const { rows: resRows } = await client.query(
      `SELECT * FROM service_resources WHERE id = $1 FOR UPDATE`,
      [item.resource_id]
    );
    if (resRows.length === 0) {
      throw new BookingConflictError("Selected facility resource was not found.", 404);
    }
    const resource = resRows[0];
    const capacity = Number(resource.capacity || 1);
    const meta = (resource.metadata_json || {}) as Record<string, unknown>;
    const isExclusive =
      typeof meta.exclusive === "boolean"
        ? meta.exclusive
        : schedule?.mode === "EXCLUSIVE" || capacity === 1;

    const guestCount = isExclusive ? 1 : Math.max(1, Number(item.guest_count || 1));

    // Check Admin Maintenance Block
    const { rows: blockRows } = await client.query(
      `SELECT id, block_reason FROM booking_slots
       WHERE resource_id = $1 AND booking_date = $2::date AND start_time = $3 AND slot_status = 'BLOCKED_ADMIN'
       LIMIT 1`,
      [resource.id, item.booking_date, item.start_time]
    );
    if (blockRows.length > 0) {
      throw new BookingConflictError(
        `Slot ${formatTime12h(item.start_time)} is blocked for maintenance${
          blockRows[0].block_reason ? ` (${blockRows[0].block_reason})` : ""
        }.`,
        409
      );
    }

    // Capacity check (active slots: PENDING, CONFIRMED, CHECKED_IN)
    const { rows: activeRows } = await client.query(
      `SELECT COALESCE(SUM(guest_count), 0)::int AS booked_qty
       FROM booking_slots
       WHERE resource_id = $1
         AND booking_date = $2::date
         AND start_time = $3
         AND slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN')`,
      [resource.id, item.booking_date, item.start_time]
    );
    const bookedQty = Number(activeRows[0]?.booked_qty ?? 0);
    if (bookedQty + guestCount > capacity) {
      throw new BookingConflictError(
        `Slot ${formatTime12h(item.start_time)} on ${item.booking_date} was just taken or has insufficient spots left.`,
        409
      );
    }

    const durationMins = Number(schedule?.slot_duration_mins ?? 60);
    const computedEnd =
      item.end_time || minutesToHHMM(parseTimeToMinutes(item.start_time) + durationMins);

    const { unitPrice } = computeSlotPrice(
      resource,
      schedule,
      pricingCfg,
      item.booking_date,
      item.start_time
    );

    subtotal += unitPrice * guestCount;
    totalGuests += guestCount;
    resolvedSlots.push({
      resource_id: resource.id,
      resource_name: resource.name,
      booking_date: item.booking_date,
      start_time: item.start_time,
      end_time: computedEnd,
      is_exclusive: isExclusive,
      guest_count: guestCount,
      unit_price: unitPrice,
    });
  }

  // Coupon discount calculation on server
  let discountAmount = 0;
  let appliedCouponCode: string | null = null;
  if (params.coupon_code && params.coupon_code.trim()) {
    const code = params.coupon_code.trim().toUpperCase();
    const { rows: cRows } = await client.query(
      `SELECT * FROM coupons
       WHERE UPPER(code) = $1
         AND is_active = TRUE
         AND (expires_at IS NULL OR expires_at > NOW())
         AND (service_slug IS NULL OR service_slug = $2)
       LIMIT 1`,
      [code, params.service_slug]
    );
    if (cRows.length === 0) {
      throw new BookingConflictError(`Coupon code "${code}" is invalid or expired.`, 400);
    }
    const coupon = cRows[0];
    if (subtotal < Number(coupon.min_amount || 0)) {
      throw new BookingConflictError(
        `Coupon "${code}" requires a minimum booking subtotal of ₹${coupon.min_amount}.`,
        400
      );
    }
    if (coupon.discount_type === "PERCENT") {
      discountAmount = Math.round((subtotal * Number(coupon.discount_value)) / 100);
      if (coupon.max_discount != null) {
        discountAmount = Math.min(discountAmount, Number(coupon.max_discount));
      }
    } else {
      discountAmount = Math.round(Number(coupon.discount_value));
    }
    discountAmount = Math.min(discountAmount, subtotal);
    appliedCouponCode = coupon.code;
  }

  const totals = computeInvoiceTotals(
    subtotal,
    discountAmount,
    pricingCfg.gst_mode || "INCLUSIVE",
    Number(pricingCfg.gst_percentage ?? 18)
  );

  const userId =
    params.user_id ||
    (await resolveOrCreateUserForPhone(
      client,
      normalizedPhone,
      params.customer_name,
      params.customer_email || undefined
    ));

  const firstSlot = resolvedSlots[0];
  const lastSlot = resolvedSlots[resolvedSlots.length - 1];
  const isImmediatePaid = params.source === "WALK_IN" || params.source === "PLAYSPOTS";
  const bookingStatus = isImmediatePaid ? "CONFIRMED" : "PENDING";
  const paymentStatus = isImmediatePaid ? "PAID" : "UNPAID";
  const slotStatus = isImmediatePaid ? "CONFIRMED" : "PENDING";

  const bookingRef = `POR-${params.service_slug.toUpperCase().slice(0, 3)}-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

  const { rows: bookingRows } = await client.query(
    `INSERT INTO service_bookings (
       booking_reference, user_id, service_slug, resource_id,
       source, external_booking_id, customer_name, customer_phone,
       booking_date, start_time, end_time, guest_count,
       base_amount, discount_amount, coupon_code, gst_amount, total_amount,
       booking_status, payment_status, payment_method,
       expires_at, whatsapp_dispatch_mode, whatsapp_sent_at
     )
     VALUES (
       $1, $2, $3, $4,
       $5, $6, $7, $8,
       $9::date, $10, $11, $12,
       $13, $14, $15, $16, $17,
       $18, $19, $20,
       ${isImmediatePaid ? "NULL" : `NOW() + ($21 || ' minutes')::interval`},
       ${isImmediatePaid ? "$21" : "$22"},
       ${isImmediatePaid && dispatchMode === "AUTO" ? "NOW()" : "NULL"}
     )
     RETURNING *`,
    isImmediatePaid
      ? [
          bookingRef,
          userId,
          params.service_slug,
          firstSlot.resource_id,
          params.source,
          params.external_booking_id || null,
          params.customer_name.trim() || "Porunai Guest",
          normalizedPhone,
          firstSlot.booking_date,
          firstSlot.start_time,
          lastSlot.end_time,
          totalGuests,
          totals.base_amount,
          totals.discount_amount,
          appliedCouponCode,
          totals.gst_amount,
          totals.total_amount,
          bookingStatus,
          paymentStatus,
          params.payment_method,
          dispatchMode,
        ]
      : [
          bookingRef,
          userId,
          params.service_slug,
          firstSlot.resource_id,
          params.source,
          params.external_booking_id || null,
          params.customer_name.trim() || "Porunai Guest",
          normalizedPhone,
          firstSlot.booking_date,
          firstSlot.start_time,
          lastSlot.end_time,
          totalGuests,
          totals.base_amount,
          totals.discount_amount,
          appliedCouponCode,
          totals.gst_amount,
          totals.total_amount,
          bookingStatus,
          paymentStatus,
          params.payment_method,
          String(lockMinutes),
          dispatchMode,
        ]
  );

  const booking = bookingRows[0];

  // Insert each slot lock into booking_slots (unique index enforces millisecond race protection)
  const insertedSlots = [];
  for (const rs of resolvedSlots) {
    try {
      const { rows: sRows } = await client.query(
        `INSERT INTO booking_slots (
           booking_id, service_slug, resource_id, booking_date, start_time, end_time,
           slot_status, is_exclusive, guest_count, unit_price, created_by, expires_at
         )
         VALUES (
           $1, $2, $3, $4::date, $5, $6,
           $7, $8, $9, $10, $11,
           ${isImmediatePaid ? "NULL" : "NOW() + ($12 || ' minutes')::interval"}
         )
         RETURNING *`,
        isImmediatePaid
          ? [
              booking.id,
              params.service_slug,
              rs.resource_id,
              rs.booking_date,
              rs.start_time,
              rs.end_time,
              slotStatus,
              rs.is_exclusive,
              rs.guest_count,
              rs.unit_price,
              params.created_by || params.source,
            ]
          : [
              booking.id,
              params.service_slug,
              rs.resource_id,
              rs.booking_date,
              rs.start_time,
              rs.end_time,
              slotStatus,
              rs.is_exclusive,
              rs.guest_count,
              rs.unit_price,
              params.created_by || params.source,
              String(lockMinutes),
            ]
      );
      insertedSlots.push({ ...sRows[0], resource_name: rs.resource_name });
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr?.code === "23505") {
        throw new BookingConflictError(
          `Slot ${formatTime12h(rs.start_time)} on ${rs.booking_date} was just booked by another user.`,
          409
        );
      }
      throw err;
    }
  }

  let qrPass = null;
  if (isImmediatePaid) {
    const qrToken = generateQrToken(booking.id, booking.booking_reference);
    const { rows: qrRows } = await client.query(
      `INSERT INTO booking_qr_passes (booking_id, qr_token, qr_payload_json, qr_status)
       VALUES ($1, $2, $3::jsonb, 'ACTIVE')
       RETURNING *`,
      [
        booking.id,
        qrToken,
        JSON.stringify({
          booking_reference: booking.booking_reference,
          service_slug: booking.service_slug,
          booking_date: booking.booking_date,
          start_time: booking.start_time,
          end_time: booking.end_time,
          guest_count: booking.guest_count,
          source: booking.source,
        }),
      ]
    );
    qrPass = qrRows[0];
    await recordFinanceLedgerForBooking(client, booking, Number(pricingCfg.gst_percentage ?? 18));
  }

  return {
    booking,
    qr_pass: qrPass,
    slots: insertedSlots,
    lock_minutes: lockMinutes,
    idempotent: false,
  };
}

export async function pushPlaySpotsSync(params: {
  action: "BLOCK" | "UNBLOCK";
  booking_id?: string | null;
  external_booking_id?: string | null;
  service_slug: string;
  resource_name: string;
  booking_date: string;
  slot_summary: string;
  slots?: Array<{ start_time: string; end_time: string; resource_id?: string }>;
}) {
  try {
    const { rows: intRows } = await query(`SELECT * FROM integration_settings LIMIT 1`);
    const cfg = intRows[0] || {};
    const mode = cfg.playspots_sync_mode || "MANUAL_BACKUP";
    const apiUrl = cfg.playspots_api_url || process.env.PLAYSPOTS_API_URL || "";
    const apiKey = cfg.playspots_api_key || process.env.PLAYSPOTS_API_KEY || "";
    const venueId = cfg.playspots_venue_id || process.env.PLAYSPOTS_VENUE_ID || "";

    const payload = {
      venue_id: venueId || "PORUNAI-TIRUNELVELI",
      action: params.action,
      service_slug: params.service_slug,
      resource_name: params.resource_name,
      booking_date: toDateIso(params.booking_date),
      slot_summary: params.slot_summary,
      slots: params.slots || [],
      booking_id: params.booking_id || null,
      external_booking_id: params.external_booking_id || null,
      timestamp: new Date().toISOString(),
    };

    if (mode === "AUTO_WEBHOOK" && apiUrl) {
      try {
        const res = await fetch(apiUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(apiKey ? { Authorization: `Bearer ${apiKey}`, "x-api-key": apiKey } : {}),
          },
          body: JSON.stringify(payload),
        });
        const respText = await res.text().catch(() => "");
        await query(
          `INSERT INTO playspots_sync_logs (
             direction, action, booking_id, external_booking_id,
             service_slug, resource_name, booking_date, slot_summary,
             sync_status, payload_json, response_text
           )
           VALUES ('OUTBOUND', $1, $2, $3, $4, $5, $6::date, $7, $8, $9::jsonb, $10)`,
          [
            params.action,
            params.booking_id || null,
            params.external_booking_id || null,
            params.service_slug,
            params.resource_name,
            toDateIso(params.booking_date),
            params.slot_summary,
            res.ok ? "SYNCED" : "FAILED",
            JSON.stringify(payload),
            respText.slice(0, 500),
          ]
        );
        return { status: res.ok ? "SYNCED" : "FAILED" };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Network error";
        await query(
          `INSERT INTO playspots_sync_logs (
             direction, action, booking_id, external_booking_id,
             service_slug, resource_name, booking_date, slot_summary,
             sync_status, payload_json, response_text
           )
           VALUES ('OUTBOUND', $1, $2, $3, $4, $5, $6::date, $7, 'FAILED', $8::jsonb, $9)`,
          [
            params.action,
            params.booking_id || null,
            params.external_booking_id || null,
            params.service_slug,
            params.resource_name,
            toDateIso(params.booking_date),
            params.slot_summary,
            JSON.stringify(payload),
            msg,
          ]
        );
        return { status: "FAILED" };
      }
    }

    // Option B (Manual Backup while waiting for PlaySpots API approval): queue admin alert
    await query(
      `INSERT INTO playspots_sync_logs (
         direction, action, booking_id, external_booking_id,
         service_slug, resource_name, booking_date, slot_summary,
         sync_status, payload_json, response_text
       )
       VALUES ('OUTBOUND', $1, $2, $3, $4, $5, $6::date, $7, 'MANUAL_PENDING', $8::jsonb, 'Manual backup: tap to block/unblock in PlaySpots Venue Manager App')`,
      [
        params.action,
        params.booking_id || null,
        params.external_booking_id || null,
        params.service_slug,
        params.resource_name,
        params.booking_date,
        params.slot_summary,
        JSON.stringify(payload),
      ]
    );
    return { status: "MANUAL_PENDING" };
  } catch (err) {
    console.error("pushPlaySpotsSync error:", err);
    return { status: "FAILED" };
  }
}

export async function dispatchWhatsAppConfirmation(params: {
  phone: string;
  customer_name: string;
  booking_reference: string;
  service_slug: string;
  booking_date: string;
  start_time: string;
  qr_token: string;
  total_amount: number | string;
}) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) {
    return { dispatched: false, mode: "LINK_FALLBACK" };
  }
  const to = normalizePhone(params.phone).replace(/\D/g, "");
  if (!to) return { dispatched: false, mode: "INVALID_PHONE" };

  try {
    const bodyText = `Porunai Sports & Recreation Club — Booking Confirmed!\nRef: ${params.booking_reference}\nFacility: ${params.service_slug.toUpperCase()}\nDate: ${params.booking_date} (${formatTime12h(params.start_time)})\nAmount: ₹${params.total_amount}\nOne-Time QR Pass: ${params.qr_token}`;
    const res = await fetch(`https://graph.facebook.com/v19.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body: bodyText },
      }),
    });
    return { dispatched: res.ok, mode: res.ok ? "META_CLOUD_API" : "API_ERROR" };
  } catch {
    return { dispatched: false, mode: "NETWORK_ERROR" };
  }
}
