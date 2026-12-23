import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { UPLOADS_DIR } from "../config/paths";
import { query } from "../db";

const MEDIA_EXT_REGEX = /\.(png|jpe?g|webp|avif|svg|mp4|webm|glb)$/i;
const VIDEO_EXT_REGEX = /\.(mp4|webm)$/i;
const MODEL_EXT_REGEX = /\.glb$/i;
const MAX_UPLOAD_BYTES = 45 * 1024 * 1024;

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".glb": "model/gltf-binary",
};

export interface UploadedMediaItem {
  id?: string;
  name: string;
  url: string;
  size?: number;
  type: "video" | "image" | "model";
  source: string;
  sectionTag?: string;
  assetKey?: string | null;
  sha256?: string | null;
  altText?: string;
  isProtected?: boolean;
  updatedAt?: string;
}

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "uploads";
  return { url, serviceKey, bucket };
}

export function isSupabaseStorageConfigured(): boolean {
  const { url, serviceKey } = getSupabaseConfig();
  return Boolean(url && serviceKey);
}

function getPublicBaseUrl(): string {
  const { url, bucket } = getSupabaseConfig();
  return `${url}/storage/v1/object/public/${bucket}`;
}

function getLocalUploadsDir(): string {
  return UPLOADS_DIR;
}

function supabaseHeaders(serviceKey: string, extra?: Record<string, string>): Record<string, string> {
  return {
    Authorization: `Bearer ${serviceKey}`,
    apikey: serviceKey,
    ...extra,
  };
}

async function ensurePublicBucket(url: string, serviceKey: string, bucket: string): Promise<void> {
  const res = await fetch(`${url}/storage/v1/bucket`, {
    method: "POST",
    headers: supabaseHeaders(serviceKey, { "Content-Type": "application/json" }),
    body: JSON.stringify({ id: bucket, name: bucket, public: true }),
  });
  if (!res.ok && res.status !== 409) {
    const body = await res.text().catch(() => "");
    throw new Error(`Failed to create Supabase bucket '${bucket}': ${res.status} ${body}`);
  }
}

export class MediaValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "MediaValidationError";
    this.status = status;
  }
}

/**
 * Sanitizes an SVG buffer by removing script tags, foreignObject, and inline event handlers.
 */
export function sanitizeSvgBuffer(input: Buffer): Buffer {
  let svg = input.toString("utf8");
  if (!/<svg[\s>]/i.test(svg)) {
    throw new MediaValidationError("Invalid SVG file: missing <svg> root element.");
  }
  svg = svg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<(iframe|object|embed|applet)[\s\S]*?>[\s\S]*?<\/\1>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|xlink:href)\s*=\s*["']\s*javascript:[^"']*["']/gi, "");
  return Buffer.from(svg, "utf8");
}

/**
 * Validates extension, size, and magic bytes for images/videos.
 */
export function validateAndPrepareMediaBuffer(
  originalFilename: string,
  buffer: Buffer,
  options?: { allowVideo?: boolean }
): { ext: string; contentType: string; buffer: Buffer; sha256: string } {
  if (!buffer || buffer.byteLength === 0) {
    throw new MediaValidationError("Uploaded file is empty.");
  }
  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new MediaValidationError("File exceeds maximum allowed size of 45 MB.", 413);
  }

  const ext = path.extname(String(originalFilename)).toLowerCase();
  if (!MEDIA_EXT_REGEX.test(ext)) {
    throw new MediaValidationError(
      `Unsupported file format '${ext || "unknown"}'. Allowed: PNG, JPG, WebP, AVIF, SVG, GLB${options?.allowVideo !== false ? ", MP4, WebM" : ""}.`
    );
  }
  if (options?.allowVideo === false && VIDEO_EXT_REGEX.test(ext)) {
    throw new MediaValidationError("Video uploads are not allowed for this field.");
  }

  let processed = buffer;
  if (ext === ".png") {
    const isPng = buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    if (!isPng) throw new MediaValidationError("File content does not match PNG signature.");
  } else if (ext === ".jpg" || ext === ".jpeg") {
    const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (!isJpg) throw new MediaValidationError("File content does not match JPEG signature.");
  } else if (ext === ".webp") {
    const isWebp =
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP";
    if (!isWebp) throw new MediaValidationError("File content does not match WebP signature.");
  } else if (ext === ".svg") {
    processed = sanitizeSvgBuffer(buffer);
  } else if (ext === ".webm") {
    if(buffer.subarray(0,4).toString("hex")!=="1a45dfa3" || !buffer.subarray(0,128).includes("webm"))
      throw new MediaValidationError("Invalid WebM video.");
  } else if (ext === ".glb") {
    const isGlb = buffer.byteLength >= 12 && buffer.subarray(0, 4).toString("ascii") === "glTF";
    if (!isGlb) throw new MediaValidationError("File content does not match GLB (glTF binary) signature.");
  }

  const sha256 = crypto.createHash("sha256").update(processed).digest("hex");
  return {
    ext,
    contentType: MIME_BY_EXT[ext] || "application/octet-stream",
    buffer: processed,
    sha256,
  };
}

/**
 * Uploads a media buffer to Supabase Storage (when configured) or local persistent uploads directory.
 * Supports optional stable prefix/objectPath and SHA-256 deduplication in media_assets.
 */
export async function uploadMediaFile(
  originalFilename: string,
  buffer: Buffer,
  options?: {
    prefix?: string;
    sectionTag?: string;
    assetKey?: string;
    altText?: string;
    dedupeByHash?: boolean;
    allowVideo?: boolean;
    isProtected?: boolean;
  }
): Promise<{ url: string; filename: string; sha256: string; deduplicated: boolean }> {
  const { ext, contentType, buffer: cleanBuffer, sha256 } = validateAndPrepareMediaBuffer(
    originalFilename,
    buffer,
    { allowVideo: options?.allowVideo }
  );

  if (options?.dedupeByHash) {
    try {
      const existing = await query<{ url: string; filename: string }>(
        `SELECT url, filename FROM media_assets WHERE sha256 = $1 LIMIT 1`,
        [sha256]
      );
      if (existing.rows[0]?.url) {
        if (options.assetKey) {
          await query(
            `UPDATE media_assets SET updated_at = NOW() WHERE url = $1`,
            [existing.rows[0].url]
          ).catch(() => {});
        }
        return {
          url: existing.rows[0].url,
          filename: existing.rows[0].filename,
          sha256,
          deduplicated: true,
        };
      }
    } catch {
      // media_assets table or sha256 column may not exist before migration; continue
    }
  }

  const safeBase = path
    .basename(String(originalFilename), ext)
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 48);

  const hashSuffix = sha256.slice(0, 8);
  const fileNameOnly = `${safeBase || "media"}-${hashSuffix}${ext}`;
  const cleanPrefix = (options?.prefix || "")
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .replace(/\.\./g, "");
  const relativeKey = cleanPrefix ? `${cleanPrefix}/${fileNameOnly}` : fileNameOnly;

  let finalUrl = "";

  if (isSupabaseStorageConfigured()) {
    const { url, serviceKey, bucket } = getSupabaseConfig();
    const encodedPath = relativeKey
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
    const objectEndpoint = `${url}/storage/v1/object/${bucket}/${encodedPath}`;

    let uploadRes = await fetch(objectEndpoint, {
      method: "POST",
      headers: supabaseHeaders(serviceKey, {
        "Content-Type": contentType,
        "x-upsert": "true",
      }),
      body: new Uint8Array(cleanBuffer),
    });

    if (uploadRes.status === 404 || uploadRes.status === 400) {
      const errText = await uploadRes.text().catch(() => "");
      if (errText.toLowerCase().includes("bucket") && errText.toLowerCase().includes("not found")) {
        await ensurePublicBucket(url, serviceKey, bucket);
        uploadRes = await fetch(objectEndpoint, {
          method: "POST",
          headers: supabaseHeaders(serviceKey, {
            "Content-Type": contentType,
            "x-upsert": "true",
          }),
          body: new Uint8Array(cleanBuffer),
        });
      } else {
        throw new Error(`Supabase Storage upload failed: ${uploadRes.status} ${errText}`);
      }
    }

    if (!uploadRes.ok) {
      const errText = await uploadRes.text().catch(() => "");
      throw new Error(`Supabase Storage upload failed: ${uploadRes.status} ${errText}`);
    }

    finalUrl = `${getPublicBaseUrl()}/${encodedPath}`;
  } else {
    const uploadsDir = getLocalUploadsDir();
    const destPath = path.join(uploadsDir, relativeKey);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, cleanBuffer);
    finalUrl = `/uploads/${relativeKey}`;
  }

  try {
    await query(
      `INSERT INTO media_assets (url, filename, section_tag, alt_text, is_protected, sha256, asset_key, mime_type, byte_size, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
       ON CONFLICT (url) DO UPDATE
       SET filename = EXCLUDED.filename,
           section_tag = EXCLUDED.section_tag,
           alt_text = COALESCE(NULLIF(EXCLUDED.alt_text, ''), media_assets.alt_text),
           sha256 = COALESCE(EXCLUDED.sha256, media_assets.sha256),
           asset_key = COALESCE(EXCLUDED.asset_key, media_assets.asset_key),
           mime_type = EXCLUDED.mime_type,
           byte_size = EXCLUDED.byte_size,
           updated_at = NOW()`,
      [
        finalUrl,
        fileNameOnly,
        options?.sectionTag || "general",
        options?.altText || "",
        Boolean(options?.isProtected),
        sha256,
        options?.assetKey || null,
        contentType,
        cleanBuffer.byteLength,
      ]
    );
  } catch {
    // Fallback if older media_assets schema is present
    await query(
      `INSERT INTO media_assets (url, filename, section_tag, alt_text, is_protected)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (url) DO NOTHING`,
      [finalUrl, fileNameOnly, options?.sectionTag || "general", options?.altText || "", Boolean(options?.isProtected)]
    ).catch(() => {});
  }

  return {
    url: finalUrl,
    filename: fileNameOnly,
    sha256,
    deduplicated: false,
  };
}

/**
 * Lists uploaded media from media_assets, Supabase Storage, and local uploads directory (recursive).
 */
export async function listUploadedMedia(sectionFilter?: string): Promise<UploadedMediaItem[]> {
  const byUrl = new Map<string, UploadedMediaItem>();

  try {
    const dbRows = sectionFilter
      ? await query(
          `SELECT id, url, filename, section_tag, alt_text, is_protected, sha256, asset_key, mime_type, byte_size, updated_at
           FROM media_assets
           WHERE section_tag = $1 OR section_tag LIKE $2
           ORDER BY updated_at DESC, created_at DESC`,
          [sectionFilter, `${sectionFilter}/%`]
        )
      : await query(
          `SELECT id, url, filename, section_tag, alt_text, is_protected, sha256, asset_key, mime_type, byte_size, updated_at
           FROM media_assets
           ORDER BY updated_at DESC, created_at DESC`
        );

    for (const row of dbRows.rows) {
      byUrl.set(row.url, {
        id: row.id,
        name: row.filename,
        url: row.url,
        size: Number(row.byte_size || 0) || undefined,
        type: VIDEO_EXT_REGEX.test(row.filename) ? "video" : MODEL_EXT_REGEX.test(row.filename) ? "model" : "image",
        source: "uploaded",
        sectionTag: row.section_tag,
        assetKey: row.asset_key,
        sha256: row.sha256,
        altText: row.alt_text,
        isProtected: Boolean(row.is_protected),
        updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
      });
    }
  } catch {
    // Fallback if schema isn't migrated yet
  }

  if (isSupabaseStorageConfigured()) {
    const { url, serviceKey, bucket } = getSupabaseConfig();
    try {
      const res = await fetch(`${url}/storage/v1/object/list/${bucket}`, {
        method: "POST",
        headers: supabaseHeaders(serviceKey, { "Content-Type": "application/json" }),
        body: JSON.stringify({
          prefix: "",
          limit: 500,
          offset: 0,
          sortBy: { column: "updated_at", order: "desc" },
        }),
      });
      if (res.ok) {
        const objects = (await res.json()) as Array<{
          name?: string;
          updated_at?: string;
          metadata?: { size?: number };
        }>;
        for (const obj of objects) {
          if (!obj.name || !MEDIA_EXT_REGEX.test(obj.name)) continue;
          const itemUrl = `${getPublicBaseUrl()}/${encodeURIComponent(obj.name)}`;
          if (byUrl.has(itemUrl)) continue;
          byUrl.set(itemUrl, {
            name: obj.name,
            url: itemUrl,
            size: obj.metadata?.size,
            type: VIDEO_EXT_REGEX.test(obj.name) ? "video" : "image",
            source: "uploaded",
            updatedAt: obj.updated_at,
          });
        }
      }
    } catch (err) {
      console.warn("Supabase Storage list failed, falling back to local dir:", err);
    }
  }

  const uploadsDir = getLocalUploadsDir();
  const walkLocal = (dir: string, relPrefix: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (sectionFilter && !rel.startsWith(sectionFilter) && rel !== sectionFilter) {
          // still walk in case nested
        }
        walkLocal(full, rel);
      } else if (MEDIA_EXT_REGEX.test(entry.name)) {
        const itemUrl = `/uploads/${rel.replace(/\\/g, "/")}`;
        if (byUrl.has(itemUrl)) continue;
        if (sectionFilter && !rel.startsWith(sectionFilter)) continue;
        const stat = fs.statSync(full);
        byUrl.set(itemUrl, {
          name: entry.name,
          url: itemUrl,
          size: stat.size,
          type: VIDEO_EXT_REGEX.test(entry.name) ? "video" : "image",
          source: "uploaded",
          sectionTag: rel.includes("/") ? rel.split("/").slice(0, -1).join("/") : "general",
          updatedAt: stat.mtime.toISOString(),
        });
      }
    }
  };
  walkLocal(uploadsDir, "");

  return Array.from(byUrl.values());
}

export function isDeletableUploadUrl(rawUrl: string): boolean {
  if (rawUrl.startsWith("/uploads/")) return true;
  if (isSupabaseStorageConfigured() && rawUrl.startsWith(`${getPublicBaseUrl()}/`)) {
    return true;
  }
  return false;
}

export interface MediaUsageReference {
  location: string;
  label: string;
}

/**
 * Checks where a media URL is referenced across CMS sections, Cafe catalog/gallery, and revisions.
 */
export async function findMediaUsage(rawUrl: string): Promise<MediaUsageReference[]> {
  const refs: MediaUsageReference[] = [];
  const cleanUrl = rawUrl.split("?")[0];
  if (!cleanUrl) return refs;

  const cmsRes = await query<{ page_key: string; section_key: string }>(
    `SELECT page_key, section_key FROM cms_sections WHERE content_json::text LIKE $1`,
    [`%${cleanUrl}%`]
  ).catch(() => ({ rows: [] }));

  for (const r of cmsRes.rows) {
    refs.push({ location: `cms:${r.page_key}.${r.section_key}`, label: `CMS (${r.page_key} · ${r.section_key})` });
  }

  const [cats, items, favs, gallery] = await Promise.all([
    query<{ scope: string; name_en: string }>(
      `SELECT scope, name_en FROM cafe_categories WHERE cover_image_url = $1 OR decor_image_url = $1`,
      [cleanUrl]
    ).catch(() => ({ rows: [] })),
    query<{ scope: string; title_en: string }>(
      `SELECT scope, title_en FROM cafe_items WHERE image_url = $1`,
      [cleanUrl]
    ).catch(() => ({ rows: [] })),
    query<{ scope: string; title_en: string }>(
      `SELECT scope, title_en FROM cafe_favourites WHERE image_url = $1`,
      [cleanUrl]
    ).catch(() => ({ rows: [] })),
    query<{ scope: string; caption_en: string }>(
      `SELECT scope, caption_en FROM cafe_gallery_items WHERE image_url = $1`,
      [cleanUrl]
    ).catch(() => ({ rows: [] })),
  ]);

  for (const c of cats.rows) refs.push({ location: `cafe_categories:${c.scope}`, label: `Cafe Category (${c.scope}): ${c.name_en}` });
  for (const it of items.rows) refs.push({ location: `cafe_items:${it.scope}`, label: `Cafe Item (${it.scope}): ${it.title_en}` });
  for (const fv of favs.rows) refs.push({ location: `cafe_favourites:${fv.scope}`, label: `Cafe Favourite (${fv.scope}): ${fv.title_en}` });
  for (const g of gallery.rows) refs.push({ location: `cafe_gallery:${g.scope}`, label: `Cafe Gallery (${g.scope}): ${g.caption_en || "Photo"}` });

  return refs;
}

/**
 * Deletes an uploaded media object from Supabase Storage, local disk, and media_assets.
 */
export async function deleteUploadedMedia(rawUrl: string): Promise<void> {
  const cleanUrl = rawUrl.split("?")[0];
  if (!cleanUrl) return;

  if (isSupabaseStorageConfigured() && cleanUrl.startsWith(`${getPublicBaseUrl()}/`)) {
    const { url, serviceKey, bucket } = getSupabaseConfig();
    const prefix = `${getPublicBaseUrl()}/`;
    const objectKey = cleanUrl.slice(prefix.length);
    const res = await fetch(`${url}/storage/v1/object/${bucket}/${objectKey}`, {
      method: "DELETE",
      headers: supabaseHeaders(serviceKey),
    });
    if (!res.ok && res.status !== 404) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Supabase Storage delete failed: ${res.status} ${errText}`);
    }
  }

  if (cleanUrl.startsWith("/uploads/")) {
    const rel = decodeURIComponent(cleanUrl.slice("/uploads/".length)).replace(/\.\./g, "");
    const localPath = path.join(getLocalUploadsDir(), rel);
    if (fs.existsSync(localPath)) {
      fs.unlinkSync(localPath);
    }
  }

  await query(`DELETE FROM media_assets WHERE url = $1`, [cleanUrl]).catch(() => {});
}
