import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const envFile = process.env.APP_ENV === "test" ? ".env.test" : ".env";
dotenv.config({ path: path.resolve(process.cwd(), envFile) });

import { pool, query } from "../src/db";
import { runPendingMigrations } from "../src/db/migrate";
import { uploadMediaFile } from "../src/services/storage";

const DEFAULT_SOURCE_DIR = "C:/Users/Selva/Downloads/Book Now";

interface BookNowAssetSpec {
  assetKey: string;
  relPath: string;
  prefix: string;
  sectionTag: string;
  altText: string;
}

const ASSET_MANIFEST: BookNowAssetSpec[] = [
  {
    assetKey: "booknow-hero-club-day",
    relPath: "01-Hero/club-day.png",
    prefix: "book-now/hero",
    sectionTag: "book-now/hero",
    altText: "Sunrise view across Porunai Sports and Recreation Club arenas",
  },
  {
    assetKey: "booknow-service-turf",
    relPath: "02-Services/turf.png",
    prefix: "book-now/services",
    sectionTag: "book-now/services",
    altText: "Floodlit FIFA-grade turf arena at Porunai Club",
  },
  {
    assetKey: "booknow-service-pool",
    relPath: "02-Services/pool.png",
    prefix: "book-now/services",
    sectionTag: "book-now/services",
    altText: "25-metre 6-lane saltwater swimming pool at Porunai Club",
  },
  {
    assetKey: "booknow-service-cowork",
    relPath: "02-Services/cowork.png",
    prefix: "book-now/services",
    sectionTag: "book-now/services",
    altText: "Porunai Tech Co-Work desks and meeting pods",
  },
  {
    assetKey: "booknow-service-banquet",
    relPath: "02-Services/banquet.png",
    prefix: "book-now/services",
    sectionTag: "book-now/services",
    altText: "50-guest Porunai multipurpose banquet hall",
  },
  {
    assetKey: "booknow-service-cafe",
    relPath: "02-Services/cafe.png",
    prefix: "book-now/services",
    sectionTag: "book-now/services",
    altText: "Porunai Café riverfront espresso bar",
  },
  {
    assetKey: "booknow-compass-svg",
    relPath: "04-Help-Me-Choose/compass.svg",
    prefix: "book-now/ui",
    sectionTag: "book-now/ui",
    altText: "Gold compass guide",
  },
  {
    assetKey: "booknow-route-svg",
    relPath: "05-Build-Your-Own/route.svg",
    prefix: "book-now/ui",
    sectionTag: "book-now/ui",
    altText: "Itinerary route indicator",
  },
  {
    assetKey: "booknow-pass-svg",
    relPath: "06-Checkout/booking-pass.svg",
    prefix: "book-now/ui",
    sectionTag: "book-now/ui",
    altText: "Booking pass header illustration",
  },
  {
    assetKey: "booknow-confirmed-svg",
    relPath: "06-Checkout/confirmed.svg",
    prefix: "book-now/ui",
    sectionTag: "book-now/ui",
    altText: "Confirmed reservation badge",
  },
];

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  if (!dryRun) {
    await runPendingMigrations();
  }

  const urlMap = new Map<string, string>();
  const missing: string[] = [];

  for (const spec of ASSET_MANIFEST) {
    const abs = path.join(DEFAULT_SOURCE_DIR, spec.relPath);
    if (!fs.existsSync(abs)) {
      missing.push(spec.relPath);
      continue;
    }
    const buf = fs.readFileSync(abs);
    if (dryRun) {
      console.log(`[dry-run] Ready: ${spec.assetKey} (${buf.length} bytes)`);
      continue;
    }
    try {
      const res = await uploadMediaFile(path.basename(spec.relPath), buf, {
        prefix: spec.prefix,
        sectionTag: spec.sectionTag,
        altText: spec.altText,
        assetKey: spec.assetKey,
        dedupeByHash: true,
      });
      urlMap.set(spec.assetKey, res.url);
      console.log(`[import] ${spec.assetKey} -> ${res.url}${res.deduplicated ? " (dedup)" : ""}`);
    } catch (e) {
      console.warn(`[import] Skipped ${spec.assetKey}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  if (!dryRun && urlMap.size > 0) {
    const { rows } = await query<{ content_json: Record<string, unknown> }>(
      `SELECT content_json FROM cms_sections WHERE page_key = 'book_now' AND section_key = 'hero' LIMIT 1`
    );
    if (rows[0]) {
      const nextHero = {
        ...rows[0].content_json,
        heroImageUrl: urlMap.get("booknow-hero-club-day") || rows[0].content_json.heroImageUrl || "",
      };
      await query(
        `UPDATE cms_sections SET content_json = $1::jsonb, updated_at = NOW() WHERE page_key = 'book_now' AND section_key = 'hero'`,
        [JSON.stringify(nextHero)]
      );
    }

    const { rows: svcRows } = await query<{ content_json: Record<string, unknown> }>(
      `SELECT content_json FROM cms_sections WHERE page_key = 'book_now' AND section_key = 'services' LIMIT 1`
    );
    if (svcRows[0]) {
      const nextServices = {
        ...svcRows[0].content_json,
        serviceImages: {
          turf: urlMap.get("booknow-service-turf") || "",
          pool: urlMap.get("booknow-service-pool") || "",
          coworking: urlMap.get("booknow-service-cowork") || "",
          banquet: urlMap.get("booknow-service-banquet") || "",
          cafe: urlMap.get("booknow-service-cafe") || "",
        },
      };
      await query(
        `UPDATE cms_sections SET content_json = $1::jsonb, updated_at = NOW() WHERE page_key = 'book_now' AND section_key = 'services'`,
        [JSON.stringify(nextServices)]
      );
    }

    const { rows: uiRows } = await query<{ content_json: Record<string, unknown> }>(
      `SELECT content_json FROM cms_sections WHERE page_key = 'book_now' AND section_key = 'ui_assets' LIMIT 1`
    );
    const uiPayload = {
      ...(uiRows[0]?.content_json || {}),
      compassSvgUrl: urlMap.get("booknow-compass-svg") || "",
      routeSvgUrl: urlMap.get("booknow-route-svg") || "",
      bookingPassSvgUrl: urlMap.get("booknow-pass-svg") || "",
      confirmedSvgUrl: urlMap.get("booknow-confirmed-svg") || "",
    };
    await query(
      `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible)
       VALUES ('book_now', 'ui_assets', $1::jsonb, TRUE)
       ON CONFLICT (page_key, section_key) DO UPDATE SET content_json = EXCLUDED.content_json, updated_at = NOW()`,
      [JSON.stringify(uiPayload)]
    );

    // Ensure draft combos use clean service cover crops (not legacy food covers)
    const comboCoverBySlug: Record<string, string> = {
      "squad-goals": urlMap.get("booknow-service-turf") || "",
      "work-unwind": urlMap.get("booknow-service-cowork") || "",
      "club-day": urlMap.get("booknow-hero-club-day") || "",
    };
    for (const [slug, url] of Object.entries(comboCoverBySlug)) {
      if (!url) continue;
      await query(
        `UPDATE combo_packages SET cover_image_url = $1 WHERE slug = $2 AND cover_image_url = ''`,
        [url, slug]
      );
    }
  }

  console.log(`Book Now asset import complete. Missing: ${missing.length}`);
}

main()
  .catch((err) => {
    console.error("Import failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
