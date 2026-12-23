import crypto from "node:crypto";
import { Request, Response, Router } from "express";
import { PoolClient } from "pg";
import { pool, query } from "../db";
import { AuthenticatedStaff, requireStaffPermission } from "../middleware/staffAuth";
import {
  deleteUploadedMedia,
  findMediaUsage,
  isDeletableUploadUrl,
  listUploadedMedia,
  MediaValidationError,
  uploadMediaFile,
} from "../services/storage";

export const cafeCmsRouter = Router();

const VALID_MOTION_PRESETS = new Set(["off", "subtle", "standard"]);
const ALLOWED_LINK_REGEX = /^(?:\/|#|https?:\/\/|tel:|mailto:)/i;

function getStaffActor(req: Request): string {
  const staff = (req as Request & { staffUser?: AuthenticatedStaff }).staffUser;
  return staff?.full_name || staff?.username || "Super Admin";
}

function isSafeLink(url: unknown): boolean {
  if (url === undefined || url === null) return true;
  const s = String(url).trim();
  if (!s) return true;
  if (/^(?:javascript|vbscript|data):/i.test(s)) return false;
  return ALLOWED_LINK_REGEX.test(s);
}

function sanitizeSectionLinks(obj: Record<string, unknown>, fields: string[]): string | null {
  for (const field of fields) {
    if (field in obj && !isSafeLink(obj[field])) {
      return `Invalid link scheme in field '${field}'. Use https://, /, #, tel:, or mailto:.`;
    }
  }
  return null;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
}

async function triggerFrontendRevalidate(paths: string[]) {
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
      body: JSON.stringify({ paths, tags: ["cafe-cms"] }),
      signal: controller.signal,
    });
    clearTimeout(timer);
  } catch {
    // Non-fatal in case frontend dev server isn't listening during tests/migrations
  }
}

async function logCafeAudit(
  actor: string,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown> = {}
) {
  await query(
    `INSERT INTO cafe_audit_logs (actor, action, entity_type, entity_id, details_json)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [actor, action, entityType, entityId, JSON.stringify(details)]
  ).catch((err) => console.warn("cafe_audit_logs insert failed:", err));
}

async function getCafeRevisionInfo(clientOrPool: Pick<PoolClient, "query"> = pool) {
  const { rows } = await clientOrPool.query<{
    pub_rev: number | null;
    draft_rev: number | null;
    max_rev: number | null;
    pub_updated: string | null;
  }>(
    `SELECT
       MAX(CASE WHEN page_key = 'cafe' THEN revision END)::int AS pub_rev,
       MAX(CASE WHEN page_key = 'cafe_draft' THEN revision END)::int AS draft_rev,
       MAX(revision)::int AS max_rev,
       MAX(CASE WHEN page_key = 'cafe' THEN updated_at END) AS pub_updated
     FROM cms_sections
     WHERE page_key IN ('cafe', 'cafe_draft')`
  );
  const revRows = await clientOrPool.query<{ max_snap_rev: number | null }>(
    `SELECT MAX(revision_number)::int AS max_snap_rev FROM cms_revisions WHERE page_key = 'cafe'`
  );
  const publishedRevision = Number(revRows.rows[0]?.max_snap_rev ?? rows[0]?.pub_rev ?? 1);
  const currentRevision = Math.max(
    publishedRevision,
    Number(rows[0]?.pub_rev ?? 1),
    Number(rows[0]?.draft_rev ?? 1)
  );
  return {
    publishedRevision,
    currentRevision,
    updatedAt: rows[0]?.pub_updated || null,
  };
}

async function loadScopedSections(pageKey: string) {
  const { rows } = await query<{
    section_key: string;
    content_json: Record<string, unknown>;
    is_visible: boolean;
    revision: number;
    updated_at: string;
  }>(
    `SELECT section_key, content_json, is_visible, revision, updated_at
     FROM cms_sections
     WHERE page_key = $1
     ORDER BY section_key ASC`,
    [pageKey]
  );
  const out: Record<string, unknown> = {};
  for (const row of rows) {
    out[row.section_key] = {
      is_visible: row.is_visible !== false,
      revision: row.revision,
      updated_at: row.updated_at,
      ...(row.content_json || {}),
    };
  }
  return out;
}

async function loadScopedCollections(
  scope: "DRAFT" | "PUBLISHED",
  includeArchived = false,
  dbClient: Pick<PoolClient, "query"> = pool
) {
  const archiveClause = includeArchived ? "" : "AND is_archived = FALSE";
  const catsRes = await dbClient.query<Record<string, unknown>>(
    `SELECT * FROM cafe_categories WHERE scope = $1 ${archiveClause} ORDER BY sort_order ASC, created_at ASC`,
    [scope]
  );
  const itemsRes = await dbClient.query<Record<string, unknown>>(
    `SELECT * FROM cafe_items WHERE scope = $1 ${archiveClause} ORDER BY sort_order ASC, created_at ASC`,
    [scope]
  );
  const varsRes = await dbClient.query<Record<string, unknown>>(
    `SELECT v.* FROM cafe_item_variants v
     INNER JOIN cafe_items i ON i.id = v.item_id AND i.scope = v.scope
     WHERE v.scope = $1 ${includeArchived ? "" : "AND i.is_archived = FALSE"}
     ORDER BY v.sort_order ASC`,
    [scope]
  );
  const favsRes = await dbClient.query<Record<string, unknown>>(
    `SELECT * FROM cafe_favourites WHERE scope = $1 ${archiveClause} ORDER BY sort_order ASC, created_at ASC`,
    [scope]
  );
  const favLinksRes = await dbClient.query<{ favourite_id: string; item_id: string }>(
    `SELECT * FROM cafe_favourite_items WHERE scope = $1 ORDER BY sort_order ASC`,
    [scope]
  );
  const galRes = await dbClient.query<Record<string, unknown>>(
    `SELECT * FROM cafe_gallery_items WHERE scope = $1 ${archiveClause} ORDER BY sort_order ASC, created_at ASC`,
    [scope]
  );
  const hoursRes = await dbClient.query<Record<string, unknown>>(
    `SELECT * FROM cafe_operating_hours WHERE scope = $1 ORDER BY sort_order ASC, day_of_week ASC`,
    [scope]
  );
  const closedRes = await dbClient.query<Record<string, unknown>>(
    `SELECT * FROM cafe_closed_dates WHERE scope = $1 ORDER BY closed_date ASC`,
    [scope]
  );

  const variantsByItem = new Map<string, Array<Record<string, unknown>>>();
  for (const v of varsRes.rows) {
    const itemId = String(v.item_id);
    const arr = variantsByItem.get(itemId) || [];
    arr.push(v);
    variantsByItem.set(itemId, arr);
  }

  const itemsWithVariants: Array<Record<string, unknown>> = itemsRes.rows.map((it) => ({
    ...it,
    variants: variantsByItem.get(String(it.id)) || [],
  }));

  const linksByFav = new Map<string, string[]>();
  for (const l of favLinksRes.rows) {
    const arr = linksByFav.get(l.favourite_id) || [];
    arr.push(l.item_id);
    linksByFav.set(l.favourite_id, arr);
  }

  const favouritesWithLinks: Array<Record<string, unknown>> = favsRes.rows.map((fv) => ({
    ...fv,
    linked_item_ids: linksByFav.get(String(fv.id)) || [],
  }));

  return {
    categories: catsRes.rows,
    items: itemsWithVariants,
    favourites: favouritesWithLinks,
    gallery: galRes.rows,
    hours: hoursRes.rows,
    closedDates: closedRes.rows,
  };
}

async function buildPublishedSnapshot(clientOrPool: Pick<PoolClient, "query"> = pool) {
  const sectionsRes = await clientOrPool.query<{
    section_key: string;
    content_json: Record<string, unknown>;
    is_visible: boolean;
    updated_at: string;
  }>(
    `SELECT section_key, content_json, is_visible, updated_at
     FROM cms_sections
     WHERE page_key = 'cafe'
     ORDER BY section_key ASC`
  );
  const cols = await loadScopedCollections("PUBLISHED", false, clientOrPool);
  const resRes = await clientOrPool.query(
    `SELECT id, name, capacity, metadata_json, is_active
     FROM service_resources
     WHERE service_slug = 'cafe' AND is_active = TRUE
     ORDER BY id ASC`
  );
  const pricingRes = await clientOrPool.query(
    `SELECT * FROM pricing_configs WHERE service_slug = 'cafe' LIMIT 1`
  );
  const schedRes = await clientOrPool.query(
    `SELECT * FROM facility_schedules WHERE service_slug = 'cafe' LIMIT 1`
  );
  const revInfo = await getCafeRevisionInfo(clientOrPool);

  const sections: Record<string, unknown> = {};
  for (const row of sectionsRes.rows) {
    sections[row.section_key] = {
      is_visible: row.is_visible !== false,
      updated_at: row.updated_at,
      ...(row.content_json || {}),
    };
  }

  const visibleCategories = cols.categories.filter((c) => c.is_visible !== false);
  const visibleCatIds = new Set(visibleCategories.map((c) => c.id));
  const visibleItems = cols.items.filter(
    (it) => it.is_visible !== false && visibleCatIds.has(it.category_id)
  );
  const visibleFavourites = cols.favourites.filter((f) => f.is_visible !== false);
  const visibleGallery = cols.gallery.filter((g) => g.is_visible !== false);

  return {
    initialized: sectionsRes.rows.length > 0,
    capability: "VISIT_ONLY" as const,
    revision: revInfo.publishedRevision,
    updatedAt: revInfo.updatedAt,
    sections,
    menu: {
      categories: visibleCategories,
      items: visibleItems,
    },
    gallery: visibleGallery,
    favourites: visibleFavourites,
    hours: cols.hours,
    closedDates: cols.closedDates,
    resources: resRes.rows,
    pricing: pricingRes.rows[0] || null,
    schedule: schedRes.rows[0] || null,
  };
}

async function copyScopeData(
  client: PoolClient,
  fromScope: "DRAFT" | "PUBLISHED",
  toScope: "DRAFT" | "PUBLISHED"
) {
  await client.query(`DELETE FROM cafe_favourite_items WHERE scope = $1`, [toScope]);
  await client.query(`DELETE FROM cafe_favourites WHERE scope = $1`, [toScope]);
  await client.query(`DELETE FROM cafe_item_variants WHERE scope = $1`, [toScope]);
  await client.query(`DELETE FROM cafe_items WHERE scope = $1`, [toScope]);
  await client.query(`DELETE FROM cafe_categories WHERE scope = $1`, [toScope]);
  await client.query(`DELETE FROM cafe_gallery_items WHERE scope = $1`, [toScope]);
  await client.query(`DELETE FROM cafe_operating_hours WHERE scope = $1`, [toScope]);
  await client.query(`DELETE FROM cafe_closed_dates WHERE scope = $1`, [toScope]);

  await client.query(
    `INSERT INTO cafe_categories
       (id, scope, slug, name_en, name_ta, subtitle_en, subtitle_ta, cover_image_url, decor_image_url, sort_order, is_visible, is_archived, created_at, updated_at)
     SELECT id, $2, slug, name_en, name_ta, subtitle_en, subtitle_ta, cover_image_url, decor_image_url, sort_order, is_visible, is_archived, created_at, NOW()
     FROM cafe_categories WHERE scope = $1`,
    [fromScope, toScope]
  );

  await client.query(
    `INSERT INTO cafe_items
       (id, scope, category_id, slug, title_en, title_ta, description_en, description_ta, image_url, alt_text_en, alt_text_ta, dietary_tags, allergens, badge_en, badge_ta, is_available, is_visible, is_archived, is_combo, sort_order, created_at, updated_at)
     SELECT id, $2, category_id, slug, title_en, title_ta, description_en, description_ta, image_url, alt_text_en, alt_text_ta, dietary_tags, allergens, badge_en, badge_ta, is_available, is_visible, is_archived, is_combo, sort_order, created_at, NOW()
     FROM cafe_items WHERE scope = $1`,
    [fromScope, toScope]
  );

  await client.query(
    `INSERT INTO cafe_item_variants
       (id, scope, item_id, label_en, label_ta, size_code, price_paise, is_free, is_available, sort_order)
     SELECT id, $2, item_id, label_en, label_ta, size_code, price_paise, is_free, is_available, sort_order
     FROM cafe_item_variants WHERE scope = $1`,
    [fromScope, toScope]
  );

  await client.query(
    `INSERT INTO cafe_favourites
       (id, scope, title_en, title_ta, caption_en, caption_ta, image_url, alt_text_en, alt_text_ta, badge_en, badge_ta, action_label_en, action_label_ta, combo_item_id, sort_order, is_visible, is_archived, created_at, updated_at)
     SELECT id, $2, title_en, title_ta, caption_en, caption_ta, image_url, alt_text_en, alt_text_ta, badge_en, badge_ta, action_label_en, action_label_ta, combo_item_id, sort_order, is_visible, is_archived, created_at, NOW()
     FROM cafe_favourites WHERE scope = $1`,
    [fromScope, toScope]
  );

  await client.query(
    `INSERT INTO cafe_favourite_items (favourite_id, item_id, scope, sort_order)
     SELECT favourite_id, item_id, $2, sort_order
     FROM cafe_favourite_items WHERE scope = $1`,
    [fromScope, toScope]
  );

  await client.query(
    `INSERT INTO cafe_gallery_items
       (id, scope, title_en, title_ta, caption_en, caption_ta, image_url, alt_text_en, alt_text_ta, focal_x, focal_y, is_featured, sort_order, is_visible, is_archived, created_at, updated_at)
     SELECT id, $2, title_en, title_ta, caption_en, caption_ta, image_url, alt_text_en, alt_text_ta, focal_x, focal_y, is_featured, sort_order, is_visible, is_archived, created_at, NOW()
     FROM cafe_gallery_items WHERE scope = $1`,
    [fromScope, toScope]
  );

  await client.query(
    `INSERT INTO cafe_operating_hours
       (id, scope, day_of_week, day_label_en, day_label_ta, is_closed, periods_json, sort_order)
     SELECT id, $2, day_of_week, day_label_en, day_label_ta, is_closed, periods_json, sort_order
     FROM cafe_operating_hours WHERE scope = $1`,
    [fromScope, toScope]
  );

  await client.query(
    `INSERT INTO cafe_closed_dates (id, scope, closed_date, reason_en, reason_ta)
     SELECT id, $2, closed_date, reason_en, reason_ta
     FROM cafe_closed_dates WHERE scope = $1`,
    [fromScope, toScope]
  );
}

async function hasDraftChangesInDb(): Promise<boolean> {
  const [secDraftRes, diffCats, diffItems, diffVars, diffFavs, diffGal, diffHours, diffClosed] =
    await Promise.all([
      query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM cms_sections WHERE page_key = 'cafe_draft'`),
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM (
           SELECT id, slug, name_en, name_ta, subtitle_en, subtitle_ta, cover_image_url, decor_image_url, sort_order, is_visible, is_archived FROM cafe_categories WHERE scope = 'DRAFT'
           EXCEPT
           SELECT id, slug, name_en, name_ta, subtitle_en, subtitle_ta, cover_image_url, decor_image_url, sort_order, is_visible, is_archived FROM cafe_categories WHERE scope = 'PUBLISHED'
         ) t`
      ),
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM (
           SELECT id, category_id, slug, title_en, title_ta, description_en, description_ta, image_url, alt_text_en, alt_text_ta, dietary_tags::text, allergens::text, badge_en, badge_ta, is_available, is_visible, is_archived, is_combo, sort_order FROM cafe_items WHERE scope = 'DRAFT'
           EXCEPT
           SELECT id, category_id, slug, title_en, title_ta, description_en, description_ta, image_url, alt_text_en, alt_text_ta, dietary_tags::text, allergens::text, badge_en, badge_ta, is_available, is_visible, is_archived, is_combo, sort_order FROM cafe_items WHERE scope = 'PUBLISHED'
         ) t`
      ),
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM (
           SELECT id, item_id, label_en, label_ta, size_code, price_paise, is_free, is_available, sort_order FROM cafe_item_variants WHERE scope = 'DRAFT'
           EXCEPT
           SELECT id, item_id, label_en, label_ta, size_code, price_paise, is_free, is_available, sort_order FROM cafe_item_variants WHERE scope = 'PUBLISHED'
         ) t`
      ),
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM (
           SELECT id, title_en, title_ta, caption_en, caption_ta, image_url, alt_text_en, alt_text_ta, badge_en, badge_ta, action_label_en, action_label_ta, combo_item_id, sort_order, is_visible, is_archived FROM cafe_favourites WHERE scope = 'DRAFT'
           EXCEPT
           SELECT id, title_en, title_ta, caption_en, caption_ta, image_url, alt_text_en, alt_text_ta, badge_en, badge_ta, action_label_en, action_label_ta, combo_item_id, sort_order, is_visible, is_archived FROM cafe_favourites WHERE scope = 'PUBLISHED'
         ) t`
      ),
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM (
           SELECT id, title_en, title_ta, caption_en, caption_ta, image_url, alt_text_en, alt_text_ta, focal_x, focal_y, is_featured, sort_order, is_visible, is_archived FROM cafe_gallery_items WHERE scope = 'DRAFT'
           EXCEPT
           SELECT id, title_en, title_ta, caption_en, caption_ta, image_url, alt_text_en, alt_text_ta, focal_x, focal_y, is_featured, sort_order, is_visible, is_archived FROM cafe_gallery_items WHERE scope = 'PUBLISHED'
         ) t`
      ),
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM (
           SELECT id, day_of_week, is_closed, periods_json::text FROM cafe_operating_hours WHERE scope = 'DRAFT'
           EXCEPT
           SELECT id, day_of_week, is_closed, periods_json::text FROM cafe_operating_hours WHERE scope = 'PUBLISHED'
         ) t`
      ),
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM (
           SELECT id, closed_date, reason_en, reason_ta FROM cafe_closed_dates WHERE scope = 'DRAFT'
           EXCEPT
           SELECT id, closed_date, reason_en, reason_ta FROM cafe_closed_dates WHERE scope = 'PUBLISHED'
         ) t`
      ),
    ]);

  // Also check if PUBLISHED has rows deleted in DRAFT
  const [pubCountRes, draftCountRes] = await Promise.all([
    query<{ cnt: number }>(
      `SELECT (
         (SELECT COUNT(*) FROM cafe_categories WHERE scope='PUBLISHED') +
         (SELECT COUNT(*) FROM cafe_items WHERE scope='PUBLISHED') +
         (SELECT COUNT(*) FROM cafe_favourites WHERE scope='PUBLISHED') +
         (SELECT COUNT(*) FROM cafe_gallery_items WHERE scope='PUBLISHED') +
         (SELECT COUNT(*) FROM cafe_closed_dates WHERE scope='PUBLISHED')
       )::int AS cnt`
    ),
    query<{ cnt: number }>(
      `SELECT (
         (SELECT COUNT(*) FROM cafe_categories WHERE scope='DRAFT') +
         (SELECT COUNT(*) FROM cafe_items WHERE scope='DRAFT') +
         (SELECT COUNT(*) FROM cafe_favourites WHERE scope='DRAFT') +
         (SELECT COUNT(*) FROM cafe_gallery_items WHERE scope='DRAFT') +
         (SELECT COUNT(*) FROM cafe_closed_dates WHERE scope='DRAFT')
       )::int AS cnt`
    ),
  ]);

  return (
    Number(secDraftRes.rows[0]?.cnt ?? 0) > 0 ||
    Number(diffCats.rows[0]?.cnt ?? 0) > 0 ||
    Number(diffItems.rows[0]?.cnt ?? 0) > 0 ||
    Number(diffVars.rows[0]?.cnt ?? 0) > 0 ||
    Number(diffFavs.rows[0]?.cnt ?? 0) > 0 ||
    Number(diffGal.rows[0]?.cnt ?? 0) > 0 ||
    Number(diffHours.rows[0]?.cnt ?? 0) > 0 ||
    Number(diffClosed.rows[0]?.cnt ?? 0) > 0 ||
    Number(pubCountRes.rows[0]?.cnt ?? 0) !== Number(draftCountRes.rows[0]?.cnt ?? 0)
  );
}

async function bumpDraftRevision(client: PoolClient, actor: string) {
  await client.query(
    `UPDATE cms_sections
     SET revision = revision + 1, updated_by_name = $1, updated_at = NOW()
     WHERE page_key IN ('cafe', 'cafe_draft')`,
    [actor]
  );
}

async function checkRevisionConflict(
  expectedRevision: unknown,
  res: Response
): Promise<boolean> {
  if (expectedRevision === undefined || expectedRevision === null || expectedRevision === "") {
    return false;
  }
  const exp = Number(expectedRevision);
  if (!Number.isFinite(exp)) return false;
  const info = await getCafeRevisionInfo();
  if (exp !== info.currentRevision) {
    res.status(409).json({
      error: "Another editor updated Café CMS since you loaded it. Refresh to merge latest changes.",
      code: "REVISION_CONFLICT",
      currentRevision: info.currentRevision,
      expectedRevision: exp,
    });
    return true;
  }
  return false;
}

// =========================================================================
// PUBLIC ENDPOINTS (Published Only)
// =========================================================================

cafeCmsRouter.get("/cms/cafe/version", async (_req: Request, res: Response) => {
  try {
    const info = await getCafeRevisionInfo();
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({ revision: info.publishedRevision, updatedAt: info.updatedAt });
  } catch (err) {
    console.error("GET /api/cms/cafe/version failed:", err);
    res.status(500).json({ error: "Failed to check Café CMS version" });
  }
});

cafeCmsRouter.get("/cms/cafe", async (_req: Request, res: Response) => {
  try {
    const snapshot = await buildPublishedSnapshot();
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json(snapshot);
  } catch (err) {
    console.error("GET /api/cms/cafe failed:", err);
    res.status(500).json({ error: "Failed to load Café CMS bundle." });
  }
});

// =========================================================================
// AUTHENTICATED ADMIN ENDPOINTS (Staff RBAC enforced on every read/write)
// =========================================================================

cafeCmsRouter.use("/admin/cms/cafe", requireStaffPermission("cafe"));
cafeCmsRouter.use("/admin/cafe", requireStaffPermission("cafe"));

cafeCmsRouter.get("/admin/cms/cafe", async (_req: Request, res: Response) => {
  try {
    const [
      pubSections,
      draftSectionsRaw,
      pubCols,
      draftCols,
      revInfo,
      revsRes,
      resRes,
      pricingRes,
      schedRes,
      bookingsRes,
      auditRes,
      mediaLibrary,
      hasDraftChanges,
    ] = await Promise.all([
      loadScopedSections("cafe"),
      loadScopedSections("cafe_draft"),
      loadScopedCollections("PUBLISHED", true),
      loadScopedCollections("DRAFT", true),
      getCafeRevisionInfo(),
      query(
        `SELECT id, revision_number, summary, editor_name, created_at
         FROM cms_revisions
         WHERE page_key = 'cafe'
         ORDER BY revision_number DESC
         LIMIT 25`
      ),
      query(
        `SELECT id, name, capacity, metadata_json, is_active
         FROM service_resources
         WHERE service_slug = 'cafe'
         ORDER BY id ASC`
      ),
      query(`SELECT * FROM pricing_configs WHERE service_slug = 'cafe' LIMIT 1`),
      query(`SELECT * FROM facility_schedules WHERE service_slug = 'cafe' LIMIT 1`),
      query(
        `SELECT id, booking_reference, (SELECT name FROM service_resources WHERE id = service_bookings.resource_id) AS item_title, customer_name, customer_phone, booking_date, start_time, end_time, total_amount, booking_status, payment_status, source, created_at
         FROM service_bookings
         WHERE service_slug = 'cafe'
         ORDER BY created_at DESC
         LIMIT 50`
      ).catch(() => ({ rows: [] })),
      query(
        `SELECT * FROM cafe_audit_logs ORDER BY created_at DESC LIMIT 40`
      ).catch(() => ({ rows: [] })),
      listUploadedMedia("cafe"),
      hasDraftChangesInDb(),
    ]);

    const mergedDraftSections = { ...pubSections, ...draftSectionsRaw };

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      published: {
        sections: pubSections,
        ...pubCols,
      },
      draft: {
        sections: mergedDraftSections,
        ...draftCols,
      },
      hasDraftChanges,
      publishedRevision: revInfo.publishedRevision,
      currentRevision: revInfo.currentRevision,
      revisions: revsRes.rows,
      resources: resRes.rows,
      pricing: pricingRes.rows[0] || null,
      schedule: schedRes.rows[0] || null,
      bookings: bookingsRes.rows,
      auditLogs: auditRes.rows,
      mediaLibrary,
    });
  } catch (err) {
    console.error("GET /api/admin/cms/cafe failed:", err);
    res.status(500).json({ error: "Failed to load Admin Café CMS Studio." });
  }
});

// Save a draft CMS section (Hero, Menu Book, Gallery, Favourites, Visit Us, Booking Settings, Motion, Order, SEO)
cafeCmsRouter.put("/admin/cms/cafe/draft/section/:sectionKey", async (req: Request, res: Response) => {
  try {
    const sectionKey = String(req.params.sectionKey || "");
    const { content_json, is_visible = true, expectedRevision } = req.body ?? {};
    const allowedKeys = new Set([
      "hero",
      "overview",
      "menu_book",
      "gallery",
      "favourites",
      "visit_us",
      "motion_settings",
      "section_order",
      "seo",
    ]);
    if (!allowedKeys.has(sectionKey)) {
      res.status(400).json({ error: `Unsupported Café section '${sectionKey}'.` });
      return;
    }
    if (!content_json || typeof content_json !== "object" || Array.isArray(content_json)) {
      res.status(400).json({ error: "content_json must be a valid object." });
      return;
    }

    if (await checkRevisionConflict(expectedRevision, res)) return;

    const payload = content_json as Record<string, unknown>;
    if (sectionKey === "visit_us") {
      const rawMapUrl = String(payload.mapUrl ?? payload.mapsUrl ?? "").trim();
      if (rawMapUrl && !/^https:\/\/.+/i.test(rawMapUrl)) {
        res.status(400).json({ error: "Directions map URL must start with https://" });
        return;
      }
      const linkErr = sanitizeSectionLinks(payload, ["mapUrl", "mapsUrl"]);
      if (linkErr) {
        res.status(400).json({ error: linkErr });
        return;
      }
    }
    if (sectionKey === "motion_settings") {
      for (const k of ["heroPreset", "menuPreset", "galleryPreset", "favouritesPreset", "visitPreset"]) {
        if (payload[k] && !VALID_MOTION_PRESETS.has(String(payload[k]))) {
          res.status(400).json({ error: `Invalid motion preset '${payload[k]}' for ${k}.` });
          return;
        }
      }
    }

    const actor = getStaffActor(req);
    const info = await getCafeRevisionInfo();
    const nextRev = info.currentRevision + 1;

    const { rows } = await query(
      `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, revision, updated_by_name, updated_at)
       VALUES ('cafe_draft', $1, $2::jsonb, $3, $4, $5, NOW())
       ON CONFLICT (page_key, section_key) DO UPDATE
       SET content_json = EXCLUDED.content_json,
           is_visible = EXCLUDED.is_visible,
           revision = EXCLUDED.revision,
           updated_by_name = EXCLUDED.updated_by_name,
           updated_at = NOW()
       RETURNING *`,
      [sectionKey, JSON.stringify(payload), Boolean(is_visible), nextRev, actor]
    );

    await logCafeAudit(actor, "SAVE_DRAFT_SECTION", "cms_section", sectionKey, { revision: nextRev });
    res.json({ ok: true, section: rows[0], currentRevision: nextRev });
  } catch (err) {
    console.error("PUT /api/admin/cms/cafe/draft/section/:sectionKey failed:", err);
    res.status(500).json({ error: "Failed to save draft section." });
  }
});

// =========================================================================
// CATEGORIES CRUD (DRAFT ONLY)
// =========================================================================

cafeCmsRouter.post("/admin/cafe/categories", async (req: Request, res: Response) => {
  try {
    const {
      name_en,
      name_ta = "",
      subtitle_en = "",
      subtitle_ta = "",
      cover_image_url = "",
      decor_image_url = "",
      is_visible = true,
    } = req.body ?? {};
    if (!name_en || !String(name_en).trim()) {
      res.status(400).json({ error: "Category English name is required." });
      return;
    }
    const id = crypto.randomUUID();
    const baseSlug = slugify(String(name_en)) || "category";
    const slug = `${baseSlug}-${id.slice(0, 4)}`;
    const maxSortRes = await query<{ m: number }>(
      `SELECT COALESCE(MAX(sort_order), 0)::int AS m FROM cafe_categories WHERE scope = 'DRAFT'`
    );
    const sortOrder = Number(maxSortRes.rows[0]?.m ?? 0) + 1;

    const { rows } = await query(
      `INSERT INTO cafe_categories
         (id, scope, slug, name_en, name_ta, subtitle_en, subtitle_ta, cover_image_url, decor_image_url, sort_order, is_visible)
       VALUES ($1, 'DRAFT', $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        id,
        slug,
        String(name_en).trim(),
        String(name_ta).trim(),
        String(subtitle_en).trim(),
        String(subtitle_ta).trim(),
        String(cover_image_url).trim(),
        String(decor_image_url).trim(),
        sortOrder,
        Boolean(is_visible),
      ]
    );
    await logCafeAudit(getStaffActor(req), "CREATE_CATEGORY", "cafe_category", id, { name_en });
    res.status(201).json({ ok: true, category: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/cafe/categories failed:", err);
    res.status(500).json({ error: "Failed to create category." });
  }
});

cafeCmsRouter.put("/admin/cafe/categories/:id", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    const { name_en, name_ta, subtitle_en, subtitle_ta, cover_image_url, decor_image_url, is_visible, is_archived } =
      req.body ?? {};
    const { rows } = await query(
      `UPDATE cafe_categories
       SET name_en = COALESCE($1, name_en),
           name_ta = COALESCE($2, name_ta),
           subtitle_en = COALESCE($3, subtitle_en),
           subtitle_ta = COALESCE($4, subtitle_ta),
           cover_image_url = COALESCE($5, cover_image_url),
           decor_image_url = COALESCE($6, decor_image_url),
           is_visible = COALESCE($7, is_visible),
           is_archived = COALESCE($8, is_archived),
           updated_at = NOW()
       WHERE id = $9 AND scope = 'DRAFT'
       RETURNING *`,
      [
        name_en !== undefined ? String(name_en).trim() : null,
        name_ta !== undefined ? String(name_ta) : null,
        subtitle_en !== undefined ? String(subtitle_en) : null,
        subtitle_ta !== undefined ? String(subtitle_ta) : null,
        cover_image_url !== undefined ? String(cover_image_url) : null,
        decor_image_url !== undefined ? String(decor_image_url) : null,
        is_visible !== undefined ? Boolean(is_visible) : null,
        is_archived !== undefined ? Boolean(is_archived) : null,
        id,
      ]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Draft category not found." });
      return;
    }
    await logCafeAudit(getStaffActor(req), "UPDATE_CATEGORY", "cafe_category", id);
    res.json({ ok: true, category: rows[0] });
  } catch (err) {
    console.error("PUT /api/admin/cafe/categories/:id failed:", err);
    res.status(500).json({ error: "Failed to update category." });
  }
});

cafeCmsRouter.post("/admin/cafe/categories/reorder", async (req: Request, res: Response) => {
  try {
    const orderedIds = Array.isArray(req.body?.orderedIds) ? (req.body.orderedIds as string[]) : [];
    for (let i = 0; i < orderedIds.length; i++) {
      await query(
        `UPDATE cafe_categories SET sort_order = $1, updated_at = NOW() WHERE id = $2 AND scope = 'DRAFT'`,
        [i + 1, orderedIds[i]]
      );
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("POST /api/admin/cafe/categories/reorder failed:", err);
    res.status(500).json({ error: "Failed to reorder categories." });
  }
});

cafeCmsRouter.get("/admin/cafe/categories/:id/impact", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    const itemsRes = await query<{ id: string; title_en: string }>(
      `SELECT id, title_en FROM cafe_items WHERE category_id = $1 AND scope = 'DRAFT' AND is_archived = FALSE`,
      [id]
    );
    res.json({ itemCount: itemsRes.rows.length, items: itemsRes.rows });
  } catch (err) {
    console.error("GET /api/admin/cafe/categories/:id/impact failed:", err);
    res.status(500).json({ error: "Failed to inspect category references." });
  }
});

cafeCmsRouter.delete("/admin/cafe/categories/:id", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    const permanent = req.query.permanent === "1" || req.query.permanent === "true";
    if (permanent) {
      await query(`DELETE FROM cafe_categories WHERE id = $1 AND scope = 'DRAFT'`, [id]);
    } else {
      await query(
        `UPDATE cafe_categories SET is_archived = TRUE, is_visible = FALSE, updated_at = NOW() WHERE id = $1 AND scope = 'DRAFT'`,
        [id]
      );
    }
    await logCafeAudit(getStaffActor(req), permanent ? "DELETE_CATEGORY" : "ARCHIVE_CATEGORY", "cafe_category", id);
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/cafe/categories/:id failed:", err);
    res.status(500).json({ error: "Failed to remove category." });
  }
});

cafeCmsRouter.post("/admin/cafe/categories/:id/restore", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    const { rows } = await query(
      `UPDATE cafe_categories SET is_archived = FALSE, updated_at = NOW() WHERE id = $1 AND scope = 'DRAFT' RETURNING *`,
      [id]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Category not found." });
      return;
    }
    res.json({ ok: true, category: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/cafe/categories/:id/restore failed:", err);
    res.status(500).json({ error: "Failed to restore category." });
  }
});

// =========================================================================
// MENU ITEMS & VARIANTS CRUD (DRAFT ONLY)
// =========================================================================

interface VariantInput {
  id?: string;
  label_en: string;
  label_ta?: string;
  size_code?: string;
  price_paise: number | null;
  is_free?: boolean;
  is_available?: boolean;
}

function validateVariants(variants: unknown): { ok: true; data: VariantInput[] } | { ok: false; error: string } {
  if (!Array.isArray(variants) || variants.length === 0) {
    return {
      ok: true,
      data: [{ label_en: "Regular", label_ta: "ரெகுலர்", size_code: "STD", price_paise: null, is_free: false, is_available: true }],
    };
  }
  const clean: VariantInput[] = [];
  for (const raw of variants) {
    const v = raw as VariantInput;
    if (!v.label_en || !String(v.label_en).trim()) {
      return { ok: false, error: "Each variant must have an English label (e.g. Regular, Large)." };
    }
    let pricePaise: number | null = null;
    if (v.price_paise !== null && v.price_paise !== undefined && String(v.price_paise) !== "") {
      const n = Number(v.price_paise);
      if (!Number.isInteger(n) || n < 0) {
        return { ok: false, error: `Variant '${v.label_en}' price must be a non-negative integer in paise.` };
      }
      pricePaise = n;
    }
    const isFree = Boolean(v.is_free) && (pricePaise === null || pricePaise === 0);
    if (isFree) pricePaise = 0;

    clean.push({
      id: v.id,
      label_en: String(v.label_en).trim(),
      label_ta: String(v.label_ta || "").trim(),
      size_code: String(v.size_code || "STD").trim().slice(0, 32),
      price_paise: pricePaise,
      is_free: isFree,
      is_available: v.is_available !== false,
    });
  }
  return { ok: true, data: clean };
}

cafeCmsRouter.post("/admin/cafe/items", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const {
      category_id,
      title_en,
      title_ta = "",
      description_en = "",
      description_ta = "",
      image_url = "",
      alt_text_en = "",
      alt_text_ta = "",
      dietary_tags = [],
      allergens = [],
      badge_en = "",
      badge_ta = "",
      is_available = true,
      is_visible = true,
      is_combo = false,
      variants,
    } = req.body ?? {};

    if (!category_id || !title_en || !String(title_en).trim()) {
      res.status(400).json({ error: "category_id and title_en are required." });
      return;
    }
    const varCheck = validateVariants(variants);
    if (!varCheck.ok) {
      res.status(400).json({ error: varCheck.error });
      return;
    }

    const id = crypto.randomUUID();
    const slug = `${slugify(String(title_en)) || "item"}-${id.slice(0, 4)}`;

    await client.query("BEGIN");
    const maxSortRes = await client.query<{ m: number }>(
      `SELECT COALESCE(MAX(sort_order), 0)::int AS m FROM cafe_items WHERE scope = 'DRAFT' AND category_id = $1`,
      [category_id]
    );
    const sortOrder = Number(maxSortRes.rows[0]?.m ?? 0) + 1;

    const { rows: itemRows } = await client.query(
      `INSERT INTO cafe_items
         (id, scope, category_id, slug, title_en, title_ta, description_en, description_ta, image_url, alt_text_en, alt_text_ta, dietary_tags, allergens, badge_en, badge_ta, is_available, is_visible, is_combo, sort_order)
       VALUES ($1, 'DRAFT', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, $13, $14, $15, $16, $17, $18)
       RETURNING *`,
      [
        id,
        category_id,
        slug,
        String(title_en).trim(),
        String(title_ta),
        String(description_en),
        String(description_ta),
        String(image_url),
        String(alt_text_en),
        String(alt_text_ta),
        JSON.stringify(Array.isArray(dietary_tags) ? dietary_tags : []),
        JSON.stringify(Array.isArray(allergens) ? allergens : []),
        String(badge_en),
        String(badge_ta),
        Boolean(is_available),
        Boolean(is_visible),
        Boolean(is_combo),
        sortOrder,
      ]
    );

    const createdVariants = [];
    for (let i = 0; i < varCheck.data.length; i++) {
      const v = varCheck.data[i];
      const vId = crypto.randomUUID();
      const vRes = await client.query(
        `INSERT INTO cafe_item_variants (id, scope, item_id, label_en, label_ta, size_code, price_paise, is_free, is_available, sort_order)
         VALUES ($1, 'DRAFT', $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [vId, id, v.label_en, v.label_ta || "", v.size_code || "STD", v.price_paise, Boolean(v.is_free), v.is_available !== false, i + 1]
      );
      createdVariants.push(vRes.rows[0]);
    }

    await client.query("COMMIT");
    await logCafeAudit(getStaffActor(req), "CREATE_ITEM", "cafe_item", id, { title_en });
    res.status(201).json({ ok: true, item: { ...itemRows[0], variants: createdVariants } });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/cafe/items failed:", err);
    res.status(500).json({ error: "Failed to create menu item." });
  } finally {
    client.release();
  }
});

cafeCmsRouter.put("/admin/cafe/items/:id", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const id = String(req.params.id || "");
    const {
      category_id,
      title_en,
      title_ta,
      description_en,
      description_ta,
      image_url,
      alt_text_en,
      alt_text_ta,
      dietary_tags,
      allergens,
      badge_en,
      badge_ta,
      is_available,
      is_visible,
      is_archived,
      is_combo,
      variants,
    } = req.body ?? {};

    let validatedVariants: VariantInput[] | null = null;
    if (variants !== undefined) {
      const varCheck = validateVariants(variants);
      if (!varCheck.ok) {
        res.status(400).json({ error: varCheck.error });
        return;
      }
      validatedVariants = varCheck.data;
    }

    await client.query("BEGIN");
    const { rows: itemRows } = await client.query(
      `UPDATE cafe_items
       SET category_id = COALESCE($1, category_id),
           title_en = COALESCE($2, title_en),
           title_ta = COALESCE($3, title_ta),
           description_en = COALESCE($4, description_en),
           description_ta = COALESCE($5, description_ta),
           image_url = COALESCE($6, image_url),
           alt_text_en = COALESCE($7, alt_text_en),
           alt_text_ta = COALESCE($8, alt_text_ta),
           dietary_tags = COALESCE($9::jsonb, dietary_tags),
           allergens = COALESCE($10::jsonb, allergens),
           badge_en = COALESCE($11, badge_en),
           badge_ta = COALESCE($12, badge_ta),
           is_available = COALESCE($13, is_available),
           is_visible = COALESCE($14, is_visible),
           is_archived = COALESCE($15, is_archived),
           is_combo = COALESCE($16, is_combo),
           updated_at = NOW()
       WHERE id = $17 AND scope = 'DRAFT'
       RETURNING *`,
      [
        category_id ?? null,
        title_en !== undefined ? String(title_en).trim() : null,
        title_ta !== undefined ? String(title_ta) : null,
        description_en !== undefined ? String(description_en) : null,
        description_ta !== undefined ? String(description_ta) : null,
        image_url !== undefined ? String(image_url) : null,
        alt_text_en !== undefined ? String(alt_text_en) : null,
        alt_text_ta !== undefined ? String(alt_text_ta) : null,
        dietary_tags !== undefined ? JSON.stringify(dietary_tags) : null,
        allergens !== undefined ? JSON.stringify(allergens) : null,
        badge_en !== undefined ? String(badge_en) : null,
        badge_ta !== undefined ? String(badge_ta) : null,
        is_available !== undefined ? Boolean(is_available) : null,
        is_visible !== undefined ? Boolean(is_visible) : null,
        is_archived !== undefined ? Boolean(is_archived) : null,
        is_combo !== undefined ? Boolean(is_combo) : null,
        id,
      ]
    );
    if (itemRows.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Draft item not found." });
      return;
    }

    if (validatedVariants) {
      await client.query(`DELETE FROM cafe_item_variants WHERE item_id = $1 AND scope = 'DRAFT'`, [id]);
      for (let i = 0; i < validatedVariants.length; i++) {
        const v = validatedVariants[i];
        await client.query(
          `INSERT INTO cafe_item_variants (id, scope, item_id, label_en, label_ta, size_code, price_paise, is_free, is_available, sort_order)
           VALUES ($1, 'DRAFT', $2, $3, $4, $5, $6, $7, $8, $9)`,
          [v.id || crypto.randomUUID(), id, v.label_en, v.label_ta || "", v.size_code || "STD", v.price_paise, Boolean(v.is_free), v.is_available !== false, i + 1]
        );
      }
    }

    const varsRes = await client.query(
      `SELECT * FROM cafe_item_variants WHERE item_id = $1 AND scope = 'DRAFT' ORDER BY sort_order ASC`,
      [id]
    );

    await client.query("COMMIT");
    await logCafeAudit(getStaffActor(req), "UPDATE_ITEM", "cafe_item", id);
    res.json({ ok: true, item: { ...itemRows[0], variants: varsRes.rows } });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("PUT /api/admin/cafe/items/:id failed:", err);
    res.status(500).json({ error: "Failed to update menu item." });
  } finally {
    client.release();
  }
});

cafeCmsRouter.post("/admin/cafe/items/reorder", async (req: Request, res: Response) => {
  try {
    const orderedIds = Array.isArray(req.body?.orderedIds) ? (req.body.orderedIds as string[]) : [];
    for (let i = 0; i < orderedIds.length; i++) {
      await query(
        `UPDATE cafe_items SET sort_order = $1, updated_at = NOW() WHERE id = $2 AND scope = 'DRAFT'`,
        [i + 1, orderedIds[i]]
      );
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("POST /api/admin/cafe/items/reorder failed:", err);
    res.status(500).json({ error: "Failed to reorder items." });
  }
});

cafeCmsRouter.post("/admin/cafe/items/bulk-visibility", async (req: Request, res: Response) => {
  try {
    const { itemIds, is_visible } = req.body ?? {};
    if (!Array.isArray(itemIds) || itemIds.length === 0) {
      res.status(400).json({ error: "itemIds array is required." });
      return;
    }
    await query(
      `UPDATE cafe_items SET is_visible = $1, updated_at = NOW() WHERE scope = 'DRAFT' AND id = ANY($2::uuid[])`,
      [Boolean(is_visible), itemIds]
    );
    await logCafeAudit(getStaffActor(req), "BULK_ITEM_VISIBILITY", "cafe_item", null, {
      count: itemIds.length,
      is_visible: Boolean(is_visible),
    });
    res.json({ ok: true });
  } catch (err) {
    console.error("POST /api/admin/cafe/items/bulk-visibility failed:", err);
    res.status(500).json({ error: "Failed to update bulk visibility." });
  }
});

cafeCmsRouter.get("/admin/cafe/items/:id/impact", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    const favRes = await query<{ id: string; title_en: string }>(
      `SELECT DISTINCT f.id, f.title_en
       FROM cafe_favourites f
       LEFT JOIN cafe_favourite_items fi ON fi.favourite_id = f.id AND fi.scope = f.scope
       WHERE f.scope = 'DRAFT' AND f.is_archived = FALSE AND (fi.item_id = $1 OR f.combo_item_id = $1)`,
      [id]
    );
    res.json({ favouriteCount: favRes.rows.length, favourites: favRes.rows });
  } catch (err) {
    console.error("GET /api/admin/cafe/items/:id/impact failed:", err);
    res.status(500).json({ error: "Failed to inspect item references." });
  }
});

cafeCmsRouter.delete("/admin/cafe/items/:id", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    const permanent = req.query.permanent === "1" || req.query.permanent === "true";
    if (permanent) {
      await query(`DELETE FROM cafe_items WHERE id = $1 AND scope = 'DRAFT'`, [id]);
    } else {
      await query(
        `UPDATE cafe_items SET is_archived = TRUE, is_visible = FALSE, updated_at = NOW() WHERE id = $1 AND scope = 'DRAFT'`,
        [id]
      );
    }
    await logCafeAudit(getStaffActor(req), permanent ? "DELETE_ITEM" : "ARCHIVE_ITEM", "cafe_item", id);
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/cafe/items/:id failed:", err);
    res.status(500).json({ error: "Failed to remove menu item." });
  }
});

cafeCmsRouter.post("/admin/cafe/items/:id/restore", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    const { rows } = await query(
      `UPDATE cafe_items SET is_archived = FALSE, updated_at = NOW() WHERE id = $1 AND scope = 'DRAFT' RETURNING *`,
      [id]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Item not found." });
      return;
    }
    res.json({ ok: true, item: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/cafe/items/:id/restore failed:", err);
    res.status(500).json({ error: "Failed to restore menu item." });
  }
});

// =========================================================================
// CUSTOMER FAVOURITES CRUD (DRAFT ONLY)
// =========================================================================

cafeCmsRouter.post("/admin/cafe/favourites", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const {
      title_en,
      title_ta = "",
      caption_en = "",
      caption_ta = "",
      image_url = "",
      alt_text_en = "",
      alt_text_ta = "",
      badge_en = "",
      badge_ta = "",
      action_label_en = "View in Menu",
      action_label_ta = "மெனுவில் பார்க்க",
      combo_item_id = null,
      linked_item_ids = [],
      is_visible = true,
    } = req.body ?? {};
    if (!title_en || !String(title_en).trim()) {
      res.status(400).json({ error: "Favourite title_en is required." });
      return;
    }
    const id = crypto.randomUUID();

    await client.query("BEGIN");
    const maxSortRes = await client.query<{ m: number }>(
      `SELECT COALESCE(MAX(sort_order), 0)::int AS m FROM cafe_favourites WHERE scope = 'DRAFT'`
    );
    const sortOrder = Number(maxSortRes.rows[0]?.m ?? 0) + 1;

    const { rows } = await client.query(
      `INSERT INTO cafe_favourites
         (id, scope, title_en, title_ta, caption_en, caption_ta, image_url, alt_text_en, alt_text_ta, badge_en, badge_ta, action_label_en, action_label_ta, combo_item_id, sort_order, is_visible)
       VALUES ($1, 'DRAFT', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       RETURNING *`,
      [
        id,
        String(title_en).trim(),
        String(title_ta),
        String(caption_en),
        String(caption_ta),
        String(image_url),
        String(alt_text_en),
        String(alt_text_ta),
        String(badge_en),
        String(badge_ta),
        String(action_label_en),
        String(action_label_ta),
        combo_item_id || null,
        sortOrder,
        Boolean(is_visible),
      ]
    );

    const cleanLinks = Array.isArray(linked_item_ids) ? linked_item_ids.filter(Boolean) : [];
    for (let i = 0; i < cleanLinks.length; i++) {
      await client.query(
        `INSERT INTO cafe_favourite_items (favourite_id, item_id, scope, sort_order)
         VALUES ($1, $2, 'DRAFT', $3) ON CONFLICT DO NOTHING`,
        [id, cleanLinks[i], i + 1]
      );
    }

    await client.query("COMMIT");
    await logCafeAudit(getStaffActor(req), "CREATE_FAVOURITE", "cafe_favourite", id, { title_en });
    res.status(201).json({ ok: true, favourite: { ...rows[0], linked_item_ids: cleanLinks } });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/cafe/favourites failed:", err);
    res.status(500).json({ error: "Failed to create favourite." });
  } finally {
    client.release();
  }
});

cafeCmsRouter.put("/admin/cafe/favourites/:id", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const id = String(req.params.id || "");
    const {
      title_en,
      title_ta,
      caption_en,
      caption_ta,
      image_url,
      alt_text_en,
      alt_text_ta,
      badge_en,
      badge_ta,
      action_label_en,
      action_label_ta,
      combo_item_id,
      linked_item_ids,
      is_visible,
      is_archived,
    } = req.body ?? {};

    await client.query("BEGIN");
    const { rows } = await client.query(
      `UPDATE cafe_favourites
       SET title_en = COALESCE($1, title_en),
           title_ta = COALESCE($2, title_ta),
           caption_en = COALESCE($3, caption_en),
           caption_ta = COALESCE($4, caption_ta),
           image_url = COALESCE($5, image_url),
           alt_text_en = COALESCE($6, alt_text_en),
           alt_text_ta = COALESCE($7, alt_text_ta),
           badge_en = COALESCE($8, badge_en),
           badge_ta = COALESCE($9, badge_ta),
           action_label_en = COALESCE($10, action_label_en),
           action_label_ta = COALESCE($11, action_label_ta),
           combo_item_id = $12,
           is_visible = COALESCE($13, is_visible),
           is_archived = COALESCE($14, is_archived),
           updated_at = NOW()
       WHERE id = $15 AND scope = 'DRAFT'
       RETURNING *`,
      [
        title_en !== undefined ? String(title_en).trim() : null,
        title_ta !== undefined ? String(title_ta) : null,
        caption_en !== undefined ? String(caption_en) : null,
        caption_ta !== undefined ? String(caption_ta) : null,
        image_url !== undefined ? String(image_url) : null,
        alt_text_en !== undefined ? String(alt_text_en) : null,
        alt_text_ta !== undefined ? String(alt_text_ta) : null,
        badge_en !== undefined ? String(badge_en) : null,
        badge_ta !== undefined ? String(badge_ta) : null,
        action_label_en !== undefined ? String(action_label_en) : null,
        action_label_ta !== undefined ? String(action_label_ta) : null,
        combo_item_id === undefined ? null : combo_item_id || null,
        is_visible !== undefined ? Boolean(is_visible) : null,
        is_archived !== undefined ? Boolean(is_archived) : null,
        id,
      ]
    );
    if (rows.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Draft favourite not found." });
      return;
    }

    if (Array.isArray(linked_item_ids)) {
      await client.query(`DELETE FROM cafe_favourite_items WHERE favourite_id = $1 AND scope = 'DRAFT'`, [id]);
      for (let i = 0; i < linked_item_ids.length; i++) {
        if (!linked_item_ids[i]) continue;
        await client.query(
          `INSERT INTO cafe_favourite_items (favourite_id, item_id, scope, sort_order)
           VALUES ($1, $2, 'DRAFT', $3) ON CONFLICT DO NOTHING`,
          [id, linked_item_ids[i], i + 1]
        );
      }
    }

    const linksRes = await client.query<{ item_id: string }>(
      `SELECT item_id FROM cafe_favourite_items WHERE favourite_id = $1 AND scope = 'DRAFT' ORDER BY sort_order ASC`,
      [id]
    );

    await client.query("COMMIT");
    await logCafeAudit(getStaffActor(req), "UPDATE_FAVOURITE", "cafe_favourite", id);
    res.json({ ok: true, favourite: { ...rows[0], linked_item_ids: linksRes.rows.map((r) => r.item_id) } });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("PUT /api/admin/cafe/favourites/:id failed:", err);
    res.status(500).json({ error: "Failed to update favourite." });
  } finally {
    client.release();
  }
});

cafeCmsRouter.post("/admin/cafe/favourites/reorder", async (req: Request, res: Response) => {
  try {
    const orderedIds = Array.isArray(req.body?.orderedIds) ? (req.body.orderedIds as string[]) : [];
    for (let i = 0; i < orderedIds.length; i++) {
      await query(
        `UPDATE cafe_favourites SET sort_order = $1, updated_at = NOW() WHERE id = $2 AND scope = 'DRAFT'`,
        [i + 1, orderedIds[i]]
      );
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("POST /api/admin/cafe/favourites/reorder failed:", err);
    res.status(500).json({ error: "Failed to reorder favourites." });
  }
});

cafeCmsRouter.delete("/admin/cafe/favourites/:id", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    const permanent = req.query.permanent === "1" || req.query.permanent === "true";
    if (permanent) {
      await query(`DELETE FROM cafe_favourites WHERE id = $1 AND scope = 'DRAFT'`, [id]);
    } else {
      await query(
        `UPDATE cafe_favourites SET is_archived = TRUE, is_visible = FALSE, updated_at = NOW() WHERE id = $1 AND scope = 'DRAFT'`,
        [id]
      );
    }
    await logCafeAudit(getStaffActor(req), permanent ? "DELETE_FAVOURITE" : "ARCHIVE_FAVOURITE", "cafe_favourite", id);
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/cafe/favourites/:id failed:", err);
    res.status(500).json({ error: "Failed to remove favourite." });
  }
});

cafeCmsRouter.post("/admin/cafe/favourites/:id/restore", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    const { rows } = await query(
      `UPDATE cafe_favourites SET is_archived = FALSE, updated_at = NOW() WHERE id = $1 AND scope = 'DRAFT' RETURNING *`,
      [id]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Favourite not found." });
      return;
    }
    res.json({ ok: true, favourite: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/cafe/favourites/:id/restore failed:", err);
    res.status(500).json({ error: "Failed to restore favourite." });
  }
});

// =========================================================================
// GALLERY CRUD (DRAFT ONLY)
// =========================================================================

cafeCmsRouter.post("/admin/cafe/gallery", async (req: Request, res: Response) => {
  try {
    const {
      title_en = "",
      title_ta = "",
      caption_en = "",
      caption_ta = "",
      image_url = "",
      alt_text_en = "",
      alt_text_ta = "",
      focal_x = 50,
      focal_y = 50,
      is_featured = false,
      is_visible = true,
    } = req.body ?? {};

    const id = crypto.randomUUID();
    const maxSortRes = await query<{ m: number }>(
      `SELECT COALESCE(MAX(sort_order), 0)::int AS m FROM cafe_gallery_items WHERE scope = 'DRAFT'`
    );
    const sortOrder = Number(maxSortRes.rows[0]?.m ?? 0) + 1;

    if (is_featured) {
      await query(`UPDATE cafe_gallery_items SET is_featured = FALSE WHERE scope = 'DRAFT'`);
    }

    const { rows } = await query(
      `INSERT INTO cafe_gallery_items
         (id, scope, title_en, title_ta, caption_en, caption_ta, image_url, alt_text_en, alt_text_ta, focal_x, focal_y, is_featured, sort_order, is_visible)
       VALUES ($1, 'DRAFT', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        id,
        String(title_en),
        String(title_ta),
        String(caption_en),
        String(caption_ta),
        String(image_url),
        String(alt_text_en),
        String(alt_text_ta),
        Math.min(100, Math.max(0, Number(focal_x) || 50)),
        Math.min(100, Math.max(0, Number(focal_y) || 50)),
        Boolean(is_featured),
        sortOrder,
        Boolean(is_visible),
      ]
    );
    await logCafeAudit(getStaffActor(req), "CREATE_GALLERY_ITEM", "cafe_gallery", id);
    res.status(201).json({ ok: true, item: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/cafe/gallery failed:", err);
    res.status(500).json({ error: "Failed to add gallery photo." });
  }
});

cafeCmsRouter.put("/admin/cafe/gallery/:id", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    const {
      title_en,
      title_ta,
      caption_en,
      caption_ta,
      image_url,
      alt_text_en,
      alt_text_ta,
      focal_x,
      focal_y,
      is_featured,
      is_visible,
      is_archived,
    } = req.body ?? {};

    if (is_featured === true) {
      await query(`UPDATE cafe_gallery_items SET is_featured = FALSE WHERE scope = 'DRAFT' AND id <> $1`, [id]);
    }

    const { rows } = await query(
      `UPDATE cafe_gallery_items
       SET title_en = COALESCE($1, title_en),
           title_ta = COALESCE($2, title_ta),
           caption_en = COALESCE($3, caption_en),
           caption_ta = COALESCE($4, caption_ta),
           image_url = COALESCE($5, image_url),
           alt_text_en = COALESCE($6, alt_text_en),
           alt_text_ta = COALESCE($7, alt_text_ta),
           focal_x = COALESCE($8, focal_x),
           focal_y = COALESCE($9, focal_y),
           is_featured = COALESCE($10, is_featured),
           is_visible = COALESCE($11, is_visible),
           is_archived = COALESCE($12, is_archived),
           updated_at = NOW()
       WHERE id = $13 AND scope = 'DRAFT'
       RETURNING *`,
      [
        title_en ?? null,
        title_ta ?? null,
        caption_en ?? null,
        caption_ta ?? null,
        image_url ?? null,
        alt_text_en ?? null,
        alt_text_ta ?? null,
        focal_x !== undefined ? Math.min(100, Math.max(0, Number(focal_x))) : null,
        focal_y !== undefined ? Math.min(100, Math.max(0, Number(focal_y))) : null,
        is_featured !== undefined ? Boolean(is_featured) : null,
        is_visible !== undefined ? Boolean(is_visible) : null,
        is_archived !== undefined ? Boolean(is_archived) : null,
        id,
      ]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Gallery item not found." });
      return;
    }
    res.json({ ok: true, item: rows[0] });
  } catch (err) {
    console.error("PUT /api/admin/cafe/gallery/:id failed:", err);
    res.status(500).json({ error: "Failed to update gallery item." });
  }
});

cafeCmsRouter.post("/admin/cafe/gallery/reorder", async (req: Request, res: Response) => {
  try {
    const orderedIds = Array.isArray(req.body?.orderedIds) ? (req.body.orderedIds as string[]) : [];
    for (let i = 0; i < orderedIds.length; i++) {
      await query(
        `UPDATE cafe_gallery_items SET sort_order = $1, updated_at = NOW() WHERE id = $2 AND scope = 'DRAFT'`,
        [i + 1, orderedIds[i]]
      );
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("POST /api/admin/cafe/gallery/reorder failed:", err);
    res.status(500).json({ error: "Failed to reorder gallery." });
  }
});

cafeCmsRouter.delete("/admin/cafe/gallery/:id", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    const permanent = req.query.permanent === "1" || req.query.permanent === "true";
    if (permanent) {
      await query(`DELETE FROM cafe_gallery_items WHERE id = $1 AND scope = 'DRAFT'`, [id]);
    } else {
      await query(
        `UPDATE cafe_gallery_items SET is_archived = TRUE, is_visible = FALSE, updated_at = NOW() WHERE id = $1 AND scope = 'DRAFT'`,
        [id]
      );
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/cafe/gallery/:id failed:", err);
    res.status(500).json({ error: "Failed to remove gallery item." });
  }
});

cafeCmsRouter.post("/admin/cafe/gallery/:id/restore", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    const { rows } = await query(
      `UPDATE cafe_gallery_items SET is_archived = FALSE, updated_at = NOW() WHERE id = $1 AND scope = 'DRAFT' RETURNING *`,
      [id]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Gallery item not found." });
      return;
    }
    res.json({ ok: true, item: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/cafe/gallery/:id/restore failed:", err);
    res.status(500).json({ error: "Failed to restore gallery item." });
  }
});

// =========================================================================
// OPERATING HOURS & CLOSED DATES (DRAFT ONLY)
// =========================================================================

cafeCmsRouter.put("/admin/cafe/hours", async (req: Request, res: Response) => {
  try {
    const hours = Array.isArray(req.body?.hours) ? req.body.hours : [];
    const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
    for (const h of hours) {
      if (typeof h.day_of_week !== "number" || h.day_of_week < 0 || h.day_of_week > 6) {
        res.status(400).json({ error: "Invalid day_of_week (must be 0..6)." });
        return;
      }
      const periods = Array.isArray(h.periods_json) ? h.periods_json : [];
      for (const p of periods) {
        if (!timeRegex.test(String(p.open || "")) || !timeRegex.test(String(p.close || ""))) {
          res.status(400).json({ error: `Invalid time format for ${h.day_label_en}. Use HH:MM (24h).` });
          return;
        }
      }
      await query(
        `UPDATE cafe_operating_hours
         SET is_closed = $1, periods_json = $2::jsonb, day_label_en = COALESCE($3, day_label_en), day_label_ta = COALESCE($4, day_label_ta)
         WHERE scope = 'DRAFT' AND day_of_week = $5`,
        [Boolean(h.is_closed), JSON.stringify(periods), h.day_label_en ?? null, h.day_label_ta ?? null, h.day_of_week]
      );
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("PUT /api/admin/cafe/hours failed:", err);
    res.status(500).json({ error: "Failed to save operating hours." });
  }
});

cafeCmsRouter.post("/admin/cafe/closed-dates", async (req: Request, res: Response) => {
  try {
    const { closed_date, reason_en = "", reason_ta = "" } = req.body ?? {};
    if (!closed_date || !/^\d{4}-\d{2}-\d{2}$/.test(String(closed_date))) {
      res.status(400).json({ error: "closed_date must be YYYY-MM-DD." });
      return;
    }
    const id = crypto.randomUUID();
    const { rows } = await query(
      `INSERT INTO cafe_closed_dates (id, scope, closed_date, reason_en, reason_ta)
       VALUES ($1, 'DRAFT', $2::date, $3, $4)
       ON CONFLICT (scope, closed_date) DO UPDATE
       SET reason_en = EXCLUDED.reason_en, reason_ta = EXCLUDED.reason_ta
       RETURNING *`,
      [id, String(closed_date), String(reason_en), String(reason_ta)]
    );
    res.status(201).json({ ok: true, closedDate: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/cafe/closed-dates failed:", err);
    res.status(500).json({ error: "Failed to save closed date." });
  }
});

cafeCmsRouter.delete("/admin/cafe/closed-dates/:id", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "");
    await query(`DELETE FROM cafe_closed_dates WHERE id = $1 AND scope = 'DRAFT'`, [id]);
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/cafe/closed-dates/:id failed:", err);
    res.status(500).json({ error: "Failed to delete closed date." });
  }
});

// =========================================================================
// MEDIA LIBRARY, UPLOAD & USAGE-PROTECTED DELETE
// =========================================================================

cafeCmsRouter.get("/admin/cafe/media", async (_req: Request, res: Response) => {
  try {
    const rawItems = await listUploadedMedia("cafe");
    const items = rawItems.filter((item) => {
      const u = String(item.url || "").toLowerCase();
      return !u.includes("mascot") && !u.includes("goat");
    });
    res.json({ items });
  } catch (err) {
    console.error("GET /api/admin/cafe/media failed:", err);
    res.status(500).json({ error: "Failed to list Café media." });
  }
});

cafeCmsRouter.post("/admin/cafe/media/upload", async (req: Request, res: Response) => {
  try {
    const { filename, dataBase64, section = "general", altText = "" } = req.body ?? {};
    if (!filename || !dataBase64) {
      res.status(400).json({ error: "filename and dataBase64 are required." });
      return;
    }
    const base64Clean = String(dataBase64).includes(",")
      ? String(dataBase64).split(",")[1]
      : String(dataBase64);
    const buffer = Buffer.from(base64Clean, "base64");
    const safeSub = slugify(String(section)) || "general";
    const uploaded = await uploadMediaFile(String(filename), buffer, {
      prefix: `cafe/${safeSub}`,
      sectionTag: `cafe/${safeSub}`,
      altText: String(altText || ""),
      allowVideo: false,
    });
    await logCafeAudit(getStaffActor(req), "UPLOAD_MEDIA", "media_asset", uploaded.url, {
      filename: uploaded.filename,
      section: safeSub,
    });
    res.json({ ok: true, ...uploaded });
  } catch (err) {
    if (err instanceof MediaValidationError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error("POST /api/admin/cafe/media/upload failed:", err);
    res.status(500).json({ error: "Media upload failed." });
  }
});

cafeCmsRouter.get("/admin/cafe/media/usage", async (req: Request, res: Response) => {
  try {
    const rawUrl = String(req.query.url || "");
    if (!rawUrl) {
      res.status(400).json({ error: "url query param is required." });
      return;
    }
    const references = await findMediaUsage(rawUrl);
    res.json({ url: rawUrl, inUse: references.length > 0, references });
  } catch (err) {
    console.error("GET /api/admin/cafe/media/usage failed:", err);
    res.status(500).json({ error: "Failed to check media usage." });
  }
});

cafeCmsRouter.delete("/admin/cafe/media", async (req: Request, res: Response) => {
  try {
    const rawUrl = String(req.body?.url || req.query.url || "");
    if (!rawUrl || !isDeletableUploadUrl(rawUrl)) {
      res.status(400).json({ error: "Only uploaded media URLs can be permanently deleted." });
      return;
    }
    const references = await findMediaUsage(rawUrl);
    if (references.length > 0) {
      res.status(409).json({
        error: `Cannot delete media while still referenced in ${references.length} place(s). Unlink it first.`,
        code: "MEDIA_IN_USE",
        references,
      });
      return;
    }
    await deleteUploadedMedia(rawUrl);
    await logCafeAudit(getStaffActor(req), "DELETE_MEDIA", "media_asset", rawUrl);
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/cafe/media failed:", err);
    res.status(500).json({ error: "Failed to delete media." });
  }
});

// =========================================================================
// PUBLISH, RESET DRAFT & ROLLBACK
// =========================================================================

cafeCmsRouter.post("/admin/cms/cafe/publish", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const { expectedRevision, summary = "" } = req.body ?? {};
    if (await checkRevisionConflict(expectedRevision, res)) {
      client.release();
      return;
    }

    const actor = getStaffActor(req);
    await client.query("BEGIN");

    // Validate hero drink links & favourite item links against active DRAFT items before publishing
    const draftCols = await loadScopedCollections("DRAFT", false, client);
    const validItemIds = new Set(draftCols.items.map((it) => String(it.id)));

    const heroSecRes = await client.query<{ content_json: Record<string, unknown> }>(
      `SELECT content_json FROM cms_sections WHERE page_key IN ('cafe_draft', 'cafe') AND section_key = 'hero'
       ORDER BY CASE WHEN page_key = 'cafe_draft' THEN 0 ELSE 1 END LIMIT 1`
    );
    const heroDrinks = Array.isArray(heroSecRes.rows[0]?.content_json?.heroDrinks)
      ? (heroSecRes.rows[0].content_json.heroDrinks as Array<{ label?: string; menuItemId?: string }>)
      : [];
    for (const d of heroDrinks) {
      if (d.menuItemId && !validItemIds.has(String(d.menuItemId))) {
        await client.query("ROLLBACK");
        res.status(400).json({
          error: `Hero drink "${d.label || d.menuItemId}" points to a missing or archived menu item. Update or remove it before publishing.`,
        });
        return;
      }
    }

    // Ensure baseline revision #1 has a complete snapshot before overwriting PUBLISHED
    const rev1Check = await client.query<{ id: string; has_sections: boolean }>(
      `SELECT id, (snapshot_json ? 'sections') AS has_sections
       FROM cms_revisions WHERE page_key = 'cafe' AND revision_number = 1 LIMIT 1`
    );
    if (rev1Check.rows[0] && !rev1Check.rows[0].has_sections) {
      const baselineSnap = await buildPublishedSnapshot(client);
      await client.query(
        `UPDATE cms_revisions SET snapshot_json = $1::jsonb WHERE id = $2`,
        [JSON.stringify(baselineSnap), rev1Check.rows[0].id]
      );
    }

    // Promote cafe_draft sections into cafe
    const draftSectionsRes = await client.query<{
      section_key: string;
      content_json: Record<string, unknown>;
      is_visible: boolean;
    }>(`SELECT section_key, content_json, is_visible FROM cms_sections WHERE page_key = 'cafe_draft'`);

    const revInfo = await getCafeRevisionInfo(client);
    const nextRevision = revInfo.publishedRevision + 1;

    for (const row of draftSectionsRes.rows) {
      await client.query(
        `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, revision, updated_by_name, updated_at)
         VALUES ('cafe', $1, $2::jsonb, $3, $4, $5, NOW())
         ON CONFLICT (page_key, section_key) DO UPDATE
         SET content_json = EXCLUDED.content_json,
             is_visible = EXCLUDED.is_visible,
             revision = EXCLUDED.revision,
             updated_by_name = EXCLUDED.updated_by_name,
             updated_at = NOW()`,
        [row.section_key, JSON.stringify(row.content_json), row.is_visible !== false, nextRevision, actor]
      );
    }

    await client.query(`DELETE FROM cms_sections WHERE page_key = 'cafe_draft'`);
    await client.query(
      `UPDATE cms_sections SET revision = $1, updated_by_name = $2 WHERE page_key = 'cafe'`,
      [nextRevision, actor]
    );

    // Promote relational DRAFT -> PUBLISHED
    await copyScopeData(client, "DRAFT", "PUBLISHED");

    // Record immutable revision snapshot
    const snapshot = await buildPublishedSnapshot(client);
    await client.query(
      `INSERT INTO cms_revisions (page_key, revision_number, snapshot_json, summary, editor_name)
       VALUES ('cafe', $1, $2::jsonb, $3, $4)`,
      [
        nextRevision,
        JSON.stringify(snapshot),
        String(summary || `Published revision #${nextRevision}`),
        actor,
      ]
    );

    await client.query("COMMIT");

    await logCafeAudit(actor, "PUBLISH", "cafe_cms", String(nextRevision), { summary });
    await triggerFrontendRevalidate(["/cafe", "/"]);

    res.json({
      ok: true,
      revision: nextRevision,
      publishedAt: new Date().toISOString(),
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/cms/cafe/publish failed:", err);
    res.status(500).json({ error: "Failed to publish Café CMS." });
  } finally {
    client.release();
  }
});

cafeCmsRouter.post("/admin/cms/cafe/reset-draft", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM cms_sections WHERE page_key = 'cafe_draft'`);
    await copyScopeData(client, "PUBLISHED", "DRAFT");
    await client.query("COMMIT");
    await logCafeAudit(getStaffActor(req), "RESET_DRAFT", "cafe_cms", null);
    res.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/cms/cafe/reset-draft failed:", err);
    res.status(500).json({ error: "Failed to reset draft." });
  } finally {
    client.release();
  }
});

cafeCmsRouter.post("/admin/cms/cafe/rollback", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const revisionNumber = Number(req.body?.revisionNumber);
    if (!Number.isInteger(revisionNumber) || revisionNumber < 1) {
      res.status(400).json({ error: "Valid revisionNumber is required." });
      return;
    }

    const revRes = await client.query<{ snapshot_json: Record<string, unknown> }>(
      `SELECT snapshot_json FROM cms_revisions WHERE page_key = 'cafe' AND revision_number = $1 LIMIT 1`,
      [revisionNumber]
    );
    if (revRes.rows.length === 0) {
      res.status(404).json({ error: `Revision #${revisionNumber} not found.` });
      return;
    }

    const snap = revRes.rows[0].snapshot_json as {
      sections?: Record<string, Record<string, unknown>>;
      menu?: { categories?: Array<Record<string, unknown>>; items?: Array<Record<string, unknown>> };
      gallery?: Array<Record<string, unknown>>;
      favourites?: Array<Record<string, unknown>>;
      hours?: Array<Record<string, unknown>>;
      closedDates?: Array<Record<string, unknown>>;
    };

    const actor = getStaffActor(req);
    await client.query("BEGIN");

    const info = await getCafeRevisionInfo(client);
    const nextRevision = info.publishedRevision + 1;

    // Restore sections
    await client.query(`DELETE FROM cms_sections WHERE page_key = 'cafe_draft'`);
    if (snap.sections) {
      for (const [secKey, rawVal] of Object.entries(snap.sections)) {
        const { is_visible = true, updated_at: _u, revision: _r, ...content } = rawVal || {};
        await client.query(
          `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, revision, updated_by_name, updated_at)
           VALUES ('cafe', $1, $2::jsonb, $3, $4, $5, NOW())
           ON CONFLICT (page_key, section_key) DO UPDATE
           SET content_json = EXCLUDED.content_json,
               is_visible = EXCLUDED.is_visible,
               revision = EXCLUDED.revision,
               updated_by_name = EXCLUDED.updated_by_name,
               updated_at = NOW()`,
          [secKey, JSON.stringify(content), Boolean(is_visible), nextRevision, actor]
        );
      }
    }

    // Restore relational tables into both PUBLISHED and DRAFT if present in snapshot
    if (snap.menu?.categories) {
      for (const scope of ["PUBLISHED", "DRAFT"] as const) {
        await client.query(`DELETE FROM cafe_favourite_items WHERE scope = $1`, [scope]);
        await client.query(`DELETE FROM cafe_favourites WHERE scope = $1`, [scope]);
        await client.query(`DELETE FROM cafe_item_variants WHERE scope = $1`, [scope]);
        await client.query(`DELETE FROM cafe_items WHERE scope = $1`, [scope]);
        await client.query(`DELETE FROM cafe_categories WHERE scope = $1`, [scope]);
        await client.query(`DELETE FROM cafe_gallery_items WHERE scope = $1`, [scope]);
        await client.query(`DELETE FROM cafe_operating_hours WHERE scope = $1`, [scope]);
        await client.query(`DELETE FROM cafe_closed_dates WHERE scope = $1`, [scope]);

        for (const c of snap.menu.categories) {
          await client.query(
            `INSERT INTO cafe_categories
               (id, scope, slug, name_en, name_ta, subtitle_en, subtitle_ta, cover_image_url, decor_image_url, sort_order, is_visible, is_archived)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, FALSE)`,
            [c.id, scope, c.slug, c.name_en, c.name_ta || "", c.subtitle_en || "", c.subtitle_ta || "", c.cover_image_url || "", c.decor_image_url || "", c.sort_order || 0, c.is_visible !== false]
          );
        }

        for (const it of snap.menu.items || []) {
          await client.query(
            `INSERT INTO cafe_items
               (id, scope, category_id, slug, title_en, title_ta, description_en, description_ta, image_url, alt_text_en, alt_text_ta, dietary_tags, allergens, badge_en, badge_ta, is_available, is_visible, is_archived, is_combo, sort_order)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb, $14, $15, $16, $17, FALSE, $18, $19)`,
            [it.id, scope, it.category_id, it.slug, it.title_en, it.title_ta || "", it.description_en || "", it.description_ta || "", it.image_url || "", it.alt_text_en || "", it.alt_text_ta || "", JSON.stringify(it.dietary_tags || []), JSON.stringify(it.allergens || []), it.badge_en || "", it.badge_ta || "", it.is_available !== false, it.is_visible !== false, Boolean(it.is_combo), it.sort_order || 0]
          );
          const vars = Array.isArray(it.variants) ? (it.variants as Array<Record<string, unknown>>) : [];
          for (const v of vars) {
            await client.query(
              `INSERT INTO cafe_item_variants (id, scope, item_id, label_en, label_ta, size_code, price_paise, is_free, is_available, sort_order)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
              [v.id || crypto.randomUUID(), scope, it.id, v.label_en, v.label_ta || "", v.size_code || "STD", v.price_paise ?? null, Boolean(v.is_free), v.is_available !== false, v.sort_order || 0]
            );
          }
        }

        for (const f of snap.favourites || []) {
          await client.query(
            `INSERT INTO cafe_favourites
               (id, scope, title_en, title_ta, caption_en, caption_ta, image_url, alt_text_en, alt_text_ta, badge_en, badge_ta, action_label_en, action_label_ta, combo_item_id, sort_order, is_visible, is_archived)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, FALSE)`,
            [f.id, scope, f.title_en, f.title_ta || "", f.caption_en || "", f.caption_ta || "", f.image_url || "", f.alt_text_en || "", f.alt_text_ta || "", f.badge_en || "", f.badge_ta || "", f.action_label_en || "View in Menu", f.action_label_ta || "", f.combo_item_id || null, f.sort_order || 0, f.is_visible !== false]
          );
          const links = Array.isArray(f.linked_item_ids) ? (f.linked_item_ids as string[]) : [];
          for (let i = 0; i < links.length; i++) {
            await client.query(
              `INSERT INTO cafe_favourite_items (favourite_id, item_id, scope, sort_order) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
              [f.id, links[i], scope, i + 1]
            );
          }
        }

        for (const g of snap.gallery || []) {
          await client.query(
            `INSERT INTO cafe_gallery_items
               (id, scope, title_en, title_ta, caption_en, caption_ta, image_url, alt_text_en, alt_text_ta, focal_x, focal_y, is_featured, sort_order, is_visible, is_archived)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, FALSE)`,
            [g.id, scope, g.title_en || "", g.title_ta || "", g.caption_en || "", g.caption_ta || "", g.image_url || "", g.alt_text_en || "", g.alt_text_ta || "", g.focal_x ?? 50, g.focal_y ?? 50, Boolean(g.is_featured), g.sort_order || 0, g.is_visible !== false]
          );
        }

        for (const h of snap.hours || []) {
          await client.query(
            `INSERT INTO cafe_operating_hours (id, scope, day_of_week, day_label_en, day_label_ta, is_closed, periods_json, sort_order)
             VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
            [h.id || crypto.randomUUID(), scope, h.day_of_week, h.day_label_en, h.day_label_ta || "", Boolean(h.is_closed), JSON.stringify(h.periods_json || []), h.sort_order || 0]
          );
        }

        for (const cd of snap.closedDates || []) {
          await client.query(
            `INSERT INTO cafe_closed_dates (id, scope, closed_date, reason_en, reason_ta)
             VALUES ($1, $2, $3::date, $4, $5)`,
            [cd.id || crypto.randomUUID(), scope, String(cd.closed_date).slice(0, 10), cd.reason_en || "", cd.reason_ta || ""]
          );
        }
      }
    }

    const newSnap = await buildPublishedSnapshot(client);
    await client.query(
      `INSERT INTO cms_revisions (page_key, revision_number, snapshot_json, summary, editor_name)
       VALUES ('cafe', $1, $2::jsonb, $3, $4)`,
      [nextRevision, JSON.stringify(newSnap), `Rolled back to revision #${revisionNumber}`, actor]
    );

    await client.query("COMMIT");
    await logCafeAudit(actor, "ROLLBACK", "cafe_cms", String(nextRevision), { restoredFrom: revisionNumber });
    await triggerFrontendRevalidate(["/cafe", "/"]);

    res.json({ ok: true, revision: nextRevision, restoredFrom: revisionNumber });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/cms/cafe/rollback failed:", err);
    res.status(500).json({ error: "Failed to rollback revision." });
  } finally {
    client.release();
  }
});
