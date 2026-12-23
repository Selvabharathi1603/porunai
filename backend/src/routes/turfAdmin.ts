import crypto from "node:crypto";
import { Request, Response, Router } from "express";
import { pool, query } from "../db";
import {
  BookingConflictError,
  createUnifiedBookingTransaction,
  dispatchWhatsAppConfirmation,
  expireStalePendingBookings,
} from "../services/bookingHelpers";
import {
  addDaysToIso,
  calculateFixedSlotPricePaise,
  calculateFlexiblePriceBreakdown,
  formatOffset12h,
  formatOffsetHHMM,
  getBookingWindowInfo,
  getCanonicalTurfResource,
  getIstNow,
  getTurfCalendarSummary,
  getTurfConfig,
  getTurfDayAvailability,
  getTurfSports,
  getWeekdayForIso,
  isDateInBookingWindow,
  offsetToIstTimestamp,
  resolveEffectiveDayRules,
  toDateIso,
  CalendarOverrideRow,
} from "../services/turfEngine";

export const turfAdminRouter = Router();

async function logTurfAudit(
  actor: string,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown>
) {
  await query(
    `INSERT INTO turf_audit_logs (actor, action, entity_type, entity_id, details_json)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [actor || "Super Admin", action, entityType, entityId, JSON.stringify(details)]
  ).catch((err) => console.warn("Audit log insert failed:", err));
}

// =========================================================================
// PUBLIC TURF APIs
// =========================================================================

turfAdminRouter.get("/turf/availability", async (req: Request, res: Response) => {
  try {
    await expireStalePendingBookings();
    const ist = getIstNow();
    const requestedDate = req.query.date ? toDateIso(req.query.date) : ist.calendarDate;
    const isAdmin = req.query.admin === "1" || req.query.admin === "true";
    const previewDraft = isAdmin && (req.query.previewDraft === "1" || req.query.previewDraft === "true");

    const [avail, cmsRows, priceCfgRes] = await Promise.all([
      getTurfDayAvailability({
        operatingDate: requestedDate,
        scope: previewDraft ? "DRAFT" : "PUBLISHED",
        isAdmin,
      }),
      query(
        `SELECT section_key, content_json, is_visible
         FROM cms_sections WHERE page_key = 'turf'`
      ),
      query(`SELECT * FROM pricing_configs WHERE service_slug = 'turf' LIMIT 1`),
    ]);

    const cms: Record<string, unknown> = {};
    for (const r of cmsRows.rows) {
      cms[r.section_key] = { is_visible: r.is_visible, ...(r.content_json || {}) };
    }

    res.json({
      ...avail,
      cms,
      gstConfig: priceCfgRes.rows[0] || { gst_mode: "INCLUSIVE", gst_percentage: 18 },
    });
  } catch (err) {
    console.error("GET /api/turf/availability failed:", err);
    res.status(500).json({ error: "Failed to load Turf availability." });
  }
});

turfAdminRouter.get("/turf/calendar", async (req: Request, res: Response) => {
  try {
    await expireStalePendingBookings();
    const config = await getTurfConfig("PUBLISHED");
    const win = getBookingWindowInfo(config);
    const isAdmin = req.query.admin === "1" || req.query.admin === "true";
    const startDate = req.query.start ? toDateIso(req.query.start) : win.todayIso;
    const endDate = req.query.end
      ? toDateIso(req.query.end)
      : addDaysToIso(startDate, isAdmin ? 45 : Math.max(30, config.advance_window_days));

    const summary = await getTurfCalendarSummary({
      startDate,
      endDate,
      scope: "PUBLISHED",
      isAdmin,
    });

    res.json(summary);
  } catch (err) {
    console.error("GET /api/turf/calendar failed:", err);
    res.status(500).json({ error: "Failed to load Turf calendar." });
  }
});

turfAdminRouter.post("/turf/calculate-price", async (req: Request, res: Response) => {
  try {
    const { operatingDate, startOffset, durationMins, couponCode } = req.body ?? {};
    const dateIso = toDateIso(operatingDate || getIstNow().calendarDate);
    const config = await getTurfConfig("PUBLISHED");
    const winCheck = isDateInBookingWindow(dateIso, config);

    const { rows: ovRows } = await query(
      `SELECT * FROM turf_calendar_overrides
       WHERE is_visible = TRUE AND start_date <= $1::date AND end_date >= $1::date`,
      [dateIso]
    );
    const rules = resolveEffectiveDayRules(dateIso, config, ovRows as CalendarOverrideRow[]);

    const sOff = Number(startOffset ?? rules.openTimeMins);
    const dur = Number(durationMins ?? (rules.bookingMode === "FIXED" ? rules.fixedDurationMins : rules.flexMinDurationMins));
    const eOff = sOff + dur;

    if (sOff < rules.openTimeMins || eOff > rules.closeTimeMins || dur <= 0) {
      res.status(400).json({ error: "Requested time is outside operating hours." });
      return;
    }

    let subtotalPaise = 0;
    let breakdown: unknown = null;
    if (rules.bookingMode === "FLEXIBLE" || dur !== rules.fixedDurationMins) {
      const bd = calculateFlexiblePriceBreakdown(sOff, dur, rules);
      subtotalPaise = bd.totalPaise;
      breakdown = bd;
    } else {
      const fx = calculateFixedSlotPricePaise(sOff, eOff, rules);
      subtotalPaise = fx.pricePaise;
      breakdown = {
        totalPaise: fx.pricePaise,
        totalInr: Math.round(fx.pricePaise / 100),
        basePaise: fx.pricePaise,
        baseInr: Math.round(fx.pricePaise / 100),
        baseDurationMins: dur,
        baseRateType: fx.rateType,
        extensionMins: 0,
        dayExtensionCount: 0,
        dayExtensionPaise: 0,
        nightExtensionCount: 0,
        nightExtensionPaise: 0,
        totalExtensionPaise: 0,
        segments: [
          {
            label: `Standard Session (${dur} mins)`,
            startOffset: sOff,
            endOffset: eOff,
            startLabel: formatOffset12h(sOff),
            endLabel: formatOffset12h(eOff),
            durationMins: dur,
            rateType: fx.rateType,
            amountPaise: fx.pricePaise,
          },
        ],
      };
    }

    let discountPaise = 0;
    let couponError: string | null = null;
    if (couponCode && String(couponCode).trim()) {
      const code = String(couponCode).trim().toUpperCase();
      const { rows: cRows } = await query(
        `SELECT * FROM coupons
         WHERE UPPER(code) = $1 AND is_active = TRUE
           AND (expires_at IS NULL OR expires_at > NOW())
           AND (service_slug IS NULL OR service_slug = 'turf')
         LIMIT 1`,
        [code]
      );
      if (cRows.length === 0) {
        couponError = "Invalid or expired coupon code.";
      } else {
        const c = cRows[0];
        const subInr = Math.round(subtotalPaise / 100);
        if (subInr < Number(c.min_amount || 0)) {
          couponError = `Requires minimum ₹${c.min_amount}.`;
        } else {
          discountPaise =
            c.discount_type === "PERCENT"
              ? Math.round((subtotalPaise * Number(c.discount_value)) / 100)
              : Math.round(Number(c.discount_value) * 100);
          if (c.discount_type === "PERCENT" && c.max_discount != null) {
            discountPaise = Math.min(discountPaise, Math.round(Number(c.max_discount) * 100));
          }
          discountPaise = Math.min(discountPaise, subtotalPaise);
        }
      }
    }

    const { rows: priceRows } = await query(
      `SELECT gst_mode, gst_percentage FROM pricing_configs WHERE service_slug = 'turf' LIMIT 1`
    );
    const gstMode = priceRows[0]?.gst_mode || "INCLUSIVE";
    const gstPct = Number(priceRows[0]?.gst_percentage ?? 18);
    const discountedPaise = Math.max(0, subtotalPaise - discountPaise);

    let taxablePaise = discountedPaise;
    let gstPaise = 0;
    let totalPaise = discountedPaise;
    if (gstMode === "EXCLUSIVE") {
      gstPaise = Math.round((discountedPaise * gstPct) / 100);
      totalPaise = discountedPaise + gstPaise;
    } else if (gstMode === "INCLUSIVE") {
      taxablePaise = Math.round(discountedPaise / (1 + gstPct / 100));
      gstPaise = discountedPaise - taxablePaise;
      totalPaise = discountedPaise;
    }

    res.json({
      operatingDate: dateIso,
      inBookingWindow: winCheck.allowed,
      bookingMode: rules.bookingMode,
      startLabel: formatOffset12h(sOff),
      endLabel: formatOffset12h(eOff),
      durationMins: dur,
      subtotalPaise,
      discountPaise,
      taxablePaise,
      gstMode,
      gstPct,
      gstPaise,
      totalPaise,
      totalInr: Math.round(totalPaise / 100),
      couponError,
      breakdown,
    });
  } catch (err) {
    console.error("POST /api/turf/calculate-price failed:", err);
    res.status(500).json({ error: "Failed to calculate price." });
  }
});

// Public display settings only. Booking prices and availability stay in the booking engine.
turfAdminRouter.get("/turf/presentation", async (_req, res) => {
  const {rows}=await query(`SELECT section_key, content_json, is_visible
    FROM cms_sections WHERE page_key='turf'
    AND section_key IN ('hero','arena','facilities','booking_ui')`);
  const sections=Object.fromEntries(rows.map(row=>[row.section_key,{
    ...(row.section_key==="booking_ui" ? {} : row.content_json),is_visible:row.is_visible
  }]));
  res.setHeader("Cache-Control","no-store");
  res.json({sections});
});

turfAdminRouter.get("/turf/cms", async (_req: Request, res: Response) => {
  try {
    const [cmsRows, sports, config] = await Promise.all([
      query(`SELECT section_key, content_json, is_visible, updated_at FROM cms_sections WHERE page_key = 'turf' ORDER BY section_key`),
      getTurfSports(false),
      getTurfConfig("PUBLISHED"),
    ]);
    const sections: Record<string, unknown> = {};
    for (const r of cmsRows.rows) {
      sections[r.section_key] = { is_visible: r.is_visible, ...(r.content_json || {}) };
    }
    res.json({
      sections,
      sports,
      mascot: {
        visible: config.mascot_visible,
        animationEnabled: config.mascot_animation_enabled,
        imageUrl: config.mascot_image_url,
      },
    });
  } catch (err) {
    console.error("GET /api/turf/cms failed:", err);
    res.status(500).json({ error: "Failed to load Turf CMS." });
  }
});

// =========================================================================
// SUPER ADMIN TURF MANAGEMENT APIs
// =========================================================================

turfAdminRouter.get("/admin/turf/config", async (_req: Request, res: Response) => {
  try {
    const [published, draft, sports, gstRes, resource] = await Promise.all([
      getTurfConfig("PUBLISHED"),
      getTurfConfig("DRAFT"),
      getTurfSports(true),
      query(`SELECT * FROM pricing_configs WHERE service_slug = 'turf' LIMIT 1`),
      getCanonicalTurfResource(),
    ]);
    res.json({
      published,
      draft,
      sports,
      gst: gstRes.rows[0] || { gst_mode: "INCLUSIVE", gst_percentage: 18 },
      resource,
    });
  } catch (err) {
    console.error("GET /api/admin/turf/config failed:", err);
    res.status(500).json({ error: "Failed to load Turf configuration." });
  }
});

turfAdminRouter.put("/admin/turf/config/draft", async (req: Request, res: Response) => {
  try {
    const b = req.body ?? {};
    const openMins = Number(b.open_time_mins ?? 360);
    const closeMins = Number(b.close_time_mins ?? 1560);
    const fixedDur = Number(b.fixed_duration_mins ?? 75);
    const flexMin = Number(b.flex_min_duration_mins ?? 75);
    const flexMax = Number(b.flex_max_duration_mins ?? 300);

    if (closeMins <= openMins) {
      res.status(400).json({ error: "Closing time must be after opening time." });
      return;
    }
    if (fixedDur < 15 || fixedDur > 480) {
      res.status(400).json({ error: "Fixed session duration must be between 15 and 480 minutes." });
      return;
    }
    if (flexMin < 15 || flexMax < flexMin) {
      res.status(400).json({ error: "Flexible maximum duration must be >= minimum duration." });
      return;
    }

    const { rows } = await query(
      `UPDATE turf_config
       SET online_booking_enabled = COALESCE($1, online_booking_enabled),
           manual_booking_enabled = COALESCE($2, manual_booking_enabled),
           booking_mode = COALESCE($3, booking_mode),
           operating_days = COALESCE($4::jsonb, operating_days),
           open_time_mins = COALESCE($5, open_time_mins),
           close_time_mins = COALESCE($6, close_time_mins),
           closes_next_day = COALESCE($7, closes_next_day),
           night_start_mins = COALESCE($8, night_start_mins),
           night_end_mins = COALESCE($9, night_end_mins),
           pricing_boundary_rule = COALESCE($10, pricing_boundary_rule),
           fixed_duration_mins = COALESCE($11, fixed_duration_mins),
           fixed_gap_mins = COALESCE($12, fixed_gap_mins),
           fixed_multi_select = COALESCE($13, fixed_multi_select),
           fixed_day_price_paise = COALESCE($14, fixed_day_price_paise),
           fixed_night_price_paise = COALESCE($15, fixed_night_price_paise),
           flex_min_duration_mins = COALESCE($16, flex_min_duration_mins),
           flex_max_duration_mins = COALESCE($17, flex_max_duration_mins),
           flex_start_interval_mins = COALESCE($18, flex_start_interval_mins),
           flex_extension_interval_mins = COALESCE($19, flex_extension_interval_mins),
           flex_day_base_paise = COALESCE($20, flex_day_base_paise),
           flex_night_base_paise = COALESCE($21, flex_night_base_paise),
           flex_day_ext_paise = COALESCE($22, flex_day_ext_paise),
           flex_night_ext_paise = COALESCE($23, flex_night_ext_paise),
           flex_timeline_enabled = COALESCE($24, flex_timeline_enabled),
           flex_bottom_sheet_enabled = COALESCE($25, flex_bottom_sheet_enabled),
           flex_price_breakdown_enabled = COALESCE($26, flex_price_breakdown_enabled),
           smart_gap_mode = COALESCE($27, smart_gap_mode),
           weekend_pricing_enabled = COALESCE($28, weekend_pricing_enabled),
           weekend_day_price_paise = COALESCE($29, weekend_day_price_paise),
           weekend_night_price_paise = COALESCE($30, weekend_night_price_paise),
           weekend_day_ext_paise = COALESCE($31, weekend_day_ext_paise),
           weekend_night_ext_paise = COALESCE($32, weekend_night_ext_paise),
           weekly_mode_enabled = COALESCE($33, weekly_mode_enabled),
           weekly_modes_json = COALESCE($34::jsonb, weekly_modes_json),
           advance_booking_enabled = COALESCE($35, advance_booking_enabled),
           advance_window_days = COALESCE($36, advance_window_days),
           allow_same_day = COALESCE($37, allow_same_day),
           min_advance_notice_mins = COALESCE($38, min_advance_notice_mins),
           daily_release_time = COALESCE($39, daily_release_time),
           show_fully_booked_dates = COALESCE($40, show_fully_booked_dates),
           show_remaining_availability = COALESCE($41, show_remaining_availability),
           show_holiday_info = COALESCE($42, show_holiday_info),
           show_promo_dates = COALESCE($43, show_promo_dates),
           hold_duration_mins = COALESCE($44, hold_duration_mins),
           cancellation_window_hours = COALESCE($45, cancellation_window_hours),
           reschedule_window_hours = COALESCE($46, reschedule_window_hours),
           online_payment_enabled = COALESCE($47, online_payment_enabled),
           pay_at_venue_enabled = COALESCE($48, pay_at_venue_enabled),
           advance_payment_enabled = COALESCE($49, advance_payment_enabled),
           deposit_type = COALESCE($50, deposit_type),
           deposit_value = COALESCE($51, deposit_value),
           coupons_enabled = COALESCE($52, coupons_enabled),
           whatsapp_confirmation_enabled = COALESCE($53, whatsapp_confirmation_enabled),
           qr_confirmation_enabled = COALESCE($54, qr_confirmation_enabled),
           mascot_visible = COALESCE($55, mascot_visible),
           mascot_animation_enabled = COALESCE($56, mascot_animation_enabled),
           mascot_image_url = COALESCE($57, mascot_image_url),
           updated_at = NOW()
       WHERE config_scope = 'DRAFT'
       RETURNING *`,
      [
        b.online_booking_enabled ?? null,
        b.manual_booking_enabled ?? null,
        b.booking_mode ?? null,
        b.operating_days ? JSON.stringify(b.operating_days) : null,
        b.open_time_mins ?? null,
        b.close_time_mins ?? null,
        b.closes_next_day ?? null,
        b.night_start_mins ?? null,
        b.night_end_mins ?? null,
        b.pricing_boundary_rule ?? null,
        b.fixed_duration_mins ?? null,
        b.fixed_gap_mins ?? null,
        b.fixed_multi_select ?? null,
        b.fixed_day_price_paise ?? null,
        b.fixed_night_price_paise ?? null,
        b.flex_min_duration_mins ?? null,
        b.flex_max_duration_mins ?? null,
        b.flex_start_interval_mins ?? null,
        b.flex_extension_interval_mins ?? null,
        b.flex_day_base_paise ?? null,
        b.flex_night_base_paise ?? null,
        b.flex_day_ext_paise ?? null,
        b.flex_night_ext_paise ?? null,
        b.flex_timeline_enabled ?? null,
        b.flex_bottom_sheet_enabled ?? null,
        b.flex_price_breakdown_enabled ?? null,
        b.smart_gap_mode ?? null,
        b.weekend_pricing_enabled ?? null,
        b.weekend_day_price_paise ?? null,
        b.weekend_night_price_paise ?? null,
        b.weekend_day_ext_paise ?? null,
        b.weekend_night_ext_paise ?? null,
        b.weekly_mode_enabled ?? null,
        b.weekly_modes_json ? JSON.stringify(b.weekly_modes_json) : null,
        b.advance_booking_enabled ?? null,
        b.advance_window_days ?? null,
        b.allow_same_day ?? null,
        b.min_advance_notice_mins ?? null,
        b.daily_release_time ?? null,
        b.show_fully_booked_dates ?? null,
        b.show_remaining_availability ?? null,
        b.show_holiday_info ?? null,
        b.show_promo_dates ?? null,
        b.hold_duration_mins ?? null,
        b.cancellation_window_hours ?? null,
        b.reschedule_window_hours ?? null,
        b.online_payment_enabled ?? null,
        b.pay_at_venue_enabled ?? null,
        b.advance_payment_enabled ?? null,
        b.deposit_type ?? null,
        b.deposit_value ?? null,
        b.coupons_enabled ?? null,
        b.whatsapp_confirmation_enabled ?? null,
        b.qr_confirmation_enabled ?? null,
        b.mascot_visible ?? null,
        b.mascot_animation_enabled ?? null,
        b.mascot_image_url ?? null,
      ]
    );

    res.json({ draft: rows[0] });
  } catch (err) {
    console.error("PUT /api/admin/turf/config/draft failed:", err);
    res.status(500).json({ error: "Failed to save Turf draft settings." });
  }
});

turfAdminRouter.post("/admin/turf/config/publish", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const {
      effectiveStrategy = "IMMEDIATE",
      effectiveDate = null,
      actor = "Super Admin",
      gst_mode,
      gst_percentage,
    } = req.body ?? {};

    await client.query("BEGIN");
    const draft = await getTurfConfig("DRAFT", client);
    const currentPub = await getTurfConfig("PUBLISHED", client);

    const ist = getIstNow();
    let modeEffectiveFrom: string | null = null;
    let previousMode: string | null = null;

    if (draft.booking_mode !== currentPub.booking_mode) {
      if (effectiveStrategy === "NEXT_DAY") {
        modeEffectiveFrom = addDaysToIso(ist.calendarDate, 1);
        previousMode = currentPub.booking_mode;
      } else if (effectiveStrategy === "CUSTOM_DATE" && effectiveDate) {
        modeEffectiveFrom = toDateIso(effectiveDate);
        previousMode = currentPub.booking_mode;
      }
    }

    const { rows: pubRows } = await client.query(
      `UPDATE turf_config AS p
       SET online_booking_enabled = d.online_booking_enabled,
           manual_booking_enabled = d.manual_booking_enabled,
           booking_mode = d.booking_mode,
           mode_effective_from = $1::date,
           previous_mode = $2,
           operating_days = d.operating_days,
           open_time_mins = d.open_time_mins,
           close_time_mins = d.close_time_mins,
           closes_next_day = d.closes_next_day,
           night_start_mins = d.night_start_mins,
           night_end_mins = d.night_end_mins,
           pricing_boundary_rule = d.pricing_boundary_rule,
           fixed_duration_mins = d.fixed_duration_mins,
           fixed_gap_mins = d.fixed_gap_mins,
           fixed_multi_select = d.fixed_multi_select,
           fixed_day_price_paise = d.fixed_day_price_paise,
           fixed_night_price_paise = d.fixed_night_price_paise,
           flex_min_duration_mins = d.flex_min_duration_mins,
           flex_max_duration_mins = d.flex_max_duration_mins,
           flex_start_interval_mins = d.flex_start_interval_mins,
           flex_extension_interval_mins = d.flex_extension_interval_mins,
           flex_day_base_paise = d.flex_day_base_paise,
           flex_night_base_paise = d.flex_night_base_paise,
           flex_day_ext_paise = d.flex_day_ext_paise,
           flex_night_ext_paise = d.flex_night_ext_paise,
           flex_timeline_enabled = d.flex_timeline_enabled,
           flex_bottom_sheet_enabled = d.flex_bottom_sheet_enabled,
           flex_price_breakdown_enabled = d.flex_price_breakdown_enabled,
           smart_gap_mode = d.smart_gap_mode,
           weekend_pricing_enabled = d.weekend_pricing_enabled,
           weekend_day_price_paise = d.weekend_day_price_paise,
           weekend_night_price_paise = d.weekend_night_price_paise,
           weekend_day_ext_paise = d.weekend_day_ext_paise,
           weekend_night_ext_paise = d.weekend_night_ext_paise,
           weekly_mode_enabled = d.weekly_mode_enabled,
           weekly_modes_json = d.weekly_modes_json,
           advance_booking_enabled = d.advance_booking_enabled,
           advance_window_days = d.advance_window_days,
           allow_same_day = d.allow_same_day,
           min_advance_notice_mins = d.min_advance_notice_mins,
           daily_release_time = d.daily_release_time,
           show_fully_booked_dates = d.show_fully_booked_dates,
           show_remaining_availability = d.show_remaining_availability,
           show_holiday_info = d.show_holiday_info,
           show_promo_dates = d.show_promo_dates,
           hold_duration_mins = d.hold_duration_mins,
           cancellation_window_hours = d.cancellation_window_hours,
           reschedule_window_hours = d.reschedule_window_hours,
           online_payment_enabled = d.online_payment_enabled,
           pay_at_venue_enabled = d.pay_at_venue_enabled,
           advance_payment_enabled = d.advance_payment_enabled,
           deposit_type = d.deposit_type,
           deposit_value = d.deposit_value,
           coupons_enabled = d.coupons_enabled,
           whatsapp_confirmation_enabled = d.whatsapp_confirmation_enabled,
           qr_confirmation_enabled = d.qr_confirmation_enabled,
           mascot_visible = d.mascot_visible,
           mascot_animation_enabled = d.mascot_animation_enabled,
           mascot_image_url = d.mascot_image_url,
           updated_at = NOW()
       FROM turf_config AS d
       WHERE p.config_scope = 'PUBLISHED' AND d.config_scope = 'DRAFT'
       RETURNING p.*`,
      [modeEffectiveFrom, previousMode]
    );

    // Sync integration_settings hold timer & pricing_configs base/peak/GST
    await client.query(
      `UPDATE integration_settings SET slot_lock_minutes = $1, updated_at = NOW()`,
      [draft.hold_duration_mins]
    );
    await client.query(
      `UPDATE pricing_configs
       SET base_rate = $1,
           peak_rate = $2,
           gst_mode = COALESCE($3, gst_mode),
           gst_percentage = COALESCE($4, gst_percentage),
           updated_at = NOW()
       WHERE service_slug = 'turf'`,
      [
        Math.round(draft.fixed_day_price_paise / 100),
        Math.round(draft.fixed_night_price_paise / 100),
        gst_mode || null,
        gst_percentage ?? null,
      ]
    );
    await client.query(
      `UPDATE facility_schedules
       SET open_hour = $1, close_hour = $2, slot_duration_mins = $3, peak_start_hour = $4, updated_at = NOW()
       WHERE service_slug = 'turf'`,
      [
        Math.floor(draft.open_time_mins / 60),
        Math.floor(draft.close_time_mins / 60),
        draft.fixed_duration_mins,
        Math.floor(draft.night_start_mins / 60),
      ]
    );

    await client.query("COMMIT");

    await logTurfAudit(actor, "PUBLISH_CONFIG", "turf_config", "PUBLISHED", {
      booking_mode: draft.booking_mode,
      effectiveStrategy,
      modeEffectiveFrom,
    });

    res.json({ published: pubRows[0], ok: true });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/turf/config/publish failed:", err);
    res.status(500).json({ error: "Failed to publish Turf configuration." });
  } finally {
    client.release();
  }
});

turfAdminRouter.post("/admin/turf/config/reset-draft", async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(
      `UPDATE turf_config AS d
       SET online_booking_enabled = p.online_booking_enabled,
           manual_booking_enabled = p.manual_booking_enabled,
           booking_mode = p.booking_mode,
           operating_days = p.operating_days,
           open_time_mins = p.open_time_mins,
           close_time_mins = p.close_time_mins,
           closes_next_day = p.closes_next_day,
           night_start_mins = p.night_start_mins,
           night_end_mins = p.night_end_mins,
           pricing_boundary_rule = p.pricing_boundary_rule,
           fixed_duration_mins = p.fixed_duration_mins,
           fixed_gap_mins = p.fixed_gap_mins,
           fixed_multi_select = p.fixed_multi_select,
           fixed_day_price_paise = p.fixed_day_price_paise,
           fixed_night_price_paise = p.fixed_night_price_paise,
           flex_min_duration_mins = p.flex_min_duration_mins,
           flex_max_duration_mins = p.flex_max_duration_mins,
           flex_start_interval_mins = p.flex_start_interval_mins,
           flex_extension_interval_mins = p.flex_extension_interval_mins,
           flex_day_base_paise = p.flex_day_base_paise,
           flex_night_base_paise = p.flex_night_base_paise,
           flex_day_ext_paise = p.flex_day_ext_paise,
           flex_night_ext_paise = p.flex_night_ext_paise,
           flex_timeline_enabled = p.flex_timeline_enabled,
           flex_bottom_sheet_enabled = p.flex_bottom_sheet_enabled,
           flex_price_breakdown_enabled = p.flex_price_breakdown_enabled,
           smart_gap_mode = p.smart_gap_mode,
           weekend_pricing_enabled = p.weekend_pricing_enabled,
           weekend_day_price_paise = p.weekend_day_price_paise,
           weekend_night_price_paise = p.weekend_night_price_paise,
           weekend_day_ext_paise = p.weekend_day_ext_paise,
           weekend_night_ext_paise = p.weekend_night_ext_paise,
           weekly_mode_enabled = p.weekly_mode_enabled,
           weekly_modes_json = p.weekly_modes_json,
           advance_booking_enabled = p.advance_booking_enabled,
           advance_window_days = p.advance_window_days,
           allow_same_day = p.allow_same_day,
           min_advance_notice_mins = p.min_advance_notice_mins,
           daily_release_time = p.daily_release_time,
           show_fully_booked_dates = p.show_fully_booked_dates,
           show_remaining_availability = p.show_remaining_availability,
           show_holiday_info = p.show_holiday_info,
           show_promo_dates = p.show_promo_dates,
           hold_duration_mins = p.hold_duration_mins,
           cancellation_window_hours = p.cancellation_window_hours,
           reschedule_window_hours = p.reschedule_window_hours,
           online_payment_enabled = p.online_payment_enabled,
           pay_at_venue_enabled = p.pay_at_venue_enabled,
           advance_payment_enabled = p.advance_payment_enabled,
           deposit_type = p.deposit_type,
           deposit_value = p.deposit_value,
           coupons_enabled = p.coupons_enabled,
           whatsapp_confirmation_enabled = p.whatsapp_confirmation_enabled,
           qr_confirmation_enabled = p.qr_confirmation_enabled,
           mascot_visible = p.mascot_visible,
           mascot_animation_enabled = p.mascot_animation_enabled,
           mascot_image_url = p.mascot_image_url,
           updated_at = NOW()
       FROM turf_config AS p
       WHERE d.config_scope = 'DRAFT' AND p.config_scope = 'PUBLISHED'
       RETURNING d.*`
    );
    res.json({ draft: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/turf/config/reset-draft failed:", err);
    res.status(500).json({ error: "Failed to reset draft." });
  }
});

turfAdminRouter.put("/admin/turf/sports/:slug", async (req: Request, res: Response) => {
  try {
    const { slug } = req.params;
    const b = req.body ?? {};
    const { rows } = await query(
      `UPDATE turf_sports
       SET name_en = COALESCE($1, name_en),
           name_ta = COALESCE($2, name_ta),
           description_en = COALESCE($3, description_en),
           description_ta = COALESCE($4, description_ta),
           format_label = COALESCE($5, format_label),
           surface_spec = COALESCE($6, surface_spec),
           dimensions = COALESCE($7, dimensions),
           equipment_note = COALESCE($8, equipment_note),
           image_url = COALESCE($9, image_url),
           ball_image_url = COALESCE($10, ball_image_url),
           accent_hex = COALESCE($11, accent_hex),
           is_active = COALESCE($12, is_active),
           sort_order = COALESCE($13, sort_order),
           updated_at = NOW()
       WHERE slug = $14
       RETURNING *`,
      [
        b.name_en ?? null,
        b.name_ta ?? null,
        b.description_en ?? null,
        b.description_ta ?? null,
        b.format_label ?? null,
        b.surface_spec ?? null,
        b.dimensions ?? null,
        b.equipment_note ?? null,
        b.image_url ?? null,
        b.ball_image_url ?? null,
        b.accent_hex ?? null,
        b.is_active ?? null,
        b.sort_order ?? null,
        slug,
      ]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Sport not found." });
      return;
    }
    await logTurfAudit("Super Admin", "UPDATE_SPORT", "turf_sports", String(slug), b);
    res.json({ sport: rows[0] });
  } catch (err) {
    console.error("PUT /api/admin/turf/sports/:slug failed:", err);
    res.status(500).json({ error: "Failed to update sport." });
  }
});

turfAdminRouter.get("/admin/turf/calendar", async (req: Request, res: Response) => {
  try {
    await expireStalePendingBookings();
    const ist = getIstNow();
    const monthParam = String(req.query.month || ist.calendarDate.slice(0, 7));
    const startDate = req.query.start ? toDateIso(req.query.start) : `${monthParam}-01`;
    const [y, m] = startDate.split("-").map(Number);
    const lastDayNum = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const endDate = req.query.end
      ? toDateIso(req.query.end)
      : `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(lastDayNum).padStart(2, "0")}`;

    const [cal, overridesRes, maintRes] = await Promise.all([
      getTurfCalendarSummary({ startDate, endDate, scope: "PUBLISHED", isAdmin: true }),
      query(
        `SELECT * FROM turf_calendar_overrides WHERE start_date <= $2::date AND end_date >= $1::date ORDER BY priority DESC, created_at DESC`,
        [startDate, endDate]
      ),
      query(
        `SELECT * FROM turf_maintenance_blocks WHERE is_active = TRUE AND start_date <= $2::date AND end_date >= $1::date ORDER BY created_at DESC`,
        [startDate, endDate]
      ),
    ]);

    const days = cal.days as Array<Record<string, number | string | boolean>>;
    const analytics = {
      totalReservations: days.reduce((s, d) => s + Number(d.confirmedCount || 0), 0),
      totalSellableSlots: days.reduce((s, d) => s + Number(d.totalSlots || 0), 0),
      availableSlots: days.reduce((s, d) => s + Number(d.availableSlots || 0), 0),
      totalOperatingHours: Number(
        (days.reduce((s, d) => s + Number(d.totalOperatingMins || 0), 0) / 60).toFixed(1)
      ),
      playableFlexHours: Number(
        (days.reduce((s, d) => s + Number(d.playableFlexMinutes || 0), 0) / 60).toFixed(1)
      ),
      avgOccupancyPct:
        days.length > 0
          ? Math.round(days.reduce((s, d) => s + Number(d.occupancyPct || 0), 0) / days.length)
          : 0,
      confirmedRevenuePaise: days.reduce((s, d) => s + Number(d.revenuePaise || 0), 0),
      collectedPaise: days.reduce((s, d) => s + Number(d.collectedPaise || 0), 0),
      pendingPaise: days.reduce((s, d) => s + Number(d.pendingPaise || 0), 0),
      cancelledBookings: days.reduce((s, d) => s + Number(d.cancelledCount || 0), 0),
    };

    res.json({
      ...cal,
      analytics,
      overrides: overridesRes.rows,
      maintenanceBlocks: maintRes.rows,
    });
  } catch (err) {
    console.error("GET /api/admin/turf/calendar failed:", err);
    res.status(500).json({ error: "Failed to load admin calendar." });
  }
});

turfAdminRouter.get("/admin/turf/day", async (req: Request, res: Response) => {
  try {
    await expireStalePendingBookings();
    const dateIso = toDateIso(req.query.date || getIstNow().calendarDate);
    const [avail, bookingsRes, overridesRes, maintRes] = await Promise.all([
      getTurfDayAvailability({ operatingDate: dateIso, scope: "PUBLISHED", isAdmin: true }),
      query(
        `SELECT b.*, q.qr_token, q.qr_status, q.scanned_at, q.scanned_by_admin
         FROM service_bookings b
         LEFT JOIN booking_qr_passes q ON q.booking_id = b.id
         WHERE b.service_slug = 'turf' AND b.booking_date = $1::date
         ORDER BY b.start_minute_offset ASC NULLS LAST, b.created_at DESC`,
        [dateIso]
      ),
      query(
        `SELECT * FROM turf_calendar_overrides WHERE start_date <= $1::date AND end_date >= $1::date ORDER BY priority DESC`,
        [dateIso]
      ),
      query(
        `SELECT * FROM turf_maintenance_blocks WHERE is_active = TRUE AND start_date <= $1::date AND end_date >= $1::date`,
        [dateIso]
      ),
    ]);

    const confirmed = bookingsRes.rows.filter((b) =>
      ["CONFIRMED", "CHECKED_IN"].includes(String(b.booking_status))
    );
    const revenuePaise = confirmed.reduce(
      (s, b) => s + Number(b.total_amount_paise ?? Math.round(Number(b.total_amount || 0) * 100)),
      0
    );
    const collectedPaise = confirmed.reduce(
      (s, b) => s + Number(b.amount_paid_paise ?? 0),
      0
    );

    res.json({
      ...avail,
      bookings: bookingsRes.rows,
      overrides: overridesRes.rows,
      maintenanceBlocks: maintRes.rows,
      dayFinance: {
        revenuePaise,
        collectedPaise,
        pendingPaise: Math.max(0, revenuePaise - collectedPaise),
        confirmedCount: confirmed.length,
        cancelledCount: bookingsRes.rows.filter((b) => b.booking_status === "CANCELLED").length,
      },
    });
  } catch (err) {
    console.error("GET /api/admin/turf/day failed:", err);
    res.status(500).json({ error: "Failed to load day details." });
  }
});

turfAdminRouter.get("/admin/turf/overrides", async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT * FROM turf_calendar_overrides ORDER BY start_date DESC, priority DESC, created_at DESC`
    );
    res.json({ overrides: rows });
  } catch (err) {
    console.error("GET /api/admin/turf/overrides failed:", err);
    res.status(500).json({ error: "Failed to fetch calendar rules." });
  }
});

turfAdminRouter.post("/admin/turf/overrides", async (req: Request, res: Response) => {
  try {
    const b = req.body ?? {};
    const startDate = toDateIso(b.start_date);
    const endDate = toDateIso(b.end_date || b.start_date);
    const weekdays = Array.isArray(b.weekdays_json) ? b.weekdays_json : [0, 1, 2, 3, 4, 5, 6];
    const ruleType = String(b.rule_type || "DATE_OVERRIDE");

    if (!b.rule_name || !startDate || !endDate) {
      res.status(400).json({ error: "rule_name, start_date, and end_date are required." });
      return;
    }

    // Conflict detection against existing rules of overlapping dates & weekdays
    if (!b.force) {
      const { rows: overlapping } = await query(
        `SELECT id, rule_name, rule_type, start_date, end_date, weekdays_json
         FROM turf_calendar_overrides
         WHERE is_visible = TRUE AND start_date <= $2::date AND end_date >= $1::date`,
        [startDate, endDate]
      );
      const conflicts = overlapping.filter((o) => {
        const oDays = Array.isArray(o.weekdays_json) ? o.weekdays_json : [0, 1, 2, 3, 4, 5, 6];
        return weekdays.some((d: number) => oDays.includes(d)) && o.id !== b.id;
      });
      if (conflicts.length > 0 && !b.allow_conflict) {
        res.status(409).json({
          conflict: true,
          message: `Overlaps with existing rule(s): ${conflicts.map((c) => c.rule_name).join(", ")}. Confirm to publish with priority override.`,
          conflicts,
        });
        return;
      }
    }

    // If closing dates, verify if confirmed bookings exist
    if (b.is_closed) {
      const { rows: existingB } = await query(
        `SELECT booking_reference, booking_date, start_time, end_time, customer_name
         FROM service_bookings
         WHERE service_slug = 'turf'
           AND booking_date >= $1::date AND booking_date <= $2::date
           AND booking_status IN ('CONFIRMED', 'CHECKED_IN', 'PENDING')`,
        [startDate, endDate]
      );
      if (existingB.length > 0 && !b.force) {
        res.status(409).json({
          conflict: true,
          message: `${existingB.length} active reservation(s) exist in this date range. Existing confirmed bookings will NOT be auto-cancelled.`,
          existingBookings: existingB,
        });
        return;
      }
    }

    const { rows } = await query(
      `INSERT INTO turf_calendar_overrides (
         rule_name, rule_type, start_date, end_date, weekdays_json, is_closed,
         open_time_mins, close_time_mins, booking_mode,
         day_price_paise, night_price_paise, day_ext_paise, night_ext_paise,
         offer_badge, offer_description, public_message, is_visible, priority, created_by
       )
       VALUES ($1, $2, $3::date, $4::date, $5::jsonb, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
       RETURNING *`,
      [
        b.rule_name,
        ruleType,
        startDate,
        endDate,
        JSON.stringify(weekdays),
        Boolean(b.is_closed),
        b.open_time_mins ?? null,
        b.close_time_mins ?? null,
        b.booking_mode || null,
        b.day_price_paise ?? null,
        b.night_price_paise ?? null,
        b.day_ext_paise ?? null,
        b.night_ext_paise ?? null,
        b.offer_badge || null,
        b.offer_description || null,
        b.public_message || null,
        b.is_visible !== false,
        Number(b.priority ?? (ruleType === "DATE_OVERRIDE" ? 40 : 20)),
        b.created_by || "Super Admin",
      ]
    );

    await logTurfAudit("Super Admin", "CREATE_OVERRIDE", "turf_calendar_overrides", rows[0].id, b);
    res.status(201).json({ override: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/turf/overrides failed:", err);
    res.status(500).json({ error: "Failed to save calendar override." });
  }
});

turfAdminRouter.delete("/admin/turf/overrides/:id", async (req: Request, res: Response) => {
  try {
    await query(`DELETE FROM turf_calendar_overrides WHERE id = $1::uuid`, [req.params.id]);
    await logTurfAudit("Super Admin", "DELETE_OVERRIDE", "turf_calendar_overrides", String(req.params.id), {});
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/turf/overrides/:id failed:", err);
    res.status(500).json({ error: "Failed to delete override." });
  }
});

turfAdminRouter.post("/admin/turf/bulk-calendar", async (req: Request, res: Response) => {
  try {
    const {
      action,
      startDate,
      endDate,
      weekdays = [0, 1, 2, 3, 4, 5, 6],
      specificDates = [],
      payload = {},
      previewOnly = true,
    } = req.body ?? {};

    const targetDates: string[] = [];
    if (Array.isArray(specificDates) && specificDates.length > 0) {
      for (const d of specificDates) targetDates.push(toDateIso(d));
    } else if (startDate && endDate) {
      let cur = toDateIso(startDate);
      const end = toDateIso(endDate);
      let guard = 0;
      while (cur <= end && guard < 120) {
        guard++;
        if (weekdays.includes(getWeekdayForIso(cur))) {
          targetDates.push(cur);
        }
        cur = addDaysToIso(cur, 1);
      }
    }

    if (targetDates.length === 0) {
      res.status(400).json({ error: "Select at least one valid date or range." });
      return;
    }

    const { rows: existingBookings } = await query(
      `SELECT id, booking_reference, booking_date, start_time, end_time, customer_name, sport_slug, booking_status
       FROM service_bookings
       WHERE service_slug = 'turf'
         AND booking_date = ANY($1::date[])
         AND booking_status IN ('CONFIRMED', 'CHECKED_IN', 'PENDING')`,
      [targetDates]
    );

    if (previewOnly) {
      res.json({
        preview: true,
        action,
        affectedDatesCount: targetDates.length,
        affectedDates: targetDates,
        affectedReservationsCount: existingBookings.length,
        existingReservations: existingBookings,
        warnings:
          existingBookings.length > 0
            ? [
                `${existingBookings.length} active reservation(s) exist on selected dates. Confirmed bookings will be preserved.`,
              ]
            : [],
      });
      return;
    }

    const resource = await getCanonicalTurfResource();

    if (action === "RESTORE_DEFAULT") {
      await query(
        `DELETE FROM turf_calendar_overrides WHERE start_date = ANY($1::date[]) AND end_date = ANY($1::date[])`,
        [targetDates]
      );
      await query(
        `UPDATE turf_maintenance_blocks SET is_active = FALSE WHERE start_date = ANY($1::date[]) AND end_date = ANY($1::date[])`,
        [targetDates]
      );
    } else if (action === "BLOCK_RANGE" && resource) {
      for (const d of targetDates) {
        await query(
          `INSERT INTO turf_maintenance_blocks (
             resource_id, block_scope, start_date, end_date, start_time_mins, end_time_mins,
             weekdays_json, reason, public_message, created_by
           )
           VALUES ($1, 'TIME_RANGE', $2::date, $2::date, $3, $4, '[0,1,2,3,4,5,6]'::jsonb, $5, $6, 'Super Admin Bulk')`,
          [
            resource.id,
            d,
            Number(payload.start_time_mins ?? 360),
            Number(payload.end_time_mins ?? 1560),
            payload.reason || "Bulk Maintenance Block",
            payload.public_message || payload.reason || "Blocked by management",
          ]
        );
      }
    } else {
      for (const d of targetDates) {
        await query(
          `INSERT INTO turf_calendar_overrides (
             rule_name, rule_type, start_date, end_date, weekdays_json, is_closed,
             open_time_mins, close_time_mins, booking_mode,
             day_price_paise, night_price_paise, day_ext_paise, night_ext_paise,
             offer_badge, offer_description, public_message, priority, created_by
           )
           VALUES ($1, $2, $3::date, $3::date, '[0,1,2,3,4,5,6]'::jsonb, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 30, 'Super Admin Bulk')`,
          [
            payload.rule_name || `Bulk ${action} (${d})`,
            action === "CLOSE_DATES" ? "CLOSURE" : action === "ADD_OFFER" ? "OFFER" : "DATE_OVERRIDE",
            d,
            action === "CLOSE_DATES",
            payload.open_time_mins ?? null,
            payload.close_time_mins ?? null,
            payload.booking_mode || null,
            payload.day_price_paise ?? null,
            payload.night_price_paise ?? null,
            payload.day_ext_paise ?? null,
            payload.night_ext_paise ?? null,
            payload.offer_badge || null,
            payload.offer_description || null,
            payload.public_message || null,
          ]
        );
      }
    }

    await logTurfAudit("Super Admin", "BULK_CALENDAR", "turf_calendar", null, {
      action,
      targetDates,
      payload,
    });

    res.json({
      ok: true,
      affectedDatesCount: targetDates.length,
      preservedReservationsCount: existingBookings.length,
    });
  } catch (err) {
    console.error("POST /api/admin/turf/bulk-calendar failed:", err);
    res.status(500).json({ error: "Failed to apply bulk calendar changes." });
  }
});

// Maintenance Blocks
turfAdminRouter.get("/admin/turf/maintenance", async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT * FROM turf_maintenance_blocks WHERE is_active = TRUE ORDER BY start_date ASC, start_time_mins ASC`
    );
    res.json({ blocks: rows });
  } catch (err) {
    console.error("GET /api/admin/turf/maintenance failed:", err);
    res.status(500).json({ error: "Failed to load maintenance blocks." });
  }
});

turfAdminRouter.post("/admin/turf/maintenance", async (req: Request, res: Response) => {
  try {
    const b = req.body ?? {};
    const resource = await getCanonicalTurfResource();
    if (!resource) {
      res.status(500).json({ error: "Canonical turf resource missing." });
      return;
    }

    const startDate = toDateIso(b.start_date);
    const endDate = toDateIso(b.end_date || b.start_date);
    const startTimeMins = Number(b.start_time_mins ?? 360);
    const endTimeMins = Number(b.end_time_mins ?? 1560);
    const weekdays = Array.isArray(b.weekdays_json) ? b.weekdays_json : [0, 1, 2, 3, 4, 5, 6];

    if (!startDate || endTimeMins <= startTimeMins) {
      res.status(400).json({ error: "Valid start_date and time range are required." });
      return;
    }

    // Check for overlapping active bookings across all dates in range
    const conflicts: unknown[] = [];
    let cur = startDate;
    let guard = 0;
    while (cur <= endDate && guard < 90) {
      guard++;
      if (weekdays.includes(getWeekdayForIso(cur))) {
        const sTs = offsetToIstTimestamp(cur, startTimeMins);
        const eTs = offsetToIstTimestamp(cur, endTimeMins);
        const { rows: ov } = await query(
          `SELECT sb.booking_reference, sb.customer_name, sb.sport_slug, sb.booking_date, sb.start_time, sb.end_time
           FROM booking_slots bs
           JOIN service_bookings sb ON sb.id = bs.booking_id
           WHERE bs.resource_id = $1
             AND bs.slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN')
             AND bs.start_at < $3::timestamptz AND bs.end_at > $2::timestamptz`,
          [resource.id, sTs.iso, eTs.iso]
        );
        conflicts.push(...ov);
      }
      cur = addDaysToIso(cur, 1);
    }

    if (conflicts.length > 0 && !b.force) {
      res.status(409).json({
        conflict: true,
        error: `Cannot block: ${conflicts.length} active reservation(s) overlap this window. Cancel or reschedule them first.`,
        conflicts,
      });
      return;
    }

    const { rows } = await query(
      `INSERT INTO turf_maintenance_blocks (
         resource_id, block_scope, start_date, end_date, start_time_mins, end_time_mins,
         weekdays_json, reason, internal_notes, public_message, created_by
       )
       VALUES ($1, $2, $3::date, $4::date, $5, $6, $7::jsonb, $8, $9, $10, $11)
       RETURNING *`,
      [
        resource.id,
        b.block_scope || "TIME_RANGE",
        startDate,
        endDate,
        startTimeMins,
        endTimeMins,
        JSON.stringify(weekdays),
        b.reason || "Turf Maintenance",
        b.internal_notes || null,
        b.public_message || b.reason || "Turf Maintenance",
        b.created_by || "Super Admin",
      ]
    );

    await logTurfAudit("Super Admin", "CREATE_MAINTENANCE", "turf_maintenance_blocks", rows[0].id, b);
    res.status(201).json({ block: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/turf/maintenance failed:", err);
    res.status(500).json({ error: "Failed to create maintenance block." });
  }
});

turfAdminRouter.delete("/admin/turf/maintenance/:id", async (req: Request, res: Response) => {
  try {
    await query(`UPDATE turf_maintenance_blocks SET is_active = FALSE WHERE id = $1::uuid`, [
      req.params.id,
    ]);
    await logTurfAudit("Super Admin", "UNBLOCK_MAINTENANCE", "turf_maintenance_blocks", String(req.params.id), {});
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/turf/maintenance/:id failed:", err);
    res.status(500).json({ error: "Failed to unblock maintenance." });
  }
});

// Manual Reception Booking (with discount, partial/full collection, shared availability)
turfAdminRouter.post("/admin/turf/manual-booking", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const b = req.body ?? {};
    const resource = await getCanonicalTurfResource(client);
    if (!resource) {
      res.status(500).json({ error: "Canonical turf resource missing." });
      return;
    }
    if (!b.customer_name || !b.customer_phone || !b.booking_date) {
      res.status(400).json({ error: "customer_name, customer_phone, and booking_date are required." });
      return;
    }

    const startOffset = Number(b.start_offset);
    const endOffset = Number(b.end_offset);
    const durationMins = Number(b.duration_mins || (endOffset - startOffset));
    const operatingDate = toDateIso(b.booking_date);
    const startTs = offsetToIstTimestamp(operatingDate, startOffset);
    const endTs = offsetToIstTimestamp(operatingDate, startOffset + durationMins);

    const payMethodRaw = String(b.payment_method || "CASH").toUpperCase();
    const paymentMethod = (
      ["CASH", "UPI", "CARD", "RAZORPAY", "PAY_AT_VENUE"].includes(payMethodRaw)
        ? payMethodRaw
        : "CASH"
    ) as "CASH" | "UPI" | "CARD" | "RAZORPAY" | "PAY_AT_VENUE";

    await client.query("BEGIN");
    const result = await createUnifiedBookingTransaction(client, {
      source: "MANUAL",
      is_admin: true,
      allow_past: Boolean(b.allow_past),
      customer_name: String(b.customer_name),
      customer_phone: String(b.customer_phone),
      customer_email: b.customer_email || null,
      service_slug: "turf",
      sport_slug: String(b.sport_slug || "football"),
      team_name: b.team_name || null,
      booking_notes: b.booking_notes || null,
      internal_notes: b.internal_notes || null,
      manual_discount_paise: Number(b.manual_discount_paise || 0),
      amount_paid_paise:
        b.amount_paid_paise !== undefined ? Number(b.amount_paid_paise) : undefined,
      coupon_code: b.coupon_code || null,
      payment_method: paymentMethod,
      created_by: b.staff_name || "Reception Desk",
      slots: [
        {
          resource_id: resource.id,
          booking_date: operatingDate,
          start_time: startTs.hhmm,
          end_time: endTs.hhmm,
          start_offset: startOffset,
          end_offset: startOffset + durationMins,
          duration_mins: durationMins,
          guest_count: 1,
        },
      ],
    });
    await client.query("COMMIT");

    if (result.qr_pass?.qr_token) {
      void dispatchWhatsAppConfirmation({
        phone: result.booking.customer_phone,
        customer_name: result.booking.customer_name,
        booking_reference: result.booking.booking_reference,
        service_slug: "turf",
        booking_date: operatingDate,
        start_time: result.booking.start_time,
        qr_token: result.qr_pass.qr_token,
        total_amount: result.booking.total_amount,
      });
    }

    await logTurfAudit(b.staff_name || "Reception Desk", "MANUAL_BOOKING", "service_bookings", result.booking.id, {
      booking_reference: result.booking.booking_reference,
      sport_slug: b.sport_slug,
      operatingDate,
    });

    res.status(201).json({
      booking: result.booking,
      qr_pass: result.qr_pass,
      slots: result.slots,
    });
  } catch (err: unknown) {
    await client.query("ROLLBACK").catch(() => {});
    if (err instanceof BookingConflictError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error("POST /api/admin/turf/manual-booking failed:", err);
    res.status(500).json({ error: "Failed to create manual booking." });
  } finally {
    client.release();
  }
});

// Reschedule, Internal Notes & Collect Balance
turfAdminRouter.post("/admin/turf/bookings/:id/reschedule", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { operatingDate, startOffset, durationMins, staffName = "Super Admin" } = req.body ?? {};
    if (!operatingDate || startOffset == null || !durationMins) {
      res.status(400).json({ error: "operatingDate, startOffset, and durationMins are required." });
      return;
    }

    const dateIso = toDateIso(operatingDate);
    const sOff = Number(startOffset);
    const dur = Number(durationMins);
    const eOff = sOff + dur;
    const sTs = offsetToIstTimestamp(dateIso, sOff);
    const eTs = offsetToIstTimestamp(dateIso, eOff);

    await client.query("BEGIN");
    const { rows: bRows } = await client.query(
      `SELECT * FROM service_bookings WHERE id = $1::uuid FOR UPDATE`,
      [id]
    );
    if (bRows.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Booking not found." });
      return;
    }
    const booking = bRows[0];
    if (["CANCELLED", "EXPIRED", "CHECKED_IN"].includes(booking.booking_status)) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: `Cannot reschedule booking with status ${booking.booking_status}.` });
      return;
    }

    // Lock canonical turf resource and check overlaps excluding this booking
    await client.query(`SELECT id FROM service_resources WHERE id = $1 FOR UPDATE`, [
      booking.resource_id,
    ]);
    const { rows: overlaps } = await client.query(
      `SELECT id FROM booking_slots
       WHERE resource_id = $1
         AND booking_id != $2::uuid
         AND slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'BLOCKED_ADMIN')
         AND start_at < $4::timestamptz AND end_at > $3::timestamptz
       LIMIT 1`,
      [booking.resource_id, id, sTs.iso, eTs.iso]
    );
    if (overlaps.length > 0) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "This timing has just been booked. Choose another time." });
      return;
    }

    const { rows: updated } = await client.query(
      `UPDATE service_bookings
       SET booking_date = $2::date,
           start_time = $3,
           end_time = $4,
           start_minute_offset = $5,
           end_minute_offset = $6,
           start_at = $7::timestamptz,
           end_at = $8::timestamptz,
           duration_mins = $9
       WHERE id = $1::uuid
       RETURNING *`,
      [id, dateIso, sTs.hhmm, eTs.hhmm, sOff, eOff, sTs.iso, eTs.iso, dur]
    );
    await client.query(
      `UPDATE booking_slots
       SET booking_date = $2::date,
           start_time = $3,
           end_time = $4,
           start_minute_offset = $5,
           end_minute_offset = $6,
           start_at = $7::timestamptz,
           end_at = $8::timestamptz,
           updated_at = NOW()
       WHERE booking_id = $1::uuid`,
      [id, dateIso, sTs.hhmm, eTs.hhmm, sOff, eOff, sTs.iso, eTs.iso]
    );
    await client.query("COMMIT");

    await logTurfAudit(staffName, "RESCHEDULE_BOOKING", "service_bookings", String(id), {
      dateIso,
      start: sTs.hhmm,
      end: eTs.hhmm,
    });

    res.json({ booking: updated[0] });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/turf/bookings/:id/reschedule failed:", err);
    res.status(500).json({ error: "Failed to reschedule booking." });
  } finally {
    client.release();
  }
});

turfAdminRouter.post("/admin/turf/bookings/:id/collect-balance", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { amount_paise, payment_method = "CASH", internal_notes } = req.body ?? {};
    const { rows } = await query(
      `UPDATE service_bookings
       SET amount_paid_paise = LEAST(COALESCE(total_amount_paise, ROUND(total_amount * 100)::int), COALESCE(amount_paid_paise, 0) + $2),
           balance_amount_paise = GREATEST(0, COALESCE(total_amount_paise, ROUND(total_amount * 100)::int) - (COALESCE(amount_paid_paise, 0) + $2)),
           payment_status = CASE
             WHEN COALESCE(amount_paid_paise, 0) + $2 >= COALESCE(total_amount_paise, ROUND(total_amount * 100)::int) THEN 'PAID'
             ELSE 'PARTIAL'
           END,
           payment_method = COALESCE($3, payment_method),
           internal_notes = COALESCE($4, internal_notes)
       WHERE id = $1::uuid
       RETURNING *`,
      [id, Math.max(0, Number(amount_paise || 0)), payment_method, internal_notes ?? null]
    );
    res.json({ booking: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/turf/bookings/:id/collect-balance failed:", err);
    res.status(500).json({ error: "Failed to update payment collection." });
  }
});

// Recurring & Monthly Team Bookings
function computeRecurringDates(
  startDate: string,
  endDate: string,
  recurrenceType: string,
  weekdays: number[]
): string[] {
  const dates: string[] = [];
  let cur = startDate;
  let guard = 0;
  const startDayOfMonth = Number(startDate.slice(8, 10));
  while (cur <= endDate && guard < 180) {
    guard++;
    const wd = getWeekdayForIso(cur);
    if (recurrenceType === "DAILY") {
      dates.push(cur);
    } else if (recurrenceType === "MONTHLY") {
      if (Number(cur.slice(8, 10)) === startDayOfMonth) dates.push(cur);
    } else {
      if (weekdays.includes(wd)) dates.push(cur);
    }
    cur = addDaysToIso(cur, 1);
  }
  return dates;
}

turfAdminRouter.get("/admin/turf/recurring", async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT r.*,
              (SELECT COUNT(*)::int FROM service_bookings sb WHERE sb.recurring_id = r.id AND sb.booking_status IN ('CONFIRMED','CHECKED_IN')) AS active_occurrences,
              (SELECT COUNT(*)::int FROM service_bookings sb WHERE sb.recurring_id = r.id AND sb.booking_status = 'CANCELLED') AS cancelled_occurrences
       FROM turf_recurring_bookings r
       ORDER BY r.created_at DESC`
    );
    res.json({ series: rows });
  } catch (err) {
    console.error("GET /api/admin/turf/recurring failed:", err);
    res.status(500).json({ error: "Failed to load recurring bookings." });
  }
});

turfAdminRouter.post("/admin/turf/recurring/preview", async (req: Request, res: Response) => {
  try {
    const b = req.body ?? {};
    const resource = await getCanonicalTurfResource();
    if (!resource) {
      res.status(500).json({ error: "Canonical turf resource missing." });
      return;
    }

    const startDate = toDateIso(b.start_date);
    const endDate = toDateIso(b.end_date);
    const recurrenceType = String(b.recurrence_type || "WEEKLY").toUpperCase();
    const weekdays = Array.isArray(b.weekdays_json) ? b.weekdays_json : [1, 3, 5];
    const startTimeMins = Number(b.start_time_mins);
    const endTimeMins = Number(b.end_time_mins);
    const dates = computeRecurringDates(startDate, endDate, recurrenceType, weekdays);

    const availableDates: Array<{ date: string; startLabel: string; endLabel: string }> = [];
    const conflictingDates: Array<{ date: string; reason: string }> = [];

    for (const d of dates) {
      const sTs = offsetToIstTimestamp(d, startTimeMins);
      const eTs = offsetToIstTimestamp(d, endTimeMins);
      const { rows: ov } = await query(
        `SELECT bs.slot_status, sb.booking_reference, sb.sport_slug, sb.customer_name
         FROM booking_slots bs
         LEFT JOIN service_bookings sb ON sb.id = bs.booking_id
         WHERE bs.resource_id = $1
           AND bs.slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'BLOCKED_ADMIN')
           AND bs.start_at < $3::timestamptz AND bs.end_at > $2::timestamptz
         LIMIT 1`,
        [resource.id, sTs.iso, eTs.iso]
      );
      if (ov.length > 0) {
        conflictingDates.push({
          date: d,
          reason: ov[0].booking_reference
            ? `Booked (${ov[0].booking_reference} · ${ov[0].sport_slug || "turf"})`
            : "Maintenance / Hold",
        });
      } else {
        availableDates.push({
          date: d,
          startLabel: formatOffset12h(startTimeMins),
          endLabel: formatOffset12h(endTimeMins),
        });
      }
    }

    res.json({
      totalCandidates: dates.length,
      availableDates,
      conflictingDates,
    });
  } catch (err) {
    console.error("POST /api/admin/turf/recurring/preview failed:", err);
    res.status(500).json({ error: "Failed to preview recurring occurrences." });
  }
});

turfAdminRouter.post("/admin/turf/recurring", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const b = req.body ?? {};
    const resource = await getCanonicalTurfResource(client);
    if (!resource) {
      res.status(500).json({ error: "Canonical turf resource missing." });
      return;
    }

    const eligibleDates: string[] = Array.isArray(b.eligible_dates) ? b.eligible_dates.map(toDateIso) : [];
    if (!b.customer_name || !b.customer_phone || eligibleDates.length === 0) {
      res.status(400).json({ error: "customer_name, customer_phone, and at least one eligible date are required." });
      return;
    }

    const startTimeMins = Number(b.start_time_mins);
    const endTimeMins = Number(b.end_time_mins);
    const durationMins = endTimeMins - startTimeMins;
    const sessionPricePaise = Number(b.session_price_paise || 80000);
    const discountPaise = Number(b.discount_paise || 0);
    const totalAmountPaise = Math.max(0, sessionPricePaise * eligibleDates.length - discountPaise);
    const advancePaise = Math.max(0, Number(b.advance_received_paise || 0));
    const balancePaise = Math.max(0, totalAmountPaise - advancePaise);
    const seriesRef = `POR-REC-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    await client.query("BEGIN");
    const { rows: seriesRows } = await client.query(
      `INSERT INTO turf_recurring_bookings (
         series_ref, resource_id, sport_slug, customer_name, customer_phone, team_name,
         recurrence_type, start_date, end_date, weekdays_json, start_time_mins, end_time_mins,
         session_price_paise, discount_paise, total_amount_paise, advance_received_paise, balance_paise,
         payment_status, notes, created_by
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::date,$9::date,$10::jsonb,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
       RETURNING *`,
      [
        seriesRef,
        resource.id,
        b.sport_slug || "football",
        b.customer_name,
        b.customer_phone,
        b.team_name || null,
        b.recurrence_type || "WEEKLY",
        toDateIso(b.start_date || eligibleDates[0]),
        toDateIso(b.end_date || eligibleDates[eligibleDates.length - 1]),
        JSON.stringify(b.weekdays_json || [1, 3, 5]),
        startTimeMins,
        endTimeMins,
        sessionPricePaise,
        discountPaise,
        totalAmountPaise,
        advancePaise,
        balancePaise,
        balancePaise === 0 ? "PAID" : advancePaise > 0 ? "PARTIAL" : "PENDING",
        b.notes || null,
        b.staff_name || "Super Admin",
      ]
    );
    const series = seriesRows[0];

    const createdBookings = [];
    const perSessionPaid = Math.floor(advancePaise / eligibleDates.length);
    for (const d of eligibleDates) {
      const sTs = offsetToIstTimestamp(d, startTimeMins);
      const eTs = offsetToIstTimestamp(d, endTimeMins);
      const result = await createUnifiedBookingTransaction(client, {
        source: "RECURRING",
        is_admin: true,
        allow_past: false,
        customer_name: b.customer_name,
        customer_phone: b.customer_phone,
        service_slug: "turf",
        sport_slug: b.sport_slug || "football",
        team_name: b.team_name || null,
        booking_notes: b.notes || `Recurring Series ${seriesRef}`,
        recurring_id: series.id,
        amount_paid_paise: perSessionPaid,
        payment_method: "CASH",
        created_by: b.staff_name || "Super Admin",
        slots: [
          {
            resource_id: resource.id,
            booking_date: d,
            start_time: sTs.hhmm,
            end_time: eTs.hhmm,
            start_offset: startTimeMins,
            end_offset: endTimeMins,
            duration_mins: durationMins,
            guest_count: 1,
          },
        ],
      });
      createdBookings.push(result.booking);
    }

    await client.query("COMMIT");
    await logTurfAudit(b.staff_name || "Super Admin", "CREATE_RECURRING", "turf_recurring_bookings", series.id, {
      seriesRef,
      count: createdBookings.length,
    });
    res.status(201).json({ series, createdCount: createdBookings.length, bookings: createdBookings });
  } catch (err: unknown) {
    await client.query("ROLLBACK").catch(() => {});
    if (err instanceof BookingConflictError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error("POST /api/admin/turf/recurring failed:", err);
    res.status(500).json({ error: "Failed to create recurring series." });
  } finally {
    client.release();
  }
});

turfAdminRouter.post("/admin/turf/recurring/:id/cancel-future", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const todayIso = getIstNow().calendarDate;
    await client.query("BEGIN");
    await client.query(`UPDATE turf_recurring_bookings SET status = 'CANCELLED' WHERE id = $1::uuid`, [id]);
    const { rows: cancelledBookings } = await client.query(
      `UPDATE service_bookings
       SET booking_status = 'CANCELLED', cancelled_at = NOW(), cancellation_reason = 'Recurring series future occurrences cancelled'
       WHERE recurring_id = $1::uuid AND booking_date >= $2::date AND booking_status IN ('CONFIRMED', 'PENDING')
       RETURNING id`,
      [id, todayIso]
    );
    const ids = cancelledBookings.map((r) => r.id);
    if (ids.length > 0) {
      await client.query(
        `UPDATE booking_slots SET slot_status = 'CANCELLED', updated_at = NOW() WHERE booking_id = ANY($1::uuid[])`,
        [ids]
      );
      await client.query(
        `UPDATE booking_qr_passes SET qr_status = 'REVOKED' WHERE booking_id = ANY($1::uuid[])`,
        [ids]
      );
    }
    await client.query("COMMIT");
    res.json({ ok: true, cancelledOccurrences: ids.length });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/turf/recurring/:id/cancel-future failed:", err);
    res.status(500).json({ error: "Failed to cancel future occurrences." });
  } finally {
    client.release();
  }
});

// Customers, Reports, Media & WhatsApp Template
turfAdminRouter.get("/admin/turf/customers", async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT customer_phone AS phone,
              MAX(customer_name) AS name,
              MAX(customer_email) AS email,
              MAX(team_name) AS team_name,
              MODE() WITHIN GROUP (ORDER BY COALESCE(sport_slug, 'football')) AS favorite_sport,
              COUNT(*)::int AS total_bookings,
              COUNT(*) FILTER (WHERE booking_status IN ('CONFIRMED', 'CHECKED_IN'))::int AS confirmed_bookings,
              COALESCE(SUM(total_amount_paise) FILTER (WHERE booking_status IN ('CONFIRMED', 'CHECKED_IN')), 0)::bigint AS total_spent_paise,
              COALESCE(SUM(balance_amount_paise) FILTER (WHERE booking_status IN ('CONFIRMED', 'CHECKED_IN')), 0)::bigint AS pending_balance_paise,
              MAX(booking_date) AS last_booking_date
       FROM service_bookings
       WHERE service_slug = 'turf' AND customer_phone != ''
       GROUP BY customer_phone
       ORDER BY last_booking_date DESC NULLS LAST, total_bookings DESC
       LIMIT 200`
    );
    res.json({ customers: rows });
  } catch (err) {
    console.error("GET /api/admin/turf/customers failed:", err);
    res.status(500).json({ error: "Failed to load turf customers." });
  }
});

turfAdminRouter.get("/admin/turf/reports", async (req: Request, res: Response) => {
  try {
    const ist = getIstNow();
    const startDate = req.query.start ? toDateIso(req.query.start) : addDaysToIso(ist.calendarDate, -30);
    const endDate = req.query.end ? toDateIso(req.query.end) : addDaysToIso(ist.calendarDate, 30);

    const [bySportRes, bySourceRes, byDayRes, auditRes] = await Promise.all([
      query(
        `SELECT COALESCE(sport_slug, 'football') AS sport_slug,
                COUNT(*)::int AS bookings_count,
                COALESCE(SUM(duration_mins), 0)::int AS total_mins,
                COALESCE(SUM(total_amount_paise), 0)::bigint AS revenue_paise
         FROM service_bookings
         WHERE service_slug = 'turf'
           AND booking_status IN ('CONFIRMED', 'CHECKED_IN')
           AND booking_date >= $1::date AND booking_date <= $2::date
         GROUP BY COALESCE(sport_slug, 'football')`,
        [startDate, endDate]
      ),
      query(
        `SELECT source,
                COUNT(*)::int AS bookings_count,
                COALESCE(SUM(total_amount_paise), 0)::bigint AS revenue_paise
         FROM service_bookings
         WHERE service_slug = 'turf'
           AND booking_status IN ('CONFIRMED', 'CHECKED_IN')
           AND booking_date >= $1::date AND booking_date <= $2::date
         GROUP BY source`,
        [startDate, endDate]
      ),
      query(
        `SELECT booking_date::text AS date,
                COUNT(*)::int AS bookings_count,
                COALESCE(SUM(total_amount_paise), 0)::bigint AS revenue_paise
         FROM service_bookings
         WHERE service_slug = 'turf'
           AND booking_status IN ('CONFIRMED', 'CHECKED_IN')
           AND booking_date >= $1::date AND booking_date <= $2::date
         GROUP BY booking_date
         ORDER BY booking_date ASC`,
        [startDate, endDate]
      ),
      query(`SELECT * FROM turf_audit_logs ORDER BY created_at DESC LIMIT 50`),
    ]);

    res.json({
      startDate,
      endDate,
      bySport: bySportRes.rows,
      bySource: bySourceRes.rows,
      byDay: byDayRes.rows,
      auditLogs: auditRes.rows,
    });
  } catch (err) {
    console.error("GET /api/admin/turf/reports failed:", err);
    res.status(500).json({ error: "Failed to load reports." });
  }
});

turfAdminRouter.get("/admin/turf/media", async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(`SELECT * FROM media_assets ORDER BY created_at DESC`);
    res.json({ assets: rows });
  } catch (err) {
    console.error("GET /api/admin/turf/media failed:", err);
    res.status(500).json({ error: "Failed to load media library." });
  }
});

turfAdminRouter.post("/admin/turf/media", async (req: Request, res: Response) => {
  try {
    const { url, filename, section_tag = "turf", alt_text = "", is_protected = false } = req.body ?? {};
    if (!url || !filename) {
      res.status(400).json({ error: "url and filename are required." });
      return;
    }
    const { rows } = await query(
      `INSERT INTO media_assets (url, filename, section_tag, alt_text, is_protected)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (url) DO UPDATE SET alt_text = EXCLUDED.alt_text, section_tag = EXCLUDED.section_tag
       RETURNING *`,
      [url, filename, section_tag, alt_text, Boolean(is_protected)]
    );
    res.status(201).json({ asset: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/turf/media failed:", err);
    res.status(500).json({ error: "Failed to save media record." });
  }
});

turfAdminRouter.delete("/admin/turf/media/:id", async (req: Request, res: Response) => {
  try {
    const { rows: found } = await query(`SELECT * FROM media_assets WHERE id = $1::uuid LIMIT 1`, [
      req.params.id,
    ]);
    if (found.length === 0) {
      res.status(404).json({ error: "Asset not found." });
      return;
    }
    const asset = found[0];
    if (asset.is_protected) {
      res.status(409).json({ error: "This shared media asset is protected against deletion." });
      return;
    }
    // Check if still referenced by turf_sports, turf_config, or cms_sections
    const [spRef, cfgRef, cmsRef] = await Promise.all([
      query(`SELECT slug FROM turf_sports WHERE image_url = $1 OR ball_image_url = $1 LIMIT 1`, [asset.url]),
      query(`SELECT id FROM turf_config WHERE mascot_image_url = $1 LIMIT 1`, [asset.url]),
      query(`SELECT page_key, section_key FROM cms_sections WHERE content_json::text LIKE $1 LIMIT 1`, [`%${asset.url}%`]),
    ]);
    if (spRef.rows.length > 0 || cfgRef.rows.length > 0 || cmsRef.rows.length > 0) {
      res.status(409).json({
        error: "Cannot delete: this media asset is actively used in Turf Sports, Mascot, or CMS sections. Remove it from those sections first.",
      });
      return;
    }
    await query(`DELETE FROM media_assets WHERE id = $1::uuid`, [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/turf/media/:id failed:", err);
    res.status(500).json({ error: "Failed to delete media asset." });
  }
});

turfAdminRouter.put("/admin/turf/whatsapp-template", async (req: Request, res: Response) => {
  try {
    const { body_text, template_key = "BOOKING_QR_CONFIRMATION", dispatch_mode } = req.body ?? {};
    if (body_text) {
      await query(
        `INSERT INTO whatsapp_templates (service_slug, template_key, body_text, updated_at)
         VALUES ('turf', $1, $2, NOW())
         ON CONFLICT (service_slug, template_key) DO UPDATE SET body_text = EXCLUDED.body_text, updated_at = NOW()`,
        [template_key, body_text]
      );
    }
    if (dispatch_mode) {
      await query(`UPDATE integration_settings SET whatsapp_dispatch_mode = $1, updated_at = NOW()`, [
        dispatch_mode,
      ]);
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("PUT /api/admin/turf/whatsapp-template failed:", err);
    res.status(500).json({ error: "Failed to save WhatsApp template." });
  }
});
