import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pool, query } from "./index";

export interface MigrationResult {
  applied: string[];
  skipped: string[];
  backfilledCafe: boolean;
}

const DEFAULT_BOOKING_SETTINGS = {
  drawerTitleEn: "Reserve Your Café Table or Catering",
  drawerTitleTa: "பொருநை கஃபே மேசை / கேட்டரிங் முன்பதிவு",
  drawerSubtitleEn: "Book a quiet window table, team booth, or request match-day platters.",
  drawerSubtitleTa: "மேசை முன்பதிவு அல்லது அணி கேட்டரிங் கோரிக்கையைத் தேர்வு செய்யுங்கள்.",
  tableTabLabelEn: "Table / Booth Booking",
  tableTabLabelTa: "மேசை / பூத் முன்பதிவு",
  cateringTabLabelEn: "Team / Catering Enquiry",
  cateringTabLabelTa: "அணி / கேட்டரிங் விசாரணை",
  optionStepLabelEn: "Choose Seating or Platter",
  optionStepLabelTa: "இருக்கை அல்லது பிளேட்டரைத் தேர்ந்தெடுக்கவும்",
  dateStepLabelEn: "Select Date & Session",
  dateStepLabelTa: "தேதி & நேரத்தைத் தேர்ந்தெடுக்கவும்",
  guestCountLabelEn: "Tables / Booths",
  guestCountLabelTa: "மேசைகள் / பூத்கள்",
  cateringCountLabelEn: "Platter Packs",
  cateringCountLabelTa: "பிளேட்டர் தொகுப்புகள்",
  notesLabelEn: "Preferences / Allergies",
  notesLabelTa: "சிறப்பு குறிப்புகள் / ஒவ்வாமை",
  notesPlaceholderEn: "e.g. Window table, allergies, or match-day timing...",
  notesPlaceholderTa: "எ.கா. சாளர மேசை, உணவு ஒவ்வாமை அல்லது போட்டி நேரம்...",
  submitBookingLabelEn: "Confirm Table Booking",
  submitBookingLabelTa: "மேசை முன்பதிவை உறுதிசெய்",
  submitEnquiryLabelEn: "Submit Catering Enquiry",
  submitEnquiryLabelTa: "கேட்டரிங் விசாரணையைச் சமர்ப்பி",
  confirmationTextEn: "Confirmed! Your café reservation reference is ready.",
  confirmationTextTa: "உறுதி செய்யப்பட்டது! உங்கள் கஃபே முன்பதிவு எண் தயார்.",
  helpTextEn: "Zero convenience fee on direct club bookings. Menu orders are placed at the counter.",
  helpTextTa: "நேரடி முன்பதிவுக்கு கூடுதல் கட்டணம் இல்லை.",
  enableTableBooking: true,
  enableCateringEnquiry: true,
};

const DEFAULT_MOTION_SETTINGS = {
  pageMotionEnabled: true,
  heroPreset: "standard" as "off" | "subtle" | "standard",
  menuPreset: "standard" as "off" | "subtle" | "standard",
  galleryPreset: "standard" as "off" | "subtle" | "standard",
  favouritesPreset: "standard" as "off" | "subtle" | "standard",
  visitPreset: "standard" as "off" | "subtle" | "standard",
};

const DEFAULT_SECTION_ORDER = {
  order: [
    { key: "hero", label: "01 · Hero", isVisible: true },
    { key: "menu_book", label: "02 · Interactive Menu Book", isVisible: true },
    { key: "gallery", label: "03 · Inside Porunai Café", isVisible: true },
    { key: "favourites", label: "04 · Customer Favourites", isVisible: true },
    { key: "visit_us", label: "05 · Visit Us", isVisible: true },
  ],
};

const DEFAULT_SEO = {
  titleEn: "Porunai Café | Coffee, Bites & Match-Day Booths — Tirunelveli",
  titleTa: "பொருநை கஃபே | காபி & சிற்றுண்டி — திருநெல்வேலி",
  descriptionEn:
    "Take a coffee break at Porunai Café in Tirunelveli. Specialty coffee, fresh bakes, club booths and catering enquiries.",
  descriptionTa:
    "திருநெல்வேலி பொருநை கஃபேயில் காபி, சிற்றுண்டி மற்றும் குழு இருக்கை முன்பதிவு.",
};

/**
 * Runs repeatable SQL migrations under src/db/migrations and executes one-time non-destructive backfills.
 */
export async function runPendingMigrations(): Promise<MigrationResult> {
  const migrationsDir = path.resolve(__dirname, "migrations");
  if (!fs.existsSync(migrationsDir)) {
    return { applied: [], skipped: [], backfilledCafe: false };
  }

  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      version VARCHAR(120) UNIQUE NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const { rows: existingRows } = await query<{ version: string }>(
    `SELECT version FROM schema_migrations`
  );
  const appliedSet = new Set(existingRows.map((r) => r.version));

  const applied: string[] = [];
  const skipped: string[] = [];

  for (const file of files) {
    if (appliedSet.has(file)) {
      skipped.push(file);
      continue;
    }
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query(
        `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
        [file]
      );
      await client.query("COMMIT");
      applied.push(file);
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  const backfilledCafe = await backfillCafeCmsV2Once();
  await normalizeCafeVisitOnlySingleLangOnce();
  await seedBookNowPlatformOnce();
  await seedAboutCmsOnce();
  return { applied, skipped, backfilledCafe };
}

/**
 * Safely seeds Cafe v2 CMS sections, menu categories/items, gallery, favourites, and operating hours ONCE.
 * Preserves existing legacy cms_sections ('cafe', 'hero') and ('cafe', 'overview') edits without overwriting.
 */
export async function backfillCafeCmsV2Once(): Promise<boolean> {
  const markerKey = "cafe_cms_v2_backfilled";
  const markerRes = await query<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = $1 LIMIT 1`,
    [markerKey]
  ).catch(() => ({ rows: [] as Array<{ value: string }> }));

  if (markerRes.rows[0]?.value === "1") {
    return false;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Read existing legacy hero & overview to preserve any live edits
    const legacyRes = await client.query<{
      section_key: string;
      content_json: Record<string, unknown>;
      is_visible: boolean;
    }>(`SELECT section_key, content_json, is_visible FROM cms_sections WHERE page_key = 'cafe'`);
    const legacyMap = new Map<string, { content: Record<string, unknown>; isVisible: boolean }>();
    for (const r of legacyRes.rows) {
      legacyMap.set(r.section_key, { content: r.content_json || {}, isVisible: r.is_visible !== false });
    }

    const oldHero = legacyMap.get("hero")?.content || {};
    const oldOverview = legacyMap.get("overview")?.content || {};

    const heroPayload = {
      eyebrowEn: String(oldHero.eyebrow || "Porunai Café"),
      eyebrowTa: String(oldHero.tamilTag || "பொருநை கஃபே"),
      tamilLine: String(oldHero.tamilTag || "பொருநை கஃபே · திருநெல்வேலி"),
      headingEn: "Take a coffee break.",
      headingTa: "ஒரு கப் காபியுடன் இளைப்பாறுங்கள்.",
      highlightWordEn: "coffee break.",
      highlightWordTa: "காபியுடன்",
      descriptionEn: "Coffee, quick bites and a place to catch up.",
      descriptionTa: "சிறப்பு காபி, சுவையான சிற்றுண்டிகள் மற்றும் நண்பர்களுடன் பேச இனிமையான இடம்.",
      primaryCtaLabelEn: "Explore Menu",
      primaryCtaLabelTa: "மெனுவை பார்க்க",
      secondaryCtaLabelEn: "Book a Table",
      secondaryCtaLabelTa: "மேசை முன்பதிவு",
      cateringLinkLabelEn: "Team & Catering Enquiry",
      cateringLinkLabelTa: "அணி & கேட்டரிங் விசாரணை",
      visitLinkLabelEn: "Visit Us",
      visitLinkLabelTa: "நேரில் வாருங்கள்",
      desktopImageUrl: "",
      desktopAltEn: "Sunlit interior of Porunai Café with fluted walnut counter and green banquette seating",
      desktopAltTa: "பொருநை கஃபே உட்புறக் காட்சி",
      mobileImageUrl: "",
      mobileAltEn: "Porunai Café espresso bar and warm green wall",
      mobileAltTa: "பொருநை கஃபே காபி பார்",
      latteImageUrl: "",
      latteAltEn: "Freshly poured latte art in speckled ceramic cup",
      latteAltTa: "லட்டே காபி கோப்பை",
      steamSvgUrl: "",
      beanImageUrl: "",
      mascotImageUrl: "",
      mascotAltEn: "Porunai Café mascot holding a warm cup",
      mascotAltTa: "பொருநை கஃபே சின்னம்",
      focalX: 60,
      focalY: 45,
      overlayStrength: 52,
      showLatteGroup: true,
      showBean: true,
      showMascot: false,
      latteScale: 100,
      latteOffsetX: 0,
      latteOffsetY: 0,
      beanScale: 100,
      motionEnabled: true,
      legacyTitlePreserved: oldHero.title || null,
      legacySubtitlePreserved: oldHero.subtitle || null,
    };

    const overviewPayload = {
      heading: String(oldOverview.heading || "Seating & Platter Experiences"),
      subheading: String(
        oldOverview.subheading || "Switch between Table / Booth Booking and Team / Custom Catering Enquiry."
      ),
    };

    const menuBookPayload = {
      eyebrowEn: "The Menu Book",
      eyebrowTa: "மெனு புத்தகம்",
      headingEn: "Crafted fresh, served warm.",
      headingTa: "சுவையுடன் தயாரிக்கப்படும் காபி & சிற்றுண்டி.",
      subheadingEn: "Open the leather-bound menu or switch directly to list view.",
      subheadingTa: "மெனு புத்தகத்தைத் திறக்கவும் அல்லது பட்டியல் பார்வைக்கு மாறவும்.",
      coverTitleEn: "Porunai Café",
      coverTitleTa: "பொருநை கஃபே",
      coverSubtitleEn: "Coffee · Bites",
      coverSubtitleTa: "காபி · சிற்றுண்டிகள்",
      openButtonLabelEn: "Open Menu",
      openButtonLabelTa: "மெனுவை திற",
      listViewLabelEn: "List View",
      listViewLabelTa: "பட்டியல் பார்வை",
      bookViewLabelEn: "Book View",
      bookViewLabelTa: "புத்தக பார்வை",
      closeMenuLabelEn: "Close Menu",
      closeMenuLabelTa: "மூடு",
      unpricedLabelEn: "Price at counter",
      unpricedLabelTa: "கவுண்டரில் விலை",
      freeLabelEn: "Complimentary",
      freeLabelTa: "இலவசம்",
      unavailableLabelEn: "Currently unavailable",
      unavailableLabelTa: "தற்போது இல்லை",
      emptyStateEn: "Menu items are being updated. Please check back shortly.",
      emptyStateTa: "மெனு விரைவில் புதுப்பிக்கப்படும்.",
      orderingNoteEn: "Menu browsing & table reservations only — orders are placed in person at the café counter.",
      orderingNoteTa: "மெனு பார்வை மற்றும் மேசை முன்பதிவு மட்டும் — ஆர்டர்கள் கஃபே கவுண்டரில் பெறப்படும்.",
      woodTableImageUrl: "",
      coverImageUrl: "",
      goatEmblemUrl: "",
      openBookImageUrl: "",
      pageTextureUrl: "",
    };

    const galleryPayload = {
      eyebrowEn: "Inside Porunai Café",
      eyebrowTa: "கஃபேயின் உள்ளே",
      headingEn: "Warm timber, sunlit booths & quiet corners.",
      headingTa: "இனிமையான இருக்கைகள் & இயற்கை ஒளி.",
      introEn: "Step inside our riverfront café built for unhurried catch-ups, solo reads, and post-match espresso.",
      introTa: "விளையாட்டிற்குப் பிந்தைய ஓய்வுக்கும், நண்பர்கள் சந்திப்புக்கும் ஏற்ற அமைதியான இடம்.",
      emptyStateEn: "Café gallery photos are being curated.",
      emptyStateTa: "கஃபே புகைப்படங்கள் விரைவில் சேர்க்கப்படும்.",
    };

    const favouritesPayload = {
      eyebrowEn: "Customer Favourites",
      eyebrowTa: "விருப்பமான இணைப்புகள்",
      headingEn: "Pairings worth pausing for.",
      headingTa: "காபியுடன் சுவைக்க சிறந்த இணைப்புகள்.",
      subheadingEn: "Explore curated drink and bite combinations — select any pairing to inspect it in the menu.",
      subheadingTa: "நீங்கள் விரும்பும் காபி மற்றும் சிற்றுண்டி இணைப்புகளை மெனுவில் பார்க்கலாம்.",
      backToFavouriteLabelEn: "Back to Favourites",
      backToFavouriteLabelTa: "விருப்பங்களுக்கு திரும்பு",
      pairingPanelTitleEn: "Pairing Breakdown",
      pairingPanelTitleTa: "இணைப்பு விவரம்",
      emptyStateEn: "Suggested pairings will appear here once published.",
      emptyStateTa: "விருப்பமான இணைப்புகள் விரைவில் வெளியிடப்படும்.",
    };

    const visitUsPayload = {
      eyebrowEn: "Visit Us",
      eyebrowTa: "நேரில் வாருங்கள்",
      headingEn: "Pull up a chair at the riverfront.",
      headingTa: "பொருநை நதிக்கரை கஃபேயில் சந்திப்போம்.",
      cafeNameEn: "Porunai Café",
      cafeNameTa: "பொருநை கஃபே",
      taglineEn: "Porunai Sports & Recreation Club",
      taglineTa: "பொருநை விளையாட்டு & பொழுதுபோக்கு மன்றம்",
      addressEn: "Porunai Riverfront, Tirunelveli, Tamil Nadu",
      addressTa: "பொருநை நதிக்கரை, திருநெல்வேலி, தமிழ்நாடு",
      timezone: "Asia/Kolkata",
      phone: "",
      whatsappNumber: "916381406998",
      whatsappPrefillEn: "Hi Porunai Café! I would like to enquire about a table or catering.",
      whatsappPrefillTa: "வணக்கம் பொருநை கஃபே! மேசை அல்லது கேட்டரிங் குறித்து விசாரிக்க விரும்புகிறேன்.",
      mapsUrl: "",
      directionsLabelEn: "Get Directions",
      directionsLabelTa: "வழித்தடம் பார்க்க",
      callLabelEn: "Call Café",
      callLabelTa: "அழைக்கவும்",
      whatsappLabelEn: "WhatsApp Enquiry",
      whatsappLabelTa: "வாட்ஸ்அப் விசாரணை",
      bookTableLabelEn: "Book a Table",
      bookTableLabelTa: "மேசை முன்பதிவு",
      cateringLabelEn: "Catering Enquiry",
      cateringLabelTa: "கேட்டரிங் விசாரணை",
      openBadgeEn: "Open Now",
      openBadgeTa: "தற்போது திறந்துள்ளது",
      closedBadgeEn: "Closed Now",
      closedBadgeTa: "தற்போது மூடப்பட்டுள்ளது",
      receiptFooterEn: "Thank you for visiting Porunai Café · Tirunelveli",
      receiptFooterTa: "பொருநை கஃபேயை பார்வையிட்டமைக்கு நன்றி",
      printerImageUrl: "",
      paperImageUrl: "",
      mascotImageUrl: "",
      showPrinter: true,
      showMascot: true,
      animationEnabled: true,
    };

    const sectionsToSeed: Record<string, unknown> = {
      hero: heroPayload,
      overview: overviewPayload,
      menu_book: menuBookPayload,
      gallery: galleryPayload,
      favourites: favouritesPayload,
      visit_us: visitUsPayload,
      booking_settings: DEFAULT_BOOKING_SETTINGS,
      motion_settings: DEFAULT_MOTION_SETTINGS,
      section_order: DEFAULT_SECTION_ORDER,
      seo: DEFAULT_SEO,
    };

    for (const [secKey, content] of Object.entries(sectionsToSeed)) {
      await client.query(
        `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, revision, updated_by_name, updated_at)
         VALUES ('cafe', $1, $2::jsonb, TRUE, 1, 'system-migration', NOW())
         ON CONFLICT (page_key, section_key) DO UPDATE
         SET content_json = CASE
               WHEN cms_sections.section_key IN ('hero', 'overview') THEN EXCLUDED.content_json || cms_sections.content_json
               ELSE cms_sections.content_json
             END,
             updated_by_name = COALESCE(cms_sections.updated_by_name, 'system-migration'),
             updated_at = NOW()`,
        [secKey, JSON.stringify(content)]
      );
    }

    // 2. Seed initial Categories & Items (Published: Coffee + Bites; Draft-only: Combos)
    // Only seed if cafe_categories is empty
    const catCountRes = await client.query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM cafe_categories`);
    if (Number(catCountRes.rows[0]?.cnt ?? 0) === 0) {
      const coffeeId = crypto.randomUUID();
      const bitesId = crypto.randomUUID();
      const combosId = crypto.randomUUID();

      const categories = [
        {
          id: coffeeId,
          slug: "coffee",
          name_en: "Coffee",
          name_ta: "காபி",
          subtitle_en: "Single-origin espresso & cold brews",
          subtitle_ta: "சிறப்பு எஸ்பிரெசோ & குளிர் காபி வகைகள்",
          sort_order: 1,
          publish: true,
        },
        {
          id: bitesId,
          slug: "bites",
          name_en: "Café Bites",
          name_ta: "சிற்றுண்டிகள்",
          subtitle_en: "Warm bakes & savoury plates",
          subtitle_ta: "சூடான பேக்கரி & சிற்றுண்டி வகைகள்",
          sort_order: 2,
          publish: true,
        },
        {
          id: combosId,
          slug: "combos",
          name_en: "Combos",
          name_ta: "கூட்டு வகைகள்",
          subtitle_en: "Draft pairings awaiting price & confirmation",
          subtitle_ta: "உறுதிப்படுத்தலுக்கான கூட்டு வகைகள்",
          sort_order: 3,
          publish: false, // Draft only until confirmed in Super Admin
        },
      ];

      for (const c of categories) {
        const scopes = c.publish ? (["DRAFT", "PUBLISHED"] as const) : (["DRAFT"] as const);
        for (const scope of scopes) {
          await client.query(
            `INSERT INTO cafe_categories (id, scope, slug, name_en, name_ta, subtitle_en, subtitle_ta, sort_order, is_visible)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [c.id, scope, c.slug, c.name_en, c.name_ta, c.subtitle_en, c.subtitle_ta, c.sort_order, c.publish]
          );
        }
      }

      const itemsSeed = [
        {
          id: crypto.randomUUID(),
          catId: coffeeId,
          slug: "espresso",
          title_en: "Espresso",
          title_ta: "எஸ்பிரெசோ",
          desc_en: "Rich double-pulled dark roast shot with toasted cocoa crema.",
          desc_ta: "அடர்த்தியான சுவையுடன் கூடிய சூடான எஸ்பிரெசோ ஷாட்.",
          dietary: ["Vegan"],
          allergens: [],
          variantEn: "Single / Double",
          variantTa: "சிங்கிள் / டபுள்",
          sort: 1,
          publish: true,
          isCombo: false,
        },
        {
          id: crypto.randomUUID(),
          catId: coffeeId,
          slug: "cappuccino",
          title_en: "Cappuccino",
          title_ta: "கப்புச்சினோ",
          desc_en: "Balanced espresso topped with velvety steamed milk microfoam.",
          desc_ta: "மென்மையான பால் நுரையுடன் கூடிய சமநிலையான கப்புச்சினோ.",
          dietary: ["Vegetarian"],
          allergens: ["Dairy"],
          variantEn: "Regular",
          variantTa: "ரெகுலர்",
          sort: 2,
          publish: true,
          isCombo: false,
        },
        {
          id: crypto.randomUUID(),
          catId: coffeeId,
          slug: "caffe-latte",
          title_en: "Caffè Latte",
          title_ta: "கஃபே லட்டே",
          desc_en: "Silky steamed milk poured over fresh espresso with delicate latte art.",
          desc_ta: "புதிய எஸ்பிரெசோவுடன் மென்மையான பால் கலந்த லட்டே.",
          dietary: ["Vegetarian"],
          allergens: ["Dairy"],
          variantEn: "Regular",
          variantTa: "ரெகுலர்",
          sort: 3,
          publish: true,
          isCombo: false,
        },
        {
          id: crypto.randomUUID(),
          catId: coffeeId,
          slug: "iced-coffee",
          title_en: "Iced Coffee",
          title_ta: "ஐஸ் காபி",
          desc_en: "Chilled brew over crystal ice — crisp, smooth and refreshing.",
          desc_ta: "குளிர்ச்சியான மற்றும் புத்துணர்ச்சியூட்டும் ஐஸ் காபி.",
          dietary: ["Vegetarian"],
          allergens: ["Dairy"],
          variantEn: "Tall Glass",
          variantTa: "டால் கிளாஸ்",
          sort: 4,
          publish: true,
          isCombo: false,
        },
        {
          id: crypto.randomUUID(),
          catId: bitesId,
          slug: "butter-croissant",
          title_en: "Butter Croissant",
          title_ta: "பட்டர் குரோசான்ட்",
          desc_en: "Flaky golden-laminated pastry baked crisp on the outside, tender inside.",
          desc_ta: "மொறுமொறுப்பான அடுக்குகளுடன் கூடிய வெண்ணெய் குரோசான்ட்.",
          dietary: ["Vegetarian"],
          allergens: ["Gluten", "Dairy"],
          variantEn: "1 Piece",
          variantTa: "1 துண்டு",
          sort: 1,
          publish: true,
          isCombo: false,
        },
        {
          id: crypto.randomUUID(),
          catId: bitesId,
          slug: "brownie",
          title_en: "Brownie",
          title_ta: "சாக்லேட் பிரவுனி",
          desc_en: "Fudgy dark-chocolate square with a glossy crackled top.",
          desc_ta: "அடர்ந்த சாக்லேட் சுவையுடன் மென்மையான பிரவுனி.",
          dietary: ["Vegetarian"],
          allergens: ["Gluten", "Dairy"],
          variantEn: "1 Square",
          variantTa: "1 துண்டு",
          sort: 2,
          publish: true,
          isCombo: false,
        },
        {
          id: crypto.randomUUID(),
          catId: bitesId,
          slug: "choc-chip-cookie",
          title_en: "Choc Chip Cookie",
          title_ta: "சாக்லேட் சிப் குக்கீ",
          desc_en: "Warm golden-edge cookie studded with dark chocolate chunks.",
          desc_ta: "சாக்லேட் துண்டுகள் நிறைந்த மொறுமொறுப்பான குக்கீ.",
          dietary: ["Vegetarian"],
          allergens: ["Gluten", "Dairy"],
          variantEn: "1 Cookie",
          variantTa: "1 குக்கீ",
          sort: 3,
          publish: true,
          isCombo: false,
        },
        {
          id: crypto.randomUUID(),
          catId: bitesId,
          slug: "grilled-sandwich",
          title_en: "Grilled Sandwich",
          title_ta: "கிரில்ட் சாண்ட்விச்",
          desc_en: "Toasted artisan bread pressed with seasoned club fillings.",
          desc_ta: "நன்கு வறுக்கப்பட்ட சுவையான கிளப் சாண்ட்விச்.",
          dietary: [],
          allergens: ["Gluten"],
          variantEn: "1 Plate",
          variantTa: "1 பிளேட்",
          sort: 4,
          publish: true,
          isCombo: false,
        },
        {
          id: crypto.randomUUID(),
          catId: combosId,
          slug: "latte-croissant-pairing",
          title_en: "Latte & Croissant Pairing",
          title_ta: "லட்டே & குரோசான்ட் இணைப்பு",
          desc_en: "Unconfirmed draft combo pairing — confirm price & availability before publishing.",
          desc_ta: "உறுதிப்படுத்தப்படாத வரைவு இணைப்பு.",
          dietary: ["Vegetarian"],
          allergens: ["Gluten", "Dairy"],
          variantEn: "Combo",
          variantTa: "கூட்டு",
          sort: 1,
          publish: false, // Draft only until confirmed
          isCombo: true,
        },
      ];

      const itemBySlug = new Map<string, string>();
      for (const it of itemsSeed) {
        itemBySlug.set(it.slug, it.id);
        const scopes = it.publish ? (["DRAFT", "PUBLISHED"] as const) : (["DRAFT"] as const);
        for (const scope of scopes) {
          await client.query(
            `INSERT INTO cafe_items
               (id, scope, category_id, slug, title_en, title_ta, description_en, description_ta,
                dietary_tags, allergens, is_available, is_visible, is_combo, sort_order)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, TRUE, $11, $12, $13)`,
            [
              it.id,
              scope,
              it.catId,
              it.slug,
              it.title_en,
              it.title_ta,
              it.desc_en,
              it.desc_ta,
              JSON.stringify(it.dietary),
              JSON.stringify(it.allergens),
              it.publish,
              it.isCombo,
              it.sort,
            ]
          );

          // Note: price_paise is intentionally NULL until Admin enters verified prices
          await client.query(
            `INSERT INTO cafe_item_variants (id, scope, item_id, label_en, label_ta, size_code, price_paise, is_free, is_available, sort_order)
             VALUES ($1, $2, $3, $4, $5, 'STD', NULL, FALSE, TRUE, 1)`,
            [crypto.randomUUID(), scope, it.id, it.variantEn, it.variantTa]
          );
        }
      }

      // 3. Seed 4 Customer Favourites linking to stable item IDs
      const favouritesSeed = [
        {
          title_en: "Cappuccino & Croissant",
          title_ta: "கப்புச்சினோ & குரோசான்ட்",
          caption_en: "Velvety microfoam paired with warm, flaky pastry layers.",
          caption_ta: "மென்மையான கப்புச்சினோவுடன் வெண்ணெய் குரோசான்ட்.",
          linkedSlugs: ["cappuccino", "butter-croissant"],
          sort: 1,
        },
        {
          title_en: "Iced Coffee & Grilled Sandwich",
          title_ta: "ஐஸ் காபி & கிரில்ட் சாண்ட்விச்",
          caption_en: "Crisp chilled brew alongside a toasted savoury club press.",
          caption_ta: "குளிர்ந்த ஐஸ் காபியுடன் சூடான கிரில்ட் சாண்ட்விச்.",
          linkedSlugs: ["iced-coffee", "grilled-sandwich"],
          sort: 2,
        },
        {
          title_en: "Espresso & Brownie",
          title_ta: "எஸ்பிரெசோ & பிரவுனி",
          caption_en: "Bold dark roast balanced with rich dark-chocolate fudge.",
          caption_ta: "அடர்ந்த எஸ்பிரெசோவுடன் சாக்லேட் பிரவுனி.",
          linkedSlugs: ["espresso", "brownie"],
          sort: 3,
        },
        {
          title_en: "Latte & Chocolate Chip Cookie",
          title_ta: "லட்டே & சாக்லேட் சிப் குக்கீ",
          caption_en: "Silky steamed latte and a warm chunk-studded cookie.",
          caption_ta: "மென்மையான லட்டேயுடன் சாக்லேட் சிப் குக்கீ.",
          linkedSlugs: ["caffe-latte", "choc-chip-cookie"],
          sort: 4,
        },
      ];

      for (const fav of favouritesSeed) {
        const favId = crypto.randomUUID();
        for (const scope of ["DRAFT", "PUBLISHED"] as const) {
          await client.query(
            `INSERT INTO cafe_favourites
               (id, scope, title_en, title_ta, caption_en, caption_ta, badge_en, badge_ta, action_label_en, action_label_ta, sort_order, is_visible)
             VALUES ($1, $2, $3, $4, $5, $6, 'Pairing Suggestion', 'பரிந்துரை இணைப்பு', 'View in Menu', 'மெனுவில் பார்க்க', $7, TRUE)`,
            [favId, scope, fav.title_en, fav.title_ta, fav.caption_en, fav.caption_ta, fav.sort]
          );

          for (let i = 0; i < fav.linkedSlugs.length; i++) {
            const linkedId = itemBySlug.get(fav.linkedSlugs[i]);
            if (linkedId) {
              await client.query(
                `INSERT INTO cafe_favourite_items (favourite_id, item_id, scope, sort_order)
                 VALUES ($1, $2, $3, $4)`,
                [favId, linkedId, scope, i + 1]
              );
            }
          }
        }
      }
    }

    // 4. Seed 3 Inside Porunai Cafe Gallery entries if empty
    const galCountRes = await client.query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM cafe_gallery_items`);
    if (Number(galCountRes.rows[0]?.cnt ?? 0) === 0) {
      const gallerySeed = [
        {
          title_en: "The Espresso Counter",
          title_ta: "எஸ்பிரெசோ கவுண்டர்",
          caption_en: "Fluted walnut counter, brass accents and freshly pulled espresso.",
          caption_ta: "வால்நட் மர கவுண்டர் மற்றும் புதிய எஸ்பிரெசோ பார்.",
          featured: true,
          sort: 1,
        },
        {
          title_en: "Banquette & Window Seating",
          title_ta: "சாளர இருக்கைகள்",
          caption_en: "Deep-green cushioned banquettes beside sunlit garden windows.",
          caption_ta: "தோட்டக் காட்சியுடன் பச்சை மெத்தை இருக்கைகள்.",
          featured: false,
          sort: 2,
        },
        {
          title_en: "Marble & Brass Tables",
          title_ta: "பளிங்கு மேசைகள்",
          caption_en: "Intimate two-top marble tables designed for calm catch-ups.",
          caption_ta: "இருவர் அமர்ந்து பேச ஏற்ற பளிங்கு மேசைகள்.",
          featured: false,
          sort: 3,
        },
      ];
      for (const g of gallerySeed) {
        const gId = crypto.randomUUID();
        for (const scope of ["DRAFT", "PUBLISHED"] as const) {
          await client.query(
            `INSERT INTO cafe_gallery_items
               (id, scope, title_en, title_ta, caption_en, caption_ta, focal_x, focal_y, is_featured, sort_order, is_visible)
             VALUES ($1, $2, $3, $4, $5, $6, 50, 50, $7, $8, TRUE)`,
            [gId, scope, g.title_en, g.title_ta, g.caption_en, g.caption_ta, g.featured, g.sort]
          );
        }
      }
    }

    // 5. Seed Operating Hours (Monday..Sunday aligned with facility_schedules cafe 07:00-22:00)
    const hoursCountRes = await client.query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM cafe_operating_hours`);
    if (Number(hoursCountRes.rows[0]?.cnt ?? 0) === 0) {
      const days = [
        { dow: 1, en: "Monday", ta: "திங்கள்" },
        { dow: 2, en: "Tuesday", ta: "செவ்வாய்" },
        { dow: 3, en: "Wednesday", ta: "புதன்" },
        { dow: 4, en: "Thursday", ta: "வியாழன்" },
        { dow: 5, en: "Friday", ta: "வெள்ளி" },
        { dow: 6, en: "Saturday", ta: "சனி" },
        { dow: 0, en: "Sunday", ta: "ஞாயிறு" },
      ];
      for (let idx = 0; idx < days.length; idx++) {
        const d = days[idx];
        const hId = crypto.randomUUID();
        for (const scope of ["DRAFT", "PUBLISHED"] as const) {
          await client.query(
            `INSERT INTO cafe_operating_hours (id, scope, day_of_week, day_label_en, day_label_ta, is_closed, periods_json, sort_order)
             VALUES ($1, $2, $3, $4, $5, FALSE, $6::jsonb, $7)`,
            [hId, scope, d.dow, d.en, d.ta, JSON.stringify([{ open: "07:00", close: "22:00" }]), idx + 1]
          );
        }
      }
    }

    // Record initial revision snapshot #1 if none exists
    const revCheck = await client.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM cms_revisions WHERE page_key = 'cafe'`
    );
    if (Number(revCheck.rows[0]?.cnt ?? 0) === 0) {
      await client.query(
        `INSERT INTO cms_revisions (page_key, revision_number, snapshot_json, summary, editor_name)
         VALUES ('cafe', 1, $1::jsonb, 'Initial Café CMS v2 migration snapshot', 'system-migration')`,
        [JSON.stringify({ migrated: true, hero: heroPayload })]
      );
    }

    await client.query(
      `INSERT INTO app_meta (key, value, updated_at)
       VALUES ($1, '1', NOW())
       ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = NOW()`,
      [markerKey]
    );

    await client.query("COMMIT");
    return true;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Migrates Café CMS sections from bilingual / booking-enabled payloads into
 * single-language visit-only payloads, archiving legacy translations non-destructively.
 */
export async function normalizeCafeVisitOnlySingleLangOnce(): Promise<boolean> {
  const markerKey = "cafe_visit_only_single_lang_v1";
  const markerRes = await query<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = $1 LIMIT 1`,
    [markerKey]
  ).catch(() => ({ rows: [] as Array<{ value: string }> }));
  if (markerRes.rows[0]?.value === "1") {
    return false;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const { rows: oldSections } = await client.query<{
      page_key: string;
      section_key: string;
      content_json: Record<string, unknown>;
      is_visible: boolean;
    }>(`SELECT page_key, section_key, content_json, is_visible FROM cms_sections WHERE page_key IN ('cafe', 'cafe_draft')`);

    for (const s of oldSections) {
      await client.query(
        `INSERT INTO cafe_cms_translation_archive (source_table, record_key, archived_payload)
         VALUES ('cms_sections', $1, $2::jsonb)`,
        [`${s.page_key}:${s.section_key}`, JSON.stringify(s.content_json || {})]
      );
    }

    // Remove booking_settings from cafe and cafe_draft
    await client.query(
      `DELETE FROM cms_sections WHERE page_key IN ('cafe', 'cafe_draft') AND section_key = 'booking_settings'`
    );

    // Build default heroDrinks from published coffee items
    const { rows: drinkRows } = await client.query<{
      id: string;
      slug: string;
      title_en: string;
      description_en: string;
      image_url: string;
      alt_text_en: string;
    }>(
      `SELECT id, slug, title_en, description_en, image_url, alt_text_en
       FROM cafe_items
       WHERE scope = 'PUBLISHED'
         AND is_archived = FALSE
         AND is_visible = TRUE
         AND slug IN ('caffe-latte', 'cappuccino', 'iced-coffee')
       ORDER BY CASE slug WHEN 'caffe-latte' THEN 1 WHEN 'cappuccino' THEN 2 ELSE 3 END ASC`
    );

    const pickStr = (obj: Record<string, unknown>, ...keys: string[]): string => {
      for (const k of keys) {
        if (typeof obj[k] === "string" && String(obj[k]).trim()) return String(obj[k]).trim();
      }
      return "";
    };

    for (const row of oldSections) {
      if (row.section_key === "booking_settings") continue;
      const c = row.content_json || {};
      let next: Record<string, unknown> = c;

      if (row.section_key === "hero") {
        const heroDrinks =
          Array.isArray(c.heroDrinks) && c.heroDrinks.length > 0
            ? c.heroDrinks
            : drinkRows.map((d) => ({
                id: `drink-${d.slug}`,
                menuItemId: d.id,
                label: d.title_en,
                tastingNote: d.description_en || "",
                isCold: d.slug.includes("iced"),
                imageUrl: d.image_url || "",
                altText: d.alt_text_en || d.title_en,
                focalX: 50,
                focalY: 50,
              }));

        next = {
          heading: pickStr(c, "heading", "headingEn") || "Take a coffee break.",
          description:
            pickStr(c, "description", "descriptionEn", "subcopyEn") ||
            "Coffee, fresh bakes and quiet corners at Porunai.",
          exploreLabel: pickStr(c, "exploreLabel", "exploreCtaEn") || "Explore Menu",
          visitLabel: pickStr(c, "visitLabel", "visitCtaEn") || "Visit Us",
          desktopImageUrl: pickStr(c, "desktopImageUrl"),
          mobileImageUrl: pickStr(c, "mobileImageUrl"),
          steamSvgUrl: pickStr(c, "steamSvgUrl"),
          motionEnabled: c.motionEnabled !== false,
          heroDrinks,
        };
      } else if (row.section_key === "menu_book") {
        next = {
          heading: pickStr(c, "heading", "headingEn") || "Crafted fresh, served warm.",
          subheading:
            pickStr(c, "subheading", "subheadingEn") ||
            "Browse specialty coffee, iced pours and fresh kitchen bakes.",
          bookViewLabel: pickStr(c, "bookViewLabel", "bookViewLabelEn") || "Book View",
          listViewLabel: pickStr(c, "listViewLabel", "listViewLabelEn") || "List View",
          pageTurnEnabled: c.pageTurnEnabled !== false,
          paperStyle: pickStr(c, "paperStyle") || "cream-parchment",
          woodTableImageUrl: pickStr(c, "woodTableImageUrl"),
          openBookImageUrl: pickStr(c, "openBookImageUrl"),
          pageTextureUrl: pickStr(c, "pageTextureUrl"),
          emptyState:
            pickStr(c, "emptyState", "emptyStateEn") ||
            "Menu items are being updated. Please check back shortly.",
          unpricedLabel: pickStr(c, "unpricedLabel", "unpricedLabelEn") || "Price at counter",
          freeLabel: pickStr(c, "freeLabel", "freeLabelEn") || "Complimentary",
          footerNote:
            pickStr(c, "footerNote", "footerNoteEn") ||
            "Menu browsing only — orders are placed in person at the café counter.",
        };
      } else if (row.section_key === "gallery") {
        next = {
          heading: pickStr(c, "heading", "headingEn") || "Warm timber, sunlit booths & quiet corners.",
          intro:
            pickStr(c, "intro", "introEn") ||
            "Step inside our riverfront café built for unhurried catch-ups and morning coffee.",
        };
      } else if (row.section_key === "favourites") {
        next = {
          heading: pickStr(c, "heading", "headingEn") || "Guest favourites from the counter.",
          subheading:
            pickStr(c, "subheading", "subheadingEn") ||
            "Signature coffee and kitchen pairings.",
          actionLabel: pickStr(c, "actionLabel", "viewInMenuLabelEn") || "See on menu",
        };
      } else if (row.section_key === "visit_us") {
        next = {
          heading: pickStr(c, "heading", "headingEn") || "Come by for a warm cup.",
          brandLine: pickStr(c, "brandLine") || "PORUNAI CAFÉ",
          addressLine:
            pickStr(c, "addressLine", "addressLineEn") ||
            "Porunai Riverfront, Tirunelveli, Tamil Nadu 627001",
          hoursHeading: pickStr(c, "hoursHeading", "hoursHeadingEn") || "Opening Hours",
          closedLabel: pickStr(c, "closedLabel", "closedLabelEn") || "Closed",
          openNowLabel: pickStr(c, "openNowLabel", "openNowLabelEn") || "Open Now",
          closedNowLabel: pickStr(c, "closedNowLabel", "closedNowLabelEn") || "Closed Today",
          mapUrl: pickStr(c, "mapUrl"),
          directionsLabel: pickStr(c, "directionsLabel", "directionsLabelEn") || "Get Directions",
          receiptFooter:
            pickStr(c, "receiptFooter", "receiptFooterEn") ||
            "Thank you for visiting Porunai Café.",
          timezone: pickStr(c, "timezone") || "Asia/Kolkata",
          paperImageUrl: pickStr(c, "paperImageUrl"),
          printerImageUrl: pickStr(c, "printerImageUrl"),
          animationEnabled: c.animationEnabled !== false,
        };
      } else if (row.section_key === "seo") {
        next = {
          title:
            pickStr(c, "title", "titleEn") ||
            "Porunai Café | Coffee, Fresh Bakes & Visit Info — Tirunelveli",
          description:
            pickStr(c, "description", "descriptionEn") ||
            "Explore the Porunai Café menu, view the space, and plan your visit in Tirunelveli.",
        };
      } else if (row.section_key === "section_order") {
        next = {
          order: [
            { key: "hero", label: "Hero", isVisible: true },
            { key: "menu_book", label: "Interactive Menu", isVisible: true },
            { key: "gallery", label: "Inside Porunai Café", isVisible: true },
            { key: "favourites", label: "Customer Favourites", isVisible: true },
            { key: "visit_us", label: "Visit Us", isVisible: true },
          ],
        };
      }

      await client.query(
        `UPDATE cms_sections SET content_json = $1::jsonb, updated_at = NOW()
         WHERE page_key = $2 AND section_key = $3`,
        [JSON.stringify(next), row.page_key, row.section_key]
      );
    }

    // Update favourites action_label_en -> "See on menu" where default
    await client.query(
      `UPDATE cafe_favourites
       SET action_label_en = 'See on menu', badge_en = ''
       WHERE action_label_en = 'View in Menu' OR badge_en <> ''`
    );

    await client.query(
      `INSERT INTO app_meta (key, value, updated_at)
       VALUES ($1, '1', NOW())
       ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = NOW()`,
      [markerKey]
    );

    await client.query("COMMIT");
    return true;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Seeds Book Now CMS sections, draft combo suggestions, and Help Me Choose rules ONCE.
 */
export async function seedBookNowPlatformOnce(): Promise<boolean> {
  const markerKey = "book_now_platform_seeded_v1";
  const markerRes = await query<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = $1 LIMIT 1`,
    [markerKey]
  ).catch(() => ({ rows: [] as Array<{ value: string }> }));
  if (markerRes.rows[0]?.value === "1") {
    return false;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const bookNowSections: Record<string, Record<string, unknown>> = {
      hero: {
        headingEn: "Your Day. Your Way.",
        headingTa: "உங்கள் நாள். உங்கள் விருப்பம்.",
        descriptionEn: "Choose one activity or plan a whole day at Porunai.",
        descriptionTa: "ஒரு செயல்பாட்டைத் தேர்ந்தெடுக்கவும் அல்லது பொருநையில் முழு நாளைத் திட்டமிடவும்.",
        singleCtaEn: "Single Service",
        singleCtaTa: "ஒற்றை சேவை",
        comboCtaEn: "Combo Experiences",
        comboCtaTa: "கூட்டு அனுபவங்கள்",
        heroImageUrl: "",
        focalX: 65,
        focalY: 60,
      },
      services: {
        headingEn: "Choose Your Experience",
        headingTa: "உங்கள் அனுபவத்தைத் தேர்ந்தெடுக்கவும்",
        subheadingEn: "Book a pitch, swim session, workspace, or enquire about the hall.",
        subheadingTa: "டர்ஃப், நீச்சல் குளம், பணி இடம் அல்லது மண்டபத்தைத் தேர்வுசெய்யுங்கள்.",
        showCafeVisitLink: true,
        cafeLinkLabelEn: "Visit Café",
        cafeLinkLabelTa: "கஃபேயைப் பார்க்க",
        serviceImages: {},
      },
      better_together: {
        headingEn: "Better Together",
        headingTa: "ஒன்றிணைந்து சிறப்பானது",
        subheadingEn: "Pick a curated combo, let us guide you, or build your own day.",
        subheadingTa: "தயார் தொகுப்புகள், வழிகாட்டப்பட்ட தேர்வு அல்லது உங்கள் சொந்த அட்டவணை.",
        tabCombosEn: "Curated Combos",
        tabCombosTa: "சிறப்புத் தொகுப்புகள்",
        tabChooseEn: "Help Me Choose",
        tabChooseTa: "தேர்வு உதவியாளர்",
        tabBuildEn: "Build Your Own",
        tabBuildTa: "சுய திட்டமிடல்",
      },
      checkout: {
        titleEn: "Review & Confirm Your Day",
        titleTa: "உங்கள் முன்பதிவைச் சரிபார்க்கவும்",
        termsNoteEn: "Holds expire automatically if payment is not completed within the timer window.",
        termsNoteTa: "நேரம் முடிவதற்குள் கட்டணம் செலுத்தப்படாவிட்டால் தற்காலிகப் பதிவு ரத்தாகும்.",
      },
      confirmation: {
        titleEn: "Your Porunai Pass is Ready",
        titleTa: "உங்கள் பொருநை பாஸ் தயார்",
        subtitleEn: "Show each activity QR code at the corresponding facility desk.",
        subtitleTa: "ஒவ்வொரு செயல்பாட்டு மையத்திலும் அதற்கான QR குறியீட்டைக் காட்டவும்.",
      },
      seo: {
        titleEn: "Book Now | Porunai Sports & Recreation Club — Tirunelveli",
        titleTa: "முன்பதிவு | பொருநை விளையாட்டு மற்றும் பொழுதுபோக்கு மன்றம்",
        descriptionEn: "Reserve turf, swimming lanes, coworking desks, or plan your full day at Porunai.",
        descriptionTa: "டர்ஃப், நீச்சல் குளம், பணி இடம் அல்லது முழு நாள் அட்டவணையை முன்பதிவு செய்யுங்கள்.",
      },
      motion_settings: {
        pageMotionEnabled: true,
        heroPreset: "standard",
        servicesPreset: "standard",
        betterTogetherPreset: "standard",
      },
      section_order: {
        order: [
          { key: "hero", label: "01 · Your Day. Your Way.", isVisible: true },
          { key: "services", label: "02 · Choose Your Experience", isVisible: true },
          { key: "better_together", label: "03 · Better Together", isVisible: true },
        ],
      },
    };

    for (const [secKey, content] of Object.entries(bookNowSections)) {
      await client.query(
        `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible)
         VALUES ('book_now', $1, $2::jsonb, TRUE)
         ON CONFLICT (page_key, section_key) DO NOTHING`,
        [secKey, JSON.stringify(content)]
      );
    }

    const defaultQuestions = [
      { id: "q1_group", promptEn: "Who is coming?", type: "single", options: ["Solo", "Family", "Friends", "Colleagues", "Celebration group"] },
      { id: "q2_activities", promptEn: "Which activities interest you?", type: "multi", options: ["turf", "pool", "coworking", "banquet"] },
      { id: "q3_people", promptEn: "How many people?", type: "count", min: 1, max: 50 },
      { id: "q4_budget", promptEn: "What is your total group budget?", type: "budget", presets: [1000, 2000, 3500, 5000] },
      { id: "q5_duration", promptEn: "How long can you stay?", type: "duration", options: [90, 150, 240, 360] },
      { id: "q6_date", promptEn: "What date would you like to visit?", type: "date" },
    ];

    await client.query(
      `INSERT INTO book_now_rules (id, walking_buffer_mins, hold_duration_mins, max_discount_percent, allow_coupon_stacking, cancellation_window_hours, questions_json, ranking_weights_json)
       VALUES ('default', 15, 10, 25, FALSE, 4, $1::jsonb, $2::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [
        JSON.stringify(defaultQuestions),
        JSON.stringify({ preferenceWeight: 45, timeFitWeight: 30, valueWeight: 25 }),
      ]
    );

    const existingCombos = await client.query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM combo_packages`);
    if (Number(existingCombos.rows[0]?.cnt ?? 0) === 0) {
      const combos = [
        {
          slug: "squad-goals",
          title: "Squad Goals",
          subtitle: "Turf + Swimming",
          description: "75-minute floodlit turf session followed by a cooling saltwater pool swim with transition buffer.",
          min_participants: 4,
          max_participants: 16,
          total_duration_mins: 150,
          buffer_mins: 15,
          items: [
            { service_slug: "turf", title: "FIFA Turf Arena", default_duration_mins: 75 },
            { service_slug: "pool", title: "25m Saltwater Pool", default_duration_mins: 60 },
          ],
        },
        {
          slug: "work-unwind",
          title: "Work & Unwind",
          subtitle: "Co-working + Swimming",
          description: "Focused co-working pass followed by an evening saltwater lap session.",
          min_participants: 1,
          max_participants: 6,
          total_duration_mins: 195,
          buffer_mins: 15,
          items: [
            { service_slug: "coworking", title: "Tech Co-Work", default_duration_mins: 120 },
            { service_slug: "pool", title: "25m Saltwater Pool", default_duration_mins: 60 },
          ],
        },
        {
          slug: "club-day",
          title: "Club Day",
          subtitle: "Turf + Swimming + Co-working",
          description: "Full-day multi-arena experience pairing workspace focus, turf play, and pool recovery.",
          min_participants: 1,
          max_participants: 12,
          total_duration_mins: 285,
          buffer_mins: 15,
          items: [
            { service_slug: "coworking", title: "Tech Co-Work", default_duration_mins: 120 },
            { service_slug: "turf", title: "FIFA Turf Arena", default_duration_mins: 75 },
            { service_slug: "pool", title: "25m Saltwater Pool", default_duration_mins: 60 },
          ],
        },
      ];

      for (let idx = 0; idx < combos.length; idx++) {
        const c = combos[idx];
        const pkgRes = await client.query<{ id: string }>(
          `INSERT INTO combo_packages
             (slug, title, subtitle, description, min_participants, max_participants, total_duration_mins, buffer_mins, allow_customise, requires_approval, is_published, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, FALSE, FALSE, $9)
           RETURNING id`,
          [c.slug, c.title, c.subtitle, c.description, c.min_participants, c.max_participants, c.total_duration_mins, c.buffer_mins, idx + 1]
        );
        const pkgId = pkgRes.rows[0].id;
        for (let i = 0; i < c.items.length; i++) {
          const it = c.items[i];
          await client.query(
            `INSERT INTO combo_package_items (package_id, service_slug, title, default_duration_mins, sort_order)
             VALUES ($1, $2, $3, $4, $5)`,
            [pkgId, it.service_slug, it.title, it.default_duration_mins, i + 1]
          );
        }
      }
    }

    await client.query(
      `INSERT INTO app_meta (key, value, updated_at)
       VALUES ($1, '1', NOW())
       ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = NOW()`,
      [markerKey]
    );

    await client.query("COMMIT");
    return true;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Seeds Porunai About Us CMS (6 sections + relational stories, benefits, linked founder, gallery) ONCE.
 * Preserves existing global:founder_section and never overwrites later CMS edits.
 */
export async function seedAboutCmsOnce(): Promise<boolean> {
  const markerKey = "about_cms_seeded_v1";
  const markerRes = await query<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = $1 LIMIT 1`,
    [markerKey]
  ).catch(() => ({ rows: [] as Array<{ value: string }> }));

  if (markerRes.rows[0]?.value === "1") {
    return false;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const heroContent = {
      heading: "Rooted in Nellai. Built for Tomorrow.",
      maskWord: "PORUNAI",
      desktopImageUrl: "",
      desktopImageAlt: "Porunai Sports and Recreation Club panorama at twilight in Tirunelveli",
      desktopFocalPoint: "50% 50%",
      mobileImageUrl: "",
      mobileImageAlt: "Porunai Club entrance framed in warm evening light",
      mobileFocalPoint: "50% 45%",
      videoUrl: "",
      videoPosterUrl: "",
      isVisible: true,
    };

    const storySectionContent = {
      heading: "Where It All Began.",
      subtitle: "Four chapters shaping Tirunelveli's shared sporting, work and community destination.",
      isVisible: true,
    };

    const whySectionContent = {
      heading: "What Makes Us Different.",
      modelUrl: "",
      emblemSvgUrl: "",
      fallbackImageUrl: "",
      emblemAlt: "Porunai golden goat emblem",
      enable3d: true,
      isVisible: true,
    };

    const visionMissionContent = {
      heading: "Built With Purpose.",
      visionTitle: "Vision",
      visionStatement: "A place in Nellai where people can pursue their interests and grow together.",
      visionImageUrl: "",
      visionImageAlt: "Sunrise across the Porunai Sports and Recreation Club grounds",
      visionFocalPoint: "50% 50%",
      missionTitle: "Mission",
      missionStatement: "Bring sport, work and shared experiences together in welcoming spaces.",
      missionImageUrl: "",
      missionImageAlt: "Athletes, members and families gathering at Porunai Club",
      missionFocalPoint: "50% 50%",
      isVisible: true,
    };

    const leadershipSectionContent = {
      heading: "The People Behind Porunai.",
      backdropUrl: "",
      backdropAlt: "Forest green architectural texture behind leadership portrait",
      isVisible: true,
    };

    const lifeSectionContent = {
      heading: "Many Moments. One Porunai.",
      subtitle: "Explore moments across our turf, saltwater pool, co-working lounges, banquet hall and café.",
      isVisible: true,
    };

    const pageSettingsContent = {
      seoTitle: "About Us | Porunai Sports & Recreation Club — Tirunelveli",
      seoDescription:
        "Rooted in Nellai. Built for Tomorrow. Discover the story, purpose, leadership and daily life at Porunai Sports & Recreation Club.",
      sectionOrder: [
        { key: "hero", label: "Hero", isVisible: true },
        { key: "story", label: "Our Story", isVisible: true },
        { key: "why_porunai", label: "Why Choose Porunai", isVisible: true },
        { key: "vision_mission", label: "Vision & Mission", isVisible: true },
        { key: "leadership", label: "Leadership", isVisible: true },
        { key: "life_gallery", label: "Life at Porunai", isVisible: true },
      ],
      motion: {
        pageMotionEnabled: true,
        heroPreset: "standard",
        storyPreset: "standard",
        whyPreset: "standard",
        visionPreset: "standard",
        leadershipPreset: "standard",
        galleryPreset: "standard",
      },
      conceptNotice: "21 concept scenes imported for review — verify property, events and history before public launch.",
    };

    const sectionPairs: Array<[string, Record<string, unknown>, boolean]> = [
      ["hero", heroContent, true],
      ["story", storySectionContent, true],
      ["why_porunai", whySectionContent, true],
      ["vision_mission", visionMissionContent, true],
      ["leadership", leadershipSectionContent, true],
      ["life_gallery", lifeSectionContent, true],
      ["page_settings", pageSettingsContent, true],
    ];

    for (const pageKey of ["about_draft", "about"]) {
      for (const [sectionKey, content, isVisible] of sectionPairs) {
        await client.query(
          `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, revision, updated_by_name)
           VALUES ($1, $2, $3::jsonb, $4, 1, 'System Seed')
           ON CONFLICT (page_key, section_key) DO NOTHING`,
          [pageKey, sectionKey, JSON.stringify(content), isVisible]
        );
      }
    }

    const stories = [
      {
        slug: "the-inspiration",
        tabLabel: "The Inspiration",
        title: "The Inspiration",
        body: "Inspired by the timeless flow of the Thamirabarani and the sporting spirit of Tirunelveli, Porunai began with a simple desire: to create a home-grown club worthy of Nellai's pride.",
        imageAlt: "Morning light and architectural inspiration rooted in Tirunelveli",
        caption: "Rooted in the heritage and warmth of Nellai.",
      },
      {
        slug: "the-vision",
        tabLabel: "The Vision",
        title: "The Vision",
        body: "Instead of scattered venues across town, we imagined one calm, well-crafted destination where athletes, professionals and families share the same campus.",
        imageAlt: "Concept view of shared sporting and community spaces",
        caption: "One shared destination for movement, focus and rest.",
      },
      {
        slug: "the-transformation",
        tabLabel: "The Transformation",
        title: "The Transformation",
        body: "From ground-up turf engineering and ozone-filtered lap lanes to quiet acoustic work pods, every corner was shaped for comfort, longevity and daily rhythm.",
        imageAlt: "Craftsmanship and architectural transformation of the Porunai grounds",
        caption: "Every facility built with care and clarity.",
      },
      {
        slug: "porunai-today",
        tabLabel: "Porunai Today",
        title: "Porunai Today",
        body: "Today, early-morning swimmers, evening footballers, remote builders and weekend gatherings bring Porunai to life from dawn until floodlit nights.",
        imageAlt: "Visitors enjoying Porunai Sports and Recreation Club today",
        caption: "A living rhythm of sport, work and community.",
      },
    ];

    const benefits = [
      {
        slug: "one-destination",
        side: "left",
        title: "One Destination",
        shortDesc: "Play, work and spend time together in one place.",
        revealImageAlt: "Overview of Porunai Club's integrated sporting and social campus",
      },
      {
        slug: "thoughtful-design",
        side: "left",
        title: "Thoughtful Design",
        shortDesc: "Explore spaces designed for focus, movement and conversation.",
        revealImageAlt: "Clean architectural lines and sunlit lounges at Porunai",
      },
      {
        slug: "community-first",
        side: "left",
        title: "Community First",
        shortDesc: "Meet friends and make time for shared interests.",
        revealImageAlt: "Members connecting after a session at Porunai Club",
      },
      {
        slug: "quality-and-care",
        side: "right",
        title: "Quality & Care",
        shortDesc: "Discover the details that make each visit comfortable.",
        revealImageAlt: "Well-maintained surfaces, pool deck and hospitality details",
      },
      {
        slug: "flexible-access",
        side: "right",
        title: "Flexible Access",
        shortDesc: "Choose activities that fit your day.",
        revealImageAlt: "Flexible day passes, turf slots and co-working sessions",
      },
      {
        slug: "proudly-nellai",
        side: "right",
        title: "Proudly Nellai",
        shortDesc: "A club rooted in Tirunelveli.",
        revealImageAlt: "Porunai Club grounded in Tirunelveli's landscape and spirit",
      },
    ];

    const gallery = [
      { slug: "sports-turf", title: "Sports Turf", category: "Turf", caption: "Floodlit FIFA-standard eco turf built for crisp evening play.", imageAlt: "Floodlit FIFA eco turf at Porunai Club" },
      { slug: "swimming-pool", title: "Swimming Pool", category: "Pool", caption: "25m saltwater 6-lane lap pool with UV and ozone filtration.", imageAlt: "25m saltwater swimming pool at Porunai Club" },
      { slug: "coworking", title: "Co-working", category: "Workspace", caption: "Quiet acoustic desks, meeting pods and dual-fiber connectivity.", imageAlt: "Co-working lounge and focus pods at Porunai Club" },
      { slug: "banquet-hall", title: "Banquet Hall", category: "Events", caption: "Warm, adaptable celebration space for milestones and club gatherings.", imageAlt: "Banquet hall prepared for a community celebration" },
      { slug: "cafe", title: "Café", category: "Café", caption: "Specialty coffee, fresh bakes and unhurried conversation beside the greens.", imageAlt: "Porunai Café counter and sunlit seating" },
      { slug: "community-events", title: "Community Events", category: "Community", caption: "Tournaments, weekend socials and shared moments across generations.", imageAlt: "Community gathering and tournament atmosphere at Porunai" },
    ];

    for (const scope of ["DRAFT", "PUBLISHED"] as const) {
      for (let i = 0; i < stories.length; i++) {
        const s = stories[i];
        await client.query(
          `INSERT INTO about_stories (scope, slug, tab_label, title, body, image_url, image_alt, caption, sort_order)
           VALUES ($1, $2, $3, $4, $5, '', $6, $7, $8)
           ON CONFLICT (scope, slug) DO NOTHING`,
          [scope, s.slug, s.tabLabel, s.title, s.body, s.imageAlt, s.caption, i + 1]
        );
      }

      for (let i = 0; i < benefits.length; i++) {
        const b = benefits[i];
        await client.query(
          `INSERT INTO about_benefits (scope, slug, side, title, short_desc, reveal_image_url, reveal_image_alt, sort_order)
           VALUES ($1, $2, $3, $4, $5, '', $6, $7)
           ON CONFLICT (scope, slug) DO NOTHING`,
          [scope, b.slug, b.side, b.title, b.shortDesc, b.revealImageAlt, i + 1]
        );
      }

      await client.query(
        `INSERT INTO about_leaders (scope, slug, shared_founder_ref, name, role_title, quote, bio, portrait_url, portrait_alt, is_primary, sort_order)
         VALUES ($1, 'founder-primary', 'global:founder_section', '', '', '', '', '', 'Founder portrait', TRUE, 1)
         ON CONFLICT (scope, slug) DO NOTHING`,
        [scope]
      );

      for (let i = 0; i < gallery.length; i++) {
        const g = gallery[i];
        await client.query(
          `INSERT INTO about_gallery_items (scope, slug, title, caption, category, image_url, image_alt, sort_order)
           VALUES ($1, $2, $3, $4, $5, '', $6, $7)
           ON CONFLICT (scope, slug) DO NOTHING`,
          [scope, g.slug, g.title, g.caption, g.category, g.imageAlt, i + 1]
        );
      }
    }

    await client.query(
      `INSERT INTO app_meta (key, value, updated_at)
       VALUES ($1, '1', NOW())
       ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = NOW()`,
      [markerKey]
    );

    await client.query("COMMIT");
    return true;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  import("./init")
    .then(({ ensureDbReady }) => ensureDbReady())
    .then(() => {
      console.log("[migrate] Complete.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("[migrate] Failed:", err);
      process.exit(1);
    });
}
