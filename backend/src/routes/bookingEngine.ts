import crypto from "node:crypto";
import { Request, Response, Router } from "express";
import type { PoolClient } from "pg";
import { pool, query } from "../db";
import { getAuthenticatedUserId } from "./auth";
import { isFacilityVisitOnly, VISIT_ONLY_ERROR_BODY } from "../services/facilityCapabilities";
import {
  BookingConflictError,
  SlotRequestItem,
  computeSlotPrice,
  confirmBookingAndIssueQr,
  createUnifiedBookingTransaction,
  dispatchWhatsAppConfirmation,
  expireStalePendingBookings,
  formatTime12h,
  generateTimeWindows,
  getIstParts,
  hoursUntilSlotIst,
  isSlotPastIst,
  normalizePhone,
  parseTimeToMinutes,
  pushPlaySpotsSync,
  toDateIso,
} from "../services/bookingHelpers";

export const bookingEngineRouter = Router();

// 1. Live Slots & Pricing (Auto-expires stale 10-min PENDING holds first)
bookingEngineRouter.get("/services/:serviceSlug/slots", async (req: Request, res: Response) => {
  try {
    const { serviceSlug } = req.params;
    if (await isFacilityVisitOnly(String(serviceSlug))) {
      res.status(400).json({ ...VISIT_ONLY_ERROR_BODY, slots: [] });
      return;
    }
    const requestedDate = String(req.query.date || getIstParts().dateStr).slice(0, 10);
    const resourceIdFilter = req.query.resourceId ? String(req.query.resourceId) : null;

    await expireStalePendingBookings();

    const [schedRes, resourcesRes, pricingRes, activeSlotsRes, couponsRes] = await Promise.all([
      query(`SELECT * FROM facility_schedules WHERE service_slug = $1 LIMIT 1`, [serviceSlug]),
      query(
        `SELECT * FROM service_resources
         WHERE service_slug = $1 AND is_active = TRUE
         ORDER BY id ASC`,
        [serviceSlug]
      ),
      query(`SELECT * FROM pricing_configs WHERE service_slug = $1 LIMIT 1`, [serviceSlug]),
      query(
        `SELECT bs.*, sb.source, sb.booking_reference, sb.customer_name, sb.customer_phone, sb.external_booking_id
         FROM booking_slots bs
         LEFT JOIN service_bookings sb ON sb.id = bs.booking_id
         WHERE bs.service_slug = $1
           AND bs.booking_date = $2::date
           AND bs.slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'BLOCKED_ADMIN')`,
        [serviceSlug, requestedDate]
      ),
      query(
        `SELECT code, discount_type, discount_value, min_amount, max_discount
         FROM coupons
         WHERE is_active = TRUE
           AND (expires_at IS NULL OR expires_at > NOW())
           AND (service_slug IS NULL OR service_slug = $1)
         ORDER BY code ASC`,
        [serviceSlug]
      ),
    ]);

    const schedule = schedRes.rows[0] || {
      service_slug: serviceSlug,
      mode: serviceSlug === "pool" || serviceSlug === "coworking" || serviceSlug === "cafe" ? "CAPACITY" : "EXCLUSIVE",
      open_hour: 6,
      close_hour: 22,
      slot_duration_mins: 60,
      peak_start_hour: 18,
      peak_end_hour: 22,
      weekend_is_peak: true,
    };

    const pricing = pricingRes.rows[0] || {
      service_slug: serviceSlug,
      base_rate: 300,
      peak_rate: 400,
      pass_rate: 2500,
      gst_mode: "INCLUSIVE",
      gst_percentage: 18,
    };

    const windows = generateTimeWindows(
      Number(schedule.open_hour ?? 6),
      Number(schedule.close_hour ?? 22),
      Number(schedule.slot_duration_mins ?? 60)
    );

    const resources = resourceIdFilter
      ? resourcesRes.rows.filter((r) => r.id === resourceIdFilter)
      : resourcesRes.rows;

    const liveSlots = [];
    for (const resource of resources) {
      const capacity = Number(resource.capacity || 1);
      const meta = (resource.metadata_json || {}) as Record<string, unknown>;
      const isExclusive =
        typeof meta.exclusive === "boolean"
          ? meta.exclusive
          : schedule.mode === "EXCLUSIVE" || capacity === 1;

      for (const win of windows) {
        const matching = activeSlotsRes.rows.filter(
          (row) => row.resource_id === resource.id && row.start_time === win.start_time
        );

        const adminBlock = matching.find((m) => m.slot_status === "BLOCKED_ADMIN");
        const activeBookings = matching.filter((m) => m.slot_status !== "BLOCKED_ADMIN");
        const bookedCount = activeBookings.reduce(
          (acc, cur) => acc + Number(cur.guest_count || 1),
          0
        );
        const hasPending = activeBookings.some((m) => m.slot_status === "PENDING");
        const hasConfirmed = activeBookings.some(
          (m) => m.slot_status === "CONFIRMED" || m.slot_status === "CHECKED_IN"
        );
        const remainingCapacity = Math.max(0, capacity - bookedCount);
        const isPast = isSlotPastIst(requestedDate, win.start_time);

        let status: "PAST" | "BLOCKED_ADMIN" | "BOOKED" | "HELD" | "AVAILABLE" = "AVAILABLE";
        if (isPast) {
          status = "PAST";
        } else if (adminBlock) {
          status = "BLOCKED_ADMIN";
        } else if (isExclusive && bookedCount >= 1) {
          status = hasConfirmed ? "BOOKED" : "HELD";
        } else if (!isExclusive && remainingCapacity <= 0) {
          status = hasConfirmed ? "BOOKED" : hasPending ? "HELD" : "BOOKED";
        }

        const { unitPrice, isPeak } = computeSlotPrice(
          resource,
          schedule,
          pricing,
          requestedDate,
          win.start_time
        );

        liveSlots.push({
          id: `${resource.id}::${requestedDate}::${win.start_time}`,
          service_slug: serviceSlug,
          resource_id: resource.id,
          resource_name: resource.name,
          resource_code: (meta.code as string) || resource.name,
          metadata_json: meta,
          booking_date: requestedDate,
          start_time: win.start_time,
          end_time: win.end_time,
          time_label: formatTime12h(win.start_time),
          range_label: win.label,
          period: win.period,
          mode: isExclusive ? "EXCLUSIVE" : "CAPACITY",
          capacity,
          booked_count: bookedCount,
          remaining_capacity: adminBlock ? 0 : remainingCapacity,
          status,
          block_reason: adminBlock?.block_reason || null,
          unit_price: unitPrice,
          is_peak: isPeak,
          active_sources: activeBookings.map((b) => ({
            booking_id: b.booking_id,
            booking_reference: b.booking_reference,
            source: b.source,
            slot_status: b.slot_status,
            guest_count: b.guest_count,
          })),
        });
      }
    }

    res.json({
      date: requestedDate,
      schedule,
      resources: resourcesRes.rows,
      pricing,
      slots: liveSlots,
      coupons: couponsRes.rows,
    });
  } catch (err) {
    console.error("GET /api/services/:serviceSlug/slots failed:", err);
    res.status(500).json({ error: "Failed to load live service slots." });
  }
});

// 1b. PlaySpots Pull Availability Endpoint (Exact same live list from booking_slots)
bookingEngineRouter.get("/integrations/playspots/availability", async (req: Request, res: Response) => {
  try {
    const serviceSlug = String(req.query.service_slug || "turf");
    const requestedDate = String(req.query.date || getIstParts().dateStr).slice(0, 10);

    await expireStalePendingBookings();

    const [schedRes, resourcesRes, pricingRes, activeSlotsRes] = await Promise.all([
      query(`SELECT * FROM facility_schedules WHERE service_slug = $1 LIMIT 1`, [serviceSlug]),
      query(
        `SELECT * FROM service_resources WHERE service_slug = $1 AND is_active = TRUE ORDER BY id ASC`,
        [serviceSlug]
      ),
      query(`SELECT * FROM pricing_configs WHERE service_slug = $1 LIMIT 1`, [serviceSlug]),
      query(
        `SELECT * FROM booking_slots
         WHERE service_slug = $1
           AND booking_date = $2::date
           AND slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'BLOCKED_ADMIN')`,
        [serviceSlug, requestedDate]
      ),
    ]);

    const schedule = schedRes.rows[0] || {
      mode: serviceSlug === "pool" || serviceSlug === "coworking" || serviceSlug === "cafe" ? "CAPACITY" : "EXCLUSIVE",
      open_hour: 6,
      close_hour: 22,
      slot_duration_mins: 60,
      peak_start_hour: 18,
      peak_end_hour: 22,
      weekend_is_peak: true,
    };
    const pricing = pricingRes.rows[0] || { base_rate: 300, peak_rate: 400 };
    const windows = generateTimeWindows(
      Number(schedule.open_hour ?? 6),
      Number(schedule.close_hour ?? 22),
      Number(schedule.slot_duration_mins ?? 60)
    );

    const availability = [];
    for (const resource of resourcesRes.rows) {
      const capacity = Number(resource.capacity || 1);
      const meta = (resource.metadata_json || {}) as Record<string, unknown>;
      const isExclusive =
        typeof meta.exclusive === "boolean"
          ? meta.exclusive
          : schedule.mode === "EXCLUSIVE" || capacity === 1;

      for (const win of windows) {
        const matching = activeSlotsRes.rows.filter(
          (row) => row.resource_id === resource.id && row.start_time === win.start_time
        );
        const adminBlock = matching.some((m) => m.slot_status === "BLOCKED_ADMIN");
        const bookedCount = matching
          .filter((m) => m.slot_status !== "BLOCKED_ADMIN")
          .reduce((acc, cur) => acc + Number(cur.guest_count || 1), 0);
        const remaining = adminBlock ? 0 : Math.max(0, capacity - bookedCount);
        const isPast = isSlotPastIst(requestedDate, win.start_time);
        const { unitPrice, isPeak } = computeSlotPrice(
          resource,
          schedule,
          pricing,
          requestedDate,
          win.start_time
        );

        availability.push({
          resource_id: resource.id,
          resource_name: resource.name,
          booking_date: requestedDate,
          start_time: win.start_time,
          end_time: win.end_time,
          available: !isPast && !adminBlock && remaining > 0,
          remaining_capacity: isPast ? 0 : remaining,
          status: isPast ? "PAST" : adminBlock ? "BLOCKED_ADMIN" : remaining > 0 ? "AVAILABLE" : "BOOKED",
          price: unitPrice,
          is_peak: isPeak,
        });
      }
    }

    res.json({ venue: "Porunai Sports & Recreation Club", service_slug: serviceSlug, date: requestedDate, slots: availability });
  } catch (err) {
    console.error("GET /api/integrations/playspots/availability failed:", err);
    res.status(500).json({ error: "Failed to load availability feed." });
  }
});

// 2. Validate Coupon Code
bookingEngineRouter.post("/coupons/validate", async (req: Request, res: Response) => {
  try {
    const { code, service_slug, subtotal = 0 } = req.body ?? {};
    const cleaned = String(code || "").trim().toUpperCase();
    if (!cleaned) {
      res.status(400).json({ error: "Coupon code is required." });
      return;
    }

    const { rows } = await query(
      `SELECT * FROM coupons
       WHERE UPPER(code) = $1
         AND is_active = TRUE
         AND (expires_at IS NULL OR expires_at > NOW())
         AND (service_slug IS NULL OR service_slug = $2)
       LIMIT 1`,
      [cleaned, service_slug || null]
    );

    if (rows.length === 0) {
      res.status(404).json({ error: "Invalid or expired coupon code." });
      return;
    }

    const coupon = rows[0];
    const amt = Number(subtotal || 0);
    if (amt < Number(coupon.min_amount || 0)) {
      res.status(400).json({
        error: `Minimum booking amount of ₹${coupon.min_amount} required for ${coupon.code}.`,
      });
      return;
    }

    let discount =
      coupon.discount_type === "PERCENT"
        ? Math.round((amt * Number(coupon.discount_value)) / 100)
        : Math.round(Number(coupon.discount_value));
    if (coupon.max_discount != null) {
      discount = Math.min(discount, Number(coupon.max_discount));
    }
    discount = Math.min(discount, amt);

    res.json({ valid: true, coupon, discount_amount: discount });
  } catch (err) {
    console.error("POST /api/coupons/validate failed:", err);
    res.status(500).json({ error: "Failed to validate coupon." });
  }
});

// 3. Website Online Booking Initiation (Slot Lock + Coupon + GST + Razorpay Order)
bookingEngineRouter.post("/bookings/initiate", async (req: Request, res: Response) => {
  let client: PoolClient | null = null;
  try {
    const body = req.body ?? {};
    const authUserId = getAuthenticatedUserId(req);
    const userId = body.user_id || authUserId || null;

    let customerPhone = String(body.customer_phone || "").trim();
    let customerName = String(body.customer_name || "").trim();
    let customerEmail = body.customer_email ? String(body.customer_email).trim() : null;

    if (userId && (!customerPhone || !customerName)) {
      const { rows: uRows } = await query(
        `SELECT full_name, phone, whatsapp_phone, email FROM users WHERE id = $1::uuid LIMIT 1`,
        [userId]
      );
      if (uRows[0]) {
        if (!customerPhone) customerPhone = uRows[0].whatsapp_phone || uRows[0].phone || "";
        if (!customerName) customerName = uRows[0].full_name || "Porunai Member";
        if (!customerEmail) customerEmail = uRows[0].email || null;
      }
    }

    let slots: SlotRequestItem[] = Array.isArray(body.slots) ? body.slots : [];
    if (slots.length === 0 && body.booking_date && body.start_time) {
      slots = [
        {
          resource_id: body.resource_id || "",
          booking_date: String(body.booking_date).slice(0, 10),
          start_time: String(body.start_time),
          end_time: body.end_time ? String(body.end_time) : undefined,
          start_offset: typeof body.start_offset === "number" ? body.start_offset : undefined,
          end_offset: typeof body.end_offset === "number" ? body.end_offset : undefined,
          duration_mins: typeof body.duration_mins === "number" ? body.duration_mins : undefined,
          guest_count: Number(body.guest_count || 1),
        },
      ];
    }

    const serviceSlug = String(body.service_slug || "turf");
    if (await isFacilityVisitOnly(String(serviceSlug))) {
      res.status(400).json(VISIT_ONLY_ERROR_BODY);
      return;
    }
    const requestedPayMethod =
      String(body.payment_method || "RAZORPAY").toUpperCase() === "PAY_AT_VENUE"
        ? "PAY_AT_VENUE"
        : "RAZORPAY";

    client = await pool.connect();
    await client.query("BEGIN");

    const result = await createUnifiedBookingTransaction(client, {
      source: "WEBSITE",
      user_id: userId,
      customer_name: customerName || "Porunai Guest",
      customer_phone: customerPhone,
      customer_email: customerEmail,
      service_slug: serviceSlug,
      sport_slug: body.sport_slug || null,
      team_name: body.team_name || null,
      booking_notes: body.booking_notes || null,
      slots,
      coupon_code: body.coupon_code || null,
      payment_method: requestedPayMethod,
      created_by: "WEBSITE",
    });

    const totalAmount = Number(result.booking.total_amount);
    let razorpayOrderId = `order_test_${crypto.randomBytes(6).toString("hex")}`;
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (keyId && keySecret && totalAmount > 0) {
      const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${authHeader}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: Math.round(totalAmount * 100),
          currency: "INR",
          receipt: result.booking.booking_reference,
          notes: {
            booking_id: result.booking.id,
            service_slug: serviceSlug,
          },
        }),
      });
      if (rzpRes.ok) {
        const rzpData = (await rzpRes.json()) as { id?: string };
        if (rzpData.id) razorpayOrderId = rzpData.id;
      }
    }

    const { rows: updatedRows } = await client.query(
      `UPDATE service_bookings SET razorpay_order_id = $1 WHERE id = $2 RETURNING *`,
      [razorpayOrderId, result.booking.id]
    );

    await client.query("COMMIT");

    res.status(201).json({
      booking: updatedRows[0],
      slots: result.slots,
      razorpay_order_id: razorpayOrderId,
      amount_paise: Math.round(totalAmount * 100),
      currency: "INR",
      lock_minutes: result.lock_minutes,
    });
  } catch (err: unknown) {
    if (client) {
      await client.query("ROLLBACK").catch(() => {});
    }
    if (err instanceof BookingConflictError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error("POST /api/bookings/initiate failed:", err);
    res.status(500).json({ error: "Failed to initiate booking lock." });
  } finally {
    client?.release();
  }
});

// 4. Release Pending Slot Lock on Razorpay Modal Dismiss
bookingEngineRouter.post("/bookings/release-lock", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const { booking_id } = req.body ?? {};
    if (!booking_id) {
      res.json({ ok: true });
      return;
    }
    await client.query("BEGIN");
    await client.query(
      `UPDATE service_bookings
       SET booking_status = 'EXPIRED'
       WHERE id = $1 AND booking_status IN ('PENDING', 'PENDING_PAYMENT') AND payment_status IN ('UNPAID', 'PENDING')`,
      [booking_id]
    );
    await client.query(
      `UPDATE booking_slots
       SET slot_status = 'EXPIRED', updated_at = NOW()
       WHERE booking_id = $1 AND slot_status = 'PENDING'`,
      [booking_id]
    );
    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/bookings/release-lock failed:", err);
    res.status(500).json({ error: "Failed to release slot lock." });
  } finally {
    client.release();
  }
});

// 5. Verify Razorpay Payment + Confirm Booking + QR Pass + WhatsApp + PlaySpots Block Push
bookingEngineRouter.post("/payments/razorpay/verify", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const { booking_id, razorpay_order_id, razorpay_payment_id, razorpay_signature } =
      req.body ?? {};

    if (!booking_id || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      res.status(400).json({ error: "Missing Razorpay payment verification parameters." });
      return;
    }

    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (secret) {
      const expected = crypto
        .createHmac("sha256", secret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest("hex");
      const valid =
        expected.length === String(razorpay_signature).length &&
        crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(razorpay_signature)));
      if (!valid) {
        res.status(400).json({ error: "Invalid Razorpay payment signature." });
        return;
      }
    }

    await client.query("BEGIN");
    const confirmed = await confirmBookingAndIssueQr(client, booking_id, {
      razorpay_payment_id,
      razorpay_signature,
      payment_method: "RAZORPAY",
    });

    if (!confirmed) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Booking not found." });
      return;
    }

    const { rows: slotRows } = await client.query(
      `SELECT bs.*, r.name AS resource_name
       FROM booking_slots bs
       JOIN service_resources r ON r.id = bs.resource_id
       WHERE bs.booking_id = $1`,
      [confirmed.booking.id]
    );

    await client.query("COMMIT");

    if (!confirmed.alreadyConfirmed) {
      const qrToken = confirmed.qr_pass?.qr_token || "";
      void dispatchWhatsAppConfirmation({
        phone: confirmed.booking.customer_phone,
        customer_name: confirmed.booking.customer_name,
        booking_reference: confirmed.booking.booking_reference,
        service_slug: confirmed.booking.service_slug,
        booking_date: toDateIso(confirmed.booking.booking_date),
        start_time: confirmed.booking.start_time,
        qr_token: qrToken,
        total_amount: confirmed.booking.total_amount,
      });

      const resName = slotRows[0]?.resource_name || confirmed.booking.service_slug;
      const summary = slotRows
        .map((s) => `${formatTime12h(s.start_time)}–${formatTime12h(s.end_time)}`)
        .join(", ");
      void pushPlaySpotsSync({
        action: "BLOCK",
        booking_id: confirmed.booking.id,
        service_slug: confirmed.booking.service_slug,
        resource_name: resName,
        booking_date: toDateIso(confirmed.booking.booking_date),
        slot_summary: summary || `${confirmed.booking.start_time}–${confirmed.booking.end_time}`,
        slots: slotRows.map((s) => ({
          resource_id: s.resource_id,
          start_time: s.start_time,
          end_time: s.end_time,
        })),
      });
    }

    res.json({
      booking: confirmed.booking,
      qr_pass: confirmed.qr_pass,
      slots: slotRows,
    });
  } catch (err: unknown) {
    await client.query("ROLLBACK").catch(() => {});
    if (err instanceof BookingConflictError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error("POST /api/payments/razorpay/verify failed:", err);
    res.status(500).json({ error: "Payment verification failed." });
  } finally {
    client.release();
  }
});

// 6. Razorpay Webhook (Fallback in case browser closes tab before verify API completes)
bookingEngineRouter.post("/webhooks/razorpay", async (req: Request, res: Response) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;
  const sig = String(req.headers["x-razorpay-signature"] || "");
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;

  if (webhookSecret && rawBody) {
    const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
    if (
      !sig ||
      sig.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))
    ) {
      res.status(400).json({ error: "Invalid Razorpay webhook signature." });
      return;
    }
  }

  const client = await pool.connect();
  try {
    const event = req.body ?? {};
    const eventType = String(event.event || "");
    const paymentEntity = event.payload?.payment?.entity || {};
    const orderEntity = event.payload?.order?.entity || {};
    const orderId = paymentEntity.order_id || orderEntity.id;
    const paymentId = paymentEntity.id || `rzp_wh_${Date.now()}`;
    const eventId = String(req.headers["x-razorpay-event-id"] || `${eventType}:${orderId}:${paymentId}`);

    if (!orderId || (eventType !== "payment.captured" && eventType !== "order.paid")) {
      res.json({ ok: true, ignored: true });
      return;
    }

    await client.query("BEGIN");
    const { rowCount: insertedEvent } = await client.query(
      `INSERT INTO webhook_events (event_id, event_type) VALUES ($1, $2) ON CONFLICT (event_id) DO NOTHING`,
      [eventId, eventType]
    );
    if (!insertedEvent) {
      await client.query("COMMIT");
      res.json({ ok: true, duplicate: true });
      return;
    }

    const { rows: bRows } = await client.query(
      `SELECT id FROM service_bookings WHERE razorpay_order_id = $1 LIMIT 1`,
      [orderId]
    );
    if (bRows.length === 0) {
      await client.query("COMMIT");
      res.json({ ok: true, not_found: true });
      return;
    }

    const confirmed = await confirmBookingAndIssueQr(client, bRows[0].id, {
      razorpay_payment_id: paymentId,
      razorpay_signature: sig || "webhook_verified",
      payment_method: "RAZORPAY",
    });

    const { rows: slotRows } = await client.query(
      `SELECT bs.*, r.name AS resource_name
       FROM booking_slots bs
       JOIN service_resources r ON r.id = bs.resource_id
       WHERE bs.booking_id = $1`,
      [bRows[0].id]
    );

    await client.query("COMMIT");

    if (confirmed && !confirmed.alreadyConfirmed) {
      void dispatchWhatsAppConfirmation({
        phone: confirmed.booking.customer_phone,
        customer_name: confirmed.booking.customer_name,
        booking_reference: confirmed.booking.booking_reference,
        service_slug: confirmed.booking.service_slug,
        booking_date: toDateIso(confirmed.booking.booking_date),
        start_time: confirmed.booking.start_time,
        qr_token: confirmed.qr_pass?.qr_token || "",
        total_amount: confirmed.booking.total_amount,
      });

      const resName = slotRows[0]?.resource_name || confirmed.booking.service_slug;
      const summary = slotRows
        .map((s) => `${formatTime12h(s.start_time)}–${formatTime12h(s.end_time)}`)
        .join(", ");
      void pushPlaySpotsSync({
        action: "BLOCK",
        booking_id: confirmed.booking.id,
        service_slug: confirmed.booking.service_slug,
        resource_name: resName,
        booking_date: toDateIso(confirmed.booking.booking_date),
        slot_summary: summary,
        slots: slotRows.map((s) => ({
          resource_id: s.resource_id,
          start_time: s.start_time,
          end_time: s.end_time,
        })),
      });
    }

    res.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/webhooks/razorpay failed:", err);
    res.status(500).json({ error: "Webhook processing failed." });
  } finally {
    client.release();
  }
});

// 7. Direct Front-Desk Walk-In Booking (Admin)
bookingEngineRouter.post("/admin/bookings/walk-in", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const {
      customer_name,
      customer_phone,
      service_slug,
      sport_slug = null,
      slots,
      payment_method = "CASH",
      coupon_code = null,
      staff_name = "Front Desk",
    } = req.body ?? {};

    if (!customer_name || !customer_phone || !service_slug || !Array.isArray(slots) || slots.length === 0) {
      res.status(400).json({
        error: "customer_name, customer_phone, service_slug, and at least one slot are required.",
      });
      return;
    }

    if (await isFacilityVisitOnly(String(service_slug))) {
      res.status(400).json(VISIT_ONLY_ERROR_BODY);
      return;
    }

    await client.query("BEGIN");
    const result = await createUnifiedBookingTransaction(client, {
      source: "WALK_IN",
      customer_name,
      customer_phone,
      service_slug,
      sport_slug,
      slots,
      coupon_code,
      payment_method: ["CASH", "UPI", "CARD"].includes(String(payment_method).toUpperCase())
        ? (String(payment_method).toUpperCase() as "CASH" | "UPI" | "CARD")
        : "CASH",
      created_by: staff_name,
    });
    await client.query("COMMIT");

    const resName = result.slots[0]?.resource_name || service_slug;
    const summary = result.slots
      .map((s) => `${formatTime12h(s.start_time)}–${formatTime12h(s.end_time)}`)
      .join(", ");

    void dispatchWhatsAppConfirmation({
      phone: result.booking.customer_phone,
      customer_name: result.booking.customer_name,
      booking_reference: result.booking.booking_reference,
      service_slug: result.booking.service_slug,
      booking_date: toDateIso(result.booking.booking_date),
      start_time: result.booking.start_time,
      qr_token: result.qr_pass?.qr_token || "",
      total_amount: result.booking.total_amount,
    });

    const syncRes = await pushPlaySpotsSync({
      action: "BLOCK",
      booking_id: result.booking.id,
      service_slug,
      resource_name: resName,
      booking_date: toDateIso(result.booking.booking_date),
      slot_summary: summary,
      slots: result.slots.map((s) => ({
        resource_id: s.resource_id,
        start_time: s.start_time,
        end_time: s.end_time,
      })),
    });

    res.status(201).json({
      booking: result.booking,
      qr_pass: result.qr_pass,
      slots: result.slots,
      playspots_sync: syncRes.status,
    });
  } catch (err: unknown) {
    await client.query("ROLLBACK").catch(() => {});
    if (err instanceof BookingConflictError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error("POST /api/admin/bookings/walk-in failed:", err);
    res.status(500).json({ error: "Walk-in booking failed." });
  } finally {
    client.release();
  }
});

// 8. PlaySpots Two-Way Sync (Inbound Webhook + Manual Backup + Availability Feed + Sync Logs)
bookingEngineRouter.post("/webhooks/playspots", async (req: Request, res: Response) => {
  const { rows: intRows } = await query(
    `SELECT playspots_webhook_secret FROM integration_settings LIMIT 1`
  );
  const secret = intRows[0]?.playspots_webhook_secret || process.env.PLAYSPOTS_WEBHOOK_SECRET || "";
  const sig = String(req.headers["x-playspots-signature"] || "");
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;

  if (secret) {
    const expected = crypto
      .createHmac("sha256", secret)
      .update(rawBody || JSON.stringify(req.body ?? {}))
      .digest("hex");
    const valid =
      sig.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
    if (!valid) {
      res.status(401).json({ error: "Invalid PlaySpots webhook signature." });
      return;
    }
  }

  const client = await pool.connect();
  try {
    const payload = req.body ?? {};
    const event = String(payload.event || payload.action || "BOOKING_CREATED").toUpperCase();
    const externalId = String(payload.external_booking_id || payload.booking_id || "").trim();

    if (!externalId) {
      res.status(400).json({ error: "external_booking_id is required." });
      return;
    }

    if (event === "BOOKING_CANCELLED" || event === "SLOT_CANCELLED" || event === "CANCEL") {
      await client.query("BEGIN");
      const { rows: bRows } = await client.query(
        `SELECT * FROM service_bookings
         WHERE source = 'PLAYSPOTS' AND external_booking_id = $1 FOR UPDATE`,
        [externalId]
      );
      if (bRows.length === 0) {
        await client.query("ROLLBACK");
        res.status(404).json({ error: "PlaySpots booking not found." });
        return;
      }
      const b = bRows[0];
      await client.query(
        `UPDATE service_bookings
         SET booking_status = 'CANCELLED', cancelled_at = NOW(), cancellation_reason = 'Cancelled via PlaySpots'
         WHERE id = $1`,
        [b.id]
      );
      await client.query(
        `UPDATE booking_slots
         SET slot_status = 'CANCELLED', updated_at = NOW()
         WHERE booking_id = $1`,
        [b.id]
      );
      await client.query(
        `UPDATE booking_qr_passes SET qr_status = 'REVOKED' WHERE booking_id = $1`,
        [b.id]
      );
      await client.query(
        `INSERT INTO playspots_sync_logs (
           direction, action, booking_id, external_booking_id, service_slug,
           booking_date, slot_summary, sync_status, payload_json
         )
         VALUES ('INBOUND', 'BOOKING_CANCELLED', $1, $2, $3, $4::date, $5, 'SYNCED', $6::jsonb)`,
        [
          b.id,
          externalId,
          b.service_slug,
          toDateIso(b.booking_date),
          `${b.start_time}–${b.end_time}`,
          JSON.stringify(payload),
        ]
      );
      await client.query("COMMIT");
      res.json({ ok: true, status: "CANCELLED", booking_reference: b.booking_reference });
      return;
    }

    // BOOKING_CREATED
    const serviceSlug = String(payload.service_slug || "turf");
    let resourceId = payload.resource_id ? String(payload.resource_id) : "";
    if (!resourceId && payload.resource_name) {
      const { rows: rRows } = await client.query(
        `SELECT id FROM service_resources
         WHERE service_slug = $1 AND (LOWER(name) = LOWER($2) OR LOWER(metadata_json->>'code') = LOWER($2))
         LIMIT 1`,
        [serviceSlug, String(payload.resource_name)]
      );
      resourceId = rRows[0]?.id || "";
    }
    if (!resourceId) {
      const { rows: firstRes } = await client.query(
        `SELECT id FROM service_resources WHERE service_slug = $1 AND is_active = TRUE ORDER BY id ASC LIMIT 1`,
        [serviceSlug]
      );
      resourceId = firstRes[0]?.id || "";
    }

    const slots: SlotRequestItem[] = Array.isArray(payload.slots) && payload.slots.length > 0
      ? payload.slots.map((s: Record<string, unknown>) => ({
          resource_id: String(s.resource_id || resourceId),
          booking_date: String(s.booking_date || payload.booking_date).slice(0, 10),
          start_time: String(s.start_time),
          end_time: s.end_time ? String(s.end_time) : undefined,
          guest_count: Number(s.guest_count || payload.guest_count || 1),
        }))
      : [
          {
            resource_id: resourceId,
            booking_date: String(payload.booking_date).slice(0, 10),
            start_time: String(payload.start_time),
            end_time: payload.end_time ? String(payload.end_time) : undefined,
            guest_count: Number(payload.guest_count || 1),
          },
        ];

    await client.query("BEGIN");
    const result = await createUnifiedBookingTransaction(client, {
      source: "PLAYSPOTS",
      external_booking_id: externalId,
      customer_name: String(payload.customer_name || "PlaySpots Player"),
      customer_phone: String(payload.customer_phone || ""),
      service_slug: serviceSlug,
      slots,
      payment_method: "PLAYSPOTS",
      created_by: "PLAYSPOTS_WEBHOOK",
    });

    await client.query(
      `INSERT INTO playspots_sync_logs (
         direction, action, booking_id, external_booking_id, service_slug,
         resource_name, booking_date, slot_summary, sync_status, payload_json
       )
       VALUES ('INBOUND', 'BOOKING_CREATED', $1, $2, $3, $4, $5::date, $6, 'SYNCED', $7::jsonb)`,
      [
        result.booking.id,
        externalId,
        serviceSlug,
        result.slots[0]?.resource_name || serviceSlug,
        toDateIso(result.booking.booking_date),
        `${result.booking.start_time}–${result.booking.end_time}`,
        JSON.stringify(payload),
      ]
    );
    await client.query("COMMIT");

    res.status(result.idempotent ? 200 : 201).json({
      ok: true,
      booking: result.booking,
      qr_pass: result.qr_pass,
    });
  } catch (err: unknown) {
    await client.query("ROLLBACK").catch(() => {});
    if (err instanceof BookingConflictError) {
      await query(
        `INSERT INTO playspots_sync_logs (
           direction, action, external_booking_id, service_slug, sync_status, payload_json, response_text
         )
         VALUES ('INBOUND', 'BOOKING_CREATED', $1, $2, 'CONFLICT', $3::jsonb, $4)`,
        [
          String(req.body?.external_booking_id || req.body?.booking_id || ""),
          String(req.body?.service_slug || ""),
          JSON.stringify(req.body ?? {}),
          err.message,
        ]
      ).catch(() => {});
      res.status(err.statusCode).json({ error: err.message, conflict: true });
      return;
    }
    console.error("POST /api/webhooks/playspots failed:", err);
    res.status(500).json({ error: "PlaySpots webhook processing failed." });
  } finally {
    client.release();
  }
});

// Option B Manual PlaySpots Entry in Admin (THIRD_PARTY / PLAYSPOTS)
bookingEngineRouter.post("/admin/playspots/manual-booking", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const {
      external_booking_id,
      customer_name,
      customer_phone,
      service_slug,
      slots,
      staff_name = "Admin Desk",
    } = req.body ?? {};

    if (!external_booking_id || !customer_name || !customer_phone || !service_slug || !Array.isArray(slots)) {
      res.status(400).json({
        error: "external_booking_id, customer_name, customer_phone, service_slug, and slots are required.",
      });
      return;
    }

    await client.query("BEGIN");
    const result = await createUnifiedBookingTransaction(client, {
      source: "PLAYSPOTS",
      external_booking_id: String(external_booking_id).trim(),
      customer_name,
      customer_phone,
      service_slug,
      slots,
      payment_method: "PLAYSPOTS",
      created_by: staff_name,
    });
    await client.query(
      `INSERT INTO playspots_sync_logs (
         direction, action, booking_id, external_booking_id, service_slug,
         resource_name, booking_date, slot_summary, sync_status, resolved_by, resolved_at
       )
       VALUES ('INBOUND', 'BOOKING_CREATED', $1, $2, $3, $4, $5::date, $6, 'MANUAL_DONE', $7, NOW())`,
      [
        result.booking.id,
        String(external_booking_id).trim(),
        service_slug,
        result.slots[0]?.resource_name || service_slug,
        toDateIso(result.booking.booking_date),
        `${result.booking.start_time}–${result.booking.end_time}`,
        staff_name,
      ]
    );
    await client.query("COMMIT");

    res.status(201).json({ booking: result.booking, qr_pass: result.qr_pass, slots: result.slots });
  } catch (err: unknown) {
    await client.query("ROLLBACK").catch(() => {});
    if (err instanceof BookingConflictError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error("POST /api/admin/playspots/manual-booking failed:", err);
    res.status(500).json({ error: "Failed to record PlaySpots booking." });
  } finally {
    client.release();
  }
});

bookingEngineRouter.get("/admin/playspots/logs", async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT * FROM playspots_sync_logs ORDER BY created_at DESC LIMIT 100`
    );
    res.json({ logs: rows });
  } catch (err) {
    console.error("GET /api/admin/playspots/logs failed:", err);
    res.status(500).json({ error: "Failed to load PlaySpots sync logs." });
  }
});

bookingEngineRouter.post("/admin/playspots/logs/:id/resolve", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { resolved_by = "Admin Staff" } = req.body ?? {};
    const { rows } = await query(
      `UPDATE playspots_sync_logs
       SET sync_status = 'MANUAL_DONE', resolved_by = $2, resolved_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, resolved_by]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Sync log not found." });
      return;
    }
    res.json({ log: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/playspots/logs/:id/resolve failed:", err);
    res.status(500).json({ error: "Failed to mark sync log resolved." });
  }
});

// 9. Gate Check-In (For All 3 Sources: WEBSITE / WALK_IN / PLAYSPOTS)
bookingEngineRouter.route("/gate/lookup").get(gateLookup).post(gateLookup);
async function gateLookup(req: Request, res: Response) {
  try {
    const q = String(req.body?.q || req.query.q || "").trim();
    if (!q) {
      res.status(400).json({ error: "Enter QR token, booking code, phone, or PlaySpots ID." });
      return;
    }

    const normalized = normalizePhone(q);
    const todayIst = getIstParts().dateStr;

    const { rows } = await query(
      `SELECT sb.*, r.name AS resource_name, q.qr_token, q.qr_status, q.scanned_at, q.scanned_by_admin,
              COALESCE(
                (SELECT json_agg(json_build_object(
                  'id', bs.id, 'start_time', bs.start_time, 'end_time', bs.end_time, 'slot_status', bs.slot_status, 'resource_name', sr.name
                ) ORDER BY bs.start_time ASC)
                 FROM booking_slots bs
                 JOIN service_resources sr ON sr.id = bs.resource_id
                 WHERE bs.booking_id = sb.id),
                '[]'::json
              ) AS slots
       FROM service_bookings sb
       LEFT JOIN service_resources r ON r.id = sb.resource_id
       LEFT JOIN booking_qr_passes q ON q.booking_id = sb.id
       WHERE UPPER(COALESCE(q.qr_token, '')) = UPPER($1)
          OR UPPER(sb.booking_reference) = UPPER($1)
          OR UPPER(COALESCE(sb.external_booking_id, '')) = UPPER($1)
          OR sb.customer_phone = $2
          OR sb.customer_phone = $1
       ORDER BY (sb.booking_date = $3::date) DESC, sb.created_at DESC
       LIMIT 20`,
      [q, normalized, todayIst]
    );

    res.json({ today: todayIst, matches: rows });
  } catch (err) {
    console.error("GET /api/gate/lookup failed:", err);
    res.status(500).json({ error: "Gate lookup failed." });
  }
}

bookingEngineRouter.post("/gate/check-in", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const { identifier, booking_id, staff_name = "Gate Staff" } = req.body ?? {};
    const q = String(identifier || "").trim();
    if (!booking_id && !q) {
      res.status(400).json({ error: "Provide booking_id, QR token, booking code, phone, or PlaySpots ID." });
      return;
    }

    const todayIst = getIstParts().dateStr;
    const normalized = normalizePhone(q);

    await client.query("BEGIN");

    const { rows: found } = booking_id
      ? await client.query(
          `SELECT sb.*, q.qr_token, q.qr_status
           FROM service_bookings sb
           LEFT JOIN booking_qr_passes q ON q.booking_id = sb.id
           WHERE sb.id = $1::uuid
           FOR UPDATE OF sb`,
          [booking_id]
        )
      : await client.query(
          `SELECT sb.*, q.qr_token, q.qr_status
           FROM service_bookings sb
           LEFT JOIN booking_qr_passes q ON q.booking_id = sb.id
           WHERE UPPER(COALESCE(q.qr_token, '')) = UPPER($1)
              OR UPPER(sb.booking_reference) = UPPER($1)
              OR UPPER(COALESCE(sb.external_booking_id, '')) = UPPER($1)
              OR (sb.customer_phone = $2 AND sb.booking_date = $3::date)
           ORDER BY (sb.booking_status = 'CONFIRMED') DESC, sb.created_at DESC
           LIMIT 1
           FOR UPDATE OF sb`,
          [q, normalized, todayIst]
        );

    if (found.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "No matching booking found." });
      return;
    }

    const b = found[0];
    if(b.service_slug==="cafe"){await client.query("ROLLBACK");res.status(409).json(VISIT_ONLY_ERROR_BODY);return}
    const bDate = toDateIso(b.booking_date);
    const startIstDate = b.start_at ? toDateIso(b.start_at) : bDate;
    const endIstDate = b.end_at ? toDateIso(b.end_at) : bDate;
    const isTodaySession =
      bDate === todayIst || startIstDate === todayIst || endIstDate === todayIst;

    if (b.booking_status === "CHECKED_IN" || b.qr_status === "USED") {
      await client.query("ROLLBACK");
      res.status(409).json({
        error: `Pass already used! Checked in at ${b.checked_in_at || "earlier"} by ${
          b.checked_in_by || "staff"
        }.`,
      });
      return;
    }
    if (b.booking_status !== "CONFIRMED") {
      await client.query("ROLLBACK");
      res.status(409).json({
        error: `Booking status is ${b.booking_status} (cannot check in).`,
      });
      return;
    }
    if (!isTodaySession) {
      await client.query("ROLLBACK");
      res.status(409).json({
        error: `Pass is for ${bDate}, not today (${todayIst}).`,
      });
      return;
    }

    const { rows: updated } = await client.query(
      `UPDATE service_bookings
       SET booking_status = 'CHECKED_IN', checked_in_at = NOW(), checked_in_by = $2
       WHERE id = $1
       RETURNING *`,
      [b.id, staff_name]
    );
    await client.query(
      `UPDATE booking_slots
       SET slot_status = 'CHECKED_IN', updated_at = NOW()
       WHERE booking_id = $1 AND slot_status = 'CONFIRMED'`,
      [b.id]
    );
    await client.query(
      `UPDATE booking_qr_passes
       SET qr_status = 'USED', scanned_at = NOW(), scanned_by_admin = $2
       WHERE booking_id = $1`,
      [b.id, staff_name]
    );

    const { rows: detailRows } = await client.query(
      `SELECT bs.*, r.name AS resource_name
       FROM booking_slots bs
       JOIN service_resources r ON r.id = bs.resource_id
       WHERE bs.booking_id = $1
       ORDER BY bs.start_time ASC`,
      [b.id]
    );

    await client.query("COMMIT");

    res.json({
      ok: true,
      booking: updated[0],
      slots: detailRows,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/gate/check-in failed:", err);
    res.status(500).json({ error: "Gate check-in failed." });
  } finally {
    client.release();
  }
});

// Backward-compatible /api/qr/verify delegating to gate check-in logic
bookingEngineRouter.post("/qr/verify", async (req: Request, res: Response) => {
  req.body = {
    identifier: req.body?.qr_token,
    staff_name: req.body?.staff_name || "Gate Scanner",
  };
  // Forward cleanly via internal query
  const client = await pool.connect();
  try {
    const q = String(req.body.identifier || "").trim();
    if (!q) {
      res.status(400).json({ error: "qr_token is required." });
      return;
    }
    const todayIst = getIstParts().dateStr;
    await client.query("BEGIN");
    const { rows: found } = await client.query(
      `SELECT sb.*, q.id AS qr_id, q.qr_token, q.qr_status
       FROM booking_qr_passes q
       JOIN service_bookings sb ON sb.id = q.booking_id
       WHERE q.qr_token = $1
       FOR UPDATE OF sb`,
      [q]
    );
    if (found.length === 0) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "QR pass is invalid, revoked, or not found." });
      return;
    }
    const row = found[0];
    if(row.service_slug==="cafe"){await client.query("ROLLBACK");res.status(409).json(VISIT_ONLY_ERROR_BODY);return}
    if (row.qr_status !== "ACTIVE" || row.booking_status !== "CONFIRMED") {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "QR pass has already been used or cancelled." });
      return;
    }
    const rDate = toDateIso(row.booking_date);
    const rStartDate = row.start_at ? toDateIso(row.start_at) : rDate;
    const rEndDate = row.end_at ? toDateIso(row.end_at) : rDate;
    if (rDate !== todayIst && rStartDate !== todayIst && rEndDate !== todayIst) {
      await client.query("ROLLBACK");
      res.status(409).json({
        error: `QR pass is for ${rDate}, not today (${todayIst}).`,
      });
      return;
    }
    await client.query(
      `UPDATE service_bookings SET booking_status = 'CHECKED_IN', checked_in_at = NOW(), checked_in_by = $2 WHERE id = $1`,
      [row.id, req.body.staff_name]
    );
    await client.query(
      `UPDATE booking_slots SET slot_status = 'CHECKED_IN', updated_at = NOW() WHERE booking_id = $1`,
      [row.id]
    );
    const { rows: qrUpdated } = await client.query(
      `UPDATE booking_qr_passes SET qr_status = 'USED', scanned_at = NOW(), scanned_by_admin = $2 WHERE id = $1 RETURNING *`,
      [row.qr_id, req.body.staff_name]
    );
    await client.query("COMMIT");
    res.json({ ok: true, qr_pass: qrUpdated[0] });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/qr/verify failed:", err);
    res.status(500).json({ error: "QR verification failed." });
  } finally {
    client.release();
  }
});

// 10. Admin Maintenance Blocks (BLOCKED_ADMIN + Unblock + PlaySpots Sync)
bookingEngineRouter.post("/admin/slots/block", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const {
      service_slug,
      resource_id,
      booking_date,
      start_time,
      end_time,
      reason = "Maintenance Block",
      staff_name = "Admin",
    } = req.body ?? {};

    if (!service_slug || !resource_id || !booking_date || !start_time) {
      res.status(400).json({ error: "service_slug, resource_id, booking_date, and start_time are required." });
      return;
    }

    await client.query("BEGIN");
    await expireStalePendingBookings(client);

    const { rows: resRows } = await client.query(
      `SELECT * FROM service_resources WHERE id = $1 FOR UPDATE`,
      [resource_id]
    );
    if (resRows.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Resource not found." });
      return;
    }
    const resource = resRows[0];

    const { rows: active } = await client.query(
      `SELECT id, slot_status FROM booking_slots
       WHERE resource_id = $1 AND booking_date = $2::date AND start_time = $3
         AND slot_status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'BLOCKED_ADMIN')
       LIMIT 1`,
      [resource_id, booking_date, start_time]
    );
    if (active.length > 0) {
      await client.query("ROLLBACK");
      res.status(409).json({
        error: `Cannot block: slot already has status ${active[0].slot_status}. Cancel existing bookings first.`,
      });
      return;
    }

    const computedEnd = end_time || `${String(Math.floor(parseTimeToMinutes(start_time) / 60) + 1).padStart(2, "0")}:00`;
    const { rows: blocked } = await client.query(
      `INSERT INTO booking_slots (
         booking_id, service_slug, resource_id, booking_date, start_time, end_time,
         slot_status, is_exclusive, guest_count, unit_price, block_reason, created_by
       )
       VALUES (NULL, $1, $2, $3::date, $4, $5, 'BLOCKED_ADMIN', TRUE, 1, 0, $6, $7)
       RETURNING *`,
      [service_slug, resource_id, booking_date, start_time, computedEnd, reason, staff_name]
    );

    await client.query("COMMIT");

    const syncRes = await pushPlaySpotsSync({
      action: "BLOCK",
      service_slug,
      resource_name: resource.name,
      booking_date: String(booking_date).slice(0, 10),
      slot_summary: `${formatTime12h(start_time)}–${formatTime12h(computedEnd)} (${reason})`,
      slots: [{ resource_id, start_time, end_time: computedEnd }],
    });

    res.status(201).json({ block: blocked[0], playspots_sync: syncRes.status });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/slots/block failed:", err);
    res.status(500).json({ error: "Failed to block slot." });
  } finally {
    client.release();
  }
});

bookingEngineRouter.post("/admin/slots/unblock", async (req: Request, res: Response) => {
  try {
    const { resource_id, booking_date, start_time } = req.body ?? {};
    if (!resource_id || !booking_date || !start_time) {
      res.status(400).json({ error: "resource_id, booking_date, and start_time are required." });
      return;
    }

    const { rows } = await query(
      `UPDATE booking_slots
       SET slot_status = 'CANCELLED', updated_at = NOW()
       WHERE resource_id = $1 AND booking_date = $2::date AND start_time = $3 AND slot_status = 'BLOCKED_ADMIN'
       RETURNING *`,
      [resource_id, booking_date, start_time]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "No active maintenance block found for that slot." });
      return;
    }

    const { rows: resRows } = await query(`SELECT name, service_slug FROM service_resources WHERE id = $1`, [
      resource_id,
    ]);
    const resource = resRows[0];

    if (resource) {
      void pushPlaySpotsSync({
        action: "UNBLOCK",
        service_slug: resource.service_slug,
        resource_name: resource.name,
        booking_date: String(booking_date).slice(0, 10),
        slot_summary: `${formatTime12h(start_time)}–${formatTime12h(rows[0].end_time)}`,
        slots: [{ resource_id, start_time, end_time: rows[0].end_time }],
      });
    }

    res.json({ ok: true, unblocked: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/slots/unblock failed:", err);
    res.status(500).json({ error: "Failed to unblock slot." });
  }
});

// 11. Cancellation + Refund Policy + Razorpay Refund + PlaySpots Unblock Push
bookingEngineRouter.post("/bookings/:id/cancel", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { reason = "Cancelled by customer", is_admin = false } = req.body ?? {};
    const authUserId = getAuthenticatedUserId(req);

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

    if (!is_admin && (!authUserId || booking.user_id !== authUserId)) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "You are not authorized to cancel this booking." });
      return;
    }

    if (booking.booking_status === "CANCELLED" || booking.booking_status === "EXPIRED") {
      await client.query("ROLLBACK");
      res.status(409).json({ error: `Booking is already ${booking.booking_status}.` });
      return;
    }
    if (booking.booking_status === "CHECKED_IN") {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "Checked-in bookings cannot be cancelled." });
      return;
    }

    const { rows: schedRows } = await client.query(
      `SELECT * FROM facility_schedules WHERE service_slug = $1 LIMIT 1`,
      [booking.service_slug]
    );
    const sched = schedRows[0] || {
      refund_full_hours: 24,
      refund_partial_hours: 6,
      refund_partial_percent: 50,
    };

    const dateStr = toDateIso(booking.booking_date);
    const hrsLeft = hoursUntilSlotIst(dateStr, booking.start_time);
    const paidAmount = booking.payment_status === "PAID" ? Number(booking.total_amount || 0) : 0;

    let refundPct = 0;
    if (paidAmount > 0) {
      if (hrsLeft >= Number(sched.refund_full_hours ?? 24)) {
        refundPct = 100;
      } else if (hrsLeft >= Number(sched.refund_partial_hours ?? 6)) {
        refundPct = Number(sched.refund_partial_percent ?? 50);
      } else {
        refundPct = 0;
      }
    }

    const refundAmount = Math.round((paidAmount * refundPct) / 100);
    let refundStatus = refundAmount > 0 ? "PENDING" : paidAmount > 0 ? "NOT_ELIGIBLE" : "NONE";
    let razorpayRefundId: string | null = null;

    if (refundAmount > 0 && booking.payment_method === "RAZORPAY" && booking.razorpay_payment_id) {
      const keyId = process.env.RAZORPAY_KEY_ID;
      const keySecret = process.env.RAZORPAY_KEY_SECRET;
      if (keyId && keySecret && !String(booking.razorpay_payment_id).startsWith("pay_test_")) {
        try {
          const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
          const rRes = await fetch(
            `https://api.razorpay.com/v1/payments/${booking.razorpay_payment_id}/refund`,
            {
              method: "POST",
              headers: {
                Authorization: `Basic ${authHeader}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ amount: Math.round(refundAmount * 100) }),
            }
          );
          if (rRes.ok) {
            const rData = (await rRes.json()) as { id?: string };
            razorpayRefundId = rData.id || null;
            refundStatus = "PROCESSED";
          } else {
            refundStatus = "FAILED";
          }
        } catch {
          refundStatus = "FAILED";
        }
      } else {
        razorpayRefundId = `rfnd_test_${crypto.randomBytes(5).toString("hex")}`;
        refundStatus = "PROCESSED";
      }
    } else if (refundAmount > 0) {
      refundStatus = "PROCESSED"; // Walk-in desk cash/UPI refund marked processed
    }

    const { rows: updated } = await client.query(
      `UPDATE service_bookings
       SET booking_status = 'CANCELLED',
           cancelled_at = NOW(),
           cancellation_reason = $2,
           refund_amount = $3,
           refund_status = $4,
           razorpay_refund_id = $5
       WHERE id = $1
       RETURNING *`,
      [booking.id, reason, refundAmount, refundStatus, razorpayRefundId]
    );

    const { rows: slotRows } = await client.query(
      `UPDATE booking_slots
       SET slot_status = 'CANCELLED', updated_at = NOW()
       WHERE booking_id = $1
       RETURNING *`,
      [booking.id]
    );

    await client.query(
      `UPDATE booking_qr_passes SET qr_status = 'REVOKED' WHERE booking_id = $1`,
      [booking.id]
    );

    const { rows: resRows } = await client.query(`SELECT name FROM service_resources WHERE id = $1`, [
      booking.resource_id,
    ]);

    await client.query("COMMIT");

    const resName = resRows[0]?.name || booking.service_slug;
    const summary = slotRows
      .map((s) => `${formatTime12h(s.start_time)}–${formatTime12h(s.end_time)}`)
      .join(", ");

    void pushPlaySpotsSync({
      action: "UNBLOCK",
      booking_id: booking.id,
      external_booking_id: booking.external_booking_id,
      service_slug: booking.service_slug,
      resource_name: resName,
      booking_date: dateStr,
      slot_summary: summary || `${booking.start_time}–${booking.end_time}`,
      slots: slotRows.map((s) => ({
        resource_id: s.resource_id,
        start_time: s.start_time,
        end_time: s.end_time,
      })),
    });

    res.json({
      ok: true,
      booking: updated[0],
      refund_percent: refundPct,
      refund_amount: refundAmount,
      refund_status: refundStatus,
      hours_before_start: Number(hrsLeft.toFixed(1)),
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/bookings/:id/cancel failed:", err);
    res.status(500).json({ error: "Failed to cancel booking." });
  } finally {
    client.release();
  }
});

// 12. User My Bookings + Admin Queries + Schedules + Coupons + Integrations
bookingEngineRouter.get("/users/me/bookings", async (req: Request, res: Response) => {
  try {
    const userId = getAuthenticatedUserId(req);
    if (!userId) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }

    await expireStalePendingBookings();

    const { rows: uRows } = await query(
      `SELECT phone, whatsapp_phone FROM users WHERE id = $1::uuid LIMIT 1`,
      [userId]
    );
    const userPhones = [uRows[0]?.phone, uRows[0]?.whatsapp_phone].filter(Boolean) as string[];

    const { rows } = await query(
      `SELECT b.*, r.name AS resource_name, r.metadata_json,
              q.qr_token, q.qr_status, q.qr_payload_json, q.scanned_at,
              COALESCE(
                (SELECT json_agg(json_build_object(
                  'id', bs.id, 'start_time', bs.start_time, 'end_time', bs.end_time, 'slot_status', bs.slot_status, 'unit_price', bs.unit_price
                ) ORDER BY bs.start_time ASC)
                 FROM booking_slots bs WHERE bs.booking_id = b.id),
                '[]'::json
              ) AS slots
       FROM service_bookings b
       LEFT JOIN service_resources r ON r.id = b.resource_id
       LEFT JOIN booking_qr_passes q ON q.booking_id = b.id
       WHERE b.user_id = $1::uuid OR (cardinality($2::text[]) > 0 AND b.customer_phone = ANY($2::text[]))
       ORDER BY b.booking_date DESC, b.created_at DESC`,
      [userId, userPhones]
    );

    const todayStr = getIstParts().dateStr;
    const upcoming: typeof rows = [];
    const past: typeof rows = [];
    const cancelled: typeof rows = [];

    for (const row of rows) {
      const status = String(row.booking_status || "").toUpperCase();
      if (status === "CANCELLED" || status === "FAILED" || status === "EXPIRED") {
        cancelled.push(row);
        continue;
      }
      const dateStr = toDateIso(row.booking_date);

      if (status === "CHECKED_IN" || row.qr_status === "USED" || (dateStr && dateStr < todayStr)) {
        past.push(row);
      } else {
        upcoming.push(row);
      }
    }

    res.json({
      upcoming,
      past,
      cancelled,
      total: rows.length,
    });
  } catch (err) {
    console.error("GET /api/users/me/bookings failed:", err);
    res.status(500).json({ error: "Failed to load user bookings." });
  }
});

bookingEngineRouter.get("/admin/users", async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT u.id, u.full_name, u.phone, u.whatsapp_phone, u.email, u.club_handle,
              u.is_profile_complete, u.is_verified, u.created_at,
              COUNT(b.id)::int AS booking_count
       FROM users u
       LEFT JOIN service_bookings b ON b.user_id = u.id
       GROUP BY u.id
       ORDER BY u.created_at DESC
       LIMIT 200`
    );
    res.json({ users: rows });
  } catch (err) {
    console.error("GET /api/admin/users failed:", err);
    res.status(500).json({ error: "Failed to fetch users." });
  }
});

bookingEngineRouter.get("/admin/bookings", async (req: Request, res: Response) => {
  try {
    await expireStalePendingBookings();
    const sourceFilter = req.query.source ? String(req.query.source).toUpperCase() : null;
    const serviceFilter = req.query.service ? String(req.query.service) : null;

    const { rows } = await query(
      `SELECT b.*, COALESCE(NULLIF(b.customer_name, ''), u.full_name, 'Guest') AS full_name,
              COALESCE(NULLIF(b.customer_phone, ''), u.whatsapp_phone, u.phone, '') AS phone,
              u.whatsapp_phone, u.club_handle, u.email,
              r.name AS resource_name, q.qr_token, q.qr_status, q.scanned_at,
              COALESCE(
                (SELECT json_agg(json_build_object(
                  'id', bs.id, 'start_time', bs.start_time, 'end_time', bs.end_time, 'slot_status', bs.slot_status, 'resource_name', sr.name
                ) ORDER BY bs.start_time ASC)
                 FROM booking_slots bs
                 JOIN service_resources sr ON sr.id = bs.resource_id
                 WHERE bs.booking_id = b.id),
                '[]'::json
              ) AS slots
       FROM service_bookings b
       LEFT JOIN users u ON u.id = b.user_id
       LEFT JOIN service_resources r ON r.id = b.resource_id
       LEFT JOIN booking_qr_passes q ON q.booking_id = b.id
       WHERE ($1::text IS NULL OR b.source = $1)
         AND ($2::text IS NULL OR b.service_slug = $2)
       ORDER BY b.created_at DESC
       LIMIT 250`,
      [sourceFilter, serviceFilter]
    );
    res.json({ bookings: rows });
  } catch (err) {
    console.error("GET /api/admin/bookings failed:", err);
    res.status(500).json({ error: "Failed to fetch bookings." });
  }
});

bookingEngineRouter.get("/admin/schedules", async (_req: Request, res: Response) => {
  try {
    const [scheds, resources, pricing] = await Promise.all([
      query(`SELECT * FROM facility_schedules ORDER BY service_slug ASC`),
      query(`SELECT * FROM service_resources ORDER BY service_slug ASC, id ASC`),
      query(`SELECT * FROM pricing_configs ORDER BY service_slug ASC`),
    ]);
    res.json({ schedules: scheds.rows, resources: resources.rows, pricing: pricing.rows });
  } catch (err) {
    console.error("GET /api/admin/schedules failed:", err);
    res.status(500).json({ error: "Failed to load schedules." });
  }
});

bookingEngineRouter.put("/admin/schedules/:serviceSlug", async (req: Request, res: Response) => {
  try {
    const { serviceSlug } = req.params;
    const {
      mode,
      open_hour,
      close_hour,
      slot_duration_mins,
      peak_start_hour,
      peak_end_hour,
      weekend_is_peak,
      refund_full_hours,
      refund_partial_hours,
      refund_partial_percent,
    } = req.body ?? {};
    const { rows } = await query(
      `INSERT INTO facility_schedules (
         service_slug, mode, open_hour, close_hour, slot_duration_mins,
         peak_start_hour, peak_end_hour, weekend_is_peak,
         refund_full_hours, refund_partial_hours, refund_partial_percent
       )
       VALUES ($1, COALESCE($2,'EXCLUSIVE'), COALESCE($3,6), COALESCE($4,22), COALESCE($5,60),
               COALESCE($6,18), COALESCE($7,22), COALESCE($8,TRUE),
               COALESCE($9,24), COALESCE($10,6), COALESCE($11,50))
       ON CONFLICT (service_slug) DO UPDATE SET
         mode = COALESCE($2, facility_schedules.mode),
         open_hour = COALESCE($3, facility_schedules.open_hour),
         close_hour = COALESCE($4, facility_schedules.close_hour),
         slot_duration_mins = COALESCE($5, facility_schedules.slot_duration_mins),
         peak_start_hour = COALESCE($6, facility_schedules.peak_start_hour),
         peak_end_hour = COALESCE($7, facility_schedules.peak_end_hour),
         weekend_is_peak = COALESCE($8, facility_schedules.weekend_is_peak),
         refund_full_hours = COALESCE($9, facility_schedules.refund_full_hours),
         refund_partial_hours = COALESCE($10, facility_schedules.refund_partial_hours),
         refund_partial_percent = COALESCE($11, facility_schedules.refund_partial_percent),
         updated_at = NOW()
       RETURNING *`,
      [
        serviceSlug,
        mode,
        open_hour,
        close_hour,
        slot_duration_mins,
        peak_start_hour,
        peak_end_hour,
        weekend_is_peak,
        refund_full_hours,
        refund_partial_hours,
        refund_partial_percent,
      ]
    );
    res.json({ schedule: rows[0] });
  } catch (err) {
    console.error("PUT /api/admin/schedules/:serviceSlug failed:", err);
    res.status(500).json({ error: "Failed to save facility schedule." });
  }
});

bookingEngineRouter.get("/admin/coupons", async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(`SELECT * FROM coupons ORDER BY created_at DESC`);
    res.json({ coupons: rows });
  } catch (err) {
    console.error("GET /api/admin/coupons failed:", err);
    res.status(500).json({ error: "Failed to load coupons." });
  }
});

bookingEngineRouter.post("/admin/coupons", async (req: Request, res: Response) => {
  try {
    const {
      code,
      discount_type = "FLAT",
      discount_value = 100,
      min_amount = 0,
      max_discount = null,
      service_slug = null,
      is_active = true,
    } = req.body ?? {};
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode) {
      res.status(400).json({ error: "Coupon code is required." });
      return;
    }
    const { rows } = await query(
      `INSERT INTO coupons (code, discount_type, discount_value, min_amount, max_discount, service_slug, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (code) DO UPDATE SET
         discount_type = EXCLUDED.discount_type,
         discount_value = EXCLUDED.discount_value,
         min_amount = EXCLUDED.min_amount,
         max_discount = EXCLUDED.max_discount,
         service_slug = EXCLUDED.service_slug,
         is_active = EXCLUDED.is_active
       RETURNING *`,
      [cleanCode, discount_type, discount_value, min_amount, max_discount, service_slug || null, Boolean(is_active)]
    );
    res.status(201).json({ coupon: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/coupons failed:", err);
    res.status(500).json({ error: "Failed to save coupon." });
  }
});

bookingEngineRouter.delete("/admin/coupons/:id", async (req: Request, res: Response) => {
  try {
    await query(`DELETE FROM coupons WHERE id = $1::uuid`, [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/coupons/:id failed:", err);
    res.status(500).json({ error: "Failed to delete coupon." });
  }
});

bookingEngineRouter.get("/admin/integrations", async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(`SELECT * FROM integration_settings LIMIT 1`);
    const { rows: templates } = await query(`SELECT * FROM whatsapp_templates ORDER BY service_slug`);
    res.json({ settings: rows[0] ? {...rows[0],playspots_api_key:undefined,playspots_webhook_secret:undefined} : null, templates });
  } catch (err) {
    console.error("GET /api/admin/integrations failed:", err);
    res.status(500).json({ error: "Failed to fetch integration settings." });
  }
});

bookingEngineRouter.put("/admin/integrations", async (req: Request, res: Response) => {
  try {
    const {
      whatsapp_enabled,
      sms_otp_enabled,
      whatsapp_otp_enabled,
      sms_otp_template,
      whatsapp_otp_template,
      whatsapp_dispatch_mode,
      razorpay_test_mode,
      slot_lock_minutes,
      max_pending_per_phone,
      playspots_sync_mode,
      playspots_api_url,
      playspots_venue_id,
      playspots_api_key,
      playspots_webhook_secret,
    } = req.body ?? {};
    const { rows } = await query(
      `UPDATE integration_settings
       SET whatsapp_enabled = COALESCE($1, whatsapp_enabled),
           sms_otp_enabled = COALESCE($2, sms_otp_enabled),
           whatsapp_otp_enabled = COALESCE($3, whatsapp_otp_enabled),
           sms_otp_template = COALESCE($4, sms_otp_template),
           whatsapp_otp_template = COALESCE($5, whatsapp_otp_template),
           whatsapp_dispatch_mode = COALESCE($6, whatsapp_dispatch_mode),
           razorpay_test_mode = COALESCE($7, razorpay_test_mode),
           slot_lock_minutes = COALESCE($8, slot_lock_minutes),
           max_pending_per_phone = COALESCE($9, max_pending_per_phone),
           playspots_sync_mode = COALESCE($10, playspots_sync_mode),
           playspots_api_url = COALESCE($11, playspots_api_url),
           playspots_venue_id = COALESCE($12, playspots_venue_id),
           playspots_api_key = COALESCE($13, playspots_api_key),
           playspots_webhook_secret = COALESCE($14, playspots_webhook_secret),
           updated_at = NOW()
       RETURNING *`,
      [
        whatsapp_enabled,
        sms_otp_enabled,
        whatsapp_otp_enabled,
        sms_otp_template,
        whatsapp_otp_template,
        whatsapp_dispatch_mode,
        razorpay_test_mode,
        slot_lock_minutes,
        max_pending_per_phone,
        playspots_sync_mode,
        playspots_api_url,
        playspots_venue_id,
        playspots_api_key || null,
        playspots_webhook_secret || null,
      ]
    );
    res.json({ settings: rows[0] ? {...rows[0],playspots_api_key:undefined,playspots_webhook_secret:undefined} : null });
  } catch (err) {
    console.error("PUT /api/admin/integrations failed:", err);
    res.status(500).json({ error: "Failed to update integration settings." });
  }
});

bookingEngineRouter.put("/admin/pricing/:serviceSlug", async (req: Request, res: Response) => {
  try {
    const { serviceSlug } = req.params;
    const { base_rate, peak_rate, pass_rate, gst_mode, gst_percentage } = req.body ?? {};
    const { rows } = await query(
      `INSERT INTO pricing_configs (service_slug, base_rate, peak_rate, pass_rate, gst_mode, gst_percentage)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (service_slug)
       DO UPDATE SET
         base_rate = COALESCE(EXCLUDED.base_rate, pricing_configs.base_rate),
         peak_rate = COALESCE(EXCLUDED.peak_rate, pricing_configs.peak_rate),
         pass_rate = COALESCE(EXCLUDED.pass_rate, pricing_configs.pass_rate),
         gst_mode = COALESCE(EXCLUDED.gst_mode, pricing_configs.gst_mode),
         gst_percentage = COALESCE(EXCLUDED.gst_percentage, pricing_configs.gst_percentage),
         updated_at = NOW()
       RETURNING *`,
      [serviceSlug, base_rate, peak_rate, pass_rate, gst_mode, gst_percentage]
    );
    res.json({ pricing: rows[0] });
  } catch (err) {
    console.error("PUT /api/admin/pricing/:serviceSlug failed:", err);
    res.status(500).json({ error: "Failed to update pricing config." });
  }
});
