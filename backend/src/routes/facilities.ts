import { Router } from "express";
import { query } from "../db";

export const facilitiesRouter = Router();

facilitiesRouter.get("/facilities", async (req, res) => {
  try {
    const facilityKey = req.query.facility_key as string | undefined;
    const { rows } = facilityKey
      ? await query(`SELECT * FROM facility_items WHERE facility_key = $1 ORDER BY id ASC`, [facilityKey])
      : await query(`SELECT * FROM facility_items ORDER BY facility_key ASC, id ASC`);
    res.json({ items: rows });
  } catch (err) {
    console.error("GET /api/facilities failed:", err);
    res.status(500).json({ error: "Failed to fetch facilities" });
  }
});

facilitiesRouter.put("/facilities/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { title, subtitle, price, price_unit, is_visible, meta_json } = req.body ?? {};
    const { rows } = await query(
      `UPDATE facility_items
       SET title = COALESCE($1, title),
           subtitle = COALESCE($2, subtitle),
           price = COALESCE($3, price),
           price_unit = COALESCE($4, price_unit),
           is_visible = COALESCE($5, is_visible),
           meta_json = COALESCE($6::jsonb, meta_json),
           updated_at = NOW()
       WHERE id = $7
       RETURNING *`,
      [title, subtitle, price, price_unit, is_visible, meta_json ? JSON.stringify(meta_json) : null, id]
    );
    res.json({ item: rows[0] });
  } catch (err) {
    console.error("PUT /api/facilities failed:", err);
    res.status(500).json({ error: "Failed to update facility item" });
  }
});
