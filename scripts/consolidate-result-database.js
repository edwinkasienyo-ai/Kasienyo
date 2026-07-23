"use strict";
/** Keep one result-database row per official batch_number (latest sync). */
const mysql = require("mysql2/promise");

const OFFICIAL = ["26-27-01-ET-ALL-001", "26-27-02-HS-9-001"];

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "iims_school_system"
  });

  const [instRows] = await c.query(
    `SELECT id FROM institutions WHERE institution_code = '042/CS/001' OR LOWER(institution_name) LIKE '%joel omino%' LIMIT 1`
  );
  const institutionId = Number(instRows[0]?.id || 3);

  let deleted = 0;
  let updated = 0;
  for (const batchNumber of OFFICIAL) {
    const [rows] = await c.query(
      `SELECT id, batch_id, synced_at FROM exam_result_database
       WHERE institution_id = ? AND batch_number = ?
       ORDER BY synced_at DESC`,
      [institutionId, batchNumber]
    );
    if (!rows.length) continue;
    const keep = rows[0];
    const [batchRow] = await c.query(
      `SELECT id FROM exam_batch_numbers
       WHERE institution_id = ? AND batch_number = ? AND status = 'active'
       ORDER BY id DESC LIMIT 1`,
      [institutionId, batchNumber]
    );
    const canonicalBatchId = Number(batchRow[0]?.id || keep.batch_id);
    if (canonicalBatchId && canonicalBatchId !== Number(keep.batch_id)) {
      await c.query(
        `UPDATE exam_result_database SET batch_id = ? WHERE id = ?`,
        [canonicalBatchId, keep.id]
      );
      updated += 1;
    }
    const staleIds = rows.slice(1).map((r) => r.id);
    if (staleIds.length) {
      await c.query(
        `DELETE FROM exam_result_database WHERE institution_id = ? AND id IN (?)`,
        [institutionId, staleIds]
      );
      deleted += staleIds.length;
    }
  }

  const [remaining] = await c.query(
    `SELECT id, batch_number, synced_at FROM exam_result_database WHERE institution_id = ? ORDER BY batch_number, synced_at DESC`,
    [institutionId]
  );
  console.log(JSON.stringify({ institutionId, deleted, updated, remaining }, null, 2));
  await c.end();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
