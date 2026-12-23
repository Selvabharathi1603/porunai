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

export const aboutCmsRouter = Router();

const ABOUT_SECTION_KEYS = new Set([
  "hero",
  "story",
  "why_porunai",
  "vision_mission",
  "leadership",
  "life_gallery",
  "page_settings",
]);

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

function validateUrlFields(obj: Record<string, unknown>, fields: string[]): string | null {
  for (const field of fields) {
    if (field in obj && !isSafeLink(obj[field])) {
      return `Invalid URL scheme in '${field}'. Only /, #, https://, http://, tel:, or mailto: are allowed.`;
    }
  }
  return null;
}

function slugify(text: string): string {
  const cleaned = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
  return cleaned || `item-${Date.now().toString(36)}`;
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
      body: JSON.stringify({ paths, tags: ["about-cms"] }),
      signal: controller.signal,
    });
    clearTimeout(timer);
  } catch {
    // Non-fatal during unit tests or when frontend is not listening
  }
}

async function logAboutAudit(
  clientOrPool: PoolClient | typeof pool,
  actor: string,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown> = {}
) {
  await clientOrPool.query(
    `INSERT INTO about_audit_logs (actor, action, entity_type, entity_id, details_json)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [actor, action, entityType, entityId, JSON.stringify(details)]
  );
}

interface SharedFounderRecord {
  id: string;
  founderName: string;
  founderRole: string;
  founderQuote: string;
  bio: string;
  portraitUrl: string;
  locationText: string;
  badgeTitle: string;
  badgeCode: string;
  updatedAt?: string;
}

async function loadSharedFounder(): Promise<SharedFounderRecord | null> {
  const { rows } = await query<{ content_json: Record<string, unknown>; updated_at: string }>(
    `SELECT content_json, updated_at
     FROM cms_sections
     WHERE page_key = 'global' AND section_key = 'founder_section'
     LIMIT 1`
  );
  if (!rows[0]) return null;
  const c = rows[0].content_json || {};
  return {
    id: "global:founder_section",
    founderName: String(c.founderName || ""),
    founderRole: String(c.founderRole || ""),
    founderQuote: String(c.founderQuote || ""),
    bio: String(c.bio || ""),
    portraitUrl: String(c.portraitUrl || ""),
    locationText: String(c.locationText || ""),
    badgeTitle: String(c.badgeTitle || ""),
    badgeCode: String(c.badgeCode || ""),
    updatedAt: rows[0].updated_at,
  };
}

function mapStoryRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    slug: String(r.slug),
    tabLabel: String(r.tab_label || ""),
    title: String(r.title || ""),
    body: String(r.body || ""),
    imageUrl: String(r.image_url || ""),
    imageAlt: String(r.image_alt || ""),
    caption: String(r.caption || ""),
    sortOrder: Number(r.sort_order ?? 0),
    isVisible: r.is_visible !== false,
    isArchived: Boolean(r.is_archived),
    revision: Number(r.revision ?? 1),
    updatedAt: r.updated_at,
  };
}

function mapBenefitRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    slug: String(r.slug),
    side: r.side === "right" ? "right" : "left",
    title: String(r.title || ""),
    shortDesc: String(r.short_desc || ""),
    revealImageUrl: String(r.reveal_image_url || ""),
    revealImageAlt: String(r.reveal_image_alt || ""),
    badgeLabel: String(r.badge_label || ""),
    sortOrder: Number(r.sort_order ?? 0),
    isVisible: r.is_visible !== false,
    isArchived: Boolean(r.is_archived),
    revision: Number(r.revision ?? 1),
    updatedAt: r.updated_at,
  };
}

function mapLeaderRow(r: Record<string, unknown>, sharedFounder: SharedFounderRecord | null) {
  const sharedRef = r.shared_founder_ref ? String(r.shared_founder_ref) : null;
  const linked = sharedRef === "global:founder_section" ? sharedFounder : null;
  return {
    id: String(r.id),
    slug: String(r.slug),
    sharedFounderRef: sharedRef,
    name: linked?.founderName || String(r.name || ""),
    roleTitle: linked?.founderRole || String(r.role_title || ""),
    quote: linked?.founderQuote || String(r.quote || ""),
    bio: linked?.bio || String(r.bio || ""),
    portraitUrl: linked?.portraitUrl || String(r.portrait_url || ""),
    portraitAlt: String(r.portrait_alt || (linked?.founderName ? `${linked.founderName} portrait` : "Leader portrait")),
    backdropUrl: String(r.backdrop_url || ""),
    signatureUrl: String(r.signature_url || ""),
    locationText: linked?.locationText || String(r.location_text || ""),
    isPrimary: Boolean(r.is_primary),
    sortOrder: Number(r.sort_order ?? 0),
    isVisible: r.is_visible !== false,
    isArchived: Boolean(r.is_archived),
    revision: Number(r.revision ?? 1),
    updatedAt: r.updated_at,
  };
}

function mapGalleryRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    slug: String(r.slug),
    title: String(r.title || ""),
    caption: String(r.caption || ""),
    category: String(r.category || "Moments"),
    imageUrl: String(r.image_url || ""),
    imageAlt: String(r.image_alt || ""),
    sortOrder: Number(r.sort_order ?? 0),
    isVisible: r.is_visible !== false,
    isArchived: Boolean(r.is_archived),
    revision: Number(r.revision ?? 1),
    updatedAt: r.updated_at,
  };
}

async function loadScopeBundle(scope: "DRAFT" | "PUBLISHED", includeArchived = false) {
  const pageKey = scope === "DRAFT" ? "about_draft" : "about";
  const archiveFilter = includeArchived ? "" : "AND is_archived = FALSE";

  const [secRes, storyRes, benefitRes, leaderRes, galleryRes, sharedFounder] = await Promise.all([
    query<{ section_key: string; content_json: Record<string, unknown>; is_visible: boolean; revision: number; updated_at: string; updated_by_name: string | null }>(
      `SELECT section_key, content_json, is_visible, revision, updated_at, updated_by_name
       FROM cms_sections
       WHERE page_key = $1
       ORDER BY section_key ASC`,
      [pageKey]
    ),
    query(
      `SELECT * FROM about_stories WHERE scope = $1 ${archiveFilter} ORDER BY sort_order ASC, created_at ASC`,
      [scope]
    ),
    query(
      `SELECT * FROM about_benefits WHERE scope = $1 ${archiveFilter} ORDER BY sort_order ASC, created_at ASC`,
      [scope]
    ),
    query(
      `SELECT * FROM about_leaders WHERE scope = $1 ${archiveFilter} ORDER BY is_primary DESC, sort_order ASC, created_at ASC`,
      [scope]
    ),
    query(
      `SELECT * FROM about_gallery_items WHERE scope = $1 ${archiveFilter} ORDER BY sort_order ASC, created_at ASC`,
      [scope]
    ),
    loadSharedFounder(),
  ]);

  const sections: Record<string, Record<string, unknown>> = {};
  const sectionMeta: Record<string, { revision: number; isVisible: boolean; updatedAt: string; updatedByName: string | null }> = {};
  for (const row of secRes.rows) {
    sections[row.section_key] = row.content_json || {};
    sectionMeta[row.section_key] = {
      revision: Number(row.revision ?? 1),
      isVisible: row.is_visible !== false,
      updatedAt: row.updated_at,
      updatedByName: row.updated_by_name,
    };
  }

  return {
    sections,
    sectionMeta,
    stories: storyRes.rows.map(mapStoryRow),
    benefits: benefitRes.rows.map(mapBenefitRow),
    leaders: leaderRes.rows.map((r) => mapLeaderRow(r, sharedFounder)),
    gallery: galleryRes.rows.map(mapGalleryRow),
    sharedFounder,
  };
}

function computeBundleVersionHash(bundle: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(bundle)).digest("hex").slice(0, 16);
}

// ============================================================================
// PUBLIC ENDPOINTS
// ============================================================================

aboutCmsRouter.get("/cms/about", async (_req, res) => {
  try {
    const bundle = await loadScopeBundle("PUBLISHED", false);
    const stories = bundle.stories.filter((s) => s.isVisible);
    const benefits = bundle.benefits.filter((b) => b.isVisible);
    const leaders = bundle.leaders.filter((l) => l.isVisible && (l.name.trim() || l.portraitUrl.trim()));
    const gallery = bundle.gallery.filter((g) => g.isVisible);

    const payload = {
      ok: true,
      sections: bundle.sections,
      sectionMeta: bundle.sectionMeta,
      stories,
      benefits,
      leaders,
      gallery,
      sharedFounder: bundle.sharedFounder,
    };
    const versionHash = computeBundleVersionHash(payload);

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({ ...payload, versionHash });
  } catch (err) {
    console.error("GET /api/cms/about failed:", err);
    res.status(500).json({ error: "Failed to load About Us content." });
  }
});

aboutCmsRouter.get("/cms/about/version", async (_req, res) => {
  try {
    const bundle = await loadScopeBundle("PUBLISHED", false);
    const versionHash = computeBundleVersionHash({
      sections: bundle.sections,
      stories: bundle.stories.filter((s) => s.isVisible),
      benefits: bundle.benefits.filter((b) => b.isVisible),
      leaders: bundle.leaders.filter((l) => l.isVisible),
      gallery: bundle.gallery.filter((g) => g.isVisible),
    });
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({ ok: true, versionHash });
  } catch (err) {
    console.error("GET /api/cms/about/version failed:", err);
    res.status(500).json({ error: "Failed to compute About Us version." });
  }
});

// ============================================================================
// ADMIN ENDPOINTS (Super Admin / Staff with 'cms' permission)
// ============================================================================

aboutCmsRouter.get("/admin/cms/about", requireStaffPermission("cms"), async (_req, res) => {
  try {
    const [draft, published, revRes, auditRes] = await Promise.all([
      loadScopeBundle("DRAFT", true),
      loadScopeBundle("PUBLISHED", false),
      query(
        `SELECT id, revision_number, summary, editor_name, created_at
         FROM cms_revisions
         WHERE page_key = 'about'
         ORDER BY revision_number DESC
         LIMIT 25`
      ),
      query(
        `SELECT id, actor, action, entity_type, entity_id, details_json, created_at
         FROM about_audit_logs
         ORDER BY created_at DESC
         LIMIT 40`
      ),
    ]);

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      ok: true,
      draft,
      published,
      sharedFounder: draft.sharedFounder,
      revisions: revRes.rows,
      auditLogs: auditRes.rows,
    });
  } catch (err) {
    console.error("GET /api/admin/cms/about failed:", err);
    res.status(500).json({ error: "Failed to load About Us CMS Studio." });
  }
});

aboutCmsRouter.put(
  "/admin/cms/about/draft/section/:sectionKey",
  requireStaffPermission("cms"),
  async (req, res) => {
    const sectionKey = String(req.params.sectionKey || "").trim();
    if (!ABOUT_SECTION_KEYS.has(sectionKey)) {
      res.status(400).json({ error: `Unknown About sectionKey '${sectionKey}'.` });
      return;
    }

    const { content, isVisible, expectedRevision } = req.body ?? {};
    if (!content || typeof content !== "object" || Array.isArray(content)) {
      res.status(400).json({ error: "content object is required." });
      return;
    }

    const contentObj = content as Record<string, unknown>;
    const urlError = validateUrlFields(contentObj, [
      "desktopImageUrl",
      "mobileImageUrl",
      "videoUrl",
      "videoPosterUrl",
      "modelUrl",
      "emblemSvgUrl",
      "fallbackImageUrl",
      "visionImageUrl",
      "missionImageUrl",
      "backdropUrl",
    ]);
    if (urlError) {
      res.status(400).json({ error: urlError });
      return;
    }

    if (sectionKey === "page_settings" && contentObj.motion && typeof contentObj.motion === "object") {
      const motion = contentObj.motion as Record<string, unknown>;
      for (const k of ["heroPreset", "storyPreset", "whyPreset", "visionPreset", "leadershipPreset", "galleryPreset"]) {
        if (k in motion && !VALID_MOTION_PRESETS.has(String(motion[k]))) {
          res.status(400).json({ error: `Invalid motion preset in '${k}'.` });
          return;
        }
      }
    }

    const actor = getStaffActor(req);
    try {
      const existing = await query<{ revision: number }>(
        `SELECT revision FROM cms_sections WHERE page_key = 'about_draft' AND section_key = $1 LIMIT 1`,
        [sectionKey]
      );
      if (
        existing.rows[0] &&
        expectedRevision !== undefined &&
        Number(expectedRevision) !== Number(existing.rows[0].revision)
      ) {
        res.status(409).json({
          error: "Draft section was modified by another session. Reload before saving.",
          currentRevision: Number(existing.rows[0].revision),
        });
        return;
      }

      const nextRev = existing.rows[0] ? Number(existing.rows[0].revision) + 1 : 1;
      const visibleFlag = isVisible === undefined ? contentObj.isVisible !== false : Boolean(isVisible);

      await query(
        `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, revision, updated_by_name, updated_at)
         VALUES ('about_draft', $1, $2::jsonb, $3, $4, $5, NOW())
         ON CONFLICT (page_key, section_key) DO UPDATE
         SET content_json = EXCLUDED.content_json,
             is_visible = EXCLUDED.is_visible,
             revision = EXCLUDED.revision,
             updated_by_name = EXCLUDED.updated_by_name,
             updated_at = NOW()`,
        [sectionKey, JSON.stringify(contentObj), visibleFlag, nextRev, actor]
      );

      await logAboutAudit(pool, actor, "SAVE_DRAFT_SECTION", "cms_section", sectionKey, {
        revision: nextRev,
      });

      res.json({ ok: true, sectionKey, revision: nextRev, isVisible: visibleFlag });
    } catch (err) {
      console.error("PUT /api/admin/cms/about/draft/section failed:", err);
      res.status(500).json({ error: "Failed to save About draft section." });
    }
  }
);

// ============================================================================
// REPEATABLE COLLECTIONS CRUD (DRAFT ONLY)
// ============================================================================

type CollectionKind = "stories" | "benefits" | "leaders" | "gallery";
const COLLECTION_TABLE: Record<CollectionKind, string> = {
  stories: "about_stories",
  benefits: "about_benefits",
  leaders: "about_leaders",
  gallery: "about_gallery_items",
};

function parseCollection(raw: string): CollectionKind | null {
  if (raw === "stories" || raw === "benefits" || raw === "leaders" || raw === "gallery") {
    return raw;
  }
  return null;
}

aboutCmsRouter.post("/admin/about/:collection", requireStaffPermission("cms"), async (req, res) => {
  const kind = parseCollection(String(req.params.collection || ""));
  if (!kind) {
    res.status(404).json({ error: "Unknown About collection." });
    return;
  }
  const actor = getStaffActor(req);
  const body = (req.body ?? {}) as Record<string, unknown>;
  const table = COLLECTION_TABLE[kind];

  const urlErr = validateUrlFields(body, ["imageUrl", "revealImageUrl", "portraitUrl", "backdropUrl", "signatureUrl"]);
  if (urlErr) {
    res.status(400).json({ error: urlErr });
    return;
  }

  try {
    const maxOrderRes = await query<{ max_order: number }>(
      `SELECT COALESCE(MAX(sort_order), 0)::int AS max_order FROM ${table} WHERE scope = 'DRAFT'`
    );
    const nextOrder = Number(maxOrderRes.rows[0]?.max_order ?? 0) + 1;
    const baseTitle = String(body.title || body.name || kind).trim();
    const slug = `${slugify(String(body.slug || baseTitle))}-${Date.now().toString(36).slice(-4)}`;

    let inserted: Record<string, unknown>;
    if (kind === "stories") {
      const title = String(body.title || "").trim();
      if (!title) {
        res.status(400).json({ error: "Story title is required." });
        return;
      }
      const r = await query(
        `INSERT INTO about_stories (scope, slug, tab_label, title, body, image_url, image_alt, caption, sort_order, is_visible)
         VALUES ('DRAFT', $1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          slug,
          String(body.tabLabel || title).slice(0, 80),
          title.slice(0, 180),
          String(body.body || ""),
          String(body.imageUrl || ""),
          String(body.imageAlt || ""),
          String(body.caption || ""),
          nextOrder,
          body.isVisible !== false,
        ]
      );
      inserted = mapStoryRow(r.rows[0]);
    } else if (kind === "benefits") {
      const title = String(body.title || "").trim();
      if (!title) {
        res.status(400).json({ error: "Benefit title is required." });
        return;
      }
      const side = body.side === "right" ? "right" : "left";
      const r = await query(
        `INSERT INTO about_benefits (scope, slug, side, title, short_desc, reveal_image_url, reveal_image_alt, badge_label, sort_order, is_visible)
         VALUES ('DRAFT', $1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          slug,
          side,
          title.slice(0, 160),
          String(body.shortDesc || "").slice(0, 320),
          String(body.revealImageUrl || ""),
          String(body.revealImageAlt || ""),
          String(body.badgeLabel || "").slice(0, 64),
          nextOrder,
          body.isVisible !== false,
        ]
      );
      inserted = mapBenefitRow(r.rows[0]);
    } else if (kind === "leaders") {
      const sharedRef = body.sharedFounderRef ? String(body.sharedFounderRef) : null;
      const name = String(body.name || "").trim();
      if (!sharedRef && !name) {
        res.status(400).json({ error: "Leader name or sharedFounderRef is required." });
        return;
      }
      const r = await query(
        `INSERT INTO about_leaders (scope, slug, shared_founder_ref, name, role_title, quote, bio, portrait_url, portrait_alt, backdrop_url, signature_url, location_text, is_primary, sort_order, is_visible)
         VALUES ('DRAFT', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING *`,
        [
          slug,
          sharedRef,
          name.slice(0, 160),
          String(body.roleTitle || "").slice(0, 160),
          String(body.quote || ""),
          String(body.bio || ""),
          String(body.portraitUrl || ""),
          String(body.portraitAlt || ""),
          String(body.backdropUrl || ""),
          String(body.signatureUrl || ""),
          String(body.locationText || "").slice(0, 180),
          Boolean(body.isPrimary),
          nextOrder,
          body.isVisible !== false,
        ]
      );
      const shared = await loadSharedFounder();
      inserted = mapLeaderRow(r.rows[0], shared);
    } else {
      const title = String(body.title || "Porunai Moment").trim();
      const r = await query(
        `INSERT INTO about_gallery_items (scope, slug, title, caption, category, image_url, image_alt, sort_order, is_visible)
         VALUES ('DRAFT', $1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          slug,
          title.slice(0, 160),
          String(body.caption || ""),
          String(body.category || "Moments").slice(0, 80),
          String(body.imageUrl || ""),
          String(body.imageAlt || ""),
          nextOrder,
          body.isVisible !== false,
        ]
      );
      inserted = mapGalleryRow(r.rows[0]);
    }

    await logAboutAudit(pool, actor, "CREATE_ITEM", kind, String(inserted.id), { slug });
    res.status(201).json({ ok: true, item: inserted });
  } catch (err) {
    console.error(`POST /api/admin/about/${kind} failed:`, err);
    res.status(500).json({ error: `Failed to create ${kind} item.` });
  }
});

aboutCmsRouter.put("/admin/about/:collection/:id", requireStaffPermission("cms"), async (req, res) => {
  const kind = parseCollection(String(req.params.collection || ""));
  if (!kind) {
    res.status(404).json({ error: "Unknown About collection." });
    return;
  }
  const id = String(req.params.id || "");
  const actor = getStaffActor(req);
  const body = (req.body ?? {}) as Record<string, unknown>;
  const table = COLLECTION_TABLE[kind];

  const urlErr = validateUrlFields(body, ["imageUrl", "revealImageUrl", "portraitUrl", "backdropUrl", "signatureUrl"]);
  if (urlErr) {
    res.status(400).json({ error: urlErr });
    return;
  }

  try {
    const existingRes = await query<Record<string, unknown>>(
      `SELECT * FROM ${table} WHERE id = $1 AND scope = 'DRAFT' LIMIT 1`,
      [id]
    );
    if (!existingRes.rows[0]) {
      res.status(404).json({ error: "Draft item not found." });
      return;
    }
    const existing = existingRes.rows[0];
    if (body.expectedRevision !== undefined && Number(body.expectedRevision) !== Number(existing.revision)) {
      res.status(409).json({
        error: "Item was updated by another session.",
        currentRevision: Number(existing.revision),
      });
      return;
    }

    const nextRev = Number(existing.revision ?? 1) + 1;
    let updated: Record<string, unknown>;

    if (kind === "stories") {
      const r = await query(
        `UPDATE about_stories
         SET tab_label = $1, title = $2, body = $3, image_url = $4, image_alt = $5, caption = $6, is_visible = $7, revision = $8, updated_at = NOW()
         WHERE id = $9 AND scope = 'DRAFT'
         RETURNING *`,
        [
          String(body.tabLabel ?? existing.tab_label).slice(0, 80),
          String(body.title ?? existing.title).slice(0, 180),
          String(body.body ?? existing.body),
          String(body.imageUrl ?? existing.image_url),
          String(body.imageAlt ?? existing.image_alt),
          String(body.caption ?? existing.caption),
          body.isVisible === undefined ? existing.is_visible : Boolean(body.isVisible),
          nextRev,
          id,
        ]
      );
      updated = mapStoryRow(r.rows[0]);
    } else if (kind === "benefits") {
      const side = body.side !== undefined ? (body.side === "right" ? "right" : "left") : existing.side;
      const r = await query(
        `UPDATE about_benefits
         SET side = $1, title = $2, short_desc = $3, reveal_image_url = $4, reveal_image_alt = $5, badge_label = $6, is_visible = $7, revision = $8, updated_at = NOW()
         WHERE id = $9 AND scope = 'DRAFT'
         RETURNING *`,
        [
          side,
          String(body.title ?? existing.title).slice(0, 160),
          String(body.shortDesc ?? existing.short_desc).slice(0, 320),
          String(body.revealImageUrl ?? existing.reveal_image_url),
          String(body.revealImageAlt ?? existing.reveal_image_alt),
          String(body.badgeLabel ?? existing.badge_label).slice(0, 64),
          body.isVisible === undefined ? existing.is_visible : Boolean(body.isVisible),
          nextRev,
          id,
        ]
      );
      updated = mapBenefitRow(r.rows[0]);
    } else if (kind === "leaders") {
      const sharedRef =
        body.sharedFounderRef !== undefined
          ? body.sharedFounderRef
            ? String(body.sharedFounderRef)
            : null
          : existing.shared_founder_ref;
      const r = await query(
        `UPDATE about_leaders
         SET shared_founder_ref = $1, name = $2, role_title = $3, quote = $4, bio = $5, portrait_url = $6, portrait_alt = $7, backdrop_url = $8, signature_url = $9, location_text = $10, is_primary = $11, is_visible = $12, revision = $13, updated_at = NOW()
         WHERE id = $14 AND scope = 'DRAFT'
         RETURNING *`,
        [
          sharedRef,
          String(body.name ?? existing.name).slice(0, 160),
          String(body.roleTitle ?? existing.role_title).slice(0, 160),
          String(body.quote ?? existing.quote),
          String(body.bio ?? existing.bio),
          String(body.portraitUrl ?? existing.portrait_url),
          String(body.portraitAlt ?? existing.portrait_alt),
          String(body.backdropUrl ?? existing.backdrop_url),
          String(body.signatureUrl ?? existing.signature_url),
          String(body.locationText ?? existing.location_text).slice(0, 180),
          body.isPrimary === undefined ? Boolean(existing.is_primary) : Boolean(body.isPrimary),
          body.isVisible === undefined ? existing.is_visible : Boolean(body.isVisible),
          nextRev,
          id,
        ]
      );
      const shared = await loadSharedFounder();
      updated = mapLeaderRow(r.rows[0], shared);
    } else {
      const r = await query(
        `UPDATE about_gallery_items
         SET title = $1, caption = $2, category = $3, image_url = $4, image_alt = $5, is_visible = $6, revision = $7, updated_at = NOW()
         WHERE id = $8 AND scope = 'DRAFT'
         RETURNING *`,
        [
          String(body.title ?? existing.title).slice(0, 160),
          String(body.caption ?? existing.caption),
          String(body.category ?? existing.category).slice(0, 80),
          String(body.imageUrl ?? existing.image_url),
          String(body.imageAlt ?? existing.image_alt),
          body.isVisible === undefined ? existing.is_visible : Boolean(body.isVisible),
          nextRev,
          id,
        ]
      );
      updated = mapGalleryRow(r.rows[0]);
    }

    await logAboutAudit(pool, actor, "UPDATE_ITEM", kind, id, { revision: nextRev });
    res.json({ ok: true, item: updated });
  } catch (err) {
    console.error(`PUT /api/admin/about/${kind}/${id} failed:`, err);
    res.status(500).json({ error: `Failed to update ${kind} item.` });
  }
});

aboutCmsRouter.post("/admin/about/:collection/:id/duplicate", requireStaffPermission("cms"), async (req, res) => {
  const kind = parseCollection(String(req.params.collection || ""));
  if (!kind) {
    res.status(404).json({ error: "Unknown About collection." });
    return;
  }
  const id = String(req.params.id || "");
  const table = COLLECTION_TABLE[kind];
  const actor = getStaffActor(req);

  try {
    const existingRes = await query<Record<string, unknown>>(
      `SELECT * FROM ${table} WHERE id = $1 AND scope = 'DRAFT' LIMIT 1`,
      [id]
    );
    if (!existingRes.rows[0]) {
      res.status(404).json({ error: "Draft item not found." });
      return;
    }
    const e = existingRes.rows[0];
    const newSlug = `${String(e.slug)}-copy-${Date.now().toString(36).slice(-4)}`.slice(0, 120);
    const maxOrderRes = await query<{ max_order: number }>(
      `SELECT COALESCE(MAX(sort_order), 0)::int AS max_order FROM ${table} WHERE scope = 'DRAFT'`
    );
    const nextOrder = Number(maxOrderRes.rows[0]?.max_order ?? 0) + 1;

    let item: Record<string, unknown>;
    if (kind === "stories") {
      const r = await query(
        `INSERT INTO about_stories (scope, slug, tab_label, title, body, image_url, image_alt, caption, sort_order, is_visible)
         VALUES ('DRAFT', $1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [newSlug, `${e.tab_label} (Copy)`.slice(0, 80), `${e.title} (Copy)`.slice(0, 180), e.body, e.image_url, e.image_alt, e.caption, nextOrder, e.is_visible]
      );
      item = mapStoryRow(r.rows[0]);
    } else if (kind === "benefits") {
      const r = await query(
        `INSERT INTO about_benefits (scope, slug, side, title, short_desc, reveal_image_url, reveal_image_alt, badge_label, sort_order, is_visible)
         VALUES ('DRAFT', $1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [newSlug, e.side, `${e.title} (Copy)`.slice(0, 160), e.short_desc, e.reveal_image_url, e.reveal_image_alt, e.badge_label, nextOrder, e.is_visible]
      );
      item = mapBenefitRow(r.rows[0]);
    } else if (kind === "leaders") {
      const r = await query(
        `INSERT INTO about_leaders (scope, slug, shared_founder_ref, name, role_title, quote, bio, portrait_url, portrait_alt, backdrop_url, signature_url, location_text, is_primary, sort_order, is_visible)
         VALUES ('DRAFT', $1, NULL, $2, $3, $4, $5, $6, $7, $8, $9, $10, FALSE, $11, $12) RETURNING *`,
        [newSlug, `${e.name || "Leader"} (Copy)`.slice(0, 160), e.role_title, e.quote, e.bio, e.portrait_url, e.portrait_alt, e.backdrop_url, e.signature_url, e.location_text, nextOrder, e.is_visible]
      );
      item = mapLeaderRow(r.rows[0], await loadSharedFounder());
    } else {
      const r = await query(
        `INSERT INTO about_gallery_items (scope, slug, title, caption, category, image_url, image_alt, sort_order, is_visible)
         VALUES ('DRAFT', $1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [newSlug, `${e.title} (Copy)`.slice(0, 160), e.caption, e.category, e.image_url, e.image_alt, nextOrder, e.is_visible]
      );
      item = mapGalleryRow(r.rows[0]);
    }

    await logAboutAudit(pool, actor, "DUPLICATE_ITEM", kind, String(item.id), { sourceId: id });
    res.status(201).json({ ok: true, item });
  } catch (err) {
    console.error(`POST /api/admin/about/${kind}/${id}/duplicate failed:`, err);
    res.status(500).json({ error: `Failed to duplicate ${kind} item.` });
  }
});

aboutCmsRouter.post("/admin/about/:collection/reorder", requireStaffPermission("cms"), async (req, res) => {
  const kind = parseCollection(String(req.params.collection || ""));
  if (!kind) {
    res.status(404).json({ error: "Unknown About collection." });
    return;
  }
  const { orderedIds } = req.body ?? {};
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    res.status(400).json({ error: "orderedIds array is required." });
    return;
  }

  const table = COLLECTION_TABLE[kind];
  const actor = getStaffActor(req);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (let i = 0; i < orderedIds.length; i++) {
      await client.query(
        `UPDATE ${table} SET sort_order = $1, updated_at = NOW() WHERE id = $2 AND scope = 'DRAFT'`,
        [i + 1, String(orderedIds[i])]
      );
    }
    await logAboutAudit(client, actor, "REORDER_ITEMS", kind, null, { count: orderedIds.length });
    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error(`POST /api/admin/about/${kind}/reorder failed:`, err);
    res.status(500).json({ error: `Failed to reorder ${kind}.` });
  } finally {
    client.release();
  }
});

aboutCmsRouter.delete("/admin/about/:collection/:id", requireStaffPermission("cms"), async (req, res) => {
  const kind = parseCollection(String(req.params.collection || ""));
  if (!kind) {
    res.status(404).json({ error: "Unknown About collection." });
    return;
  }
  const id = String(req.params.id || "");
  const permanent = String(req.query.permanent || "") === "true";
  const table = COLLECTION_TABLE[kind];
  const actor = getStaffActor(req);

  try {
    if (permanent) {
      const delRes = await query(
        `DELETE FROM ${table} WHERE id = $1 AND scope = 'DRAFT' AND is_archived = TRUE RETURNING id`,
        [id]
      );
      if (!delRes.rows[0]) {
        res.status(400).json({ error: "Only archived draft items can be permanently deleted." });
        return;
      }
      await logAboutAudit(pool, actor, "DELETE_ITEM_PERMANENT", kind, id);
      res.json({ ok: true, deleted: true });
      return;
    }

    const archRes = await query(
      `UPDATE ${table} SET is_archived = TRUE, updated_at = NOW() WHERE id = $1 AND scope = 'DRAFT' RETURNING id`,
      [id]
    );
    if (!archRes.rows[0]) {
      res.status(404).json({ error: "Draft item not found." });
      return;
    }
    await logAboutAudit(pool, actor, "ARCHIVE_ITEM", kind, id);
    res.json({ ok: true, archived: true });
  } catch (err) {
    console.error(`DELETE /api/admin/about/${kind}/${id} failed:`, err);
    res.status(500).json({ error: `Failed to archive ${kind} item.` });
  }
});

aboutCmsRouter.post("/admin/about/:collection/:id/restore", requireStaffPermission("cms"), async (req, res) => {
  const kind = parseCollection(String(req.params.collection || ""));
  if (!kind) {
    res.status(404).json({ error: "Unknown About collection." });
    return;
  }
  const id = String(req.params.id || "");
  const table = COLLECTION_TABLE[kind];
  const actor = getStaffActor(req);

  try {
    const r = await query(
      `UPDATE ${table} SET is_archived = FALSE, updated_at = NOW() WHERE id = $1 AND scope = 'DRAFT' RETURNING id`,
      [id]
    );
    if (!r.rows[0]) {
      res.status(404).json({ error: "Draft item not found." });
      return;
    }
    await logAboutAudit(pool, actor, "RESTORE_ITEM", kind, id);
    res.json({ ok: true, restored: true });
  } catch (err) {
    console.error(`POST /api/admin/about/${kind}/${id}/restore failed:`, err);
    res.status(500).json({ error: `Failed to restore ${kind} item.` });
  }
});

// ============================================================================
// MEDIA LIBRARY & USAGE-PROTECTED DELETION
// ============================================================================

async function findAboutMediaReferences(url: string): Promise<string[]> {
  const existingRefs = await findMediaUsage(url);
  const usages = new Set<string>(existingRefs.map((u) => u.label));
  const [st, bn, ld, gl, sec, rev] = await Promise.all([
    query<{ scope: string; title: string }>(`SELECT scope, title FROM about_stories WHERE image_url = $1`, [url]),
    query<{ scope: string; title: string }>(`SELECT scope, title FROM about_benefits WHERE reveal_image_url = $1`, [url]),
    query<{ scope: string; name: string }>(`SELECT scope, name FROM about_leaders WHERE portrait_url = $1 OR backdrop_url = $1 OR signature_url = $1`, [url]),
    query<{ scope: string; title: string }>(`SELECT scope, title FROM about_gallery_items WHERE image_url = $1`, [url]),
    query<{ page_key: string; section_key: string }>(
      `SELECT page_key, section_key FROM cms_sections WHERE page_key IN ('about', 'about_draft', 'global') AND content_json::text LIKE $1`,
      [`%${url}%`]
    ),
    query<{ page_key: string; revision_number: number }>(
      `SELECT page_key, revision_number FROM cms_revisions WHERE page_key = 'about' AND snapshot_json::text LIKE $1`,
      [`%${url}%`]
    ),
  ]);

  for (const r of st.rows) usages.add(`about_stories(${r.scope}): ${r.title}`);
  for (const r of bn.rows) usages.add(`about_benefits(${r.scope}): ${r.title}`);
  for (const r of ld.rows) usages.add(`about_leaders(${r.scope}): ${r.name || "Founder"}`);
  for (const r of gl.rows) usages.add(`about_gallery(${r.scope}): ${r.title}`);
  for (const r of sec.rows) usages.add(`cms_sections(${r.page_key}:${r.section_key})`);
  for (const r of rev.rows) usages.add(`cms_revisions(${r.page_key}#${r.revision_number})`);
  return Array.from(usages);
}

aboutCmsRouter.get("/admin/about/media", requireStaffPermission("cms"), async (_req, res) => {
  try {
    const items = await listUploadedMedia("about");
    res.json({ ok: true, items });
  } catch (err) {
    console.error("GET /api/admin/about/media failed:", err);
    res.status(500).json({ error: "Failed to list About media." });
  }
});

aboutCmsRouter.post("/admin/about/media/upload", requireStaffPermission("cms"), async (req, res) => {
  try {
    const { filename, dataBase64, base64Data, sectionTag, altText, allowVideo } = req.body ?? {};
    const rawBase64 = dataBase64 || base64Data;
    if (!filename || !rawBase64) {
      res.status(400).json({ error: "filename and dataBase64 are required." });
      return;
    }

    const clean = String(rawBase64).includes(",") ? String(rawBase64).split(",")[1] : String(rawBase64);
    const buffer = Buffer.from(clean, "base64");
    const uploaded = await uploadMediaFile(String(filename), buffer, {
      prefix: "about",
      sectionTag: typeof sectionTag === "string" ? sectionTag : "about/custom",
      altText: typeof altText === "string" ? altText : "",
      allowVideo: allowVideo !== false,
      dedupeByHash: true,
    });

    await logAboutAudit(pool, getStaffActor(req), "UPLOAD_MEDIA", "media", uploaded.url, {
      filename: uploaded.filename,
      sizeBytes: buffer.byteLength,
    });

    res.json({
      ok: true,
      url: uploaded.url,
      filename: uploaded.filename,
      sha256: uploaded.sha256,
      deduplicated: uploaded.deduplicated,
    });
  } catch (err) {
    if (err instanceof MediaValidationError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error("POST /api/admin/about/media/upload failed:", err);
    res.status(500).json({ error: "Media upload failed." });
  }
});

aboutCmsRouter.delete("/admin/about/media", requireStaffPermission("cms"), async (req, res) => {
  const url = String(req.body?.url || req.query.url || "").trim();
  if (!url) {
    res.status(400).json({ error: "Media url is required." });
    return;
  }
  if (!isDeletableUploadUrl(url)) {
    res.status(400).json({ error: "External or built-in static URLs cannot be deleted from storage." });
    return;
  }

  try {
    const usages = await findAboutMediaReferences(url);
    if (usages.length > 0) {
      res.status(409).json({
        error: "Cannot delete media while it is referenced by About content, published sections, or retained revisions.",
        usages,
      });
      return;
    }

    const removed = await deleteUploadedMedia(url);
    await logAboutAudit(pool, getStaffActor(req), "DELETE_MEDIA", "media", url);
    res.json({ ok: true, removed });
  } catch (err) {
    console.error("DELETE /api/admin/about/media failed:", err);
    res.status(500).json({ error: "Failed to delete media." });
  }
});

// ============================================================================
// PUBLISH, RESET DRAFT & REVISION ROLLBACK
// ============================================================================

async function copyScopeRelational(
  client: PoolClient,
  fromScope: "DRAFT" | "PUBLISHED",
  toScope: "DRAFT" | "PUBLISHED",
  excludeArchivedOnSource: boolean
) {
  const archiveClause = excludeArchivedOnSource ? "AND is_archived = FALSE" : "";
  await client.query(`DELETE FROM about_stories WHERE scope = $1`, [toScope]);
  await client.query(
    `INSERT INTO about_stories (scope, slug, tab_label, title, body, image_url, image_alt, caption, sort_order, is_visible, is_archived, revision, updated_at)
     SELECT $1, slug, tab_label, title, body, image_url, image_alt, caption, sort_order, is_visible, FALSE, revision, NOW()
     FROM about_stories WHERE scope = $2 ${archiveClause}`,
    [toScope, fromScope]
  );

  await client.query(`DELETE FROM about_benefits WHERE scope = $1`, [toScope]);
  await client.query(
    `INSERT INTO about_benefits (scope, slug, side, title, short_desc, reveal_image_url, reveal_image_alt, badge_label, sort_order, is_visible, is_archived, revision, updated_at)
     SELECT $1, slug, side, title, short_desc, reveal_image_url, reveal_image_alt, badge_label, sort_order, is_visible, FALSE, revision, NOW()
     FROM about_benefits WHERE scope = $2 ${archiveClause}`,
    [toScope, fromScope]
  );

  await client.query(`DELETE FROM about_leaders WHERE scope = $1`, [toScope]);
  await client.query(
    `INSERT INTO about_leaders (scope, slug, shared_founder_ref, name, role_title, quote, bio, portrait_url, portrait_alt, backdrop_url, signature_url, location_text, is_primary, sort_order, is_visible, is_archived, revision, updated_at)
     SELECT $1, slug, shared_founder_ref, name, role_title, quote, bio, portrait_url, portrait_alt, backdrop_url, signature_url, location_text, is_primary, sort_order, is_visible, FALSE, revision, NOW()
     FROM about_leaders WHERE scope = $2 ${archiveClause}`,
    [toScope, fromScope]
  );

  await client.query(`DELETE FROM about_gallery_items WHERE scope = $1`, [toScope]);
  await client.query(
    `INSERT INTO about_gallery_items (scope, slug, title, caption, category, image_url, image_alt, sort_order, is_visible, is_archived, revision, updated_at)
     SELECT $1, slug, title, caption, category, image_url, image_alt, sort_order, is_visible, FALSE, revision, NOW()
     FROM about_gallery_items WHERE scope = $2 ${archiveClause}`,
    [toScope, fromScope]
  );
}

aboutCmsRouter.post("/admin/cms/about/publish", requireStaffPermission("cms"), async (req, res) => {
  const actor = getStaffActor(req);
  const summary = String(req.body?.summary || "Published About Us update").slice(0, 240);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(`DELETE FROM cms_sections WHERE page_key = 'about'`);
    await client.query(
      `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, revision, updated_by_name, updated_at)
       SELECT 'about', section_key, content_json, is_visible, revision, $1, NOW()
       FROM cms_sections
       WHERE page_key = 'about_draft'`,
      [actor]
    );

    await copyScopeRelational(client, "DRAFT", "PUBLISHED", true);

    const secRes = await client.query(`SELECT section_key, content_json, is_visible FROM cms_sections WHERE page_key = 'about'`);
    const stRes = await client.query(`SELECT * FROM about_stories WHERE scope = 'PUBLISHED' ORDER BY sort_order ASC`);
    const bnRes = await client.query(`SELECT * FROM about_benefits WHERE scope = 'PUBLISHED' ORDER BY sort_order ASC`);
    const ldRes = await client.query(`SELECT * FROM about_leaders WHERE scope = 'PUBLISHED' ORDER BY is_primary DESC, sort_order ASC`);
    const glRes = await client.query(`SELECT * FROM about_gallery_items WHERE scope = 'PUBLISHED' ORDER BY sort_order ASC`);

    const snapshot = {
      sections: secRes.rows,
      stories: stRes.rows,
      benefits: bnRes.rows,
      leaders: ldRes.rows,
      gallery: glRes.rows,
    };

    const revNumRes = await client.query<{ next_rev: number }>(
      `SELECT COALESCE(MAX(revision_number), 0)::int + 1 AS next_rev FROM cms_revisions WHERE page_key = 'about'`
    );
    const revNum = Number(revNumRes.rows[0]?.next_rev ?? 1);

    const revInsert = await client.query<{ id: string }>(
      `INSERT INTO cms_revisions (page_key, revision_number, snapshot_json, summary, editor_name)
       VALUES ('about', $1, $2::jsonb, $3, $4)
       RETURNING id`,
      [revNum, JSON.stringify(snapshot), summary, actor]
    );

    await logAboutAudit(client, actor, "PUBLISH_ABOUT", "cms_revisions", revInsert.rows[0]?.id || null, {
      revisionNumber: revNum,
      summary,
    });

    await client.query("COMMIT");
    await triggerFrontendRevalidate(["/about"]);
    res.json({ ok: true, revisionNumber: revNum, revisionId: revInsert.rows[0]?.id });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/cms/about/publish failed:", err);
    res.status(500).json({ error: "Failed to publish About Us page." });
  } finally {
    client.release();
  }
});

aboutCmsRouter.post("/admin/cms/about/reset-draft", requireStaffPermission("cms"), async (req, res) => {
  const actor = getStaffActor(req);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM cms_sections WHERE page_key = 'about_draft'`);
    await client.query(
      `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, revision, updated_by_name, updated_at)
       SELECT 'about_draft', section_key, content_json, is_visible, revision, $1, NOW()
       FROM cms_sections
       WHERE page_key = 'about'`,
      [actor]
    );

    await copyScopeRelational(client, "PUBLISHED", "DRAFT", false);
    await logAboutAudit(client, actor, "RESET_DRAFT", "about_draft", null);
    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/cms/about/reset-draft failed:", err);
    res.status(500).json({ error: "Failed to reset About draft." });
  } finally {
    client.release();
  }
});

aboutCmsRouter.post("/admin/cms/about/rollback", requireStaffPermission("cms"), async (req, res) => {
  const actor = getStaffActor(req);
  const { revisionId, revisionNumber } = req.body ?? {};
  if (!revisionId && revisionNumber === undefined) {
    res.status(400).json({ error: "revisionId or revisionNumber is required." });
    return;
  }

  const client = await pool.connect();
  try {
    const revRes = revisionId
      ? await client.query<{ id: string; revision_number: number; snapshot_json: Record<string, unknown> }>(
          `SELECT id, revision_number, snapshot_json FROM cms_revisions WHERE id = $1 AND page_key = 'about' LIMIT 1`,
          [String(revisionId)]
        )
      : await client.query<{ id: string; revision_number: number; snapshot_json: Record<string, unknown> }>(
          `SELECT id, revision_number, snapshot_json FROM cms_revisions WHERE revision_number = $1 AND page_key = 'about' LIMIT 1`,
          [Number(revisionNumber)]
        );

    if (!revRes.rows[0]) {
      res.status(404).json({ error: "Revision not found." });
      return;
    }

    const snap = revRes.rows[0].snapshot_json || {};
    const sections = Array.isArray(snap.sections) ? (snap.sections as Array<Record<string, unknown>>) : [];
    const stories = Array.isArray(snap.stories) ? (snap.stories as Array<Record<string, unknown>>) : [];
    const benefits = Array.isArray(snap.benefits) ? (snap.benefits as Array<Record<string, unknown>>) : [];
    const leaders = Array.isArray(snap.leaders) ? (snap.leaders as Array<Record<string, unknown>>) : [];
    const gallery = Array.isArray(snap.gallery) ? (snap.gallery as Array<Record<string, unknown>>) : [];

    await client.query("BEGIN");

    for (const pageKey of ["about", "about_draft"] as const) {
      await client.query(`DELETE FROM cms_sections WHERE page_key = $1`, [pageKey]);
      for (const s of sections) {
        await client.query(
          `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, revision, updated_by_name, updated_at)
           VALUES ($1, $2, $3::jsonb, $4, 1, $5, NOW())`,
          [pageKey, String(s.section_key), JSON.stringify(s.content_json || {}), s.is_visible !== false, actor]
        );
      }
    }

    for (const scope of ["PUBLISHED", "DRAFT"] as const) {
      await client.query(`DELETE FROM about_stories WHERE scope = $1`, [scope]);
      for (const r of stories) {
        await client.query(
          `INSERT INTO about_stories (scope, slug, tab_label, title, body, image_url, image_alt, caption, sort_order, is_visible, is_archived, revision)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, FALSE, 1)`,
          [scope, String(r.slug), String(r.tab_label || ""), String(r.title || ""), String(r.body || ""), String(r.image_url || ""), String(r.image_alt || ""), String(r.caption || ""), Number(r.sort_order ?? 0), r.is_visible !== false]
        );
      }

      await client.query(`DELETE FROM about_benefits WHERE scope = $1`, [scope]);
      for (const r of benefits) {
        await client.query(
          `INSERT INTO about_benefits (scope, slug, side, title, short_desc, reveal_image_url, reveal_image_alt, badge_label, sort_order, is_visible, is_archived, revision)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, FALSE, 1)`,
          [scope, String(r.slug), r.side === "right" ? "right" : "left", String(r.title || ""), String(r.short_desc || ""), String(r.reveal_image_url || ""), String(r.reveal_image_alt || ""), String(r.badge_label || ""), Number(r.sort_order ?? 0), r.is_visible !== false]
        );
      }

      await client.query(`DELETE FROM about_leaders WHERE scope = $1`, [scope]);
      for (const r of leaders) {
        await client.query(
          `INSERT INTO about_leaders (scope, slug, shared_founder_ref, name, role_title, quote, bio, portrait_url, portrait_alt, backdrop_url, signature_url, location_text, is_primary, sort_order, is_visible, is_archived, revision)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, FALSE, 1)`,
          [scope, String(r.slug), r.shared_founder_ref ? String(r.shared_founder_ref) : null, String(r.name || ""), String(r.role_title || ""), String(r.quote || ""), String(r.bio || ""), String(r.portrait_url || ""), String(r.portrait_alt || ""), String(r.backdrop_url || ""), String(r.signature_url || ""), String(r.location_text || ""), Boolean(r.is_primary), Number(r.sort_order ?? 0), r.is_visible !== false]
        );
      }

      await client.query(`DELETE FROM about_gallery_items WHERE scope = $1`, [scope]);
      for (const r of gallery) {
        await client.query(
          `INSERT INTO about_gallery_items (scope, slug, title, caption, category, image_url, image_alt, sort_order, is_visible, is_archived, revision)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, FALSE, 1)`,
          [scope, String(r.slug), String(r.title || ""), String(r.caption || ""), String(r.category || "Moments"), String(r.image_url || ""), String(r.image_alt || ""), Number(r.sort_order ?? 0), r.is_visible !== false]
        );
      }
    }

    const nextRevRes = await client.query<{ next_rev: number }>(
      `SELECT COALESCE(MAX(revision_number), 0)::int + 1 AS next_rev FROM cms_revisions WHERE page_key = 'about'`
    );
    const nextRev = Number(nextRevRes.rows[0]?.next_rev ?? 1);
    await client.query(
      `INSERT INTO cms_revisions (page_key, revision_number, snapshot_json, summary, editor_name)
       VALUES ('about', $1, $2::jsonb, $3, $4)`,
      [nextRev, JSON.stringify(snap), `Rolled back to revision #${revRes.rows[0].revision_number}`, actor]
    );

    await logAboutAudit(client, actor, "ROLLBACK_ABOUT", "cms_revisions", revRes.rows[0].id, {
      restoredRevisionNumber: revRes.rows[0].revision_number,
      newRevisionNumber: nextRev,
    });

    await client.query("COMMIT");
    await triggerFrontendRevalidate(["/about"]);
    res.json({ ok: true, restoredRevisionNumber: revRes.rows[0].revision_number, revisionNumber: nextRev });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/cms/about/rollback failed:", err);
    res.status(500).json({ error: "Failed to roll back About Us revision." });
  } finally {
    client.release();
  }
});
