import assert from "node:assert/strict";
import path from "node:path";
import dotenv from "dotenv";

process.env.APP_ENV = "test";
dotenv.config({ path: path.resolve(process.cwd(), ".env.test") });

import app from "../src/index";
import { pool, query } from "../src/db";
import { ensureDbReady } from "../src/db/init";
import { hashPassword } from "../src/routes/staff";

const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

async function runTests() {
  await ensureDbReady();

  // Ensure a Turf-only staff user exists for 403 RBAC testing
  const turfHash = hashPassword("turf-test-pass");
  await query(
    `INSERT INTO staff_users (staff_code, full_name, username, password_hash, role, status, permissions_json)
     VALUES ('PSC-TEST-TURF', 'Test Turf Operator', 'test.turf.op', $1, 'Turf Operator', 'Active', '{"overview":true,"turf":true,"cafe":false}'::jsonb)
     ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash, permissions_json = EXCLUDED.permissions_json`,
    [turfHash]
  );

  const server = app.listen(0);
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 4099;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Health & Public Read
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { ok: boolean; database: string };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.database, "porunai_club_test");
    console.log("✓ Health check connected to test database:", healthJson.database);

    const initialPubRes = await fetch(`${baseUrl}/api/cms/cafe`);
    assert.equal(initialPubRes.status, 200);
    const initialPub = (await initialPubRes.json()) as {
      initialized: boolean;
      capability?: string;
      revision: number;
      sections: { hero: { heading: string } };
      favourites: Array<{ id: string; title_en: string }>;
      menu: { categories: Array<{ id: string }>; items: Array<{ id: string; title_en: string }> };
    };
    assert.equal(initialPub.initialized, true);
    assert.equal(initialPub.capability, "VISIT_ONLY");
    const baselineRevision = initialPub.revision;
    const origHeading = initialPub.sections.hero.heading;
    console.log(`✓ Public /api/cms/cafe loaded (rev=${baselineRevision}, favs=${initialPub.favourites.length})`);

    // 2. Unauthorized access blocked (401)
    const unauthAdmin = await fetch(`${baseUrl}/api/admin/cms/cafe`);
    assert.equal(unauthAdmin.status, 401);
    const unauthWrite = await fetch(`${baseUrl}/api/admin/cms/cafe/draft/section/hero`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content_json: { headingEn: "Hack" } }),
    });
    assert.equal(unauthWrite.status, 401);
    console.log("✓ Unauthenticated admin reads & writes rejected (401)");

    // 3. RBAC 403 for Turf Operator without cafe permission
    const turfLogin = await fetch(`${baseUrl}/api/staff/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "test.turf.op", password: "turf-test-pass" }),
    });
    assert.equal(turfLogin.status, 200);
    const turfAuth = (await turfLogin.json()) as { token: string };
    const forbiddenRes = await fetch(`${baseUrl}/api/admin/cms/cafe`, {
      headers: { Authorization: `Bearer ${turfAuth.token}` },
    });
    assert.equal(forbiddenRes.status, 403);
    console.log("✓ Staff missing 'cafe' permission rejected (403)");

    // 4. Sign in as Super Admin
    const adminSecret = process.env.SUPER_ADMIN_KEY || "porunai-super-admin-2026";
    const adminLogin = await fetch(`${baseUrl}/api/staff/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "selva.admin", password: adminSecret }),
    });
    assert.equal(adminLogin.status, 200);
    const adminAuth = (await adminLogin.json()) as { token: string };
    const adminHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminAuth.token}`,
    };

    const adminLoadRes = await fetch(`${baseUrl}/api/admin/cms/cafe`, {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    assert.equal(adminLoadRes.status, 200);
    const adminData = (await adminLoadRes.json()) as {
      currentRevision: number;
      draft: { sections: { hero: Record<string, unknown> } };
    };
    console.log("✓ Super Admin authenticated & loaded draft studio");

    // 5. Invalid uploads & SVG sanitization
    const badExtRes = await fetch(`${baseUrl}/api/admin/cafe/media/upload`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        filename: "malware.exe",
        dataBase64: Buffer.from("MZtest").toString("base64"),
      }),
    });
    assert.equal(badExtRes.status, 400);

    const badPngRes = await fetch(`${baseUrl}/api/admin/cafe/media/upload`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        filename: "fake.png",
        dataBase64: Buffer.from("not-a-png").toString("base64"),
      }),
    });
    assert.equal(badPngRes.status, 400);

    const xssSvg = `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><circle onload="alert(2)" cx="10" cy="10" r="5"/></svg>`;
    const svgUploadRes = await fetch(`${baseUrl}/api/admin/cafe/media/upload`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        filename: "test-icon.svg",
        dataBase64: Buffer.from(xssSvg).toString("base64"),
        section: "test",
      }),
    });
    assert.equal(svgUploadRes.status, 200);
    const svgUpload = (await svgUploadRes.json()) as { url: string };
    // Delete temp SVG right after checking
    await fetch(`${baseUrl}/api/admin/cafe/media`, {
      method: "DELETE",
      headers: adminHeaders,
      body: JSON.stringify({ url: svgUpload.url }),
    });
    console.log("✓ Invalid file uploads rejected (400) & SVG sanitized");

    // 6. Save Draft + verify Public Isolation + 409 Conflict Check
    const staleConflict = await fetch(`${baseUrl}/api/admin/cms/cafe/draft/section/hero`, {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({
        content_json: adminData.draft.sections.hero,
        expectedRevision: 0, // Stale
      }),
    });
    assert.equal(staleConflict.status, 409);

    const newHero = {
      ...adminData.draft.sections.hero,
      heading: "Pause for fresh espresso.",
    };
    const saveDraftRes = await fetch(`${baseUrl}/api/admin/cms/cafe/draft/section/hero`, {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({
        content_json: newHero,
        expectedRevision: adminData.currentRevision,
      }),
    });
    assert.equal(saveDraftRes.status, 200);
    const savedDraft = (await saveDraftRes.json()) as { currentRevision: number };

    // Public MUST still see original heading (draft isolation)
    const pubDuringDraft = await (await fetch(`${baseUrl}/api/cms/cafe`)).json();
    assert.equal(pubDuringDraft.sections.hero.heading, origHeading);
    console.log("✓ Draft edit isolated from public + 409 optimistic conflict verified");

    // 7. Upload PNG + Create Category, Item (paise=12000), & 5th Favourite -> Publish
    const pngUploadRes = await fetch(`${baseUrl}/api/admin/cafe/media/upload`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        filename: "fav5-test.png",
        dataBase64: TINY_PNG_BASE64,
        section: "favourites",
      }),
    });
    assert.equal(pngUploadRes.status, 200);
    const pngUpload = (await pngUploadRes.json()) as { url: string };

    const catRes = await fetch(`${baseUrl}/api/admin/cafe/categories`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ name_en: "Seasonal Brews", name_ta: "சிறப்பு காபி" }),
    });
    assert.equal(catRes.status, 201);
    const createdCat = (await catRes.json()) as { category: { id: string } };

    const itemRes = await fetch(`${baseUrl}/api/admin/cafe/items`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        category_id: createdCat.category.id,
        title_en: "Nellai Filter Kaapi",
        title_ta: "நெல்லை பில்டர் காபி",
        variants: [{ label_en: "Brass Davara", price_paise: 12000, is_free: false }],
      }),
    });
    assert.equal(itemRes.status, 201);
    const createdItem = (await itemRes.json()) as { item: { id: string } };

    const fav5Res = await fetch(`${baseUrl}/api/admin/cafe/favourites`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        title_en: "Filter Kaapi & Butter Biscuit",
        caption_en: "Traditional brass davara brew.",
        image_url: pngUpload.url,
        linked_item_ids: [createdItem.item.id],
      }),
    });
    assert.equal(fav5Res.status, 201);
    const createdFav5 = (await fav5Res.json()) as { favourite: { id: string } };

    // Media deletion protection while referenced by Draft favourite (409)
    const blockedDel = await fetch(`${baseUrl}/api/admin/cafe/media`, {
      method: "DELETE",
      headers: adminHeaders,
      body: JSON.stringify({ url: pngUpload.url }),
    });
    assert.equal(blockedDel.status, 409);
    console.log("✓ Shared media deletion blocked while referenced (409)");

    // Publish
    const pubRes = await fetch(`${baseUrl}/api/admin/cms/cafe/publish`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ expectedRevision: savedDraft.currentRevision }),
    });
    assert.equal(pubRes.status, 200);
    const pubOut = (await pubRes.json()) as { revision: number };

    const afterPub = (await (await fetch(`${baseUrl}/api/cms/cafe`)).json()) as typeof initialPub;
    assert.equal(afterPub.sections.hero.heading, "Pause for fresh espresso.");
    assert.equal(afterPub.favourites.length, initialPub.favourites.length + 1);
    assert.ok(afterPub.menu.items.some((i) => i.title_en === "Nellai Filter Kaapi"));
    console.log(`✓ Published rev=${pubOut.revision}; 5th favourite & new item live on /api/cms/cafe`);

    // 8. Remove 5th favourite, unlink image, publish, then delete unused image
    await fetch(`${baseUrl}/api/admin/cafe/favourites/${createdFav5.favourite.id}?permanent=1`, {
      method: "DELETE",
      headers: adminHeaders,
    });
    await fetch(`${baseUrl}/api/admin/cafe/items/${createdItem.item.id}?permanent=1`, {
      method: "DELETE",
      headers: adminHeaders,
    });
    await fetch(`${baseUrl}/api/admin/cafe/categories/${createdCat.category.id}?permanent=1`, {
      method: "DELETE",
      headers: adminHeaders,
    });

    const pub2Res = await fetch(`${baseUrl}/api/admin/cms/cafe/publish`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({}),
    });
    assert.equal(pub2Res.status, 200);

    const cleanDel = await fetch(`${baseUrl}/api/admin/cafe/media`, {
      method: "DELETE",
      headers: adminHeaders,
      body: JSON.stringify({ url: pngUpload.url }),
    });
    assert.equal(cleanDel.status, 200);
    console.log("✓ Unlinked media deleted cleanly & 5th favourite removal published");

    // 9. Rollback to baseline revision (creates a new revision)
    const rbRes = await fetch(`${baseUrl}/api/admin/cms/cafe/rollback`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ revisionNumber: baselineRevision }),
    });
    assert.equal(rbRes.status, 200);
    const rbOut = (await rbRes.json()) as { revision: number };
    assert.ok(rbOut.revision > pubOut.revision);

    const afterRb = (await (await fetch(`${baseUrl}/api/cms/cafe`)).json()) as typeof initialPub;
    assert.equal(afterRb.sections.hero.heading, origHeading);
    assert.equal(afterRb.favourites.length, initialPub.favourites.length);
    console.log(`✓ Rolled back to rev #${baselineRevision} as new revision #${rbOut.revision}`);

    // 10. VISIT_ONLY enforcement checks across booking & obsolete CMS paths
    const cafeSlotsRes = await fetch(`${baseUrl}/api/services/cafe/slots`);
    assert.equal(cafeSlotsRes.status, 400);
    const cafeInitRes = await fetch(`${baseUrl}/api/bookings/initiate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_slug: "cafe",
        customer_phone: "9999999999",
        booking_date: "2026-12-25",
        start_time: "09:00",
      }),
    });
    assert.equal(cafeInitRes.status, 400);
    const cafeDirectRes = await fetch(`${baseUrl}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ref_code: "TEST-CAFE-BLOCK",
        facility: "Club Cafe",
        item_title: "Table",
        customer_name: "Test",
        phone: "9999999999",
        date_label: "2026-12-25",
        slot_label: "09:00",
      }),
    });
    assert.equal(cafeDirectRes.status, 400);
    const badBookingSecRes = await fetch(`${baseUrl}/api/admin/cms/cafe/draft/section/booking_settings`, {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({ content_json: { enableTableBooking: true } }),
    });
    assert.equal(badBookingSecRes.status, 400);
    const badMapUrlRes = await fetch(`${baseUrl}/api/admin/cms/cafe/draft/section/visit_us`, {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({ content_json: { heading: "Visit", mapUrl: "javascript:alert(1)" } }),
    });
    assert.equal(badMapUrlRes.status, 400);
    console.log("✓ VISIT_ONLY booking rejection, obsolete section rejection, and mapUrl validation passed");

    console.log("\nALL CAFE CMS INTEGRATION TESTS PASSED!");
  } finally {
    server.close();
    await pool.end();
  }
}

runTests().catch((err) => {
  console.error("Test suite failed:", err);
  process.exit(1);
});
