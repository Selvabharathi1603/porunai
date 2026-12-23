import { PoolClient } from "pg";
import { query } from "../db";

export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export type TurfBookingMode = "FIXED" | "FLEXIBLE";
export type SmartGapMode = "ALLOW_ALL" | "RECOMMEND_BEST" | "PREVENT_SMALL_GAPS";
export type BoundaryRule = "START_TIME" | "PROPORTIONAL";

export interface TurfConfigRow {
  id: string;
  config_scope: "PUBLISHED" | "DRAFT";
  online_booking_enabled: boolean;
  manual_booking_enabled: boolean;
  booking_mode: TurfBookingMode;
  mode_effective_from: string | null;
  previous_mode: TurfBookingMode | null;
  operating_days: number[];
  open_time_mins: number;
  close_time_mins: number;
  closes_next_day: boolean;
  night_start_mins: number;
  night_end_mins: number;
  pricing_boundary_rule: BoundaryRule;
  fixed_duration_mins: number;
  fixed_gap_mins: number;
  fixed_multi_select: boolean;
  fixed_day_price_paise: number;
  fixed_night_price_paise: number;
  flex_min_duration_mins: number;
  flex_max_duration_mins: number;
  flex_start_interval_mins: number;
  flex_extension_interval_mins: number;
  flex_day_base_paise: number;
  flex_night_base_paise: number;
  flex_day_ext_paise: number;
  flex_night_ext_paise: number;
  flex_timeline_enabled: boolean;
  flex_bottom_sheet_enabled: boolean;
  flex_price_breakdown_enabled: boolean;
  smart_gap_mode: SmartGapMode;
  weekend_pricing_enabled: boolean;
  weekend_day_price_paise: number;
  weekend_night_price_paise: number;
  weekend_day_ext_paise: number;
  weekend_night_ext_paise: number;
  weekly_mode_enabled: boolean;
  weekly_modes_json: Record<string, TurfBookingMode>;
  advance_booking_enabled: boolean;
  advance_window_days: number;
  allow_same_day: boolean;
  min_advance_notice_mins: number;
  daily_release_time: string;
  show_fully_booked_dates: boolean;
  show_remaining_availability: boolean;
  show_holiday_info: boolean;
  show_promo_dates: boolean;
  hold_duration_mins: number;
  cancellation_window_hours: number;
  reschedule_window_hours: number;
  online_payment_enabled: boolean;
  pay_at_venue_enabled: boolean;
  advance_payment_enabled: boolean;
  deposit_type: "PERCENT" | "FLAT";
  deposit_value: number;
  coupons_enabled: boolean;
  whatsapp_confirmation_enabled: boolean;
  qr_confirmation_enabled: boolean;
  mascot_visible: boolean;
  mascot_animation_enabled: boolean;
  mascot_image_url: string;
  updated_at?: string;
}

export interface TurfSportRow {
  id: string;
  slug: string;
  name_en: string;
  name_ta: string;
  description_en: string;
  description_ta: string;
  format_label: string;
  surface_spec: string;
  dimensions: string;
  equipment_note: string;
  image_url: string;
  ball_image_url: string;
  accent_hex: string;
  is_active: boolean;
  sort_order: number;
}

export interface CalendarOverrideRow {
  id: string;
  rule_name: string;
  rule_type: "DATE_OVERRIDE" | "SPECIAL_EVENT" | "HOLIDAY" | "OFFER" | "CLOSURE";
  start_date: string;
  end_date: string;
  weekdays_json: number[];
  is_closed: boolean;
  open_time_mins: number | null;
  close_time_mins: number | null;
  booking_mode: TurfBookingMode | null;
  day_price_paise: number | null;
  night_price_paise: number | null;
  day_ext_paise: number | null;
  night_ext_paise: number | null;
  offer_badge: string | null;
  offer_description: string | null;
  public_message: string | null;
  is_visible: boolean;
  priority: number;
}

export interface MaintenanceBlockRow {
  id: string;
  resource_id: string;
  block_scope: string;
  start_date: string;
  end_date: string;
  start_time_mins: number;
  end_time_mins: number;
  weekdays_json: number[];
  reason: string;
  internal_notes: string | null;
  public_message: string | null;
  is_active: boolean;
}

export interface EffectiveDayRules {
  operatingDate: string;
  weekday: number;
  isWeekend: boolean;
  isClosed: boolean;
  closureReason: string | null;
  bookingMode: TurfBookingMode;
  openTimeMins: number;
  closeTimeMins: number;
  nightStartMins: number;
  pricingBoundaryRule: BoundaryRule;
  fixedDurationMins: number;
  fixedGapMins: number;
  fixedMultiSelect: boolean;
  fixedDayPricePaise: number;
  fixedNightPricePaise: number;
  flexMinDurationMins: number;
  flexMaxDurationMins: number;
  flexStartIntervalMins: number;
  flexExtensionIntervalMins: number;
  flexDayBasePaise: number;
  flexNightBasePaise: number;
  flexDayExtPaise: number;
  flexNightExtPaise: number;
  smartGapMode: SmartGapMode;
  offerBadge: string | null;
  offerDescription: string | null;
  holidayName: string | null;
  appliedRuleNames: string[];
}

export interface BlockedInterval {
  id: string;
  startOffset: number;
  endOffset: number;
  startAtIso: string;
  endAtIso: string;
  kind: "BOOKED" | "HELD" | "MAINTENANCE" | "RECURRING";
  sportSlug: string | null;
  bookingRef: string | null;
  customerName: string | null;
  label: string;
  source: string | null;
  bookingId: string | null;
}

export interface PricingBreakdownSegment {
  label: string;
  startOffset: number;
  endOffset: number;
  startLabel: string;
  endLabel: string;
  durationMins: number;
  rateType: "DAY" | "NIGHT";
  amountPaise: number;
}

export interface FlexiblePriceBreakdown {
  totalPaise: number;
  totalInr: number;
  basePaise: number;
  baseInr: number;
  baseDurationMins: number;
  baseRateType: "DAY" | "NIGHT";
  extensionMins: number;
  dayExtensionCount: number;
  dayExtensionPaise: number;
  nightExtensionCount: number;
  nightExtensionPaise: number;
  totalExtensionPaise: number;
  segments: PricingBreakdownSegment[];
}

export function toDateIso(val: unknown): string {
  if (val instanceof Date) {
    const ist = new Date(val.getTime() + IST_OFFSET_MS);
    return ist.toISOString().slice(0, 10);
  }
  const s = String(val || "").trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  if (match) return match[1];
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const ist = new Date(parsed.getTime() + IST_OFFSET_MS);
    return ist.toISOString().slice(0, 10);
  }
  return s.slice(0, 10);
}

export function getIstNow(now = new Date()) {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const calendarDate = ist.toISOString().slice(0, 10);
  const hour = ist.getUTCHours();
  const minute = ist.getUTCMinutes();
  const weekday = ist.getUTCDay();
  return {
    calendarDate,
    hour,
    minute,
    minuteOfDay: hour * 60 + minute,
    weekday,
    nowMs: now.getTime(),
  };
}

export function addDaysToIso(dateIso: string, deltaDays: number): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function getWeekdayForIso(dateIso: string): number {
  const d = new Date(`${dateIso}T12:00:00Z`);
  return d.getUTCDay();
}

export function formatOffsetHHMM(offsetMins: number): string {
  const mod = ((offsetMins % 1440) + 1440) % 1440;
  const h = Math.floor(mod / 60);
  const m = mod % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatOffset12h(offsetMins: number): string {
  const mod = ((offsetMins % 1440) + 1440) % 1440;
  const h24 = Math.floor(mod / 60);
  const m = mod % 60;
  const ampm = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
}

export function formatShortDate(dateIso: string): string {
  const d = new Date(`${dateIso}T12:00:00Z`);
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

export function formatDurationLabel(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} mins`;
  if (m === 0) return h === 1 ? "1 hour" : `${h} hours`;
  return `${h} hr ${m} mins`;
}

export function offsetToIstTimestamp(operatingDate: string, offsetMins: number): {
  actualDate: string;
  hhmm: string;
  label12h: string;
  crossesMidnight: boolean;
  iso: string;
  epochMs: number;
} {
  const dayShift = Math.floor(offsetMins / 1440);
  const actualDate = dayShift === 0 ? operatingDate : addDaysToIso(operatingDate, dayShift);
  const hhmm = formatOffsetHHMM(offsetMins);
  const iso = `${actualDate}T${hhmm}:00+05:30`;
  return {
    actualDate,
    hhmm,
    label12h: formatOffset12h(offsetMins),
    crossesMidnight: dayShift > 0,
    iso,
    epochMs: new Date(iso).getTime(),
  };
}

export function hhmmToOperatingOffset(
  hhmm: string,
  openTimeMins: number,
  closeTimeMins: number
): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || "").trim());
  let raw = 0;
  if (m) {
    raw = Number(m[1]) * 60 + Number(m[2]);
  } else {
    const m12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(hhmm || "").trim());
    if (m12) {
      let h = Number(m12[1]);
      const min = Number(m12[2]);
      const ap = m12[3].toUpperCase();
      if (ap === "PM" && h !== 12) h += 12;
      if (ap === "AM" && h === 12) h = 0;
      raw = h * 60 + min;
    }
  }
  if (closeTimeMins > 1440 && raw < openTimeMins && raw <= closeTimeMins - 1440) {
    return raw + 1440;
  }
  return raw;
}

export async function getCanonicalTurfResource(client?: PoolClient) {
  const exec = client ? client.query.bind(client) : query;
  const { rows } = await exec(
    `SELECT * FROM service_resources
     WHERE service_slug = 'turf' AND is_active = TRUE
     ORDER BY (name = 'Porunai Turf') DESC, id ASC
     LIMIT 1`
  );
  if (rows.length > 0) return rows[0];
  const { rows: anyRows } = await exec(
    `SELECT * FROM service_resources WHERE service_slug = 'turf' ORDER BY id ASC LIMIT 1`
  );
  return anyRows[0] || null;
}

export async function getTurfConfig(
  scope: "PUBLISHED" | "DRAFT" = "PUBLISHED",
  client?: PoolClient
): Promise<TurfConfigRow> {
  const exec = client ? client.query.bind(client) : query;
  const { rows } = await exec(
    `SELECT * FROM turf_config WHERE config_scope = $1 LIMIT 1`,
    [scope]
  );
  if (rows.length > 0) {
    const row = rows[0];
    return {
      ...row,
      mode_effective_from: row.mode_effective_from ? toDateIso(row.mode_effective_from) : null,
      operating_days: Array.isArray(row.operating_days) ? row.operating_days : [0, 1, 2, 3, 4, 5, 6],
      weekly_modes_json: row.weekly_modes_json || {
        "0": "FIXED",
        "1": "FIXED",
        "2": "FIXED",
        "3": "FIXED",
        "4": "FIXED",
        "5": "FIXED",
        "6": "FIXED",
      },
    } as TurfConfigRow;
  }
  // Fallback defaults if table empty
  return {
    id: "default",
    config_scope: scope,
    online_booking_enabled: true,
    manual_booking_enabled: true,
    booking_mode: "FIXED",
    mode_effective_from: null,
    previous_mode: null,
    operating_days: [0, 1, 2, 3, 4, 5, 6],
    open_time_mins: 360,
    close_time_mins: 1560,
    closes_next_day: true,
    night_start_mins: 1080,
    night_end_mins: 1560,
    pricing_boundary_rule: "START_TIME",
    fixed_duration_mins: 75,
    fixed_gap_mins: 0,
    fixed_multi_select: false,
    fixed_day_price_paise: 80000,
    fixed_night_price_paise: 99900,
    flex_min_duration_mins: 75,
    flex_max_duration_mins: 300,
    flex_start_interval_mins: 15,
    flex_extension_interval_mins: 15,
    flex_day_base_paise: 80000,
    flex_night_base_paise: 99900,
    flex_day_ext_paise: 16000,
    flex_night_ext_paise: 20000,
    flex_timeline_enabled: true,
    flex_bottom_sheet_enabled: true,
    flex_price_breakdown_enabled: true,
    smart_gap_mode: "RECOMMEND_BEST",
    weekend_pricing_enabled: false,
    weekend_day_price_paise: 80000,
    weekend_night_price_paise: 99900,
    weekend_day_ext_paise: 16000,
    weekend_night_ext_paise: 20000,
    weekly_mode_enabled: false,
    weekly_modes_json: {
      "0": "FIXED",
      "1": "FIXED",
      "2": "FIXED",
      "3": "FIXED",
      "4": "FIXED",
      "5": "FIXED",
      "6": "FIXED",
    },
    advance_booking_enabled: true,
    advance_window_days: 30,
    allow_same_day: true,
    min_advance_notice_mins: 15,
    daily_release_time: "00:00",
    show_fully_booked_dates: true,
    show_remaining_availability: true,
    show_holiday_info: true,
    show_promo_dates: true,
    hold_duration_mins: 10,
    cancellation_window_hours: 4,
    reschedule_window_hours: 4,
    online_payment_enabled: true,
    pay_at_venue_enabled: false,
    advance_payment_enabled: false,
    deposit_type: "PERCENT",
    deposit_value: 100,
    coupons_enabled: true,
    whatsapp_confirmation_enabled: true,
    qr_confirmation_enabled: true,
    mascot_visible: true,
    mascot_animation_enabled: true,
    mascot_image_url: "/images/turf%20mascot.png",
  };
}

export async function getTurfSports(includeInactive = false, client?: PoolClient): Promise<TurfSportRow[]> {
  const exec = client ? client.query.bind(client) : query;
  const { rows } = await exec(
    `SELECT * FROM turf_sports ${includeInactive ? "" : "WHERE is_active = TRUE"} ORDER BY sort_order ASC, slug ASC`
  );
  return rows as TurfSportRow[];
}

export function getBookingWindowInfo(config: TurfConfigRow, now = new Date()) {
  const ist = getIstNow(now);
  const todayIso = ist.calendarDate;
  const releaseParts = /^(\d{1,2}):(\d{2})/.exec(config.daily_release_time || "00:00");
  const releaseMins = releaseParts ? Number(releaseParts[1]) * 60 + Number(releaseParts[2]) : 0;

  // Before daily_release_time, the newest day hasn't released yet if release_time > 00:00
  const effectiveWindowDays =
    ist.minuteOfDay < releaseMins
      ? Math.max(1, config.advance_window_days - 1)
      : Math.max(1, config.advance_window_days);

  const firstBookableDate = config.allow_same_day ? todayIso : addDaysToIso(todayIso, 1);
  const lastBookableDate = config.advance_booking_enabled
    ? addDaysToIso(todayIso, Math.max(0, effectiveWindowDays - 1))
    : firstBookableDate;

  // Overnight check: if current IST time is between 00:00 and close_time - 1440, yesterday's operating date is still open
  let tonightOperatingDate: string | null = null;
  if (config.close_time_mins > 1440) {
    const overnightEndMins = config.close_time_mins - 1440;
    if (ist.minuteOfDay < overnightEndMins) {
      tonightOperatingDate = addDaysToIso(todayIso, -1);
    }
  }

  return {
    todayIso,
    istMinuteOfDay: ist.minuteOfDay,
    firstBookableDate,
    lastBookableDate,
    windowDays: config.advance_window_days,
    tonightOperatingDate,
  };
}

export function isDateInBookingWindow(
  operatingDate: string,
  config: TurfConfigRow,
  now = new Date()
): { allowed: boolean; reason?: string } {
  const win = getBookingWindowInfo(config, now);
  if (operatingDate === win.tonightOperatingDate && config.allow_same_day) {
    return { allowed: true };
  }
  if (operatingDate < win.todayIso) {
    return { allowed: false, reason: "Past dates cannot be booked." };
  }
  if (!config.allow_same_day && operatingDate === win.todayIso) {
    return { allowed: false, reason: "Same-day booking is disabled by club rules." };
  }
  if (!config.advance_booking_enabled && operatingDate > win.firstBookableDate) {
    return { allowed: false, reason: "Advance booking is currently disabled." };
  }
  if (operatingDate > win.lastBookableDate) {
    return {
      allowed: false,
      reason: `Bookings are open up to ${config.advance_window_days} days in advance (through ${formatShortDate(win.lastBookableDate)}).`,
    };
  }
  return { allowed: true };
}

export function resolveEffectiveDayRules(
  operatingDate: string,
  config: TurfConfigRow,
  overrides: CalendarOverrideRow[]
): EffectiveDayRules {
  const weekday = getWeekdayForIso(operatingDate);
  const isWeekend = weekday === 0 || weekday === 6;

  // Priority order: DATE_OVERRIDE > SPECIAL_EVENT/HOLIDAY/CLOSURE/OFFER > weekly/weekend > standard
  const typeWeight: Record<string, number> = {
    DATE_OVERRIDE: 4,
    CLOSURE: 3,
    HOLIDAY: 3,
    SPECIAL_EVENT: 2,
    OFFER: 1,
  };

  const matchingOverrides = overrides
    .filter((o) => {
      if (!o.is_visible) return false;
      const startIso = toDateIso(o.start_date);
      const endIso = toDateIso(o.end_date);
      if (operatingDate < startIso || operatingDate > endIso) return false;
      const days = Array.isArray(o.weekdays_json) ? o.weekdays_json : [0, 1, 2, 3, 4, 5, 6];
      return days.includes(weekday);
    })
    .sort((a, b) => {
      const tw = (typeWeight[a.rule_type] || 0) - (typeWeight[b.rule_type] || 0);
      if (tw !== 0) return tw;
      return (a.priority || 0) - (b.priority || 0);
    }); // ascending so higher priority wins when applied last

  let isClosed = !config.operating_days.includes(weekday);
  let closureReason: string | null = isClosed ? "Turf is closed on this day of week." : null;
  let openTimeMins = config.open_time_mins;
  let closeTimeMins = config.close_time_mins;

  let bookingMode: TurfBookingMode = config.booking_mode;
  if (config.weekly_mode_enabled && config.weekly_modes_json?.[String(weekday)]) {
    bookingMode = config.weekly_modes_json[String(weekday)];
  }
  if (
    config.mode_effective_from &&
    config.previous_mode &&
    operatingDate < toDateIso(config.mode_effective_from)
  ) {
    bookingMode = config.previous_mode;
  }

  let fixedDayPricePaise = config.fixed_day_price_paise;
  let fixedNightPricePaise = config.fixed_night_price_paise;
  let flexDayBasePaise = config.flex_day_base_paise;
  let flexNightBasePaise = config.flex_night_base_paise;
  let flexDayExtPaise = config.flex_day_ext_paise;
  let flexNightExtPaise = config.flex_night_ext_paise;

  if (config.weekend_pricing_enabled && isWeekend) {
    fixedDayPricePaise = config.weekend_day_price_paise;
    fixedNightPricePaise = config.weekend_night_price_paise;
    flexDayBasePaise = config.weekend_day_price_paise;
    flexNightBasePaise = config.weekend_night_price_paise;
    flexDayExtPaise = config.weekend_day_ext_paise;
    flexNightExtPaise = config.weekend_night_ext_paise;
  }

  let offerBadge: string | null = null;
  let offerDescription: string | null = null;
  let holidayName: string | null = null;
  const appliedRuleNames: string[] = [];

  for (const ov of matchingOverrides) {
    appliedRuleNames.push(ov.rule_name);
    if (ov.is_closed) {
      isClosed = true;
      closureReason = ov.public_message || ov.rule_name;
    }
    if (ov.rule_type === "HOLIDAY") {
      holidayName = ov.rule_name;
    }
    if (ov.open_time_mins != null) openTimeMins = Number(ov.open_time_mins);
    if (ov.close_time_mins != null) closeTimeMins = Number(ov.close_time_mins);
    if (ov.booking_mode) bookingMode = ov.booking_mode;
    if (ov.day_price_paise != null) {
      fixedDayPricePaise = Number(ov.day_price_paise);
      flexDayBasePaise = Number(ov.day_price_paise);
    }
    if (ov.night_price_paise != null) {
      fixedNightPricePaise = Number(ov.night_price_paise);
      flexNightBasePaise = Number(ov.night_price_paise);
    }
    if (ov.day_ext_paise != null) flexDayExtPaise = Number(ov.day_ext_paise);
    if (ov.night_ext_paise != null) flexNightExtPaise = Number(ov.night_ext_paise);
    if (ov.offer_badge) offerBadge = ov.offer_badge;
    if (ov.offer_description) offerDescription = ov.offer_description;
  }

  return {
    operatingDate,
    weekday,
    isWeekend,
    isClosed,
    closureReason,
    bookingMode,
    openTimeMins,
    closeTimeMins,
    nightStartMins: config.night_start_mins,
    pricingBoundaryRule: config.pricing_boundary_rule,
    fixedDurationMins: config.fixed_duration_mins,
    fixedGapMins: config.fixed_gap_mins,
    fixedMultiSelect: config.fixed_multi_select,
    fixedDayPricePaise,
    fixedNightPricePaise,
    flexMinDurationMins: config.flex_min_duration_mins,
    flexMaxDurationMins: config.flex_max_duration_mins,
    flexStartIntervalMins: config.flex_start_interval_mins,
    flexExtensionIntervalMins: config.flex_extension_interval_mins,
    flexDayBasePaise,
    flexNightBasePaise,
    flexDayExtPaise,
    flexNightExtPaise,
    smartGapMode: config.smart_gap_mode,
    offerBadge,
    offerDescription,
    holidayName,
    appliedRuleNames,
  };
}

export function calculateFixedSlotPricePaise(
  startOffset: number,
  endOffset: number,
  rules: EffectiveDayRules
): { pricePaise: number; rateType: "DAY" | "NIGHT" } {
  if (rules.pricingBoundaryRule === "PROPORTIONAL") {
    const boundary = rules.nightStartMins;
    const totalMins = Math.max(1, endOffset - startOffset);
    const dayMins = Math.max(0, Math.min(endOffset, boundary) - startOffset);
    const nightMins = Math.max(0, totalMins - dayMins);
    const weighted = Math.round(
      (dayMins * rules.fixedDayPricePaise + nightMins * rules.fixedNightPricePaise) / totalMins
    );
    return {
      pricePaise: weighted,
      rateType: nightMins > dayMins ? "NIGHT" : "DAY",
    };
  }
  const isNight = startOffset >= rules.nightStartMins;
  return {
    pricePaise: isNight ? rules.fixedNightPricePaise : rules.fixedDayPricePaise,
    rateType: isNight ? "NIGHT" : "DAY",
  };
}

export function calculateFlexiblePriceBreakdown(
  startOffset: number,
  durationMins: number,
  rules: EffectiveDayRules
): FlexiblePriceBreakdown {
  const baseDur = rules.flexMinDurationMins;
  const extStep = Math.max(5, rules.flexExtensionIntervalMins);
  const isBaseNight = startOffset >= rules.nightStartMins;
  const basePaise = isBaseNight ? rules.flexNightBasePaise : rules.flexDayBasePaise;
  const baseEnd = startOffset + baseDur;

  const segments: PricingBreakdownSegment[] = [
    {
      label: `Base Session (${baseDur} mins)`,
      startOffset,
      endOffset: baseEnd,
      startLabel: formatOffset12h(startOffset),
      endLabel: formatOffset12h(baseEnd),
      durationMins: baseDur,
      rateType: isBaseNight ? "NIGHT" : "DAY",
      amountPaise: basePaise,
    },
  ];

  const remaining = Math.max(0, durationMins - baseDur);
  const steps = Math.round(remaining / extStep);
  let dayExtCount = 0;
  let nightExtCount = 0;
  let dayExtPaise = 0;
  let nightExtPaise = 0;

  for (let i = 0; i < steps; i++) {
    const chunkStart = baseEnd + i * extStep;
    const chunkEnd = chunkStart + extStep;
    const isNight = chunkStart >= rules.nightStartMins;
    const chunkPrice = isNight ? rules.flexNightExtPaise : rules.flexDayExtPaise;
    if (isNight) {
      nightExtCount += 1;
      nightExtPaise += chunkPrice;
    } else {
      dayExtCount += 1;
      dayExtPaise += chunkPrice;
    }
    segments.push({
      label: `${isNight ? "Night" : "Day"} Extension (+${extStep} mins)`,
      startOffset: chunkStart,
      endOffset: chunkEnd,
      startLabel: formatOffset12h(chunkStart),
      endLabel: formatOffset12h(chunkEnd),
      durationMins: extStep,
      rateType: isNight ? "NIGHT" : "DAY",
      amountPaise: chunkPrice,
    });
  }

  const totalPaise = basePaise + dayExtPaise + nightExtPaise;
  return {
    totalPaise,
    totalInr: Math.round(totalPaise / 100),
    basePaise,
    baseInr: Math.round(basePaise / 100),
    baseDurationMins: baseDur,
    baseRateType: isBaseNight ? "NIGHT" : "DAY",
    extensionMins: remaining,
    dayExtensionCount: dayExtCount,
    dayExtensionPaise: dayExtPaise,
    nightExtensionCount: nightExtCount,
    nightExtensionPaise: nightExtPaise,
    totalExtensionPaise: dayExtPaise + nightExtPaise,
    segments,
  };
}

export async function loadBlockedIntervalsForOperatingDate(
  operatingDate: string,
  resourceId: string,
  openTimeMins: number,
  closeTimeMins: number,
  maintenanceBlocks: MaintenanceBlockRow[],
  client?: PoolClient
): Promise<BlockedInterval[]> {
  const exec = client ? client.query.bind(client) : query;
  const dayStart = offsetToIstTimestamp(operatingDate, openTimeMins);
  const dayEnd = offsetToIstTimestamp(operatingDate, closeTimeMins);
  const dayStartMs = new Date(`${operatingDate}T00:00:00+05:30`).getTime();

  const { rows: slotRows } = await exec(
    `SELECT bs.id, bs.booking_id, bs.sport_slug, bs.start_time, bs.end_time,
            bs.start_at, bs.end_at, bs.slot_status, bs.block_reason,
            sb.booking_reference, sb.customer_name, sb.source, sb.recurring_id
     FROM booking_slots bs
     LEFT JOIN service_bookings sb ON sb.id = bs.booking_id
     WHERE bs.resource_id = $1
       AND bs.slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'BLOCKED_ADMIN')
       AND (
         (bs.start_at IS NOT NULL AND bs.end_at IS NOT NULL AND bs.start_at < $3::timestamptz AND bs.end_at > $2::timestamptz)
         OR (bs.start_at IS NULL AND bs.booking_date = $4::date)
       )
     ORDER BY COALESCE(bs.start_at, ($4::text || ' ' || bs.start_time || ':00+05:30')::timestamptz) ASC`,
    [resourceId, dayStart.iso, dayEnd.iso, operatingDate]
  );

  const intervals: BlockedInterval[] = [];

  for (const row of slotRows) {
    let startMs: number;
    let endMs: number;
    if (row.start_at && row.end_at) {
      startMs = new Date(row.start_at).getTime();
      endMs = new Date(row.end_at).getTime();
    } else {
      const sOff = hhmmToOperatingOffset(row.start_time, openTimeMins, closeTimeMins);
      let eOff = hhmmToOperatingOffset(row.end_time, openTimeMins, closeTimeMins);
      if (eOff <= sOff) eOff += 1440;
      startMs = dayStartMs + sOff * 60_000;
      endMs = dayStartMs + eOff * 60_000;
    }

    const startOffset = Math.round((startMs - dayStartMs) / 60_000);
    const endOffset = Math.round((endMs - dayStartMs) / 60_000);
    if (endOffset <= openTimeMins || startOffset >= closeTimeMins) continue;

    const kind: BlockedInterval["kind"] =
      row.slot_status === "BLOCKED_ADMIN"
        ? "MAINTENANCE"
        : row.slot_status === "PENDING"
        ? "HELD"
        : row.recurring_id
        ? "RECURRING"
        : "BOOKED";

    intervals.push({
      id: String(row.id),
      startOffset: Math.max(openTimeMins, startOffset),
      endOffset: Math.min(closeTimeMins, endOffset),
      startAtIso: new Date(startMs).toISOString(),
      endAtIso: new Date(endMs).toISOString(),
      kind,
      sportSlug: row.sport_slug || null,
      bookingRef: row.booking_reference || null,
      customerName: row.customer_name || null,
      label:
        kind === "MAINTENANCE"
          ? row.block_reason || "Maintenance Block"
          : kind === "HELD"
          ? "Temporarily Held"
          : kind === "RECURRING"
          ? "Recurring Session"
          : "Booked",
      source: row.source || null,
      bookingId: row.booking_id || null,
    });
  }

  // Merge active maintenance blocks from turf_maintenance_blocks
  const weekday = getWeekdayForIso(operatingDate);
  for (const mb of maintenanceBlocks) {
    if (!mb.is_active) continue;
    const sDate = toDateIso(mb.start_date);
    const eDate = toDateIso(mb.end_date);
    if (operatingDate < sDate || operatingDate > eDate) continue;
    const days = Array.isArray(mb.weekdays_json) ? mb.weekdays_json : [0, 1, 2, 3, 4, 5, 6];
    if (!days.includes(weekday)) continue;

    const sOff = Math.max(openTimeMins, Number(mb.start_time_mins ?? openTimeMins));
    const eOff = Math.min(closeTimeMins, Number(mb.end_time_mins ?? closeTimeMins));
    if (eOff <= sOff) continue;

    intervals.push({
      id: `mb-${mb.id}`,
      startOffset: sOff,
      endOffset: eOff,
      startAtIso: offsetToIstTimestamp(operatingDate, sOff).iso,
      endAtIso: offsetToIstTimestamp(operatingDate, eOff).iso,
      kind: "MAINTENANCE",
      sportSlug: null,
      bookingRef: null,
      customerName: null,
      label: mb.public_message || mb.reason || "Maintenance",
      source: "ADMIN_MAINTENANCE",
      bookingId: null,
    });
  }

  return intervals.sort((a, b) => a.startOffset - b.startOffset);
}

export async function getTurfDayAvailability(params: {
  operatingDate: string;
  scope?: "PUBLISHED" | "DRAFT";
  isAdmin?: boolean;
  now?: Date;
  client?: PoolClient;
}) {
  const { operatingDate, scope = "PUBLISHED", isAdmin = false, now = new Date(), client } = params;
  const exec = client ? client.query.bind(client) : query;

  const [config, sports, resource, overridesRes, maintRes] = await Promise.all([
    getTurfConfig(scope, client),
    getTurfSports(isAdmin, client),
    getCanonicalTurfResource(client),
    exec(
      `SELECT * FROM turf_calendar_overrides
       WHERE is_visible = TRUE AND start_date <= $1::date AND end_date >= $1::date`,
      [operatingDate]
    ),
    exec(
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
  const windowInfo = getBookingWindowInfo(config, now);
  const windowCheck = isDateInBookingWindow(operatingDate, config, now);

  const blockedIntervals = resource
    ? await loadBlockedIntervalsForOperatingDate(
        operatingDate,
        resource.id,
        rules.openTimeMins,
        rules.closeTimeMins,
        maintRes.rows as MaintenanceBlockRow[],
        client
      )
    : [];

  const minNoticeMs = now.getTime() + (isAdmin ? 0 : config.min_advance_notice_mins * 60_000);

  // Compute Fixed Slots (always computed for preview or Fixed mode)
  const fixedSlots: Array<{
    id: string;
    index: number;
    startOffset: number;
    endOffset: number;
    startTime: string;
    endTime: string;
    startLabel: string;
    endLabel: string;
    actualStartDate: string;
    actualEndDate: string;
    crossesMidnight: boolean;
    nextDayNote: string | null;
    durationMins: number;
    period: "Morning" | "Afternoon" | "Evening" | "Late Night";
    pricePaise: number;
    priceInr: number;
    rateType: "DAY" | "NIGHT";
    status: "AVAILABLE" | "BOOKED" | "HELD" | "MAINTENANCE" | "PAST" | "CLOSED";
    blockReason: string | null;
    bookedSport: string | null;
    bookingRef: string | null;
  }> = [];

  const stepFixed = Math.max(15, rules.fixedDurationMins + rules.fixedGapMins);
  let idx = 1;
  for (
    let s = rules.openTimeMins;
    s + rules.fixedDurationMins <= rules.closeTimeMins;
    s += stepFixed
  ) {
    const e = s + rules.fixedDurationMins;
    const startTs = offsetToIstTimestamp(operatingDate, s);
    const endTs = offsetToIstTimestamp(operatingDate, e);
    const overlaps = blockedIntervals.filter((b) => b.startOffset < e && b.endOffset > s);
    const maint = overlaps.find((o) => o.kind === "MAINTENANCE");
    const booked = overlaps.find((o) => o.kind === "BOOKED" || o.kind === "RECURRING");
    const held = overlaps.find((o) => o.kind === "HELD");
    const isPast = !isAdmin && startTs.epochMs < minNoticeMs;

    let status: (typeof fixedSlots)[number]["status"] = "AVAILABLE";
    let blockReason: string | null = null;
    if (rules.isClosed || (!isAdmin && !windowCheck.allowed)) {
      status = rules.isClosed ? "CLOSED" : isPast ? "PAST" : "CLOSED";
      blockReason = rules.closureReason || windowCheck.reason || "Closed";
    } else if (isPast) {
      status = "PAST";
    } else if (maint) {
      status = "MAINTENANCE";
      blockReason = maint.label;
    } else if (booked) {
      status = "BOOKED";
      blockReason = booked.label;
    } else if (held) {
      status = "HELD";
      blockReason = "Temporarily held (10 min)";
    }

    const { pricePaise, rateType } = calculateFixedSlotPricePaise(s, e, rules);
    const period: (typeof fixedSlots)[number]["period"] =
      s < 720 ? "Morning" : s < 1020 ? "Afternoon" : s < 1260 ? "Evening" : "Late Night";

    let nextDayNote: string | null = null;
    if (startTs.crossesMidnight) {
      nextDayNote = `${formatShortDate(startTs.actualDate)} • Next day`;
    } else if (endTs.crossesMidnight) {
      nextDayNote = `Ends ${formatShortDate(endTs.actualDate)}`;
    }

    fixedSlots.push({
      id: `fixed-${operatingDate}-${s}-${e}`,
      index: idx++,
      startOffset: s,
      endOffset: e,
      startTime: startTs.hhmm,
      endTime: endTs.hhmm,
      startLabel: startTs.label12h,
      endLabel: endTs.label12h,
      actualStartDate: startTs.actualDate,
      actualEndDate: endTs.actualDate,
      crossesMidnight: startTs.crossesMidnight || endTs.crossesMidnight,
      nextDayNote,
      durationMins: rules.fixedDurationMins,
      period,
      pricePaise,
      priceInr: Math.round(pricePaise / 100),
      rateType,
      status,
      blockReason,
      bookedSport: (booked || held)?.sportSlug || null,
      bookingRef: (booked || held)?.bookingRef || null,
    });
  }

  // Compute Flexible Start Times & Valid End Options
  const flexStarts: Array<{
    startOffset: number;
    startTime: string;
    startLabel: string;
    actualStartDate: string;
    crossesMidnight: boolean;
    period: "Morning" | "Afternoon" | "Evening" | "Late Night";
    status: "AVAILABLE" | "BOOKED" | "HELD" | "MAINTENANCE" | "PAST" | "CLOSED" | "GAP_TOO_SHORT";
    maxEndOffset: number;
    maxDurationMins: number;
    startingPricePaise: number;
    startingPriceInr: number;
    rateType: "DAY" | "NIGHT";
    isRecommended: boolean;
    endOptions: Array<{
      endOffset: number;
      endTime: string;
      endLabel: string;
      actualEndDate: string;
      crossesMidnight: boolean;
      nextDayNote: string | null;
      durationMins: number;
      durationLabel: string;
      isRecommended: boolean;
      breakdown: FlexiblePriceBreakdown;
    }>;
  }> = [];

  const startStep = Math.max(5, rules.flexStartIntervalMins);
  const extStep = Math.max(5, rules.flexExtensionIntervalMins);
  const minDur = rules.flexMinDurationMins;
  const maxDur = rules.flexMaxDurationMins;

  for (let s = rules.openTimeMins; s + minDur <= rules.closeTimeMins; s += startStep) {
    const startTs = offsetToIstTimestamp(operatingDate, s);
    const insideBlocker = blockedIntervals.find((b) => b.startOffset <= s && b.endOffset > s);
    const nextBlockers = blockedIntervals.filter((b) => b.startOffset > s);
    const nextBlockerStart =
      nextBlockers.length > 0
        ? Math.min(...nextBlockers.map((b) => b.startOffset))
        : rules.closeTimeMins;

    const prevBlockers = blockedIntervals.filter((b) => b.endOffset <= s);
    const prevBlockerEnd =
      prevBlockers.length > 0
        ? Math.max(...prevBlockers.map((b) => b.endOffset))
        : rules.openTimeMins;

    const maxEnd = Math.min(rules.closeTimeMins, s + maxDur, nextBlockerStart);
    const availDur = maxEnd - s;
    const isPast = !isAdmin && startTs.epochMs < minNoticeMs;

    let status: (typeof flexStarts)[number]["status"] = "AVAILABLE";
    if (rules.isClosed || (!isAdmin && !windowCheck.allowed)) {
      status = rules.isClosed ? "CLOSED" : isPast ? "PAST" : "CLOSED";
    } else if (isPast) {
      status = "PAST";
    } else if (insideBlocker) {
      status =
        insideBlocker.kind === "MAINTENANCE"
          ? "MAINTENANCE"
          : insideBlocker.kind === "HELD"
          ? "HELD"
          : "BOOKED";
    } else if (availDur < minDur) {
      status = "GAP_TOO_SHORT";
    }

    const endOptions: (typeof flexStarts)[number]["endOptions"] = [];
    const leadingGap = s - prevBlockerEnd;

    if (status === "AVAILABLE") {
      for (let e = s + minDur; e <= maxEnd; e += extStep) {
        const dur = e - s;
        const trailingGap = nextBlockerStart - e;
        const leavesBadTrailing = trailingGap > 0 && trailingGap < minDur;
        const leavesBadLeading = leadingGap > 0 && leadingGap < minDur;

        if (rules.smartGapMode === "PREVENT_SMALL_GAPS" && (leavesBadLeading || leavesBadTrailing)) {
          continue;
        }

        const isRecommended =
          rules.smartGapMode === "RECOMMEND_BEST" &&
          !leavesBadLeading &&
          !leavesBadTrailing &&
          (leadingGap === 0 || trailingGap === 0);

        const endTs = offsetToIstTimestamp(operatingDate, e);
        let nextDayNote: string | null = null;
        if (startTs.crossesMidnight) {
          nextDayNote = `${formatShortDate(startTs.actualDate)} • Next day`;
        } else if (endTs.crossesMidnight) {
          nextDayNote = `Ends ${formatShortDate(endTs.actualDate)}`;
        }

        endOptions.push({
          endOffset: e,
          endTime: endTs.hhmm,
          endLabel: endTs.label12h,
          actualEndDate: endTs.actualDate,
          crossesMidnight: startTs.crossesMidnight || endTs.crossesMidnight,
          nextDayNote,
          durationMins: dur,
          durationLabel: formatDurationLabel(dur),
          isRecommended,
          breakdown: calculateFlexiblePriceBreakdown(s, dur, rules),
        });
      }

      if (endOptions.length === 0) {
        status = "GAP_TOO_SHORT";
      }
    }

    const basePrice = calculateFlexiblePriceBreakdown(s, minDur, rules);
    const period: (typeof flexStarts)[number]["period"] =
      s < 720 ? "Morning" : s < 1020 ? "Afternoon" : s < 1260 ? "Evening" : "Late Night";

    flexStarts.push({
      startOffset: s,
      startTime: startTs.hhmm,
      startLabel: startTs.label12h,
      actualStartDate: startTs.actualDate,
      crossesMidnight: startTs.crossesMidnight,
      period,
      status,
      maxEndOffset: maxEnd,
      maxDurationMins: Math.max(0, availDur),
      startingPricePaise: basePrice.basePaise,
      startingPriceInr: basePrice.baseInr,
      rateType: basePrice.baseRateType,
      isRecommended: endOptions.some((o) => o.isRecommended),
      endOptions,
    });
  }

  // Compute continuous playable availability (ignoring unusable gaps < minDur)
  const continuousPlayablePeriods: Array<{ startOffset: number; endOffset: number; durationMins: number }> = [];
  let cursor = rules.openTimeMins;
  for (const b of blockedIntervals) {
    if (b.startOffset > cursor) {
      const gap = b.startOffset - cursor;
      if (gap >= rules.flexMinDurationMins) {
        continuousPlayablePeriods.push({ startOffset: cursor, endOffset: b.startOffset, durationMins: gap });
      }
    }
    cursor = Math.max(cursor, b.endOffset);
  }
  if (rules.closeTimeMins > cursor) {
    const gap = rules.closeTimeMins - cursor;
    if (gap >= rules.flexMinDurationMins) {
      continuousPlayablePeriods.push({ startOffset: cursor, endOffset: rules.closeTimeMins, durationMins: gap });
    }
  }

  const fixedAvailableCount = fixedSlots.filter((s) => s.status === "AVAILABLE").length;
  const flexPlayableMinutes = rules.isClosed
    ? 0
    : continuousPlayablePeriods.reduce((sum, p) => sum + p.durationMins, 0);

  const startingPricePaise = Math.min(
    rules.bookingMode === "FIXED" ? rules.fixedDayPricePaise : rules.flexDayBasePaise,
    rules.bookingMode === "FIXED" ? rules.fixedNightPricePaise : rules.flexNightBasePaise
  );

  return {
    operatingDate,
    resourceId: resource?.id || null,
    resourceName: resource?.name || "Porunai Turf",
    config,
    rules,
    windowInfo,
    windowCheck,
    sports,
    blockedIntervals,
    fixedSlots,
    flexStarts,
    continuousPlayablePeriods,
    summary: {
      bookingMode: rules.bookingMode,
      isClosed: rules.isClosed,
      closureReason: rules.closureReason,
      totalFixedSlots: fixedSlots.length,
      availableFixedSlots: fixedAvailableCount,
      totalOperatingMins: Math.max(0, rules.closeTimeMins - rules.openTimeMins),
      playableFlexMinutes: flexPlayableMinutes,
      startingPricePaise,
      startingPriceInr: Math.round(startingPricePaise / 100),
      maxDailyGrossPaise: fixedSlots.reduce((sum, s) => sum + s.pricePaise, 0),
    },
  };
}

export async function getTurfCalendarSummary(params: {
  startDate: string;
  endDate: string;
  scope?: "PUBLISHED" | "DRAFT";
  isAdmin?: boolean;
  now?: Date;
}) {
  const { startDate, endDate, scope = "PUBLISHED", isAdmin = false, now = new Date() } = params;
  const [config, resource, overridesRes, maintRes] = await Promise.all([
    getTurfConfig(scope),
    getCanonicalTurfResource(),
    query(
      `SELECT * FROM turf_calendar_overrides
       WHERE is_visible = TRUE AND start_date <= $2::date AND end_date >= $1::date`,
      [startDate, endDate]
    ),
    query(
      `SELECT * FROM turf_maintenance_blocks
       WHERE is_active = TRUE AND start_date <= $2::date AND end_date >= $1::date`,
      [startDate, endDate]
    ),
  ]);

  const windowInfo = getBookingWindowInfo(config, now);
  const overrides = overridesRes.rows as CalendarOverrideRow[];
  const maintBlocks = maintRes.rows as MaintenanceBlockRow[];

  // Fetch all bookings & blocks overlapping [startDate 00:00, endDate + 2d]
  const rangeStartIso = `${startDate}T00:00:00+05:30`;
  const rangeEndIso = `${addDaysToIso(endDate, 2)}T06:00:00+05:30`;

  const [slotsRes, bookingsRes] = await Promise.all([
    resource
      ? query(
          `SELECT bs.id, bs.booking_id, bs.booking_date, bs.start_time, bs.end_time,
                  bs.start_at, bs.end_at, bs.slot_status, bs.sport_slug, bs.block_reason,
                  sb.booking_reference, sb.customer_name, sb.source, sb.recurring_id
           FROM booking_slots bs
           LEFT JOIN service_bookings sb ON sb.id = bs.booking_id
           WHERE bs.resource_id = $1
             AND bs.slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'BLOCKED_ADMIN')
             AND (
               (bs.start_at IS NOT NULL AND bs.end_at IS NOT NULL AND bs.start_at < $3::timestamptz AND bs.end_at > $2::timestamptz)
               OR (bs.booking_date >= $4::date AND bs.booking_date <= $5::date)
             )`,
          [resource.id, rangeStartIso, rangeEndIso, startDate, endDate]
        )
      : Promise.resolve({ rows: [] }),
    query(
      `SELECT id, booking_date, booking_status, payment_status, total_amount, total_amount_paise,
              amount_paid_paise, balance_amount_paise, duration_mins, start_time, end_time
       FROM service_bookings
       WHERE service_slug = 'turf'
         AND booking_date >= $1::date
         AND booking_date <= $2::date`,
      [startDate, endDate]
    ),
  ]);

  const minNoticeMs = now.getTime() + (isAdmin ? 0 : config.min_advance_notice_mins * 60_000);
  const days: Array<Record<string, unknown>> = [];

  let cur = startDate;
  let guard = 0;
  while (cur <= endDate && guard < 120) {
    guard++;
    const rules = resolveEffectiveDayRules(cur, config, overrides);
    const windowCheck = isDateInBookingWindow(cur, config, now);
    const dayStartMs = new Date(`${cur}T00:00:00+05:30`).getTime();
    const openMs = dayStartMs + rules.openTimeMins * 60_000;
    const closeMs = dayStartMs + rules.closeTimeMins * 60_000;

    // Build day's blocked intervals from pre-fetched slots + maintBlocks
    const dayBlocked: Array<{ startOffset: number; endOffset: number; kind: BlockedInterval["kind"] }> = [];
    for (const r of slotsRes.rows) {
      let sMs: number;
      let eMs: number;
      if (r.start_at && r.end_at) {
        sMs = new Date(r.start_at).getTime();
        eMs = new Date(r.end_at).getTime();
      } else if (toDateIso(r.booking_date) === cur) {
        const sOff = hhmmToOperatingOffset(r.start_time, rules.openTimeMins, rules.closeTimeMins);
        let eOff = hhmmToOperatingOffset(r.end_time, rules.openTimeMins, rules.closeTimeMins);
        if (eOff <= sOff) eOff += 1440;
        sMs = dayStartMs + sOff * 60_000;
        eMs = dayStartMs + eOff * 60_000;
      } else {
        continue;
      }
      if (eMs <= openMs || sMs >= closeMs) continue;
      const sOff = Math.max(rules.openTimeMins, Math.round((sMs - dayStartMs) / 60_000));
      const eOff = Math.min(rules.closeTimeMins, Math.round((eMs - dayStartMs) / 60_000));
      const kind: BlockedInterval["kind"] =
        r.slot_status === "BLOCKED_ADMIN"
          ? "MAINTENANCE"
          : r.slot_status === "PENDING"
          ? "HELD"
          : r.recurring_id
          ? "RECURRING"
          : "BOOKED";
      dayBlocked.push({ startOffset: sOff, endOffset: eOff, kind });
    }

    const weekday = getWeekdayForIso(cur);
    let maintCount = 0;
    for (const mb of maintBlocks) {
      const sD = toDateIso(mb.start_date);
      const eD = toDateIso(mb.end_date);
      if (cur < sD || cur > eD) continue;
      const wDays = Array.isArray(mb.weekdays_json) ? mb.weekdays_json : [0, 1, 2, 3, 4, 5, 6];
      if (!wDays.includes(weekday)) continue;
      const sOff = Math.max(rules.openTimeMins, Number(mb.start_time_mins ?? rules.openTimeMins));
      const eOff = Math.min(rules.closeTimeMins, Number(mb.end_time_mins ?? rules.closeTimeMins));
      if (eOff > sOff) {
        dayBlocked.push({ startOffset: sOff, endOffset: eOff, kind: "MAINTENANCE" });
        maintCount++;
      }
    }
    dayBlocked.sort((a, b) => a.startOffset - b.startOffset);

    const dayBookings = bookingsRes.rows.filter((b) => toDateIso(b.booking_date) === cur);
    const activeDayBookings = dayBookings.filter((b) =>
      ["PENDING", "CONFIRMED", "CHECKED_IN"].includes(String(b.booking_status))
    );
    const confirmedBookings = dayBookings.filter((b) =>
      ["CONFIRMED", "CHECKED_IN"].includes(String(b.booking_status))
    );
    const cancelledCount = dayBookings.filter((b) => b.booking_status === "CANCELLED").length;
    const revenuePaise = confirmedBookings.reduce(
      (sum, b) => sum + Number(b.total_amount_paise ?? Math.round(Number(b.total_amount || 0) * 100)),
      0
    );
    const collectedPaise = confirmedBookings.reduce(
      (sum, b) =>
        sum +
        Number(
          b.amount_paid_paise ??
            (b.payment_status === "PAID" ? Math.round(Number(b.total_amount || 0) * 100) : 0)
        ),
      0
    );
    const pendingPaise = Math.max(0, revenuePaise - collectedPaise);

    // Fixed slot count & available count
    const stepFixed = Math.max(15, rules.fixedDurationMins + rules.fixedGapMins);
    let totalFixed = 0;
    let availFixed = 0;
    for (let s = rules.openTimeMins; s + rules.fixedDurationMins <= rules.closeTimeMins; s += stepFixed) {
      totalFixed++;
      const e = s + rules.fixedDurationMins;
      const startMs = dayStartMs + s * 60_000;
      const hasBlock = dayBlocked.some((b) => b.startOffset < e && b.endOffset > s);
      const isPastSlot = !isAdmin && startMs < minNoticeMs;
      if (!rules.isClosed && !hasBlock && !isPastSlot) {
        availFixed++;
      }
    }

    // Flexible playable continuous minutes (ignoring gaps < minDur)
    const totalOperatingMins = Math.max(1, rules.closeTimeMins - rules.openTimeMins);
    let playableFlexMins = 0;
    if (!rules.isClosed) {
      let c = Math.max(
        rules.openTimeMins,
        !isAdmin && cur === windowInfo.todayIso
          ? Math.ceil((minNoticeMs - dayStartMs) / 60_000 / Math.max(1, rules.flexStartIntervalMins)) *
              Math.max(1, rules.flexStartIntervalMins)
          : rules.openTimeMins
      );
      for (const b of dayBlocked) {
        if (b.startOffset > c) {
          const g = b.startOffset - c;
          if (g >= rules.flexMinDurationMins) playableFlexMins += g;
        }
        c = Math.max(c, b.endOffset);
      }
      if (rules.closeTimeMins > c) {
        const g = rules.closeTimeMins - c;
        if (g >= rules.flexMinDurationMins) playableFlexMins += g;
      }
    }

    let bookedMinutes = 0;
    for (const b of dayBlocked) {
      if (b.kind !== "MAINTENANCE") {
        bookedMinutes += Math.max(0, b.endOffset - b.startOffset);
      }
    }
    const maintMinutes = dayBlocked
      .filter((b) => b.kind === "MAINTENANCE")
      .reduce((s, b) => s + Math.max(0, b.endOffset - b.startOffset), 0);

    const isPastDay = cur < windowInfo.todayIso && cur !== windowInfo.tonightOperatingDate;
    const isToday = cur === windowInfo.todayIso;
    const ratio =
      rules.bookingMode === "FIXED"
        ? totalFixed > 0
          ? availFixed / totalFixed
          : 0
        : playableFlexMins / totalOperatingMins;

    let availabilityStatus: string;
    if (isPastDay) {
      availabilityStatus = "PAST";
    } else if (!isAdmin && !windowCheck.allowed) {
      availabilityStatus = "OUTSIDE_WINDOW";
    } else if (rules.holidayName && rules.isClosed) {
      availabilityStatus = "HOLIDAY";
    } else if (rules.isClosed) {
      availabilityStatus = maintCount > 0 ? "MAINTENANCE" : "HOLIDAY";
    } else if (
      (rules.bookingMode === "FIXED" && availFixed === 0) ||
      (rules.bookingMode === "FLEXIBLE" && playableFlexMins < rules.flexMinDurationMins)
    ) {
      availabilityStatus = maintMinutes >= totalOperatingMins ? "MAINTENANCE" : "FULL";
    } else if (ratio >= 0.56) {
      availabilityStatus = "AVAILABLE";
    } else if (ratio >= 0.26) {
      availabilityStatus = "MODERATE";
    } else {
      availabilityStatus = "LIMITED";
    }

    const occupancyPct = Math.min(
      100,
      Math.round(
        rules.bookingMode === "FIXED"
          ? ((totalFixed - availFixed) / Math.max(1, totalFixed)) * 100
          : ((bookedMinutes + maintMinutes) / totalOperatingMins) * 100
      )
    );

    days.push({
      date: cur,
      isToday,
      isPast: isPastDay,
      inBookingWindow: windowCheck.allowed,
      bookingMode: rules.bookingMode,
      isClosed: rules.isClosed,
      closureReason: rules.closureReason,
      holidayName: rules.holidayName,
      offerBadge: rules.offerBadge,
      offerDescription: rules.offerDescription,
      hasMaintenance: maintCount > 0 || dayBlocked.some((b) => b.kind === "MAINTENANCE"),
      availabilityStatus,
      totalSlots: totalFixed,
      availableSlots: availFixed,
      bookedSlots: Math.max(0, totalFixed - availFixed),
      totalOperatingMins,
      playableFlexMinutes: playableFlexMins,
      bookedMinutes,
      occupancyPct,
      bookingCount: activeDayBookings.length,
      confirmedCount: confirmedBookings.length,
      cancelledCount,
      revenuePaise,
      collectedPaise,
      pendingPaise,
    });

    cur = addDaysToIso(cur, 1);
  }

  return {
    startDate,
    endDate,
    windowInfo,
    days,
  };
}
