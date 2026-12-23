import { Router } from "express";
import { query } from "../db";

export const poolRouter = Router();

poolRouter.get("/pool/cms", async (_req, res) => {
  try {
    const { rows } = await query(`SELECT * FROM pool_cms_sections ORDER BY section_key ASC`);
    res.json({ sections: rows });
  } catch (err) {
    console.error("GET /api/pool/cms failed:", err);
    res.status(500).json({ error: "Failed to fetch pool CMS" });
  }
});

poolRouter.put("/pool/cms/:sectionKey", async (req, res) => {
  try {
    const { sectionKey } = req.params;
    if(req.body?.status==="draft"){res.status(409).json({error:"Use the private draft editor."});return}
    const { is_visible = true, content_json = {} } = req.body ?? {};
    const { rows } = await query(
      `INSERT INTO pool_cms_sections (section_key, is_visible, content_json, updated_at)
       VALUES ($1, $2, $3::jsonb, NOW())
       ON CONFLICT (section_key)
       DO UPDATE SET is_visible = EXCLUDED.is_visible, content_json = EXCLUDED.content_json, updated_at = NOW()
       RETURNING *`,
      [sectionKey, Boolean(is_visible), JSON.stringify(content_json)]
    );
    res.json({ section: rows[0] });
  } catch (err) {
    console.error("PUT /api/pool/cms failed:", err);
    res.status(500).json({ error: "Failed to save pool CMS" });
  }
});

poolRouter.get("/pool/slots", async (_req, res) => {
  try {
    const [slotsRes, blocksRes] = await Promise.all([
      query(`SELECT * FROM pool_slots ORDER BY id ASC`),
      query(`SELECT * FROM pool_academy_blocks ORDER BY id DESC`),
    ]);
    res.json({ slots: slotsRes.rows, academy_blocks: blocksRes.rows });
  } catch (err) {
    console.error("GET /api/pool/slots failed:", err);
    res.status(500).json({ error: "Failed to fetch pool slots" });
  }
});

poolRouter.post("/pool/academy-blocks", async (req, res) => {
  try {
    const { batch_name, days_pattern, start_time, end_time, lanes } = req.body ?? {};
    const { rows } = await query(
      `INSERT INTO pool_academy_blocks (batch_name, days_pattern, start_time, end_time, lanes, is_active)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       RETURNING *`,
      [batch_name, days_pattern, start_time, end_time, lanes]
    );
    res.status(201).json({ block: rows[0] });
  } catch (err) {
    console.error("POST /api/pool/academy-blocks failed:", err);
    res.status(500).json({ error: "Failed to create academy block" });
  }
});

poolRouter.get("/pool/pricing", async (_req, res) => {
  try {
    const { rows } = await query(`SELECT * FROM pool_pricing_config ORDER BY id DESC LIMIT 1`);
    res.json({ pricing: rows[0] || { base_rate: 300, peak_rate: 350, pass_rate: 2400, gst_mode: "INCLUSIVE", gst_percent: 18 } });
  } catch (err) {
    console.error("GET /api/pool/pricing failed:", err);
    res.status(500).json({ error: "Failed to fetch pool pricing" });
  }
});

poolRouter.put("/pool/pricing", async (req, res) => {
  try {
    const { base_rate = 300, peak_rate = 350, pass_rate = 2400, gst_mode = "INCLUSIVE", gst_percent = 18 } = req.body ?? {};
    const { rows } = await query(
      `INSERT INTO pool_pricing_config (base_rate, peak_rate, pass_rate, gst_mode, gst_percent, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       RETURNING *`,
      [base_rate, peak_rate, pass_rate, gst_mode, gst_percent]
    );
    res.json({ pricing: rows[0] });
  } catch (err) {
    console.error("PUT /api/pool/pricing failed:", err);
    res.status(500).json({ error: "Failed to update pool pricing" });
  }
});

poolRouter.get("/pool/bookings", async (_req, res) => {
  try {
    const { rows } = await query(`SELECT * FROM pool_bookings ORDER BY created_at DESC LIMIT 100`);
    res.json({ bookings: rows });
  } catch (err) {
    console.error("GET /api/pool/bookings failed:", err);
    res.status(500).json({ error: "Failed to fetch pool bookings" });
  }
});

poolRouter.post("/pool/bookings", async (req, res) => {
  try {
    const { swimmer_name, phone, swimmers_count = 1, total_amount = 300, gst_amount = 0, whatsapp_delivery_mode = "AUTO" } = req.body ?? {};
    const booking_ref = `POR-POO-${Math.floor(100000 + Math.random() * 900000)}`;
    const qr_code_token = `QR-POOL-${Date.now().toString(36).toUpperCase()}`;
    const whatsapp_status = whatsapp_delivery_mode === "AUTO" ? "SENT" : "MANUAL_PENDING";
    const { rows } = await query(
      `INSERT INTO pool_bookings (booking_ref, swimmer_name, phone, swimmers_count, total_amount, gst_amount, qr_code_token, whatsapp_delivery_mode, whatsapp_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [booking_ref, swimmer_name, phone, swimmers_count, total_amount, gst_amount, qr_code_token, whatsapp_delivery_mode, whatsapp_status]
    );
    res.status(201).json({ booking: rows[0] });
  } catch (err) {
    console.error("POST /api/pool/bookings failed:", err);
    res.status(500).json({ error: "Failed to create pool booking" });
  }
});

poolRouter.post("/pool/bookings/:token/verify-qr", async (req, res) => {
  try {
    const { token } = req.params;
    const { rows } = await query(
      `UPDATE pool_bookings SET qr_checked_in = TRUE WHERE qr_code_token = $1 AND qr_checked_in = FALSE RETURNING *`,
      [token]
    );
    if (rows.length === 0) {
      res.status(409).json({ error: "QR token invalid or already checked in" });
      return;
    }
    res.json({ booking: rows[0] });
  } catch (err) {
    console.error("POST /api/pool/bookings/:token/verify-qr failed:", err);
    res.status(500).json({ error: "QR verification failed" });
  }
});

poolRouter.get("/pool/members", async (_req, res) => {
  try {
    const { rows } = await query(`SELECT * FROM pool_members ORDER BY created_at DESC LIMIT 100`);
    res.json({ members: rows });
  } catch (err) {
    console.error("GET /api/pool/members failed:", err);
    res.status(500).json({ error: "Failed to fetch pool members" });
  }
});

poolRouter.get("/pool/ledger", async (_req, res) => {
  try {
    const { rows } = await query(`SELECT * FROM pool_ledger ORDER BY recorded_at DESC LIMIT 100`);
    res.json({ ledger: rows });
  } catch (err) {
    console.error("GET /api/pool/ledger failed:", err);
    res.status(500).json({ error: "Failed to fetch pool ledger" });
  }
});

poolRouter.post("/pool/ledger", async (req, res) => {
  try {
    const { entry_type, category, amount, notes = "" } = req.body ?? {};
    const { rows } = await query(
      `INSERT INTO pool_ledger (entry_type, category, amount, notes) VALUES ($1, $2, $3, $4) RETURNING *`,
      [entry_type, category, amount, notes]
    );
    res.status(201).json({ entry: rows[0] });
  } catch (err) {
    console.error("POST /api/pool/ledger failed:", err);
    res.status(500).json({ error: "Failed to record pool ledger entry" });
  }
});
