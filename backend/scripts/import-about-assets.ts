import fs from "node:fs";
import path from "node:path";
import { pool, query } from "../src/db";
import { ensureDbReady } from "../src/db/init";
import { uploadMediaFile } from "../src/services/storage";

interface AssetManifestEntry {
  relPath: string;
  assetKey: string;
  sectionTag: string;
  altText: string;
  target:
    | { kind: "section"; sectionKey: string; field: string }
    | { kind: "story"; slug: string }
    | { kind: "benefit"; slug: string }
    | { kind: "leader"; slug: string; field: "portrait_url" | "backdrop_url" }
    | { kind: "gallery"; slug: string };
}

const MANIFEST: AssetManifestEntry[] = [
  // 01-Hero
  {
    relPath: "01-Hero/01-club-panorama.png",
    assetKey: "about/hero/desktop-panorama",
    sectionTag: "about/hero",
    altText: "Porunai Sports and Recreation Club panorama at twilight in Tirunelveli",
    target: { kind: "section", sectionKey: "hero", field: "desktopImageUrl" },
  },
  {
    relPath: "01-Hero/02-mobile-entrance.png",
    assetKey: "about/hero/mobile-entrance",
    sectionTag: "about/hero",
    altText: "Porunai Club entrance framed in warm evening light",
    target: { kind: "section", sectionKey: "hero", field: "mobileImageUrl" },
  },
  // 02-Our-Story
  {
    relPath: "02-Our-Story/01-inspiration.png",
    assetKey: "about/story/the-inspiration",
    sectionTag: "about/story",
    altText: "Morning light and architectural inspiration rooted in Tirunelveli",
    target: { kind: "story", slug: "the-inspiration" },
  },
  {
    relPath: "02-Our-Story/02-vision.png",
    assetKey: "about/story/the-vision",
    sectionTag: "about/story",
    altText: "Concept view of shared sporting and community spaces",
    target: { kind: "story", slug: "the-vision" },
  },
  {
    relPath: "02-Our-Story/03-transformation.png",
    assetKey: "about/story/the-transformation",
    sectionTag: "about/story",
    altText: "Craftsmanship and architectural transformation of the Porunai grounds",
    target: { kind: "story", slug: "the-transformation" },
  },
  {
    relPath: "02-Our-Story/04-today.png",
    assetKey: "about/story/porunai-today",
    sectionTag: "about/story",
    altText: "Visitors enjoying Porunai Sports and Recreation Club today",
    target: { kind: "story", slug: "porunai-today" },
  },
  // 03-Why-Porunai
  {
    relPath: "03-Why-Porunai/porunai-gold.glb",
    assetKey: "about/why/emblem-3d-glb",
    sectionTag: "about/why",
    altText: "Porunai golden goat 3D emblem",
    target: { kind: "section", sectionKey: "why_porunai", field: "modelUrl" },
  },
  {
    relPath: "03-Why-Porunai/emblem.svg",
    assetKey: "about/why/emblem-svg",
    sectionTag: "about/why",
    altText: "Porunai golden goat vector emblem",
    target: { kind: "section", sectionKey: "why_porunai", field: "emblemSvgUrl" },
  },
  {
    relPath: "03-Why-Porunai/original-goat.png",
    assetKey: "about/why/emblem-png-fallback",
    sectionTag: "about/why",
    altText: "Porunai golden goat emblem",
    target: { kind: "section", sectionKey: "why_porunai", field: "fallbackImageUrl" },
  },
  {
    relPath: "03-Why-Porunai/01-one-destination.png",
    assetKey: "about/why/benefit-one-destination",
    sectionTag: "about/why",
    altText: "Overview of Porunai Club's integrated sporting and social campus",
    target: { kind: "benefit", slug: "one-destination" },
  },
  {
    relPath: "03-Why-Porunai/02-thoughtful-design.png",
    assetKey: "about/why/benefit-thoughtful-design",
    sectionTag: "about/why",
    altText: "Clean architectural lines and sunlit lounges at Porunai",
    target: { kind: "benefit", slug: "thoughtful-design" },
  },
  {
    relPath: "03-Why-Porunai/03-community.png",
    assetKey: "about/why/benefit-community-first",
    sectionTag: "about/why",
    altText: "Members connecting after a session at Porunai Club",
    target: { kind: "benefit", slug: "community-first" },
  },
  {
    relPath: "03-Why-Porunai/04-quality-care.png",
    assetKey: "about/why/benefit-quality-and-care",
    sectionTag: "about/why",
    altText: "Well-maintained surfaces, pool deck and hospitality details",
    target: { kind: "benefit", slug: "quality-and-care" },
  },
  {
    relPath: "03-Why-Porunai/05-flexible-access.png",
    assetKey: "about/why/benefit-flexible-access",
    sectionTag: "about/why",
    altText: "Flexible day passes, turf slots and co-working sessions",
    target: { kind: "benefit", slug: "flexible-access" },
  },
  {
    relPath: "03-Why-Porunai/06-nellai.png",
    assetKey: "about/why/benefit-proudly-nellai",
    sectionTag: "about/why",
    altText: "Porunai Club grounded in Tirunelveli's landscape and spirit",
    target: { kind: "benefit", slug: "proudly-nellai" },
  },
  // 04-Vision-Mission
  {
    relPath: "04-Vision-Mission/01-vision.png",
    assetKey: "about/vision-mission/vision",
    sectionTag: "about/vision-mission",
    altText: "Sunrise across the Porunai Sports and Recreation Club grounds",
    target: { kind: "section", sectionKey: "vision_mission", field: "visionImageUrl" },
  },
  {
    relPath: "04-Vision-Mission/02-mission.png",
    assetKey: "about/vision-mission/mission",
    sectionTag: "about/vision-mission",
    altText: "Athletes, members and families gathering at Porunai Club",
    target: { kind: "section", sectionKey: "vision_mission", field: "missionImageUrl" },
  },
  // 05-Leadership
  {
    relPath: "05-Leadership/founder-original.png",
    assetKey: "about/leadership/founder-original",
    sectionTag: "about/leadership",
    altText: "Founder portrait",
    target: { kind: "leader", slug: "founder-primary", field: "portrait_url" },
  },
  {
    relPath: "05-Leadership/portrait-backdrop.png",
    assetKey: "about/leadership/portrait-backdrop",
    sectionTag: "about/leadership",
    altText: "Forest green architectural texture behind leadership portrait",
    target: { kind: "section", sectionKey: "leadership", field: "backdropUrl" },
  },
  // 06-Life-at-Porunai
  {
    relPath: "06-Life-at-Porunai/01-turf.png",
    assetKey: "about/life/sports-turf",
    sectionTag: "about/life",
    altText: "Floodlit FIFA eco turf at Porunai Club",
    target: { kind: "gallery", slug: "sports-turf" },
  },
  {
    relPath: "06-Life-at-Porunai/02-swimming.png",
    assetKey: "about/life/swimming-pool",
    sectionTag: "about/life",
    altText: "25m saltwater swimming pool at Porunai Club",
    target: { kind: "gallery", slug: "swimming-pool" },
  },
  {
    relPath: "06-Life-at-Porunai/03-cowork.png",
    assetKey: "about/life/coworking",
    sectionTag: "about/life",
    altText: "Co-working lounge and focus pods at Porunai Club",
    target: { kind: "gallery", slug: "coworking" },
  },
  {
    relPath: "06-Life-at-Porunai/04-banquet.png",
    assetKey: "about/life/banquet-hall",
    sectionTag: "about/life",
    altText: "Banquet hall prepared for a community celebration",
    target: { kind: "gallery", slug: "banquet-hall" },
  },
  {
    relPath: "06-Life-at-Porunai/05-cafe.png",
    assetKey: "about/life/cafe",
    sectionTag: "about/life",
    altText: "Porunai Café counter and sunlit seating",
    target: { kind: "gallery", slug: "cafe" },
  },
  {
    relPath: "06-Life-at-Porunai/06-community-events.png",
    assetKey: "about/life/community-events",
    sectionTag: "about/life",
    altText: "Community gathering and tournament atmosphere at Porunai",
    target: { kind: "gallery", slug: "community-events" },
  },
];

async function setSectionFieldIfEmpty(
  pageKey: "about_draft" | "about",
  sectionKey: string,
  field: string,
  url: string,
  forceOverwrite: boolean
) {
  const res = await query<{ content_json: Record<string, unknown> }>(
    `SELECT content_json FROM cms_sections WHERE page_key = $1 AND section_key = $2 LIMIT 1`,
    [pageKey, sectionKey]
  );
  if (!res.rows[0]) return false;
  const content = { ...(res.rows[0].content_json || {}) };
  const current = typeof content[field] === "string" ? (content[field] as string).trim() : "";
  if (current && !forceOverwrite) return false;
  content[field] = url;
  await query(
    `UPDATE cms_sections SET content_json = $1::jsonb, updated_at = NOW() WHERE page_key = $2 AND section_key = $3`,
    [JSON.stringify(content), pageKey, sectionKey]
  );
  return true;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const forceOverwrite = args.includes("--force");
  const sourceArg = args.find((a) => a.startsWith("--source-dir="));
  const sourceRoot = sourceArg
    ? path.resolve(sourceArg.split("=").slice(1).join("="))
    : path.resolve("C:/Users/Selva/Downloads/Porunai About Us");

  console.log(`[import-about-assets] Source root: ${sourceRoot}`);
  console.log(`[import-about-assets] Mode: ${dryRun ? "DRY RUN" : "LIVE IMPORT"}`);

  const missing: string[] = [];
  const resolved: Array<{ entry: AssetManifestEntry; fullPath: string; size: number }> = [];

  for (const entry of MANIFEST) {
    const fullPath = path.join(sourceRoot, entry.relPath);
    if (!fs.existsSync(fullPath)) {
      missing.push(entry.relPath);
    } else {
      const stat = fs.statSync(fullPath);
      resolved.push({ entry, fullPath, size: stat.size });
    }
  }

  console.log(`[import-about-assets] Found ${resolved.length}/${MANIFEST.length} manifest assets.`);
  if (missing.length > 0) {
    console.warn(`[import-about-assets] Missing files (${missing.length}):`);
    for (const m of missing) console.warn(`  - ${m}`);
  }

  if (dryRun) {
    for (const item of resolved) {
      console.log(`  [dry-run] ${item.entry.relPath} (${item.size} bytes) -> ${item.entry.assetKey}`);
    }
    return;
  }

  await ensureDbReady();

  let uploadedCount = 0;
  let dedupedCount = 0;
  let wiredCount = 0;

  for (const item of resolved) {
    const buffer = fs.readFileSync(item.fullPath);
    const filename = path.basename(item.fullPath);
    const result = await uploadMediaFile(filename, buffer, {
      prefix: "about",
      sectionTag: item.entry.sectionTag,
      assetKey: item.entry.assetKey,
      altText: item.entry.altText,
      dedupeByHash: true,
      isProtected: true,
    });

    if (result.deduplicated) dedupedCount += 1;
    else uploadedCount += 1;

    const { target } = item.entry;
    if (target.kind === "section") {
      const d = await setSectionFieldIfEmpty("about_draft", target.sectionKey, target.field, result.url, forceOverwrite);
      const p = await setSectionFieldIfEmpty("about", target.sectionKey, target.field, result.url, forceOverwrite);
      if (d || p) wiredCount += 1;
    } else if (target.kind === "story") {
      const r = await query(
        `UPDATE about_stories
         SET image_url = CASE WHEN $1 OR COALESCE(TRIM(image_url), '') = '' THEN $2 ELSE image_url END,
             updated_at = NOW()
         WHERE slug = $3`,
        [forceOverwrite, result.url, target.slug]
      );
      if ((r.rowCount || 0) > 0) wiredCount += 1;
    } else if (target.kind === "benefit") {
      const r = await query(
        `UPDATE about_benefits
         SET reveal_image_url = CASE WHEN $1 OR COALESCE(TRIM(reveal_image_url), '') = '' THEN $2 ELSE reveal_image_url END,
             updated_at = NOW()
         WHERE slug = $3`,
        [forceOverwrite, result.url, target.slug]
      );
      if ((r.rowCount || 0) > 0) wiredCount += 1;
    } else if (target.kind === "leader") {
      const col = target.field === "backdrop_url" ? "backdrop_url" : "portrait_url";
      const r = await query(
        `UPDATE about_leaders
         SET ${col} = CASE WHEN $1 OR COALESCE(TRIM(${col}), '') = '' THEN $2 ELSE ${col} END,
             updated_at = NOW()
         WHERE slug = $3`,
        [forceOverwrite, result.url, target.slug]
      );
      if ((r.rowCount || 0) > 0) wiredCount += 1;
    } else if (target.kind === "gallery") {
      const r = await query(
        `UPDATE about_gallery_items
         SET image_url = CASE WHEN $1 OR COALESCE(TRIM(image_url), '') = '' THEN $2 ELSE image_url END,
             updated_at = NOW()
         WHERE slug = $3`,
        [forceOverwrite, result.url, target.slug]
      );
      if ((r.rowCount || 0) > 0) wiredCount += 1;
    }

    console.log(`  [ok] ${item.entry.relPath} -> ${result.url}${result.deduplicated ? " (deduped)" : ""}`);
  }

  console.log(
    `[import-about-assets] Complete. Uploaded: ${uploadedCount}, Deduped: ${dedupedCount}, Targets updated: ${wiredCount}`
  );
}

main()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("[import-about-assets] Failed:", err);
    await pool.end().catch(() => {});
    process.exit(1);
  });
