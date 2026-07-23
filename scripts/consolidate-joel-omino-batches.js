"use strict";

/**
 * Joel Omino — reduce batch register to exactly three active batches:
 *   26-27-01-ET-ALL-001  (End Term 1 — all grades)
 *   26-27-02-HS-9-001    (Head Start Grade 9)
 *   26-27-02-MT-ALL-001  (Mid Term 2 — awaiting marks)
 *
 * Per-grade ET batches (26-27-01-ET-1-001 … 9-001) are archived after marks migrate to ET-ALL.
 */
const { query } = require("../src/config/db");
const { seedJoelOminoExamBatches } = require("../src/services/joelOminoBatchSeedService");
const { JOEL_OMINO_BATCHES } = require("../src/services/joelOminoBatchRegistry");

const INSTITUTION_CODE = "042/CS/001";
const ET_ALL = "26-27-01-ET-ALL-001";
const HS_G9 = "26-27-02-HS-9-001";
const MT_ALL = "26-27-02-MT-ALL-001";

const MARKS_TABLES = [
  "exam_marks_records",
  "exam_candidate_registrations",
  "exam_nominal_roll",
  "exam_entry_authorizations",
  "exam_moderation_batches",
  "exam_verification_records",
  "exam_merit_lists"
];

async function resolveInstitutionId() {
  const rows = await query(
    `SELECT id FROM institutions WHERE institution_code = ? LIMIT 1`,
    [INSTITUTION_CODE]
  );
  if (!rows[0]?.id) throw new Error(`Institution not found: ${INSTITUTION_CODE}`);
  return Number(rows[0].id);
}

async function batchByNumber(institutionId, batchNumber) {
  const rows = await query(
    `SELECT id, batch_number, batch_json, status FROM exam_batch_numbers
     WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [institutionId, batchNumber]
  );
  return rows[0] || null;
}

async function migrateBatchRefs(institutionId, fromId, toId) {
  if (!fromId || !toId || fromId === toId) return {};
  const counts = {};
  for (const table of MARKS_TABLES) {
    try {
      const result = await query(
        `UPDATE ${table} SET batch_id = ? WHERE institution_id = ? AND batch_id = ?`,
        [toId, institutionId, fromId]
      );
      counts[table] = Number(result?.affectedRows || 0);
    } catch (err) {
      counts[table] = `skip: ${err.message}`;
    }
  }
  return counts;
}

async function archiveBatch(batchId) {
  await query(`UPDATE exam_batch_numbers SET status = 'archived' WHERE id = ?`, [batchId]);
}

async function ensureMidtermOpen(institutionId) {
  const row = await batchByNumber(institutionId, MT_ALL);
  if (!row) return;
  let batchJson = {};
  try {
    batchJson = typeof row.batch_json === "object" ? { ...row.batch_json } : JSON.parse(row.batch_json || "{}");
  } catch (_) {
    batchJson = {};
  }
  batchJson.workflow = {
    ...(batchJson.workflow || {}),
    workflow_closed: false,
    marks_saved: false,
    moderation_processed: false,
    verification_done: false,
    merit_generated: false
  };
  batchJson.entry_window = batchJson.entry_window || {};
  await query(
    `UPDATE exam_batch_numbers SET batch_json = ?, status = 'active' WHERE id = ?`,
    [JSON.stringify(batchJson), row.id]
  );
}

async function main() {
  const institutionId = await resolveInstitutionId();
  console.log(`Consolidating Joel Omino batches for institution ${institutionId}…`);

  const seedResult = await seedJoelOminoExamBatches({ institution_id: institutionId, actor_user_id: 1 });
  console.log("Seeded canonical batches:", seedResult);

  const etAll = await batchByNumber(institutionId, ET_ALL);
  if (!etAll) throw new Error(`Missing ${ET_ALL} after seed`);

  const perGrade = await query(
    `SELECT id, batch_number FROM exam_batch_numbers
     WHERE institution_id = ?
       AND batch_number REGEXP '^26-27-01-ET-[0-9]+-001$'
       AND batch_number != ?
       AND status = 'active'`,
    [institutionId, ET_ALL]
  );

  const migrationLog = [];
  for (const batch of perGrade) {
    const moved = await migrateBatchRefs(institutionId, batch.id, etAll.id);
    await archiveBatch(batch.id);
    migrationLog.push({ from: batch.batch_number, to: ET_ALL, moved });
    console.log(`Archived ${batch.batch_number} → marks merged into ${ET_ALL}`, moved);
  }

  await ensureMidtermOpen(institutionId);

  const active = await query(
    `SELECT batch_number, status FROM exam_batch_numbers
     WHERE institution_id = ? AND status = 'active'
     ORDER BY batch_number`,
    [institutionId]
  );
  console.log("\nActive batches after consolidation:");
  active.forEach((b) => console.log(`  ${b.batch_number}`));

  const expected = Object.keys(JOEL_OMINO_BATCHES);
  const activeNumbers = active.map((b) => b.batch_number);
  const unexpected = activeNumbers.filter((n) => !expected.includes(n));
  if (unexpected.length) {
    console.warn("\nUnexpected active batches (archive manually if needed):", unexpected);
  }

  console.log("\nDone. Restart the server and hard-refresh the browser.");
  return { institutionId, migrationLog, active: activeNumbers };
}

main()
  .then((summary) => {
    console.log(JSON.stringify(summary, null, 2));
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
