import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import dotenv from "dotenv";

const envFile = process.env.APP_ENV === "test" ? ".env.test" : ".env";
dotenv.config({ path: path.resolve(process.cwd(), envFile) });

import { pool, query } from "../src/db";
import { runPendingMigrations } from "../src/db/migrate";
import { uploadMediaFile } from "../src/services/storage";

interface AssetSpec {
  assetKey: string;
  relSourcePath: string;
  prefix: string;
  sectionTag: string;
  altText: string;
  targetType:
    | "hero.desktop"
    | "hero.mobile"
    | "hero.latte"
    | "hero.bean"
    | "hero.steam"
    | "menu.table"
    | "menu.cover"
    | "menu.openBook"
    | "menu.page"
    | "menu.item"
    | "gallery.item"
    | "favourite.item"
    | "visit.printer"
    | "visit.paper";
  targetSlug?: string;
}

const DEFAULT_SOURCE_DIR = "C:/Users/Selva/Downloads/Cafe Page/Website Assets";

const ASSET_MANIFEST: AssetSpec[] = [
  // 01 - Hero
  {
    assetKey: "cafe-hero-desktop",
    relSourcePath: "01 - Hero/desktop-hero.png",
    prefix: "cafe/hero",
    sectionTag: "cafe/hero",
    altText: "Sunlit interior of Porunai Café with fluted walnut counter and green banquette seating",
    targetType: "hero.desktop",
  },
  {
    assetKey: "cafe-hero-mobile",
    relSourcePath: "01 - Hero/mobile-hero.png",
    prefix: "cafe/hero",
    sectionTag: "cafe/hero",
    altText: "Porunai Café espresso counter and deep green wall",
    targetType: "hero.mobile",
  },
  {
    assetKey: "cafe-hero-latte",
    relSourcePath: "01 - Hero/3d-latte.png",
    prefix: "cafe/hero",
    sectionTag: "cafe/hero",
    altText: "Speckled ceramic cup of latte with rosetta foam",
    targetType: "hero.latte",
  },
  {
    assetKey: "cafe-hero-bean",
    relSourcePath: "01 - Hero/bean.png",
    prefix: "cafe/hero",
    sectionTag: "cafe/hero",
    altText: "Roasted specialty coffee bean",
    targetType: "hero.bean",
  },
  {
    assetKey: "cafe-hero-steam",
    relSourcePath: "01 - Hero/steam.svg",
    prefix: "cafe/hero",
    sectionTag: "cafe/hero",
    altText: "Warm rising coffee steam",
    targetType: "hero.steam",
  },

  // 02 - Interactive Menu Book
  {
    assetKey: "cafe-menu-table",
    relSourcePath: "02 - Interactive Menu Book/table.png",
    prefix: "cafe/menu",
    sectionTag: "cafe/menu",
    altText: "Warm walnut wooden café tabletop",
    targetType: "menu.table",
  },
  {
    assetKey: "cafe-menu-cover",
    relSourcePath: "02 - Interactive Menu Book/cover.png",
    prefix: "cafe/menu",
    sectionTag: "cafe/menu",
    altText: "Forest green textured menu cover with gold border",
    targetType: "menu.cover",
  },
  {
    assetKey: "cafe-menu-open-book",
    relSourcePath: "02 - Interactive Menu Book/open-book.png",
    prefix: "cafe/menu",
    sectionTag: "cafe/menu",
    altText: "Open leather-bound café menu spread",
    targetType: "menu.openBook",
  },
  {
    assetKey: "cafe-menu-page",
    relSourcePath: "02 - Interactive Menu Book/page.png",
    prefix: "cafe/menu",
    sectionTag: "cafe/menu",
    altText: "Cream parchment menu page texture",
    targetType: "menu.page",
  },
  {
    assetKey: "cafe-menu-espresso",
    relSourcePath: "02 - Interactive Menu Book/3d-espresso.png",
    prefix: "cafe/menu",
    sectionTag: "cafe/menu",
    altText: "Espresso shot in dark green cup",
    targetType: "menu.item",
    targetSlug: "espresso",
  },
  {
    assetKey: "cafe-menu-cappuccino",
    relSourcePath: "02 - Interactive Menu Book/3d-cappuccino.png",
    prefix: "cafe/menu",
    sectionTag: "cafe/menu",
    altText: "Cappuccino with cocoa-dusted foam",
    targetType: "menu.item",
    targetSlug: "cappuccino",
  },
  {
    assetKey: "cafe-menu-latte",
    relSourcePath: "02 - Interactive Menu Book/3d-latte.png",
    prefix: "cafe/menu",
    sectionTag: "cafe/menu",
    altText: "Caffè Latte with rosetta pour",
    targetType: "menu.item",
    targetSlug: "caffe-latte",
  },
  {
    assetKey: "cafe-menu-iced-coffee",
    relSourcePath: "02 - Interactive Menu Book/3d-iced-coffee.png",
    prefix: "cafe/menu",
    sectionTag: "cafe/menu",
    altText: "Chilled iced coffee in tall glass",
    targetType: "menu.item",
    targetSlug: "iced-coffee",
  },
  {
    assetKey: "cafe-menu-croissant",
    relSourcePath: "02 - Interactive Menu Book/snack-croissant.png",
    prefix: "cafe/menu",
    sectionTag: "cafe/menu",
    altText: "Flaky golden butter croissant",
    targetType: "menu.item",
    targetSlug: "butter-croissant",
  },
  {
    assetKey: "cafe-menu-brownie",
    relSourcePath: "02 - Interactive Menu Book/snack-brownie.png",
    prefix: "cafe/menu",
    sectionTag: "cafe/menu",
    altText: "Rich chocolate brownie square",
    targetType: "menu.item",
    targetSlug: "brownie",
  },
  {
    assetKey: "cafe-menu-cookie",
    relSourcePath: "02 - Interactive Menu Book/snack-chocolate-chip-cookie.png",
    prefix: "cafe/menu",
    sectionTag: "cafe/menu",
    altText: "Warm chocolate chip cookie",
    targetType: "menu.item",
    targetSlug: "choc-chip-cookie",
  },
  {
    assetKey: "cafe-menu-sandwich",
    relSourcePath: "02 - Interactive Menu Book/snack-grilled-sandwich.png",
    prefix: "cafe/menu",
    sectionTag: "cafe/menu",
    altText: "Toasted grilled club sandwich",
    targetType: "menu.item",
    targetSlug: "grilled-sandwich",
  },
  {
    assetKey: "cafe-menu-pairing-combo",
    relSourcePath: "02 - Interactive Menu Book/latte-croissant-pairing.png",
    prefix: "cafe/menu",
    sectionTag: "cafe/menu",
    altText: "Latte and butter croissant pairing",
    targetType: "menu.item",
    targetSlug: "latte-croissant-pairing",
  },

  // 03 - Inside Porunai Cafe
  {
    assetKey: "cafe-gallery-counter",
    relSourcePath: "03 - Inside Porunai Cafe/counter.png",
    prefix: "cafe/gallery",
    sectionTag: "cafe/gallery",
    altText: "Fluted walnut espresso counter and brass pendant lights inside Porunai Café",
    targetType: "gallery.item",
    targetSlug: "The Espresso Counter",
  },
  {
    assetKey: "cafe-gallery-seating",
    relSourcePath: "03 - Inside Porunai Cafe/seating.png",
    prefix: "cafe/gallery",
    sectionTag: "cafe/gallery",
    altText: "Deep-green banquette seating along sunlit garden windows",
    targetType: "gallery.item",
    targetSlug: "Banquette & Window Seating",
  },
  {
    assetKey: "cafe-gallery-table",
    relSourcePath: "03 - Inside Porunai Cafe/table.png",
    prefix: "cafe/gallery",
    sectionTag: "cafe/gallery",
    altText: "Marble café table with brass base and fresh blooms",
    targetType: "gallery.item",
    targetSlug: "Marble & Brass Tables",
  },

  // 04 - Customer Favourites
  {
    assetKey: "cafe-fav-cappuccino-croissant",
    relSourcePath: "04 - Customer Favourites/01-cappuccino-croissant.png",
    prefix: "cafe/favourites",
    sectionTag: "cafe/favourites",
    altText: "Cappuccino in green ceramic cup paired with a flaky butter croissant",
    targetType: "favourite.item",
    targetSlug: "Cappuccino & Croissant",
  },
  {
    assetKey: "cafe-fav-iced-sandwich",
    relSourcePath: "04 - Customer Favourites/02-iced-coffee-sandwich.png",
    prefix: "cafe/favourites",
    sectionTag: "cafe/favourites",
    altText: "Iced coffee in tall glass beside a grilled club sandwich",
    targetType: "favourite.item",
    targetSlug: "Iced Coffee & Grilled Sandwich",
  },
  {
    assetKey: "cafe-fav-espresso-brownie",
    relSourcePath: "04 - Customer Favourites/03-espresso-brownie.png",
    prefix: "cafe/favourites",
    sectionTag: "cafe/favourites",
    altText: "Double espresso beside a dark chocolate brownie",
    targetType: "favourite.item",
    targetSlug: "Espresso & Brownie",
  },
  {
    assetKey: "cafe-fav-latte-cookie",
    relSourcePath: "04 - Customer Favourites/04-latte-cookie.png",
    prefix: "cafe/favourites",
    sectionTag: "cafe/favourites",
    altText: "Latte art cup paired with a warm chocolate chip cookie",
    targetType: "favourite.item",
    targetSlug: "Latte & Chocolate Chip Cookie",
  },

  // 05 - Visit Us
  {
    assetKey: "cafe-visit-printer",
    relSourcePath: "05 - Visit Us/printer.png",
    prefix: "cafe/visit",
    sectionTag: "cafe/visit",
    altText: "Forest green and brass café receipt printer",
    targetType: "visit.printer",
  },
  {
    assetKey: "cafe-visit-paper",
    relSourcePath: "05 - Visit Us/paper.png",
    prefix: "cafe/visit",
    sectionTag: "cafe/visit",
    altText: "Cream thermal receipt paper with serrated edge",
    targetType: "visit.paper",
  },
];

function parseArgs(argv: string[]) {
  const dryRun = argv.includes("--dry-run");
  const forceCms = argv.includes("--force-cms");
  const sourceIdx = argv.indexOf("--source");
  const sourceDir = sourceIdx !== -1 && argv[sourceIdx + 1] ? argv[sourceIdx + 1] : DEFAULT_SOURCE_DIR;
  return { dryRun, forceCms, sourceDir };
}

async function main() {
  const { dryRun, forceCms, sourceDir } = parseArgs(process.argv.slice(2));
  console.log(`[import-cafe-assets] Source: ${sourceDir}`);
  console.log(`[import-cafe-assets] Mode: ${dryRun ? "DRY RUN" : "LIVE IMPORT"} (env=${envFile})`);

  if (!dryRun) {
    await runPendingMigrations();
  }

  const missing: string[] = [];
  const uploaded: Array<{ assetKey: string; url: string; sha256: string; deduplicated: boolean }> = [];
  const seenHashesInRun = new Map<string, string>();

  const urlByTarget = new Map<string, string>();

  for (const spec of ASSET_MANIFEST) {
    const absPath = path.join(sourceDir, spec.relSourcePath);
    if (!fs.existsSync(absPath)) {
      missing.push(spec.relSourcePath);
      continue;
    }

    const buf = fs.readFileSync(absPath);
    const sha256 = crypto.createHash("sha256").update(buf).digest("hex");

    if (dryRun) {
      const deduped = seenHashesInRun.has(sha256);
      const previewUrl = seenHashesInRun.get(sha256) || `/uploads/${spec.prefix}/${path.basename(spec.relSourcePath)}`;
      if (!deduped) seenHashesInRun.set(sha256, previewUrl);
      uploaded.push({ assetKey: spec.assetKey, url: previewUrl, sha256, deduplicated: deduped });
      continue;
    }

    const res = await uploadMediaFile(path.basename(spec.relSourcePath), buf, {
      prefix: spec.prefix,
      sectionTag: spec.sectionTag,
      assetKey: spec.assetKey,
      altText: spec.altText,
      dedupeByHash: true,
      allowVideo: false,
      isProtected: true,
    });

    uploaded.push({
      assetKey: spec.assetKey,
      url: res.url,
      sha256: res.sha256,
      deduplicated: res.deduplicated,
    });

    urlByTarget.set(
      spec.targetSlug ? `${spec.targetType}:${spec.targetSlug}` : spec.targetType,
      res.url
    );
  }

  if (!dryRun) {
    // Wire imported URLs into cms_sections ('cafe') without overwriting custom admin uploads unless --force-cms
    const updateSectionMedia = async (sectionKey: string, patch: Record<string, string>) => {
      const { rows } = await query<{ content_json: Record<string, unknown> }>(
        `SELECT content_json FROM cms_sections WHERE page_key = 'cafe' AND section_key = $1 LIMIT 1`,
        [sectionKey]
      );
      if (!rows[0]) return;
      const next = { ...(rows[0].content_json || {}) };
      let changed = false;
      for (const [k, v] of Object.entries(patch)) {
        if (v && (forceCms || !next[k])) {
          next[k] = v;
          changed = true;
        }
      }
      if (changed) {
        await query(
          `UPDATE cms_sections SET content_json = $1::jsonb, updated_at = NOW() WHERE page_key = 'cafe' AND section_key = $2`,
          [JSON.stringify(next), sectionKey]
        );
      }
    };

    await updateSectionMedia("hero", {
      desktopImageUrl: urlByTarget.get("hero.desktop") || "",
      mobileImageUrl: urlByTarget.get("hero.mobile") || "",
      latteImageUrl: urlByTarget.get("hero.latte") || "",
      beanImageUrl: urlByTarget.get("hero.bean") || "",
      steamSvgUrl: urlByTarget.get("hero.steam") || "",
    });

    await updateSectionMedia("menu_book", {
      woodTableImageUrl: urlByTarget.get("menu.table") || "",
      coverImageUrl: urlByTarget.get("menu.cover") || "",
      openBookImageUrl: urlByTarget.get("menu.openBook") || "",
      pageTextureUrl: urlByTarget.get("menu.page") || "",
    });

    await updateSectionMedia("visit_us", {
      printerImageUrl: urlByTarget.get("visit.printer") || "",
      paperImageUrl: urlByTarget.get("visit.paper") || "",
    });

    // Wire menu item cutouts
    for (const spec of ASSET_MANIFEST.filter((s) => s.targetType === "menu.item" && s.targetSlug)) {
      const url = urlByTarget.get(`menu.item:${spec.targetSlug}`);
      if (!url) continue;
      await query(
        `UPDATE cafe_items
         SET image_url = CASE WHEN $1 OR image_url = '' THEN $2 ELSE image_url END,
             alt_text_en = CASE WHEN alt_text_en = '' THEN $3 ELSE alt_text_en END,
             updated_at = NOW()
         WHERE slug = $4`,
        [forceCms, url, spec.altText, spec.targetSlug]
      );
    }

    // Wire gallery photos
    for (const spec of ASSET_MANIFEST.filter((s) => s.targetType === "gallery.item" && s.targetSlug)) {
      const url = urlByTarget.get(`gallery.item:${spec.targetSlug}`);
      if (!url) continue;
      await query(
        `UPDATE cafe_gallery_items
         SET image_url = CASE WHEN $1 OR image_url = '' THEN $2 ELSE image_url END,
             alt_text_en = CASE WHEN alt_text_en = '' THEN $3 ELSE alt_text_en END,
             updated_at = NOW()
         WHERE title_en = $4`,
        [forceCms, url, spec.altText, spec.targetSlug]
      );
    }

    // Wire customer favourites
    for (const spec of ASSET_MANIFEST.filter((s) => s.targetType === "favourite.item" && s.targetSlug)) {
      const url = urlByTarget.get(`favourite.item:${spec.targetSlug}`);
      if (!url) continue;
      await query(
        `UPDATE cafe_favourites
         SET image_url = CASE WHEN $1 OR image_url = '' THEN $2 ELSE image_url END,
             alt_text_en = CASE WHEN alt_text_en = '' THEN $3 ELSE alt_text_en END,
             updated_at = NOW()
         WHERE title_en = $4`,
        [forceCms, url, spec.altText, spec.targetSlug]
      );
    }
  }

  const dedupedCount = uploaded.filter((u) => u.deduplicated).length;
  console.log("\n=== Cafe Asset Import Report ===");
  console.log(`Processed: ${uploaded.length} / ${ASSET_MANIFEST.length}`);
  console.log(`Deduplicated by SHA-256: ${dedupedCount}`);
  console.log(`Missing files: ${missing.length}`);
  if (missing.length > 0) {
    console.log("Missing list:", missing);
  }
  for (const item of uploaded) {
    console.log(`  - ${item.assetKey}: ${item.url}${item.deduplicated ? " (deduplicated)" : ""}`);
  }
}

main()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("[import-cafe-assets] Error:", err);
    await pool.end().catch(() => {});
    process.exit(1);
  });
