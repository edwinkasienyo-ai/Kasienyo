#!/usr/bin/env node
"use strict";

/**
 * Grade 1 marks audit/reconciliation for Joel Omino Comprehensive School.
 * Usage:
 *   node scripts/audit-grade1-marks-joel-omino.js [--batch-id=N] [--restore]
 */

const mysql = require("mysql2/promise");

const JOEL_CODE = "042/CS/001";

async function main() {
  const args = process.argv.slice(2);
  const batchIdArg = args.find((a) => a.startsWith("--batch-id="));
  const batchId = batchIdArg ? Number(batchIdArg.split("=")[1]) : 0;
  const doRestore = args.includes("--restore");

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "imis_db",
    port: Number(process.env.DB_PORT || 3306)
  });

  const query = (sql, params = []) => conn.execute(sql, params).then(([rows]) => rows);

  const instRows = await query(
    `SELECT id, institution_name FROM institutions
     WHERE institution_code = ? OR LOWER(institution_name) LIKE '%joel omino%' LIMIT 1`,
    [JOEL_CODE]
  );
  const institutionId = Number(instRows[0]?.id || 3);
  if (!institutionId) {
    console.error("Joel Omino institution not found.");
    process.exit(1);
  }
  console.log(`Institution: ${instRows[0]?.institution_name || institutionId} (#${institutionId})`);

  let targetBatchId = batchId;
  if (!targetBatchId) {
    const batches = await query(
      `SELECT id, batch_number, grade, status FROM exam_batch_numbers
       WHERE institution_id = ?
       ORDER BY id DESC LIMIT 40`,
      [institutionId]
    );
    const mtAll = batches.find((b) => String(b.batch_number || "") === "26-27-02-MT-ALL-001");
    const allBatch = batches.find((b) => /^all$/i.test(String(b.grade || "")) && b.status === "active");
    const g1Batch = batches.find((b) => /grade\s*1/i.test(String(b.grade || "")) || /-G1-|\/G1\//i.test(String(b.batch_number || "")));
    targetBatchId = Number((mtAll || allBatch || g1Batch || batches.find((b) => b.status === "active") || batches[0])?.id || 0);
    if (targetBatchId) {
      const picked = batches.find((b) => Number(b.id) === targetBatchId);
      console.log(`Auto-selected batch #${targetBatchId}: ${picked?.batch_number || "?"} (${picked?.grade || "?"})`);
    }
  }

  if (!targetBatchId) {
    console.error("No batch_id available. Pass --batch-id=N");
    process.exit(1);
  }

  const wfSvc = require("../src/services/examWorkflowPipelineService");
  const audit = await wfSvc.auditGrade1MarksReconciliation(query, institutionId, targetBatchId);
  console.log(JSON.stringify(audit, null, 2));

  if (doRestore && !audit.error) {
    const result = await wfSvc.restoreGrade1MarksVisibility(query, institutionId, targetBatchId, 1, {
      reprocess_moderation: true
    });
    console.log("\n--- RESTORE RESULT ---");
    console.log(JSON.stringify(result, null, 2));
  }

  await conn.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
