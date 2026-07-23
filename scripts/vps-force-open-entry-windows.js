"use strict";
/** Force-open marks entry windows for Joel Omino (inst 3) and Wanyama (inst 4). */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const mysql = require("mysql2/promise");

function eatNowMysql() {
  const d = new Date();
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
  }).formatToParts(d);
  const p = (t) => fmt.find((x) => x.type === t)?.value || "00";
  return `${p("year")}-${p("month")}-${p("day")} ${p("hour")}:${p("minute")}:${p("second")}`;
}

function endDateMysql() {
  return "2026-07-31 23:59:00";
}

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system"
  });
  const institutionIds = [3, 4];
  const start = eatNowMysql();
  const end = endDateMysql();
  const openedAt = new Date().toISOString();

  const [batches] = await c.query(
    `SELECT id, institution_id, batch_number, status, batch_json
     FROM exam_batch_numbers
     WHERE institution_id IN (?, ?) AND status != 'archived'
     ORDER BY institution_id, id`,
    institutionIds
  );

  for (const row of batches) {
    let bj = row.batch_json;
    if (typeof bj === "string") {
      try { bj = JSON.parse(bj); } catch (_) { bj = {}; }
    }
    bj = bj || {};
    const prev = bj.entry_window || {};
    if (prev.active === false && prev.closed_at) {
      console.log(`SKIP inst ${row.institution_id} batch ${row.id} (${row.batch_number}) — explicitly closed`);
      continue;
    }
    bj.entry_window = {
      ...prev,
      start: prev.start || start,
      end: prev.end || end,
      active: true,
      opened_at: prev.opened_at || openedAt,
      closed_at: null
    };
    await c.query(
      `UPDATE exam_batch_numbers SET batch_json = ?, updated_at = NOW() WHERE id = ? AND institution_id = ?`,
      [JSON.stringify(bj), row.id, row.institution_id]
    );
    await c.query(
      `UPDATE exam_entry_authorizations SET entry_start = ?, entry_end = ?, updated_at = NOW()
       WHERE institution_id = ? AND batch_id = ? AND staff_name = 'Batch Window'`,
      [bj.entry_window.start, bj.entry_window.end, row.institution_id, row.id]
    ).catch(() => null);
    await c.query(
      `INSERT INTO exam_entry_authorizations
        (institution_id, batch_id, staff_name, role_type, grades_json, streams_json, learning_areas_json, entry_start, entry_end, created_by)
       SELECT ?, ?, 'Batch Window', 'system', '[]', '["All"]', '[]', ?, ?, 1
       FROM DUAL WHERE NOT EXISTS (
         SELECT 1 FROM exam_entry_authorizations WHERE institution_id = ? AND batch_id = ? AND staff_name = 'Batch Window'
       )`,
      [row.institution_id, row.id, bj.entry_window.start, bj.entry_window.end, row.institution_id, row.id]
    ).catch(() => null);
    console.log(`OPENED inst ${row.institution_id} batch ${row.id} (${row.batch_number}) active=true`);
  }

  const [verify] = await c.query(
    `SELECT id, institution_id, batch_number, JSON_EXTRACT(batch_json, '$.entry_window') AS ew
     FROM exam_batch_numbers WHERE institution_id IN (3, 4) AND status != 'archived' ORDER BY id`
  );
  console.log("VERIFY", JSON.stringify(verify, null, 2));
  await c.end();
})().catch((e) => { console.error(e); process.exit(1); });
