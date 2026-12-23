import { Router } from "express";
import { pool, query } from "../db";
import {
  AuthenticatedStaff,
  requireStaffPermission,
} from "../middleware/staffAuth";
export const managePool = Router();
const path = "/admin/pool/editor";
const versions = "porunai_internal.pool_versions";
const sections = [
  "hero",
  "cleaning",
  "trust",
  "booking",
  "academy",
  "helpMeChoose",
  "coaches",
  "finalCta",
  "visibility",
];
managePool.get(path, requireStaffPermission("pool"), async (req, res) => {
  const { rows } = await query(
    `select version,editor,published,created_at from ${versions} order by version desc limit 25`,
  );
  const v = req.query.version || rows[0]?.version;
  const snapshot = v
    ? (await query(`select snapshot from ${versions} where version=$1`, [v]))
        .rows[0]?.snapshot
    : null;
  const live = await query(
    "select section_key,content_json,is_visible from pool_cms_sections order by updated_at",
  );
  res.json({
    history: rows,
    version: rows[0]?.version || "0",
    snapshot,
    live: live.rows,
  });
});
managePool.put(path, requireStaffPermission("pool"), async (req, res) => {
  const { snapshot, version, publish } = req.body;
  if (
    !snapshot ||
    !sections.every((k) => typeof snapshot.visibility?.[k] === "boolean") ||
    !Array.isArray(snapshot.sectionOrder) ||
    typeof publish !== "boolean"
  ) {
    res.status(400).json({ error: "Incomplete pool content" });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(
      "lock table porunai_internal.pool_versions in share row exclusive mode",
    );
    const current =
      (await client.query(`select max(version) v from ${versions}`)).rows[0]
        .v || "0";
    if (version !== current) {
      await client.query("rollback");
      res
        .status(409)
        .json({ error: "Another editor saved changes. Reload before saving." });
      return;
    }
    const editor = (req as typeof req & { staffUser: AuthenticatedStaff })
      .staffUser.username;
    const saved = await client.query(
      `insert into ${versions}(snapshot,editor,published) values($1,$2,$3) returning version`,
      [snapshot, editor, publish],
    );
    if (publish)
      for (const key of sections) {
        await client.query(
          `insert into pool_cms_sections(section_key,is_visible,content_json,updated_at) values($1,$2,$3,now())
 on conflict(section_key) do update set is_visible=excluded.is_visible,content_json=pool_cms_sections.content_json||excluded.content_json,updated_at=now()`,
          [key, snapshot.visibility[key], snapshot],
        );
      }
    await client.query("commit");
    res.json(saved.rows[0]);
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
});
