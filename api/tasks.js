import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.POSTGRES_URL || process.env.DATABASE_URL,
  ssl: process.env.POSTGRES_URL || process.env.DATABASE_URL ? { rejectUnauthorized: false } : false,
});

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "sankalpa-admin";

async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS work_items (
      id TEXT PRIMARY KEY,
      sl_no TEXT NOT NULL,
      description TEXT NOT NULL,
      owner TEXT NOT NULL,
      status TEXT NOT NULL,
      target_date TEXT,
      date_label TEXT NOT NULL,
      category TEXT NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
}

function isAuthorized(req) {
  const auth = req.headers["x-admin-token"] || "";
  return auth === ADMIN_PASSWORD;
}

export default async function handler(req, res) {
  try {
    await ensureTable();

    if (req.method === "GET") {
      const { rows } = await pool.query(
        `SELECT id, sl_no AS "slNo", description, owner, status, target_date AS "targetDate", date_label AS "dateLabel", category
         FROM work_items ORDER BY updated_at DESC`
      );
      return res.status(200).json({ items: rows });
    }

    if (!isAuthorized(req)) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if (req.method === "POST") {
      const body = req.body || {};
      // Support bulk seed if items array is passed and table is empty
      if (Array.isArray(body.seedItems)) {
        const { rows } = await pool.query("SELECT COUNT(*)::int AS cnt FROM work_items");
        if (rows[0].cnt === 0) {
          for (const item of body.seedItems) {
            await pool.query(
              `INSERT INTO work_items (id, sl_no, description, owner, status, target_date, date_label, category)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (id) DO NOTHING`,
              [item.id, item.slNo, item.description, item.owner, item.status, item.targetDate || null, item.dateLabel, item.category]
            );
          }
        }
        return res.status(200).json({ ok: true });
      }

      const { id, slNo, description, owner, status, targetDate, dateLabel, category } = body;
      const itemId = id || `task-${Date.now()}`;
      await pool.query(
        `INSERT INTO work_items (id, sl_no, description, owner, status, target_date, date_label, category)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [itemId, slNo, description, owner, status, targetDate || null, dateLabel, category]
      );
      return res.status(201).json({ ok: true, id: itemId });
    }

    if (req.method === "PUT") {
      const { id, slNo, description, owner, status, targetDate, dateLabel, category } = req.body || {};
      await pool.query(
        `UPDATE work_items
         SET sl_no = $2, description = $3, owner = $4, status = $5, target_date = $6, date_label = $7, category = $8, updated_at = NOW()
         WHERE id = $1`,
        [id, slNo, description, owner, status, targetDate || null, dateLabel, category]
      );
      return res.status(200).json({ ok: true });
    }

    if (req.method === "DELETE") {
      const id = req.query.id || (req.body && req.body.id);
      await pool.query("DELETE FROM work_items WHERE id = $1", [id]);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    console.error("API error:", err);
    return res.status(500).json({ error: err.message });
  }
}
