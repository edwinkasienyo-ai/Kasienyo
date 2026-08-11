#!/usr/bin/env node
"use strict";
require("dotenv").config();
const mysql = require("mysql2/promise");

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system",
  });

  const counts = {};
  for (const t of [
    "users",
    "learners",
    "exam_marks_records",
    "exam_batch_numbers",
    "exam_assessment_mappings",
    "exam_batch_scope",
    "public_resource_library",
    "exam_candidate_registrations",
  ]) {
    const [r] = await conn.query(`SELECT COUNT(*) AS c FROM \`${t}\``);
    counts[t] = r[0].c;
  }

  const [joelBatches] = await conn.query(
    `SELECT id, batch_number, status,
      (SELECT COUNT(*) FROM exam_marks_records m WHERE m.batch_id = b.id) AS marks,
      (SELECT COUNT(*) FROM exam_candidate_registrations r WHERE r.batch_id = b.id) AS regs
     FROM exam_batch_numbers b
     WHERE institution_id = 3
     ORDER BY id`
  );

  const [wanyamaBatches] = await conn.query(
    `SELECT id, batch_number, status,
      (SELECT COUNT(*) FROM exam_marks_records m WHERE m.batch_id = b.id) AS marks,
      (SELECT COUNT(*) FROM exam_candidate_registrations r WHERE r.batch_id = b.id) AS regs
     FROM exam_batch_numbers b
     WHERE institution_id = 4
     ORDER BY id`
  );

  const [scopeCols] = await conn.query("SHOW COLUMNS FROM exam_batch_scope");
  const [mappingSample] = await conn.query(
    "SELECT * FROM exam_assessment_mappings LIMIT 2"
  );

  console.log(JSON.stringify({ counts, joelBatches, wanyamaBatches, exam_batch_scope_columns: scopeCols.map((c) => c.Field), mappingSample }, null, 2));
  await conn.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
