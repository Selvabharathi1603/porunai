import crypto from "node:crypto";
import { Router } from "express";
import { query } from "../db";
import { MediaValidationError, uploadMediaFile } from "../services/storage";

export const homeCmsRouter = Router();

// Admin: Direct file upload (videos & images) to Supabase Storage (or local fallback)
homeCmsRouter.post("/admin/upload", async (req, res) => {
  try {
    const { filename, dataBase64, base64Data, prefix, sectionTag, altText } = req.body ?? {};
    const rawBase64 = dataBase64 || base64Data;
    if (!filename || !rawBase64) {
      res.status(400).json({ error: "filename and dataBase64 are required." });
      return;
    }

    const base64Clean = String(rawBase64).includes(",")
      ? String(rawBase64).split(",")[1]
      : String(rawBase64);

    const buffer = Buffer.from(base64Clean, "base64");
    const uploaded = await uploadMediaFile(String(filename), buffer, {
      prefix: typeof prefix === "string" ? prefix : undefined,
      sectionTag: typeof sectionTag === "string" ? sectionTag : undefined,
      altText: typeof altText === "string" ? altText : undefined,
    });

    res.json({
      ok: true,
      url: uploaded.url,
      filename: uploaded.filename,
      sha256: uploaded.sha256,
      sizeBytes: buffer.byteLength,
    });
  } catch (err) {
    if (err instanceof MediaValidationError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error("POST /api/admin/upload failed:", err);
    res.status(500).json({ error: "File upload failed." });
  }
});

// Global Home Page CMS bundle
homeCmsRouter.get("/cms/global", async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT section_key, content_json, is_visible, updated_at
       FROM cms_sections
       WHERE page_key = 'global'
       ORDER BY section_key ASC`
    );

    const sections: Record<string, unknown> = {};
    for (const row of rows) {
      if (row.is_visible !== false) {
        sections[row.section_key] = row.content_json;
      }
    }

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({ sections, raw: rows });
  } catch (err) {
    console.error("GET /api/cms/global failed:", err);
    res.status(500).json({ error: "Failed to load global Home CMS." });
  }
});

// Public Testimonials (filtered by testimonials_source_mode)
homeCmsRouter.get("/testimonials", async (_req, res) => {
  try {
    const { rows: intRows } = await query(
      `SELECT testimonials_source_mode, gbp_place_review_url, gbp_cached_rating,
              gbp_cached_total_reviews, gbp_min_star_filter, gbp_last_synced_at
       FROM integration_settings LIMIT 1`
    );
    const settings = intRows[0] || {
      testimonials_source_mode: "BOTH_HYBRID",
      gbp_place_review_url: null,
      gbp_cached_rating: 4.9,
      gbp_cached_total_reviews: 142,
      gbp_min_star_filter: 4,
      gbp_last_synced_at: null,
    };

    const mode = String(settings.testimonials_source_mode || "BOTH_HYBRID");
    const minStars = Number(settings.gbp_min_star_filter ?? 4);

    let whereClause = `is_visible = TRUE`;
    const params: unknown[] = [];

    if (mode === "GOOGLE_ONLY") {
      params.push(minStars);
      whereClause += ` AND source = 'GOOGLE_GBP' AND rating >= $1`;
    } else if (mode === "MANUAL_ONLY") {
      whereClause += ` AND source = 'MANUAL'`;
    } else {
      params.push(minStars);
      whereClause += ` AND (source = 'MANUAL' OR (source = 'GOOGLE_GBP' AND rating >= $1))`;
    }

    const { rows: reviews } = await query(
      `SELECT id, source, external_review_id, author_name, author_avatar_url,
              author_subtitle, rating, amenity_tag, quote, reviewed_at, is_featured, sort_order
       FROM testimonials
       WHERE ${whereClause}
       ORDER BY is_featured DESC, sort_order ASC, reviewed_at DESC
       LIMIT 50`,
      params
    );

    const preferredOrder = ["Turf", "Pool", "Co-Working", "Banquet", "Cafe"];
    const tagSet = new Set<string>();
    for (const rev of reviews) {
      const tag = String(rev.amenity_tag || "").trim();
      if (tag) tagSet.add(tag);
    }
    const orderedTags = [
      ...preferredOrder.filter((t) => tagSet.has(t)),
      ...Array.from(tagSet).filter((t) => !preferredOrder.includes(t)),
    ];

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      mode,
      googleRating: Number(settings.gbp_cached_rating ?? 4.9),
      googleReviewCount: Number(settings.gbp_cached_total_reviews ?? 0),
      writeReviewUrl: settings.gbp_place_review_url || "https://g.page/r/",
      lastSyncedAt: settings.gbp_last_synced_at || null,
      amenityTags: orderedTags,
      reviews,
    });
  } catch (err) {
    console.error("GET /api/testimonials failed:", err);
    res.status(500).json({ error: "Failed to load testimonials." });
  }
});

// Admin: Get all testimonials + GBP settings
homeCmsRouter.get("/admin/testimonials", async (_req, res) => {
  try {
    const { rows: intRows } = await query(
      `SELECT testimonials_source_mode, gbp_account_id, gbp_location_id,
              gbp_place_review_url, gbp_cached_rating, gbp_cached_total_reviews,
              gbp_min_star_filter, gbp_last_synced_at
       FROM integration_settings LIMIT 1`
    );
    const { rows: reviews } = await query(
      `SELECT * FROM testimonials ORDER BY is_featured DESC, sort_order ASC, reviewed_at DESC`
    );
    res.json({ settings: intRows[0] || null, reviews });
  } catch (err) {
    console.error("GET /api/admin/testimonials failed:", err);
    res.status(500).json({ error: "Failed to load admin testimonials." });
  }
});

// Admin: Update testimonials source mode & GBP config
homeCmsRouter.patch("/admin/testimonials/settings", async (req, res) => {
  try {
    const {
      testimonials_source_mode,
      gbp_account_id,
      gbp_location_id,
      gbp_place_review_url,
      gbp_min_star_filter,
    } = req.body ?? {};

    const allowedModes = new Set(["GOOGLE_ONLY", "MANUAL_ONLY", "BOTH_HYBRID"]);
    const nextMode =
      testimonials_source_mode && allowedModes.has(String(testimonials_source_mode))
        ? String(testimonials_source_mode)
        : null;

    const { rows } = await query(
      `UPDATE integration_settings
       SET testimonials_source_mode = COALESCE($1, testimonials_source_mode),
           gbp_account_id = COALESCE($2, gbp_account_id),
           gbp_location_id = COALESCE($3, gbp_location_id),
           gbp_place_review_url = COALESCE($4, gbp_place_review_url),
           gbp_min_star_filter = COALESCE($5, gbp_min_star_filter),
           updated_at = NOW()
       RETURNING testimonials_source_mode, gbp_account_id, gbp_location_id,
                 gbp_place_review_url, gbp_cached_rating, gbp_cached_total_reviews,
                 gbp_min_star_filter, gbp_last_synced_at`,
      [
        nextMode,
        gbp_account_id ?? null,
        gbp_location_id ?? null,
        gbp_place_review_url ?? null,
        gbp_min_star_filter !== undefined ? Number(gbp_min_star_filter) : null,
      ]
    );

    res.json({ settings: rows[0] || null });
  } catch (err) {
    console.error("PATCH /api/admin/testimonials/settings failed:", err);
    res.status(500).json({ error: "Failed to save testimonial settings." });
  }
});

// Admin: Sync Google Business Profile reviews
homeCmsRouter.post("/admin/testimonials/sync-google", async (_req, res) => {
  try {
    const { rows: intRows } = await query(
      `SELECT gbp_account_id, gbp_location_id FROM integration_settings LIMIT 1`
    );
    const accountId = intRows[0]?.gbp_account_id;
    const locationId = intRows[0]?.gbp_location_id;
    const accessToken = process.env.GBP_ACCESS_TOKEN;

    if (!accountId || !locationId || !accessToken) {
      res.status(200).json({
        ok: false,
        syncedCount: 0,
        message:
          "Google Business Profile OAuth credentials (GBP_ACCESS_TOKEN) or Account/Location IDs are not yet configured. Existing curated & seeded GBP reviews remain active.",
      });
      return;
    }

    const gbpUrl = `https://mybusiness.googleapis.com/v4/accounts/${encodeURIComponent(
      accountId
    )}/locations/${encodeURIComponent(locationId)}/reviews`;

    const gbpRes = await fetch(gbpUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!gbpRes.ok) {
      const errText = await gbpRes.text();
      res.status(502).json({
        ok: false,
        syncedCount: 0,
        message: `Google Business Profile API returned ${gbpRes.status}: ${errText.slice(0, 180)}`,
      });
      return;
    }

    const gbpData = (await gbpRes.json()) as {
      averageRating?: number;
      totalReviewCount?: number;
      reviews?: Array<{
        reviewId: string;
        reviewer?: { displayName?: string; profilePhotoUrl?: string };
        starRating?: string;
        comment?: string;
        createTime?: string;
      }>;
    };

    const starMap: Record<string, number> = {
      ONE: 1,
      TWO: 2,
      THREE: 3,
      FOUR: 4,
      FIVE: 5,
    };

    let syncedCount = 0;
    for (const rev of gbpData.reviews || []) {
      if (!rev.reviewId || !rev.comment) continue;
      const rating = starMap[rev.starRating || "FIVE"] || 5;
      await query(
        `INSERT INTO testimonials (
           source, external_review_id, author_name, author_avatar_url,
           author_subtitle, rating, amenity_tag, quote, reviewed_at, is_visible
         )
         VALUES ('GOOGLE_GBP', $1, $2, $3, 'Google Verified Reviewer', $4, 'All', $5, COALESCE($6::timestamptz, NOW()), TRUE)
         ON CONFLICT (external_review_id)
         DO UPDATE SET
           author_name = EXCLUDED.author_name,
           author_avatar_url = EXCLUDED.author_avatar_url,
           rating = EXCLUDED.rating,
           quote = EXCLUDED.quote,
           updated_at = NOW()`,
        [
          rev.reviewId,
          rev.reviewer?.displayName || "Google Reviewer",
          rev.reviewer?.profilePhotoUrl || null,
          rating,
          rev.comment,
          rev.createTime || null,
        ]
      );
      syncedCount++;
    }

    await query(
      `UPDATE integration_settings
       SET gbp_cached_rating = COALESCE($1, gbp_cached_rating),
           gbp_cached_total_reviews = COALESCE($2, gbp_cached_total_reviews),
           gbp_last_synced_at = NOW(),
           updated_at = NOW()`,
      [gbpData.averageRating ?? null, gbpData.totalReviewCount ?? null]
    );

    res.json({
      ok: true,
      syncedCount,
      message: `Synced ${syncedCount} Google Business Profile reviews.`,
    });
  } catch (err) {
    console.error("POST /api/admin/testimonials/sync-google failed:", err);
    res.status(500).json({ error: "Failed to sync Google Business Profile reviews." });
  }
});

// Admin: Create manual testimonial
homeCmsRouter.post("/admin/testimonials", async (req, res) => {
  try {
    const {
      author_name,
      author_subtitle = "",
      author_avatar_url = null,
      rating = 5,
      amenity_tag = "All",
      quote,
      is_featured = false,
      is_visible = true,
      sort_order = 0,
    } = req.body ?? {};

    if (!author_name || !quote) {
      res.status(400).json({ error: "author_name and quote are required." });
      return;
    }

    const { rows } = await query(
      `INSERT INTO testimonials (
         source, author_name, author_subtitle, author_avatar_url, rating,
         amenity_tag, quote, is_featured, is_visible, sort_order
       )
       VALUES ('MANUAL', $1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        String(author_name).trim(),
        String(author_subtitle || "").trim(),
        author_avatar_url,
        Math.min(5, Math.max(1, Number(rating) || 5)),
        String(amenity_tag || "All"),
        String(quote).trim(),
        Boolean(is_featured),
        Boolean(is_visible),
        Number(sort_order) || 0,
      ]
    );

    res.status(201).json({ review: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/testimonials failed:", err);
    res.status(500).json({ error: "Failed to create testimonial." });
  }
});

// Admin: Update testimonial
homeCmsRouter.patch("/admin/testimonials/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const {
      author_name,
      author_subtitle,
      rating,
      amenity_tag,
      quote,
      is_featured,
      is_visible,
      sort_order,
    } = req.body ?? {};

    const { rows } = await query(
      `UPDATE testimonials
       SET author_name = COALESCE($1, author_name),
           author_subtitle = COALESCE($2, author_subtitle),
           rating = COALESCE($3, rating),
           amenity_tag = COALESCE($4, amenity_tag),
           quote = COALESCE($5, quote),
           is_featured = COALESCE($6, is_featured),
           is_visible = COALESCE($7, is_visible),
           sort_order = COALESCE($8, sort_order),
           updated_at = NOW()
       WHERE id = $9::uuid
       RETURNING *`,
      [
        author_name ?? null,
        author_subtitle ?? null,
        rating !== undefined ? Math.min(5, Math.max(1, Number(rating) || 5)) : null,
        amenity_tag ?? null,
        quote ?? null,
        is_featured !== undefined ? Boolean(is_featured) : null,
        is_visible !== undefined ? Boolean(is_visible) : null,
        sort_order !== undefined ? Number(sort_order) : null,
        id,
      ]
    );

    if (rows.length === 0) {
      res.status(404).json({ error: "Testimonial not found." });
      return;
    }
    res.json({ review: rows[0] });
  } catch (err) {
    console.error("PATCH /api/admin/testimonials/:id failed:", err);
    res.status(500).json({ error: "Failed to update testimonial." });
  }
});

// Admin: Delete testimonial
homeCmsRouter.delete("/admin/testimonials/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await query(`DELETE FROM testimonials WHERE id = $1::uuid`, [id]);
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/testimonials/:id failed:", err);
    res.status(500).json({ error: "Failed to delete testimonial." });
  }
});

// Footer Club Updates Subscriber
homeCmsRouter.post("/club-updates/subscribe", async (req, res) => {
  try {
    const raw = String(req.body?.contact || "").trim();
    if (!raw) {
      res.status(400).json({ error: "Enter a WhatsApp number or email address." });
      return;
    }

    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw);
    const digits = raw.replace(/\D/g, "");
    const isPhone = digits.length >= 10 && digits.length <= 13;

    if (!isEmail && !isPhone) {
      res.status(400).json({ error: "Enter a valid 10-digit WhatsApp number or email address." });
      return;
    }

    const contactType = isEmail ? "email" : "whatsapp";
    const normalized = isEmail ? raw.toLowerCase() : digits.slice(-10);

    await query(
      `INSERT INTO club_subscribers (contact, contact_type)
       VALUES ($1, $2)
       ON CONFLICT (contact) DO NOTHING`,
      [normalized, contactType]
    );

    res.json({ ok: true, contact: normalized, contact_type: contactType });
  } catch (err) {
    console.error("POST /api/club-updates/subscribe failed:", err);
    res.status(500).json({ error: "Failed to subscribe for club updates." });
  }
});

// Admin: List club subscribers
homeCmsRouter.get("/admin/subscribers", async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT id, contact, contact_type, created_at
       FROM club_subscribers
       ORDER BY created_at DESC
       LIMIT 500`
    );
    res.json({ subscribers: rows });
  } catch (err) {
    console.error("GET /api/admin/subscribers failed:", err);
    res.status(500).json({ error: "Failed to fetch subscribers." });
  }
});

// (Canonical GET /api/cms/cafe lives in routes/cafeCms.ts)

// Passes & Membership Plans API (PostgreSQL-backed /passes)
homeCmsRouter.get("/passes", async (_req, res) => {
  try {
    const [heroRes, plansRes, subsCountRes] = await Promise.all([
      query(
        `SELECT content_json FROM cms_sections WHERE page_key = 'passes' AND section_key = 'hero' LIMIT 1`
      ),
      query(
        `SELECT id, slug, category, name, subtitle, badge, monthly_price, highlighted, features_json, is_active, sort_order
         FROM membership_plans
         WHERE is_active = TRUE
         ORDER BY category ASC, sort_order ASC, id ASC`
      ),
      query(`SELECT COUNT(*)::int AS active_count FROM membership_subscriptions WHERE status = 'ACTIVE'`),
    ]);

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      hero: heroRes.rows[0]?.content_json || null,
      plans: plansRes.rows,
      activeSubscriptions: subsCountRes.rows[0]?.active_count || 0,
    });
  } catch (err) {
    console.error("GET /api/passes failed:", err);
    res.status(500).json({ error: "Failed to load membership plans." });
  }
});

homeCmsRouter.post("/passes/subscribe", async (req, res) => {
  try {
    const {
      customer_name = "Porunai Member",
      customer_phone = "",
      customer_email = "",
      plan_category = "ALL_INCLUSIVE",
      plan_name,
      billing_cycle = "monthly",
      amount_inr,
      bundle_items = [],
    } = req.body ?? {};

    if (!plan_name || Number(amount_inr) <= 0) {
      res.status(400).json({ error: "plan_name and positive amount_inr are required." });
      return;
    }

    const plan_ref = `POR-MEM-${Math.floor(100000 + Math.random() * 900000)}`;
    const qr_token = `PORUNAI-MEM-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;

    const { rows } = await query(
      `INSERT INTO membership_subscriptions
         (plan_ref, customer_name, customer_phone, customer_email, plan_category, plan_name, billing_cycle, amount_inr, bundle_items_json, qr_token, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, 'ACTIVE')
       RETURNING *`,
      [
        plan_ref,
        String(customer_name).trim() || "Porunai Member",
        String(customer_phone).trim(),
        String(customer_email).trim(),
        String(plan_category),
        String(plan_name),
        String(billing_cycle),
        Number(amount_inr),
        JSON.stringify(Array.isArray(bundle_items) ? bundle_items : []),
        qr_token,
      ]
    );

    res.status(201).json({ subscription: rows[0] });
  } catch (err) {
    console.error("POST /api/passes/subscribe failed:", err);
    res.status(500).json({ error: "Failed to activate membership pass." });
  }
});

homeCmsRouter.put("/admin/passes/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { name, subtitle, badge, monthly_price, highlighted, features_json, is_active } = req.body ?? {};
    const { rows } = await query(
      `UPDATE membership_plans
       SET name = COALESCE($1, name),
           subtitle = COALESCE($2, subtitle),
           badge = COALESCE($3, badge),
           monthly_price = COALESCE($4, monthly_price),
           highlighted = COALESCE($5, highlighted),
           features_json = COALESCE($6::jsonb, features_json),
           is_active = COALESCE($7, is_active),
           updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [
        name ?? null,
        subtitle ?? null,
        badge ?? null,
        monthly_price !== undefined ? Number(monthly_price) : null,
        highlighted !== undefined ? Boolean(highlighted) : null,
        features_json !== undefined ? JSON.stringify(features_json) : null,
        is_active !== undefined ? Boolean(is_active) : null,
        Number(id),
      ]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Membership plan not found." });
      return;
    }
    res.json({ plan: rows[0] });
  } catch (err) {
    console.error("PUT /api/admin/passes/:id failed:", err);
    res.status(500).json({ error: "Failed to update membership plan." });
  }
});
