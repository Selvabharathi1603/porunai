import { Router } from "express";
import { query } from "../db";
import { isFacilityVisitOnly, VISIT_ONLY_ERROR_BODY } from "../services/facilityCapabilities";

export const bookingsRouter = Router();

// Bookings & Live Activity
bookingsRouter.get("/bookings", async (_req, res) => {
  try {
    const { rows } = await query(`SELECT * FROM bookings ORDER BY created_at DESC LIMIT 100`);
    res.json({ bookings: rows });
  } catch (err) {
    console.error("GET /api/bookings failed:", err);
    res.status(500).json({ error: "Failed to fetch bookings" });
  }
});

bookingsRouter.post("/bookings", async (req, res) => {
  try {
    const { ref_code, facility, item_title, customer_name, phone, date_label, slot_label, amount = 0, status = "Confirmed" } = req.body ?? {};
    if (await isFacilityVisitOnly(String(facility || ""))) {
      res.status(400).json(VISIT_ONLY_ERROR_BODY);
      return;
    }
    const { rows } = await query(
      `INSERT INTO bookings (ref_code, facility, item_title, customer_name, phone, date_label, slot_label, amount, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [ref_code, facility, item_title, customer_name, phone, date_label, slot_label, amount, status]
    );
    res.status(201).json({ booking: rows[0] });
  } catch (err) {
    console.error("POST /api/bookings failed:", err);
    res.status(500).json({ error: "Failed to create booking" });
  }
});

// Idempotent Split-Bill Creation
bookingsRouter.post("/splits", async (req, res) => {
  try {
    const {
      idempotency_key,
      sport = "football",
      total_fee,
      player_count,
      paid_count = 0,
    } = req.body ?? {};

    if (!idempotency_key || typeof total_fee !== "number" || typeof player_count !== "number" || player_count < 1) {
      res.status(400).json({ error: "Invalid split payload" });
      return;
    }

    const exact_share = Number((total_fee / player_count).toFixed(2));
    const rounded_share = Math.ceil(total_fee / player_count);

    const { rows } = await query(
      `INSERT INTO turf_splits (idempotency_key, sport, total_fee, player_count, exact_share, rounded_share, paid_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (idempotency_key) DO UPDATE SET paid_count = EXCLUDED.paid_count
       RETURNING *`,
      [idempotency_key, sport, total_fee, player_count, exact_share, rounded_share, paid_count]
    );

    res.status(201).json({ split: rows[0] });
  } catch (err) {
    console.error("POST /api/splits failed:", err);
    res.status(500).json({ error: "Failed to save split" });
  }
});

// Open Spots List + Idempotent Create + Atomic Conditional Join
bookingsRouter.get("/open-spots", async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT * FROM turf_open_spots ORDER BY created_at DESC LIMIT 50`
    );
    res.json({ spots: rows });
  } catch (err) {
    console.error("GET /api/open-spots failed:", err);
    res.status(500).json({ error: "Failed to fetch open spots" });
  }
});

bookingsRouter.post("/open-spots", async (req, res) => {
  try {
    const {
      idempotency_key,
      match_title,
      sport,
      host_name,
      time_slot,
      per_head_fee,
      needed_role,
      skill_level = "Intermediate",
      spots_open = 1,
      note = "",
    } = req.body ?? {};

    if (!match_title || !sport || !host_name || !needed_role) {
      res.status(400).json({ error: "Missing required open-spot fields" });
      return;
    }

    const key = idempotency_key || `spot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const { rows } = await query(
      `INSERT INTO turf_open_spots (idempotency_key, match_title, sport, host_name, time_slot, per_head_fee, needed_role, skill_level, spots_open, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (idempotency_key) DO NOTHING
       RETURNING *`,
      [key, match_title, sport, host_name, time_slot, per_head_fee, needed_role, skill_level, spots_open, note]
    );

    if (rows.length === 0) {
      const existing = await query(`SELECT * FROM turf_open_spots WHERE idempotency_key = $1 LIMIT 1`, [key]);
      res.status(200).json({ spot: existing.rows[0] });
      return;
    }

    res.status(201).json({ spot: rows[0] });
  } catch (err) {
    console.error("POST /api/open-spots failed:", err);
    res.status(500).json({ error: "Failed to create open spot" });
  }
});

bookingsRouter.post("/open-spots/:id/join", async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await query(
      `UPDATE turf_open_spots
       SET spots_open = spots_open - 1
       WHERE id = $1 AND spots_open > 0
       RETURNING *`,
      [id]
    );

    if (rows.length === 0) {
      const exists = await query(`SELECT id, spots_open FROM turf_open_spots WHERE id = $1 LIMIT 1`, [id]);
      if (exists.rows.length === 0) {
        res.status(404).json({ error: "Open spot not found" });
        return;
      }
      res.status(409).json({ error: "That last spot was just claimed by another player." });
      return;
    }

    res.json({ spot: rows[0] });
  } catch (err) {
    console.error("POST /api/open-spots/:id/join failed:", err);
    res.status(500).json({ error: "Failed to reserve spot" });
  }
});
