import fs from "node:fs";
import path from "node:path";
import { Request, Response, Router } from "express";
import { pool, query } from "../db";

export const banquetCmsRouter = Router();

const DEFAULT_BANQUET_SECTIONS: Record<string, unknown> = {
  hero: {
    heading: "Every Occasion.",
    highlightedText: "An Extraordinary Memory.",
    description:
      "An intimate 50-guest multi-purpose hall crafted for birthday parties, engagements, retirement functions, family & friends get-togethers, and executive or political meets.",
    primaryCta: "Check Availability",
    secondaryCta: "Explore the Hall",
    desktopImage: "/banquet/01-hero/desktop.png",
    mobileImage: "/banquet/01-hero/mobile.png",
    curtainImage: "/banquet/01-hero/curtain.png",
    goatLogoUrl: "/banquet/01-hero/goat.svg",
    wordmarkUrl: "/banquet/01-hero/porunai.svg",
    lightDesktopUrl: "/banquet/01-hero/light-desktop.svg",
    lightMobileUrl: "/banquet/01-hero/light-mobile.svg",
    curtainEnabled: true,
    overlayOpacity: 1,
    isVisible: true,
  },
  occasions: {
    heading: "Find Your",
    highlightedText: "Occasion.",
    description:
      "One exclusive 50-guest multi-purpose hall tailored for every celebration, family milestone, and group gathering.",
    items: [
      {
        id: "birthday",
        title: "Birthday & Milestone",
        subtitle: "Birthday parties, surprises & family milestones",
        description:
          "Warm chandelier ambience, custom stage backdrop, music setup, and comfortable seating for up to 50 guests.",
        capacity: "Up to 50 Guests",
        artworkUrl: "/banquet/02-occasions/birthday-invite.png",
        hallPreviewUrl: "/banquet/02-occasions/birthday-hall.png",
        whatsappTemplate: "Hello Porunai, I would like to enquire about hosting a Birthday Party (up to 50 guests).",
        sortOrder: 1,
        isVisible: true,
      },
      {
        id: "engagement",
        title: "Marriage Engagement",
        subtitle: "Intimate betrothals & ring ceremonies",
        description:
          "Floral stage framing, traditional seating for elders, and refined dining tables for close family ceremonies.",
        capacity: "Up to 50 Guests",
        artworkUrl: "/banquet/02-occasions/wedding-invite.png",
        hallPreviewUrl: "/banquet/02-occasions/wedding-hall.png",
        whatsappTemplate: "Hello Porunai, I would like to enquire about hosting a Marriage Engagement (up to 50 guests).",
        sortOrder: 2,
        isVisible: true,
      },
      {
        id: "retirement",
        title: "Retirement & Tribute",
        subtitle: "Farewells, honours & felicitation evenings",
        description:
          "Dignified stage, wireless podium audio, presentation screen, and relaxed banquet dining for 50 guests.",
        capacity: "Up to 50 Guests",
        artworkUrl: "/banquet/02-occasions/reception-invite.png",
        hallPreviewUrl: "/banquet/02-occasions/reception-hall.png",
        whatsappTemplate: "Hello Porunai, I would like to enquire about hosting a Retirement Function (up to 50 guests).",
        sortOrder: 3,
        isVisible: true,
      },
      {
        id: "gettogether",
        title: "Family & Friends Gatherings",
        subtitle: "Reunions, anniversaries & squad evenings",
        description:
          "Private air-conditioned lounge and dining hall for uninterrupted conversations, food counters, and celebrations.",
        capacity: "Up to 50 Guests",
        artworkUrl: "/banquet/02-occasions/reception-invite.png",
        hallPreviewUrl: "/banquet/05-gallery/family.png",
        whatsappTemplate: "Hello Porunai, I would like to enquire about hosting a Family / Friends Get-Together.",
        sortOrder: 4,
        isVisible: true,
      },
      {
        id: "political-meet",
        title: "Political & Community Meets",
        subtitle: "Campaign strategy meets & leader briefings",
        description:
          "Acoustic privacy, theatre or round-table setup for 50 delegates, stage mic, and tea/refreshment hospitality.",
        capacity: "Up to 50 Guests",
        artworkUrl: "/banquet/02-occasions/corporate-invite.png",
        hallPreviewUrl: "/banquet/02-occasions/corporate-hall.png",
        whatsappTemplate: "Hello Porunai, I would like to enquire about hosting a Political / Community Meeting (50 seats).",
        sortOrder: 5,
        isVisible: true,
      },
    ],
  },
  packages: {
    heading: "An Invitation",
    highlightedText: "To Celebrate.",
    description:
      "Hover or tap an invitation envelope to reveal details for our single 50-guest multi-purpose celebration hall.",
    items: [
      {
        id: "intimate-50",
        name: "Social & Birthday Pass",
        subtitle: "Birthdays, family & friends get-togethers",
        description:
          "Exclusive half-day access to our 50-guest hall with tables, music PA system, and custom decor options.",
        guestCapacity: "Up to 50 Guests",
        startingPrice: 15000,
        priceVisible: true,
        duration: "Half-Day (5 Hours)",
        inclusions: [
          "Exclusive 50-guest hall access",
          "5 round dining tables (50 seats)",
          "Warm chandelier lighting & focal stage",
          "Wireless microphones & acoustic PA system",
          "Dedicated buffet & refreshment counter",
        ],
        envelopePreset: "intimate",
        frontSvgUrl: "/banquet/04-packages/intimate-front.svg",
        whatsappTemplate: "Hello Porunai, I am interested in the Social & Birthday Pass (50-Guest Hall).",
        isFeatured: false,
        sortOrder: 1,
        isVisible: true,
      },
      {
        id: "engagement-retirement",
        name: "Engagement & Milestone",
        subtitle: "Marriage engagements & retirement functions",
        description:
          "Complete ceremony & dining setup with stage florals, VIP elder seating, and curated catering support.",
        guestCapacity: "Up to 50 Guests",
        startingPrice: 18500,
        priceVisible: true,
        duration: "6 Hours / Full-Day Option",
        inclusions: [
          "Exclusive 50-guest hall + floral stage prep",
          "Cushioned VIP family lounge seating",
          "Plated or buffet banquet arrangement",
          "Acoustic PA, backdrop framing & photo corner",
          "Dedicated event coordinator",
        ],
        envelopePreset: "grand",
        frontSvgUrl: "/banquet/04-packages/grand-front.svg",
        whatsappTemplate: "Hello Porunai, I am interested in the Engagement & Milestone package (50-Guest Hall).",
        isFeatured: true,
        sortOrder: 2,
        isVisible: true,
      },
      {
        id: "meeting-campaign",
        name: "Meetings & Campaigns",
        subtitle: "Political campaigns, briefings & corporate meets",
        description:
          "Private sound-insulated hall arranged in theatre or boardroom style for 50 members with AV & tea service.",
        guestCapacity: "Up to 50 Guests",
        startingPrice: 14000,
        priceVisible: true,
        duration: "Half-Day / Full-Day",
        inclusions: [
          "Private theatre or conference layout (50 seats)",
          "Podium, wireless mics & 4K presentation screen",
          "High-speed 1 Gbps Wi-Fi for live sessions",
          "Artisan filter coffee, snacks & meal zone",
          "Reserved parking & discreet VIP entry",
        ],
        envelopePreset: "corporate",
        frontSvgUrl: "/banquet/04-packages/corporate-front.svg",
        whatsappTemplate: "Hello Porunai, I am interested in the Meetings & Campaigns package (50-Guest Hall).",
        isFeatured: false,
        sortOrder: 3,
        isVisible: true,
      },
    ],
  },
  gallery: {
    heading: "Beautiful Moments.",
    highlightedText: "Timeless Memories.",
    description:
      "Preview how our 50-guest hall adapts cleanly across personal milestones, family dinners, and official meets.",
    categories: ["All", "Birthdays", "Engagements", "Gatherings", "Corporate & Decor"],
    items: [
      {
        id: "gal-birthday",
        title: "Birthday & Milestone Evening",
        category: "Birthdays",
        imageUrl: "/banquet/05-gallery/birthday-hall.png",
        caption: "Warm festive lighting and stage styling for milestone birthdays and retirements.",
        altText: "Birthday milestone banquet setup",
        sortOrder: 1,
        isVisible: true,
      },
      {
        id: "gal-engagement",
        title: "Intimate Marriage Engagement",
        category: "Engagements",
        imageUrl: "/banquet/05-gallery/wedding-hall.png",
        caption: "Floral mandapam stage with jasmine accents and comfortable seating for 50 family guests.",
        altText: "Porunai Hall engagement setup",
        sortOrder: 2,
        isVisible: true,
      },
      {
        id: "gal-family",
        title: "Family & Friends Get-Together",
        category: "Gatherings",
        imageUrl: "/banquet/05-gallery/family.png",
        caption: "Welcoming round-table dining arranged for reunions, farewells, and private dinners.",
        altText: "Family gathering dining setup",
        sortOrder: 3,
        isVisible: true,
      },
      {
        id: "gal-reception",
        title: "Evening Dinner & Felicitation",
        category: "Gatherings",
        imageUrl: "/banquet/05-gallery/reception-hall.png",
        caption: "Candlelit banquet dining beneath golden chandeliers for 50 guests.",
        altText: "Evening banquet dining setup",
        sortOrder: 4,
        isVisible: true,
      },
      {
        id: "gal-corporate",
        title: "Political & Executive Briefing",
        category: "Corporate & Decor",
        imageUrl: "/banquet/05-gallery/corporate-hall.png",
        caption: "Private acoustic hall setup for political campaign strategy, team briefings, and awards.",
        altText: "Executive and political meeting setup",
        sortOrder: 5,
        isVisible: true,
      },
      {
        id: "gal-dessert",
        title: "Refreshment & Dessert Bar",
        category: "Corporate & Decor",
        imageUrl: "/banquet/05-gallery/dessert.png",
        caption: "Artisanal coffee and sweet counter styled neatly along the dining side.",
        altText: "Banquet dessert station",
        sortOrder: 6,
        isVisible: true,
      },
    ],
  },
  enquiry: {
    heading: "Let's Plan",
    highlightedText: "Your Celebration.",
    description:
      "Check live dates for our single 50-guest multi-purpose hall and send your details directly on WhatsApp.",
    whatsappNumber: "916381406998",
    ctaLabel: "Enquire on WhatsApp",
    advanceHorizonDays: 180,
    eventTypes: [
      "Birthday Party",
      "Marriage Engagement",
      "Retirement Function",
      "Family Get-Together",
      "Friends Get-Together",
      "Political Campaign / Meet",
      "Corporate / Team Event",
      "Other",
    ],
    sessions: [
      { id: "Morning", label: "Morning", time: "07:00 AM – 02:00 PM" },
      { id: "Evening", label: "Evening", time: "04:00 PM – 11:00 PM" },
      { id: "Full Day", label: "Full Day", time: "07:00 AM – 11:00 PM" },
    ],
    isVisible: true,
  },
  section_order: {
    order: [
      { key: "hero", label: "Hero — The Grand Reveal", isVisible: true },
      { key: "occasions", label: "Occasions (50 Guests)", isVisible: true },
      { key: "packages", label: "Invitation Envelopes", isVisible: true },
      { key: "gallery", label: "Event Gallery", isVisible: true },
      { key: "enquiry", label: "WhatsApp Enquiry & Availability", isVisible: true },
    ],
  },
};

async function ensureBanquetTableAndDefaults() {
  await query(`
    CREATE TABLE IF NOT EXISTS banquet_enquiries (
      id SERIAL PRIMARY KEY,
      customer_name VARCHAR(140) NOT NULL DEFAULT '',
      customer_phone VARCHAR(32) NOT NULL DEFAULT '',
      occasion VARCHAR(80) NOT NULL DEFAULT '',
      hall_name VARCHAR(120) NOT NULL DEFAULT '',
      event_date VARCHAR(32) NOT NULL DEFAULT '',
      session_label VARCHAR(64) NOT NULL DEFAULT '',
      guest_count INT NOT NULL DEFAULT 50,
      package_name VARCHAR(120) NOT NULL DEFAULT '',
      preferred_zone VARCHAR(120) NOT NULL DEFAULT '',
      preferred_setup VARCHAR(120) NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'New',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `).catch(() => {});

  const halls = [
    {
      name: "Porunai Multi-Purpose Hall",
      cap: 50,
      meta: {
        code: "porunai-hall-50",
        subtitle: "Single Multi-Purpose Celebration & Meeting Hall (50 Guests Max)",
        base_rate: 15000,
        exclusive: true,
        image_url: "/banquet/03-venue/03-dining-tables.png",
      },
    },
  ];

  // Ensure legacy banquet hall entries are deactivated so only one 50-guest hall exists
  await query(
    `UPDATE service_resources
     SET is_active = FALSE
     WHERE service_slug = 'banquet' AND name <> 'Porunai Multi-Purpose Hall'`
  ).catch(() => {});

  for (const h of halls) {
    await query(
      `INSERT INTO service_resources (service_slug, name, capacity, metadata_json, is_active)
       VALUES ('banquet', $1, $2, $3::jsonb, TRUE)
       ON CONFLICT (service_slug, name) DO UPDATE SET capacity = EXCLUDED.capacity, metadata_json = EXCLUDED.metadata_json, is_active = TRUE`,
      [h.name, h.cap, JSON.stringify(h.meta)]
    ).catch(() => {});
  }
}

// Table banquet_enquiries & hall resources are ensured centrally by ensureDbReady() in db/init.ts.

async function loadSectionsForPageKey(pageKey: string) {
  const { rows } = await query(
    `SELECT section_key, content_json, is_visible, updated_at
     FROM cms_sections
     WHERE page_key = $1
     ORDER BY section_key ASC`,
    [pageKey]
  );
  const sections: Record<string, unknown> = {};
  for (const row of rows) {
    sections[row.section_key] = {
      is_visible: row.is_visible !== false,
      updated_at: row.updated_at,
      ...(row.content_json || {}),
    };
  }
  return sections;
}

// Public aggregate bundle for /banquet and /banquet-hall
banquetCmsRouter.get("/cms/banquet", async (_req: Request, res: Response) => {
  try {
    const [published, hallsRes, pricingRes] = await Promise.all([
      loadSectionsForPageKey("banquet"),
      query(
        `SELECT id, service_slug, name, capacity, metadata_json, is_active
         FROM service_resources
         WHERE service_slug = 'banquet' AND is_active = TRUE
         ORDER BY capacity ASC, name ASC`
      ),
      query(`SELECT * FROM pricing_configs WHERE service_slug = 'banquet' LIMIT 1`),
    ]);

    const mergedSections: Record<string, unknown> = { ...published };
    delete mergedSections.venue_layout;
    for (const [key, defVal] of Object.entries(DEFAULT_BANQUET_SECTIONS)) {
      if (!mergedSections[key]) {
        mergedSections[key] = { is_visible: true, ...(defVal as Record<string, unknown>) };
      }
    }

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      sections: mergedSections,
      halls: hallsRes.rows,
      pricing: pricingRes.rows[0] || null,
    });
  } catch (err) {
    console.error("GET /api/cms/banquet failed:", err);
    res.status(500).json({ error: "Failed to load banquet CMS bundle." });
  }
});

// Admin: Load Draft & Published Banquet CMS + Halls + Enquiries + Reservations
banquetCmsRouter.get("/admin/cms/banquet", async (_req: Request, res: Response) => {
  try {
    await ensureBanquetTableAndDefaults();
    const [published, draftRaw, hallsRes, pricingRes, bookingsRes, enquiriesRes] = await Promise.all([
      loadSectionsForPageKey("banquet"),
      loadSectionsForPageKey("banquet_draft"),
      query(
        `SELECT id, service_slug, name, capacity, metadata_json, is_active
         FROM service_resources
         WHERE service_slug = 'banquet'
         ORDER BY capacity ASC, name ASC`
      ),
      query(`SELECT * FROM pricing_configs WHERE service_slug = 'banquet' LIMIT 1`),
      query(
        `SELECT id, ref_code, facility, item_title, customer_name, phone, date_label, slot_label, amount, status, created_at
         FROM bookings
         WHERE LOWER(facility) LIKE '%banquet%'
         ORDER BY created_at DESC
         LIMIT 100`
      ).catch(() => ({ rows: [] })),
      query(`SELECT * FROM banquet_enquiries ORDER BY created_at DESC LIMIT 100`).catch(() => ({
        rows: [],
      })),
    ]);

    const publishedWithDefaults: Record<string, unknown> = { ...published };
    for (const [key, defVal] of Object.entries(DEFAULT_BANQUET_SECTIONS)) {
      if (!publishedWithDefaults[key]) {
        publishedWithDefaults[key] = { is_visible: true, ...(defVal as Record<string, unknown>) };
      }
    }
    const draft = { ...publishedWithDefaults, ...draftRaw };

    res.json({
      published: publishedWithDefaults,
      draft,
      hasDraftChanges: Object.keys(draftRaw).length > 0,
      halls: hallsRes.rows,
      pricing: pricingRes.rows[0] || null,
      bookings: bookingsRes.rows,
      enquiries: enquiriesRes.rows,
    });
  } catch (err) {
    console.error("GET /api/admin/cms/banquet failed:", err);
    res.status(500).json({ error: "Failed to load admin banquet studio." });
  }
});

// Admin: Save Draft Section
banquetCmsRouter.put("/admin/cms/banquet/draft/:sectionKey", async (req: Request, res: Response) => {
  try {
    const { sectionKey } = req.params;
    const { content_json, is_visible = true } = req.body ?? {};
    if (!content_json || typeof content_json !== "object") {
      res.status(400).json({ error: "content_json object is required." });
      return;
    }

    const { rows } = await query(
      `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, updated_at)
       VALUES ('banquet_draft', $1, $2::jsonb, $3, NOW())
       ON CONFLICT (page_key, section_key) DO UPDATE
       SET content_json = EXCLUDED.content_json,
           is_visible = EXCLUDED.is_visible,
           updated_at = NOW()
       RETURNING *`,
      [sectionKey, JSON.stringify(content_json), Boolean(is_visible)]
    );

    res.json({ ok: true, section: rows[0] });
  } catch (err) {
    console.error("PUT /api/admin/cms/banquet/draft/:sectionKey failed:", err);
    res.status(500).json({ error: "Failed to save banquet draft." });
  }
});

// Admin: Publish Draft -> Published
banquetCmsRouter.post("/admin/cms/banquet/publish", async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const { sectionKey } = req.body ?? {};
    await client.query("BEGIN");

    const draftRes = sectionKey
      ? await client.query(
          `SELECT section_key, content_json, is_visible FROM cms_sections WHERE page_key = 'banquet_draft' AND section_key = $1`,
          [sectionKey]
        )
      : await client.query(
          `SELECT section_key, content_json, is_visible FROM cms_sections WHERE page_key = 'banquet_draft'`
        );

    for (const row of draftRes.rows) {
      await client.query(
        `INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, updated_at)
         VALUES ('banquet', $1, $2::jsonb, $3, NOW())
         ON CONFLICT (page_key, section_key) DO UPDATE
         SET content_json = EXCLUDED.content_json,
             is_visible = EXCLUDED.is_visible,
             updated_at = NOW()`,
        [row.section_key, JSON.stringify(row.content_json), row.is_visible !== false]
      );
    }

    if (sectionKey) {
      await client.query(`DELETE FROM cms_sections WHERE page_key = 'banquet_draft' AND section_key = $1`, [
        sectionKey,
      ]);
    } else {
      await client.query(`DELETE FROM cms_sections WHERE page_key = 'banquet_draft'`);
    }

    await client.query("COMMIT");
    res.json({ ok: true, publishedCount: draftRes.rows.length, publishedAt: new Date().toISOString() });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/admin/cms/banquet/publish failed:", err);
    res.status(500).json({ error: "Failed to publish banquet draft." });
  } finally {
    client.release();
  }
});

// Admin: Reset Draft
banquetCmsRouter.post("/admin/cms/banquet/reset-draft", async (_req: Request, res: Response) => {
  try {
    await query(`DELETE FROM cms_sections WHERE page_key = 'banquet_draft'`);
    res.json({ ok: true });
  } catch (err) {
    console.error("POST /api/admin/cms/banquet/reset-draft failed:", err);
    res.status(500).json({ error: "Failed to reset banquet draft." });
  }
});

// Public: Real Monthly & Per-Session Availability (Asia/Kolkata)
banquetCmsRouter.get("/banquet/availability", async (req: Request, res: Response) => {
  try {
    const month = String(req.query.month || new Date().toISOString().slice(0, 7)); // YYYY-MM
    const hallName = String(req.query.hallName || "").trim();

    const [bookingsRes, slotsRes] = await Promise.all([
      query(
        `SELECT item_title, date_label, slot_label, status
         FROM bookings
         WHERE LOWER(facility) LIKE '%banquet%'
           AND date_label LIKE $1
           AND status NOT IN ('Cancelled', 'Refunded')`,
        [`%${month}%`]
      ).catch(() => ({ rows: [] })),
      query(
        `SELECT slot_date::text as slot_date, start_time, end_time, is_academy_or_blocked, block_label, status
         FROM service_slots
         WHERE service_slug = 'banquet'
           AND to_char(slot_date, 'YYYY-MM') = $1
           AND status IN ('LOCKED', 'BOOKED', 'BLOCKED')`,
        [month]
      ).catch(() => ({ rows: [] })),
    ]);

    const byDate: Record<string, { morning: boolean; evening: boolean; fullDay: boolean; maintenance: boolean }> = {};

    const markSession = (dateIso: string, label: string, isMaint = false) => {
      if (!byDate[dateIso]) {
        byDate[dateIso] = { morning: true, evening: true, fullDay: true, maintenance: false };
      }
      if (isMaint) {
        byDate[dateIso].morning = false;
        byDate[dateIso].evening = false;
        byDate[dateIso].fullDay = false;
        byDate[dateIso].maintenance = true;
        return;
      }
      const l = label.toLowerCase();
      if (l.includes("full")) {
        byDate[dateIso].morning = false;
        byDate[dateIso].evening = false;
        byDate[dateIso].fullDay = false;
      } else if (l.includes("morning") || l.includes("07:00")) {
        byDate[dateIso].morning = false;
        byDate[dateIso].fullDay = false;
      } else if (l.includes("evening") || l.includes("04:00") || l.includes("16:00")) {
        byDate[dateIso].evening = false;
        byDate[dateIso].fullDay = false;
      }
    };

    for (const b of bookingsRes.rows) {
      if (hallName && b.item_title && !b.item_title.toLowerCase().includes(hallName.toLowerCase())) {
        continue;
      }
      const dateMatch = String(b.date_label || "").match(/\d{4}-\d{2}-\d{2}/);
      if (dateMatch) markSession(dateMatch[0], String(b.slot_label || "Full Day"));
    }

    for (const s of slotsRes.rows) {
      markSession(
        String(s.slot_date).slice(0, 10),
        String(s.start_time || ""),
        Boolean(s.is_academy_or_blocked || s.status === "BLOCKED")
      );
    }

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({ month, byDate });
  } catch (err) {
    console.error("GET /api/banquet/availability failed:", err);
    res.status(500).json({ error: "Failed to check banquet availability." });
  }
});

// Public: Record Explicit Banquet Enquiry (NOT a confirmed reservation)
banquetCmsRouter.post("/banquet/enquiry", async (req: Request, res: Response) => {
  try {
    await ensureBanquetTableAndDefaults();
    const {
      customerName = "",
      customerPhone = "",
      occasion = "",
      hallName = "",
      eventDate = "",
      sessionLabel = "",
      guestCount = 50,
      packageName = "",
      preferredZone = "",
      preferredSetup = "",
      notes = "",
    } = req.body ?? {};

    if (!String(customerPhone).trim()) {
      res.status(400).json({ error: "Mobile number is required for an enquiry." });
      return;
    }

    const { rows } = await query(
      `INSERT INTO banquet_enquiries
       (customer_name, customer_phone, occasion, hall_name, event_date, session_label, guest_count, package_name, preferred_zone, preferred_setup, notes, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'New')
       RETURNING *`,
      [
        String(customerName).trim(),
        String(customerPhone).trim(),
        String(occasion).trim(),
        String(hallName).trim(),
        String(eventDate).trim(),
        String(sessionLabel).trim(),
        Math.max(1, Number(guestCount) || 50),
        String(packageName).trim(),
        String(preferredZone).trim(),
        String(preferredSetup).trim(),
        String(notes).trim(),
      ]
    );

    res.status(201).json({ ok: true, enquiry: rows[0] });
  } catch (err) {
    console.error("POST /api/banquet/enquiry failed:", err);
    res.status(500).json({ error: "Failed to record banquet enquiry." });
  }
});

// Admin: Update Enquiry Status
banquetCmsRouter.patch("/admin/banquet/enquiries/:id", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body ?? {};
    const { rows } = await query(
      `UPDATE banquet_enquiries
       SET status = COALESCE($2, status),
           notes = COALESCE($3, notes),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, status ? String(status) : null, notes != null ? String(notes) : null]
    );
    res.json({ ok: true, enquiry: rows[0] });
  } catch (err) {
    console.error("PATCH /api/admin/banquet/enquiries/:id failed:", err);
    res.status(500).json({ error: "Failed to update enquiry." });
  }
});

// Admin: Manage Halls
banquetCmsRouter.post("/admin/banquet/resources", async (req: Request, res: Response) => {
  try {
    const { name, capacity = 50, metadata_json = {}, is_active = true } = req.body ?? {};
    if (!name) {
      res.status(400).json({ error: "Hall name is required." });
      return;
    }
    const { rows } = await query(
      `INSERT INTO service_resources (service_slug, name, capacity, metadata_json, is_active)
       VALUES ('banquet', $1, $2, $3::jsonb, $4)
       ON CONFLICT (service_slug, name) DO UPDATE
       SET capacity = EXCLUDED.capacity,
           metadata_json = EXCLUDED.metadata_json,
           is_active = EXCLUDED.is_active
       RETURNING *`,
      [String(name).trim(), Math.max(1, Number(capacity) || 50), JSON.stringify(metadata_json), Boolean(is_active)]
    );
    res.status(201).json({ ok: true, hall: rows[0] });
  } catch (err) {
    console.error("POST /api/admin/banquet/resources failed:", err);
    res.status(500).json({ error: "Failed to save hall." });
  }
});

import { BANQUET_MEDIA_DIR } from "../config/paths";
import { listUploadedMedia } from "../services/storage";

// Admin: Media Library for Banquet
banquetCmsRouter.get("/admin/banquet/media", async (_req: Request, res: Response) => {
  try {
    const baseDir = BANQUET_MEDIA_DIR;
    const uploadedItems = await listUploadedMedia();
    const items: Array<{ name: string; url: string; type: string; source: string }> = uploadedItems.map(
      (item) => ({
        name: item.name,
        url: item.url,
        type: item.type,
        source: item.source,
      })
    );

    const walk = (dir: string, urlPrefix: string, source: string) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full, `${urlPrefix}/${entry.name}`, source);
        } else if (/\.(png|jpe?g|webp|avif|svg|mp4|webm)$/i.test(entry.name)) {
          items.push({
            name: entry.name,
            url: `${urlPrefix}/${entry.name}`,
            type: /\.(mp4|webm)$/i.test(entry.name) ? "video" : "image",
            source,
          });
        }
      }
    };

    walk(baseDir, "/banquet", "built-in");
    res.json({ items });
  } catch (err) {
    console.error("GET /api/admin/banquet/media failed:", err);
    res.status(500).json({ error: "Failed to list banquet media." });
  }
});
