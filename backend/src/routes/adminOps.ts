import { Request, Response, Router } from "express";
import { query } from "../db";
import { requireStaffPermission } from "../middleware/staffAuth";
import { findMediaUsage, listUploadedMedia } from "../services/storage";

export const adminOpsRouter = Router();

function mapBookingToSaleRow(r: Record<string, unknown>) {
  const dateStr = r.booking_date ? String(r.booking_date).slice(0, 10) : "";
  const startTime = String(r.start_time || "");
  const atTime = dateStr && startTime ? `${dateStr} ${startTime}` : String(r.created_at || "");
  return {
    id: String(r.id),
    key: String(r.id),
    ref: String(r.booking_reference || r.id),
    customer_name: String(r.customer_name || "Guest"),
    customer_phone: String(r.customer_phone || ""),
    status: String(r.booking_status || "PENDING"),
    payment: String(r.payment_status || "UNPAID"),
    amount: Number(r.total_amount || 0),
    refund_amount: Number(r.refund_amount || 0),
    kind: String(r.service_slug || "service"),
    source: String(r.source || "WEBSITE"),
    visits: dateStr ? [{ facility: String(r.service_slug || "club"), at_time: atTime }] : [],
    created_at: r.created_at,
  };
}

// ============================================================================
// PHASE 02: REAL SERVER-SIDE DASHBOARD OVERVIEW
// ============================================================================

adminOpsRouter.get("/admin/overview", requireStaffPermission("overview"), async (req: Request, res: Response) => {
  try {
    const daysRaw = Number(req.query.days || 7);
    const days = [1, 7, 14, 30].includes(daysRaw) ? daysRaw : 7;

    const kpiRes = await query<{
      revenue_gross: string;
      refunds_total: string;
      bookings_count: string;
      distinct_customers: string;
    }>(
      `SELECT
         COALESCE(SUM(CASE WHEN payment_status IN ('PAID', 'PARTIALLY_PAID') THEN total_amount ELSE 0 END), 0)::text AS revenue_gross,
         COALESCE(SUM(CASE WHEN refund_status = 'COMPLETED' OR refund_amount > 0 THEN refund_amount ELSE 0 END), 0)::text AS refunds_total,
         COUNT(*)::text AS bookings_count,
         COUNT(DISTINCT NULLIF(TRIM(customer_phone), ''))::text AS distinct_customers
       FROM service_bookings
       WHERE created_at >= NOW() - ($1 || ' days')::interval`,
      [String(days)]
    );

    const kpiRow = kpiRes.rows[0] || {
      revenue_gross: "0",
      refunds_total: "0",
      bookings_count: "0",
      distinct_customers: "0",
    };

    const revenueGross = Number(kpiRow.revenue_gross || 0);
    const refundsTotal = Number(kpiRow.refunds_total || 0);
    const revenueNet = Math.max(0, Number((revenueGross - refundsTotal).toFixed(2)));

    const usersCountRes = await query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM users`);
    const enquiriesRes = await query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM banquet_enquiries WHERE status IN ('New', 'Pending', 'Contacted')`
    );

    const trendRes = await query<{ day: string; gross: string; refunds: string; bookings: string }>(
      `SELECT
         TO_CHAR(created_at::date, 'YYYY-MM-DD') AS day,
         COALESCE(SUM(CASE WHEN payment_status IN ('PAID', 'PARTIALLY_PAID') THEN total_amount ELSE 0 END), 0)::text AS gross,
         COALESCE(SUM(COALESCE(refund_amount, 0)), 0)::text AS refunds,
         COUNT(*)::text AS bookings
       FROM service_bookings
       WHERE created_at >= NOW() - ($1 || ' days')::interval
       GROUP BY created_at::date
       ORDER BY created_at::date ASC`,
      [String(days)]
    );

    const arrivalsRes = await query(
      `SELECT id, booking_reference, service_slug, customer_name, customer_phone, booking_date, start_time, end_time, booking_status, payment_status, checked_in_at, total_amount
       FROM service_bookings
       WHERE booking_date >= CURRENT_DATE
         AND booking_status IN ('CONFIRMED', 'PENDING')
       ORDER BY booking_date ASC, start_time ASC
       LIMIT 10`
    );

    const recentRes = await query(
      `SELECT id, booking_reference, service_slug, customer_name, customer_phone, booking_date, start_time, end_time, booking_status, payment_status, total_amount, refund_amount, source, created_at
       FROM service_bookings
       ORDER BY created_at DESC
       LIMIT 8`
    );

    const [svcCmsRes, slotCountsRes] = await Promise.all([
      query<{ content_json: { items?: Array<{ id?: string; title?: string; href?: string; isVisible?: boolean }> } }>(
        `SELECT content_json FROM cms_sections WHERE page_key = 'global' AND section_key = 'services' LIMIT 1`
      ),
      query<{ service_slug: string; open_slots: string; booked_slots: string }>(
        `SELECT
           sr.service_slug,
           COUNT(*) FILTER (WHERE ss.status = 'AVAILABLE')::text AS open_slots,
           COUNT(*) FILTER (WHERE ss.status = 'BOOKED')::text AS booked_slots
         FROM service_slots ss
         JOIN service_resources sr ON sr.id = ss.resource_id
         WHERE ss.slot_date = CURRENT_DATE
         GROUP BY sr.service_slug`
      ).catch(() => ({ rows: [] as Array<{ service_slug: string; open_slots: string; booked_slots: string }> })),
    ]);

    const svcItems = svcCmsRes.rows[0]?.content_json?.items || [];
    const visBySlug = new Map<string, boolean>();
    for (const item of svcItems) {
      const h = String(item.href || "").toLowerCase();
      if (h.includes("turf")) visBySlug.set("turf", item.isVisible !== false);
      if (h.includes("pool")) visBySlug.set("pool", item.isVisible !== false);
      if (h.includes("cowork")) visBySlug.set("cowork", item.isVisible !== false);
      if (h.includes("banquet")) visBySlug.set("banquet", item.isVisible !== false);
      if (h.includes("cafe")) visBySlug.set("cafe", item.isVisible !== false);
    }

    const slotMap = new Map(slotCountsRes.rows.map((r) => [r.service_slug, r]));
    const facilityAvailability = [
      {
        slug: "turf",
        facility: "turf",
        label: "Sports Turf",
        mode: "BOOKABLE",
        status: (visBySlug.get("turf") ?? true) ? "Open" : "Hidden",
        isVisible: visBySlug.get("turf") ?? true,
        openSlotsToday: Number(slotMap.get("turf")?.open_slots ?? 0),
        bookedSlotsToday: Number(slotMap.get("turf")?.booked_slots ?? 0),
      },
      {
        slug: "pool",
        facility: "pool",
        label: "Swimming Pool",
        mode: "BOOKABLE",
        status: (visBySlug.get("pool") ?? true) ? "Open" : "Hidden",
        isVisible: visBySlug.get("pool") ?? true,
        openSlotsToday: Number(slotMap.get("pool")?.open_slots ?? 0),
        bookedSlotsToday: Number(slotMap.get("pool")?.booked_slots ?? 0),
      },
      {
        slug: "cowork",
        facility: "cowork",
        label: "Co-working",
        mode: "BOOKABLE",
        status: (visBySlug.get("cowork") ?? true) ? "Open" : "Hidden",
        isVisible: visBySlug.get("cowork") ?? true,
        openSlotsToday: Number(slotMap.get("coworking")?.open_slots ?? 0),
        bookedSlotsToday: Number(slotMap.get("coworking")?.booked_slots ?? 0),
      },
      {
        slug: "banquet",
        facility: "banquet",
        label: "Banquet Hall",
        mode: "BOOKABLE",
        status: (visBySlug.get("banquet") ?? true) ? "Open" : "Hidden",
        isVisible: visBySlug.get("banquet") ?? true,
        openSlotsToday: Number(slotMap.get("banquet")?.open_slots ?? 0),
        bookedSlotsToday: Number(slotMap.get("banquet")?.booked_slots ?? 0),
      },
      {
        slug: "cafe",
        facility: "cafe",
        label: "Porunai Café",
        mode: "VISIT_ONLY",
        status: "Visit-only",
        isVisible: visBySlug.get("cafe") ?? true,
        openSlotsToday: null,
        bookedSlotsToday: null,
      },
    ];

    const trend = trendRes.rows.map((r) => ({
      day: r.day,
      gross: Number(r.gross || 0),
      refunds: Number(r.refunds || 0),
      netRevenue: Math.max(0, Number(r.gross || 0) - Number(r.refunds || 0)),
      bookings: Number(r.bookings || 0),
    }));

    const customersCount = Number(usersCountRes.rows[0]?.cnt || 0);
    const openEnquiriesCount = Number(enquiriesRes.rows[0]?.cnt || 0);

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      ok: true,
      periodDays: days,
      // Canonical Desk.tsx Summary fields
      trend,
      arrivals: arrivalsRes.rows.map(mapBookingToSaleRow),
      recent: recentRes.rows.map(mapBookingToSaleRow),
      enquiries: openEnquiriesCount,
      customers: customersCount,
      inventory: facilityAvailability,
      // Extended Overview fields
      kpis: {
        revenueNet,
        revenueGross,
        refundsTotal,
        bookingsCount: Number(kpiRow.bookings_count || 0),
        customersCount,
        activePeriodCustomers: Number(kpiRow.distinct_customers || 0),
        openEnquiriesCount,
      },
      revenueTrend: trend,
      nextArrivals: arrivalsRes.rows,
      recentBookings: recentRes.rows,
      facilityAvailability,
      lastRefreshedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("GET /api/admin/overview failed:", err);
    res.status(500).json({ error: "Failed to load admin overview." });
  }
});

// ============================================================================
// SITE & FACILITY VISIBILITY
// ============================================================================

adminOpsRouter.get("/admin/site", requireStaffPermission("cms"), async (_req: Request, res: Response) => {
  try {
    const [svcRes, revRes] = await Promise.all([
      query<{ content_json: { items?: Array<Record<string, unknown>> }; updated_at: string }>(
        `SELECT content_json, updated_at FROM cms_sections WHERE page_key = 'global' AND section_key = 'services' LIMIT 1`
      ),
      query<{ page_key: string; revision_number: number; editor_name: string; created_at: string }>(
        `SELECT DISTINCT ON (page_key) page_key, revision_number, editor_name, created_at
         FROM cms_revisions
         ORDER BY page_key, revision_number DESC`
      ).catch(() => ({ rows: [] as Array<{ page_key: string; revision_number: number; editor_name: string; created_at: string }> })),
    ]);

    const items = (svcRes.rows[0]?.content_json?.items || []).map((item) => ({
      id: String(item.id || item.href || item.title || ""),
      title: String(item.title || ""),
      href: String(item.href || ""),
      isVisible: item.isVisible !== false,
    }));

    res.json({
      ok: true,
      items,
      pages: revRes.rows,
      version: svcRes.rows[0]?.updated_at || new Date().toISOString(),
    });
  } catch (err) {
    console.error("GET /api/admin/site failed:", err);
    res.status(500).json({ error: "Failed to load site configuration." });
  }
});

adminOpsRouter.put("/admin/facilities/:slug/visibility", requireStaffPermission("cms"), async (req: Request, res: Response) => {
  try {
    const slug = decodeURIComponent(String(req.params.slug || "")).trim().toLowerCase();
    const isVisible = Boolean(req.body?.isVisible);

    const { rows } = await query<{ content_json: Record<string, unknown> }>(
      `SELECT content_json FROM cms_sections WHERE page_key = 'global' AND section_key = 'services' LIMIT 1`
    );
    if (!rows[0]) {
      res.status(404).json({ error: "Global services CMS section not found." });
      return;
    }

    const content = { ...(rows[0].content_json || {}) };
    const items = Array.isArray(content.items) ? (content.items as Array<Record<string, unknown>>) : [];
    let updatedMatch = false;

    const nextItems = items.map((item) => {
      const href = String(item.href || "").toLowerCase();
      const id = String(item.id || "").toLowerCase();
      const matches =
        id === slug ||
        href.includes(`/${slug}`) ||
        id.includes(slug) ||
        (slug === "cowork" && (href.includes("cowork") || id.includes("cowork")));
      if (matches) {
        updatedMatch = true;
        return { ...item, isVisible };
      }
      return item;
    });

    if (!updatedMatch) {
      res.status(404).json({ error: `Facility '${slug}' not found in global services.` });
      return;
    }

    content.items = nextItems;
    await query(
      `UPDATE cms_sections SET content_json = $1::jsonb, updated_at = NOW() WHERE page_key = 'global' AND section_key = 'services'`,
      [JSON.stringify(content)]
    );

    res.json({ ok: true, slug, isVisible });
  } catch (err) {
    console.error("PUT /api/admin/facilities/:slug/visibility failed:", err);
    res.status(500).json({ error: "Failed to persist facility visibility." });
  }
});

// ============================================================================
// PHASE 03 & 07: BOOKINGS DESK, ACCOUNTS, INVOICES & AGENDA
// ============================================================================

async function handleDeskOrAccounts(req: Request, res: Response, isFinance: boolean) {
  try {
    const src = { ...(req.query || {}), ...((req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>) };
    const view = String(src.view || "all").toLowerCase();
    const q = String(src.q || "").trim();
    const facility = String(src.facility || "all").toLowerCase();
    const status = String(src.status || "all").toUpperCase();
    const paymentStatus = String(src.paymentStatus || src.payment || "all").toUpperCase();
    const from = String(src.from || "").trim();
    const to = String(src.to || "").trim();
    const page = Math.max(1, Number(src.page || 1));
    const limit = Math.min(50, Math.max(1, Number(src.limit || 20)));
    const offset = (page - 1) * limit;

    const where: string[] = ["1=1"];
    const params: unknown[] = [];

    if (view === "today") {
      where.push(`sb.booking_date = CURRENT_DATE`);
    } else if (view === "upcoming") {
      where.push(`sb.booking_date >= CURRENT_DATE AND sb.booking_status IN ('CONFIRMED', 'PENDING')`);
    } else if (view === "completed") {
      where.push(`(sb.booking_status = 'COMPLETED' OR sb.checked_in_at IS NOT NULL)`);
    } else if (view === "cancelled") {
      where.push(`sb.booking_status = 'CANCELLED'`);
    } else if (view === "refunds") {
      where.push(`(sb.refund_amount > 0 OR sb.refund_status <> 'NONE')`);
    }

    if (facility && facility !== "all") {
      params.push(facility);
      where.push(`sb.service_slug = $${params.length}`);
    }
    if (status && status !== "ALL") {
      params.push(status);
      where.push(`sb.booking_status = $${params.length}`);
    }
    if (paymentStatus && paymentStatus !== "ALL") {
      params.push(paymentStatus);
      where.push(`sb.payment_status = $${params.length}`);
    }
    if (from) {
      params.push(from);
      where.push(`sb.created_at::date >= $${params.length}::date`);
    }
    if (to) {
      params.push(to);
      where.push(`sb.created_at::date <= $${params.length}::date`);
    }
    if (q) {
      params.push(`%${q}%`);
      const p = `$${params.length}`;
      where.push(`(sb.booking_reference ILIKE ${p} OR sb.customer_name ILIKE ${p} OR sb.customer_phone ILIKE ${p})`);
    }

    const whereSql = where.join(" AND ");
    const aggRes = await query<{ total: string; gross: string; refunds: string; unresolved: string }>(
      `SELECT
         COUNT(*)::text AS total,
         COALESCE(SUM(CASE WHEN sb.payment_status IN ('PAID', 'PARTIALLY_PAID') THEN sb.total_amount ELSE 0 END), 0)::text AS gross,
         COALESCE(SUM(COALESCE(sb.refund_amount, 0)), 0)::text AS refunds,
         COUNT(*) FILTER (WHERE sb.payment_status = 'PENDING' OR sb.refund_status = 'FAILED')::text AS unresolved
       FROM service_bookings sb WHERE ${whereSql}`,
      params
    );
    const agg = aggRes.rows[0] || { total: "0", gross: "0", refunds: "0", unresolved: "0" };
    const total = Number(agg.total || 0);

    const rowsRes = await query(
      `SELECT sb.*, sr.name AS resource_name
       FROM service_bookings sb
       LEFT JOIN service_resources sr ON sr.id = sb.resource_id
       WHERE ${whereSql}
       ORDER BY sb.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    );

    res.json({
      ok: true,
      items: rowsRes.rows.map(mapBookingToSaleRow),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      ...(isFinance ? { gross: agg.gross } : {}),
      refunds: agg.refunds,
      unresolved: Number(agg.unresolved || 0),
    });
  } catch (err) {
    console.error("GET /api/admin/bookings/desk failed:", err);
    res.status(500).json({ error: "Failed to load bookings desk." });
  }
}

adminOpsRouter.get("/admin/bookings/desk", requireStaffPermission("overview"), (req, res) =>
  handleDeskOrAccounts(req, res, false)
);
adminOpsRouter.post("/admin/bookings/desk", requireStaffPermission("overview"), (req, res) =>
  handleDeskOrAccounts(req, res, false)
);

adminOpsRouter.get("/admin/accounts", requireStaffPermission("finance"), (req, res) =>
  handleDeskOrAccounts(req, res, true)
);
adminOpsRouter.post("/admin/accounts", requireStaffPermission("finance"), (req, res) =>
  handleDeskOrAccounts(req, res, true)
);

adminOpsRouter.get("/admin/invoices", requireStaffPermission("finance"), async (req: Request, res: Response) => {
  try {
    const from = String(req.query.from || "").trim();
    const to = String(req.query.to || "").trim();
    const where: string[] = ["1=1"];
    const params: unknown[] = [];
    if (from) {
      params.push(from);
      where.push(`created_at::date >= $${params.length}::date`);
    }
    if (to) {
      params.push(to);
      where.push(`created_at::date <= $${params.length}::date`);
    }
    const { rows } = await query(
      `SELECT * FROM finance_ledger WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT 200`,
      params
    );
    res.json({ ok: true, items: rows });
  } catch (err) {
    console.error("GET /api/admin/invoices failed:", err);
    res.status(500).json({ error: "Failed to load invoices." });
  }
});

adminOpsRouter.get("/admin/agenda", requireStaffPermission("overview"), async (req: Request, res: Response) => {
  try {
    const from = String(req.query.from || "").trim();
    const to = String(req.query.to || "").trim();
    const facility = String(req.query.facility || "").trim().toLowerCase();

    const where: string[] = ["1=1"];
    const params: unknown[] = [];
    if (from) {
      params.push(from);
      where.push(`sb.booking_date >= $${params.length}::date`);
    }
    if (to) {
      params.push(to);
      where.push(`sb.booking_date <= $${params.length}::date`);
    }
    if (facility && facility !== "all") {
      params.push(facility);
      where.push(`sb.service_slug = $${params.length}`);
    }

    const { rows } = await query(
      `SELECT sb.*, sr.name AS resource_name
       FROM service_bookings sb
       LEFT JOIN service_resources sr ON sr.id = sb.resource_id
       WHERE ${where.join(" AND ")}
       ORDER BY sb.booking_date ASC, sb.start_time ASC
       LIMIT 200`,
      params
    );

    res.json({
      ok: true,
      items: rows.map((r) => {
        const day = r.booking_date ? String(r.booking_date).slice(0, 10) : "";
        const starts = String(r.start_time || "");
        const ends = String(r.end_time || "");
        const resource = String(r.resource_name || r.service_slug || "Club");
        return {
          ...mapBookingToSaleRow(r),
          day,
          starts,
          ends,
          resource,
          state: String(r.booking_status || "PENDING"),
          facility: String(r.service_slug || ""),
          booking_date: day,
          start_time: starts,
          end_time: ends,
          resource_name: resource,
        };
      }),
    });
  } catch (err) {
    console.error("GET /api/admin/agenda failed:", err);
    res.status(500).json({ error: "Failed to load calendar agenda." });
  }
});

adminOpsRouter.get("/admin/bookings/:id", requireStaffPermission("overview"), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    const { rows } = await query(
      `SELECT sb.*, sr.name AS resource_name
       FROM service_bookings sb
       LEFT JOIN service_resources sr ON sr.id = sb.resource_id
       WHERE sb.id = $1::uuid LIMIT 1`,
      [id]
    );
    if (!rows[0]) {
      res.status(404).json({ error: "Booking not found." });
      return;
    }
    res.json({ ok: true, booking: rows[0] });
  } catch (err) {
    console.error("GET /api/admin/bookings/:id failed:", err);
    res.status(500).json({ error: "Failed to load booking details." });
  }
});

// ============================================================================
// PHASE 04, 05, 06, 08: ARCHIVE, ACADEMY, PLANS, ENQUIRIES, DIRECTORY, MEDIA, LOGS
// ============================================================================

adminOpsRouter.get("/admin/archive", requireStaffPermission("overview"), async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT id, booking_reference AS ref, 'service_bookings' AS origin, customer_name, service_slug AS facility,
              TO_CHAR(booking_date, 'YYYY-MM-DD') AS date_label,
              (start_time || ' - ' || end_time) AS slot_label,
              total_amount::text AS amount,
              booking_status AS status
       FROM service_bookings
       WHERE booking_status IN ('CANCELLED', 'COMPLETED')
       ORDER BY created_at DESC
       LIMIT 100`
    );
    res.json({ ok: true, items: rows });
  } catch (err) {
    console.error("GET /api/admin/archive failed:", err);
    res.status(500).json({ error: "Failed to load archive." });
  }
});

adminOpsRouter.get("/admin/academy", requireStaffPermission("pool"), async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT id, batch_name, days_pattern, start_time, end_time, lanes, is_active,
              CASE WHEN is_active THEN 'Active' ELSE 'Paused' END AS enabled
       FROM pool_academy_blocks
       ORDER BY id ASC`
    );
    res.json({ ok: true, items: rows });
  } catch (err) {
    console.error("GET /api/admin/academy failed:", err);
    res.status(500).json({ error: "Failed to load academy batches." });
  }
});

adminOpsRouter.put("/admin/academy/:id", requireStaffPermission("pool"), async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { batch_name, days_pattern, start_time, end_time, lanes, is_active } = req.body ?? {};
    const { rows } = await query(
      `UPDATE pool_academy_blocks
       SET batch_name = COALESCE($1, batch_name),
           days_pattern = COALESCE($2, days_pattern),
           start_time = COALESCE($3, start_time),
           end_time = COALESCE($4, end_time),
           lanes = COALESCE($5, lanes),
           is_active = COALESCE($6, is_active)
       WHERE id = $7
       RETURNING *`,
      [batch_name ?? null, days_pattern ?? null, start_time ?? null, end_time ?? null, lanes ?? null, is_active ?? null, id]
    );
    if (!rows[0]) {
      res.status(404).json({ error: "Academy batch not found." });
      return;
    }
    res.json({ ok: true, item: rows[0] });
  } catch (err) {
    console.error("PUT /api/admin/academy/:id failed:", err);
    res.status(500).json({ error: "Failed to update academy batch." });
  }
});

adminOpsRouter.get("/admin/plans", requireStaffPermission("passes"), async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT id, slug, category, name, subtitle, badge, monthly_price, is_active,
              CASE WHEN is_active THEN 'Active' ELSE 'Paused' END AS enabled
       FROM membership_plans
       ORDER BY sort_order ASC, id ASC`
    );
    res.json({ ok: true, items: rows });
  } catch (err) {
    console.error("GET /api/admin/plans failed:", err);
    res.status(500).json({ error: "Failed to load membership plans." });
  }
});

adminOpsRouter.put("/admin/passes/:id", requireStaffPermission("passes"), async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { name, subtitle, monthly_price, badge, is_active } = req.body ?? {};
    const { rows } = await query(
      `UPDATE membership_plans
       SET name = COALESCE($1, name),
           subtitle = COALESCE($2, subtitle),
           monthly_price = COALESCE($3, monthly_price),
           badge = COALESCE($4, badge),
           is_active = COALESCE($5, is_active)
       WHERE id = $6
       RETURNING *`,
      [name ?? null, subtitle ?? null, monthly_price ?? null, badge ?? null, is_active ?? null, id]
    );
    if (!rows[0]) {
      res.status(404).json({ error: "Membership plan not found." });
      return;
    }
    res.json({ ok: true, item: rows[0] });
  } catch (err) {
    console.error("PUT /api/admin/passes/:id failed:", err);
    res.status(500).json({ error: "Failed to update membership plan." });
  }
});

adminOpsRouter.get("/admin/requests", requireStaffPermission("overview"), async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT id, customer_name, customer_phone, occasion, hall_name, event_date, session_label,
              guest_count, package_name, notes, status,
              ''::text AS assigned_to, ''::text AS follow_up, ''::text AS staff_notes,
              created_at
       FROM banquet_enquiries
       ORDER BY created_at DESC
       LIMIT 100`
    );
    res.json({ ok: true, items: rows });
  } catch (err) {
    console.error("GET /api/admin/requests failed:", err);
    res.status(500).json({ error: "Failed to load enquiries." });
  }
});

adminOpsRouter.put("/admin/requests/:id", requireStaffPermission("overview"), async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { status, staff_notes } = req.body ?? {};
    const { rows } = await query(
      `UPDATE banquet_enquiries
       SET status = COALESCE($1, status),
           notes = CASE WHEN $2::text IS NOT NULL AND $2::text <> '' THEN $2::text ELSE notes END,
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [status ?? null, staff_notes ?? null, id]
    );
    if (!rows[0]) {
      res.status(404).json({ error: "Enquiry not found." });
      return;
    }
    res.json({ ok: true, item: rows[0] });
  } catch (err) {
    console.error("PUT /api/admin/requests/:id failed:", err);
    res.status(500).json({ error: "Failed to update enquiry." });
  }
});

async function handleDirectory(req: Request, res: Response) {
  try {
    const src = { ...(req.query || {}), ...((req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>) };
    const q = String(src.q || "").trim();
    const offset = Math.max(0, Number(src.offset || 0));
    const where = q ? `WHERE customer_name ILIKE $1 OR customer_phone ILIKE $1` : "";
    const params = q ? [`%${q}%`] : [];

    const { rows } = await query(
      `SELECT
         COALESCE(NULLIF(TRIM(customer_name), ''), 'Guest') AS customer_name,
         customer_phone,
         COUNT(*)::int AS bookings,
         TO_CHAR(MAX(created_at), 'YYYY-MM-DD HH24:MI') AS when
       FROM service_bookings
       ${where}
       GROUP BY COALESCE(NULLIF(TRIM(customer_name), ''), 'Guest'), customer_phone
       ORDER BY MAX(created_at) DESC
       LIMIT 30 OFFSET $${params.length + 1}`,
      [...params, offset]
    );
    res.json({ ok: true, items: rows });
  } catch (err) {
    console.error("GET /api/admin/directory failed:", err);
    res.status(500).json({ error: "Failed to load customer directory." });
  }
}

adminOpsRouter.get("/admin/directory", requireStaffPermission("overview"), handleDirectory);
adminOpsRouter.post("/admin/directory", requireStaffPermission("overview"), handleDirectory);

adminOpsRouter.get("/admin/media/library", requireStaffPermission("cms"), async (req: Request, res: Response) => {
  try {
    const q = String(req.query.q || "").trim().toLowerCase();
    const items = await listUploadedMedia();
    const filtered = q
      ? items.filter(
          (i) =>
            i.name.toLowerCase().includes(q) ||
            (i.sectionTag || "").toLowerCase().includes(q) ||
            (i.altText || "").toLowerCase().includes(q)
        )
      : items;
    res.json({ ok: true, items: filtered });
  } catch (err) {
    console.error("GET /api/admin/media/library failed:", err);
    res.status(500).json({ error: "Failed to load media library." });
  }
});

adminOpsRouter.get("/admin/media/usage", requireStaffPermission("cms"), async (req: Request, res: Response) => {
  try {
    const url = String(req.query.url || "").trim();
    if (!url) {
      res.status(400).json({ error: "url query param is required." });
      return;
    }
    const usages = await findMediaUsage(url);
    res.json({ ok: true, usages });
  } catch (err) {
    console.error("GET /api/admin/media/usage failed:", err);
    res.status(500).json({ error: "Failed to inspect media usage." });
  }
});

adminOpsRouter.get("/admin/activity-logs", requireStaffPermission("activity"), async (_req: Request, res: Response) => {
  try {
    const [cafeLogs, aboutLogs, revisions] = await Promise.all([
      query(
        `SELECT id::text, actor, action, entity_type, entity_id, details_json, created_at, 'Cafe CMS' AS source_area
         FROM cafe_audit_logs
         ORDER BY created_at DESC LIMIT 25`
      ).catch(() => ({ rows: [] })),
      query(
        `SELECT id::text, actor, action, entity_type, entity_id, details_json, created_at, 'About CMS' AS source_area
         FROM about_audit_logs
         ORDER BY created_at DESC LIMIT 25`
      ).catch(() => ({ rows: [] })),
      query(
        `SELECT id::text, editor_name AS actor, 'PUBLISH_REVISION' AS action, page_key AS entity_type, ('#' || revision_number)::text AS entity_id, jsonb_build_object('summary', summary) AS details_json, created_at, 'CMS Publish' AS source_area
         FROM cms_revisions
         ORDER BY created_at DESC LIMIT 25`
      ).catch(() => ({ rows: [] })),
    ]);

    const merged = [...cafeLogs.rows, ...aboutLogs.rows, ...revisions.rows]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 60);

    res.json({ ok: true, logs: merged });
  } catch (err) {
    console.error("GET /api/admin/activity-logs failed:", err);
    res.status(500).json({ error: "Failed to load activity history." });
  }
});
