#!/usr/bin/env node
"use strict";
/**
 * Live institution cleanup — Joel 3 batches, Wanyama 1 batch, remove demo institutions.
 * Usage: node scripts/live-institution-batch-cleanup.js [--dry-run]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");

const DRY = process.argv.includes("--dry-run");
const JOEL = 3;
const WANYAMA = 4;
const DEMO_INST = [1, 2];

const JOEL_KEEP = {
  et1: 57, // Term 1 End Term All G1-9
  hs9: 32, // Term 2 Head Start G9
  et2: 56 // Term 2 End Term 2 Selected G1-9
};

const WANYAMA_KEEP = 58; // Term 2 End Term 2 G7-9

const report = { merged_marks: 0, deleted_batches: 0, deleted_marks: 0, errors: [] };

async function run(sql, params = []) {
  if (DRY) return { affectedRows: 0, insertId: 0 };
  return query(sql, params);
}

async function mergeMarks(fromBatchId, toBatchId, institutionId) {
  const rows = await query(
    `SELECT id, learner_id, learning_area, marks, candidate_registration_id, special_code, metadata_json, entered_by, status
     FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [institutionId, fromBatchId]
  );
  let merged = 0;
  for (const row of rows) {
    const existing = await query(
      `SELECT id, marks FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=? LIMIT 1`,
      [institutionId, toBatchId, row.learner_id, row.learning_area]
    );
    if (existing[0]?.id) {
      const cur = existing[0].marks;
      const incoming = row.marks;
      const curEmpty = cur == null || String(cur).trim() === "" || String(cur).trim() === "-";
      const incOk = incoming != null && String(incoming).trim() !== "" && String(incoming).trim() !== "-";
      if (curEmpty && incOk) {
        await run(
          `UPDATE exam_marks_records SET marks=?, updated_at=NOW() WHERE id=?`,
          [incoming, existing[0].id]
        );
        merged += 1;
      }
    } else {
      await run(
        `INSERT INTO exam_marks_records
         (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, metadata_json, entered_by, status)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [
          institutionId,
          toBatchId,
          row.learner_id,
          row.candidate_registration_id,
          row.learning_area,
          row.marks,
          row.special_code,
          row.metadata_json,
          row.entered_by,
          row.status || "entered"
        ]
      );
      merged += 1;
    }
  }
  const del = await query(
    `SELECT COUNT(*) AS n FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [institutionId, fromBatchId]
  );
  report.deleted_marks += Number(del[0]?.n || 0);
  await run(`DELETE FROM exam_marks_records WHERE institution_id=? AND batch_id=?`, [institutionId, fromBatchId]);
  report.merged_marks += merged;
  return merged;
}

async function mergeRegistrations(fromBatchId, toBatchId, institutionId) {
  const rows = await query(
    `SELECT id, learner_id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=?`,
    [institutionId, fromBatchId]
  );
  for (const row of rows) {
    const ex = await query(
      `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
      [institutionId, toBatchId, row.learner_id]
    );
    if (ex[0]?.id) {
      await run(`DELETE FROM exam_candidate_registrations WHERE id=?`, [row.id]);
    } else {
      await run(`UPDATE exam_candidate_registrations SET batch_id=? WHERE id=?`, [toBatchId, row.id]);
    }
  }
}

async function deleteBatchCascade(batchId, institutionId) {
  const tables = [
    "exam_marks_records",
    "exam_candidate_registrations",
    "exam_moderation_batches",
    "exam_merit_lists",
    "exam_batch_scope"
  ];
  for (const table of tables) {
    try {
      await run(`DELETE FROM ${table} WHERE institution_id=? AND batch_id=?`, [institutionId, batchId]);
    } catch (e) {
      if (!/Unknown column 'batch_id'|doesn't exist/i.test(String(e.message))) report.errors.push(`${table}: ${e.message}`);
    }
  }
  await run(`DELETE FROM exam_batch_numbers WHERE id=? AND institution_id=?`, [batchId, institutionId]);
  report.deleted_batches += 1;
}

async function cleanupInstitutionBatches(institutionId, keepIds, mergeMap = {}) {
  const batches = await query(
    `SELECT id, batch_number, term, exam_session FROM exam_batch_numbers WHERE institution_id=? ORDER BY id`,
    [institutionId]
  );
  const keepSet = new Set(keepIds);
  for (const b of batches) {
    if (keepSet.has(b.id)) continue;
    const target = mergeMap[b.id];
    if (target && keepSet.has(target)) {
      console.log(`  merge batch ${b.id} (${b.batch_number}) -> ${target}`);
      await mergeRegistrations(b.id, target, institutionId);
      await mergeMarks(b.id, target, institutionId);
    } else {
      const mc = await query(
        `SELECT COUNT(*) n FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
        [institutionId, b.id]
      );
      console.log(`  delete batch ${b.id} (${b.batch_number}) marks=${mc[0]?.n || 0}`);
    }
    await deleteBatchCascade(b.id, institutionId);
  }
  for (const id of keepIds) {
    await run(`UPDATE exam_batch_numbers SET status='inactive' WHERE id=? AND institution_id=?`, [id, institutionId]);
  }
  console.log(`  kept batches set inactive: ${keepIds.join(", ")}`);
}

async function renumberKeeper(institutionId, batchId, newNumber) {
  console.log(`  renumber batch ${batchId} -> ${newNumber}`);
  await run(`UPDATE exam_batch_numbers SET batch_number=? WHERE id=? AND institution_id=?`, [
    newNumber,
    batchId,
    institutionId
  ]);
}

async function removeDemoInstitutions() {
  console.log("\n--- Non-live institutions (keep Joel + Wanyama only) ---");
  const keep = new Set([JOEL, WANYAMA]);
  const allInst = await query(`SELECT id, institution_name FROM institutions ORDER BY id`);
  const toRemove = allInst.filter((r) => !keep.has(Number(r.id))).map((r) => Number(r.id));

  const strayUsers = await query(
    `SELECT id, username, institution_id FROM users WHERE institution_id NOT IN (?,?)`,
    [JOEL, WANYAMA]
  );
  for (const u of strayUsers) {
    console.log(`  reassign user ${u.id} (${u.username}) inst ${u.institution_id} -> ${JOEL}`);
    await run(`UPDATE users SET institution_id=? WHERE id=?`, [JOEL, u.id]);
  }

  const fkTables = await query(
    `SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE
     WHERE REFERENCED_TABLE_SCHEMA = DATABASE()
       AND REFERENCED_TABLE_NAME = 'institutions'
       AND REFERENCED_COLUMN_NAME = 'id'`
  );

  for (const id of toRemove) {
    for (const { TABLE_NAME, COLUMN_NAME } of fkTables) {
      if (TABLE_NAME === "institutions") continue;
      try {
        const c = await query(`SELECT COUNT(*) n FROM \`${TABLE_NAME}\` WHERE \`${COLUMN_NAME}\` = ?`, [id]);
        const n = Number(c[0]?.n || 0);
        if (n > 0) {
          console.log(`  purge ${TABLE_NAME}: ${n} row(s) for institution ${id}`);
          await run(`DELETE FROM \`${TABLE_NAME}\` WHERE \`${COLUMN_NAME}\` = ?`, [id]);
        }
      } catch (e) {
        report.errors.push(`${TABLE_NAME} purge failed for institution ${id}: ${e.message}`);
      }
    }
    console.log(`  DELETE institution id=${id}`);
    await run(`DELETE FROM institutions WHERE id=?`, [id]);
  }
}

(async () => {
  console.log(`[cleanup] ${DRY ? "DRY-RUN" : "APPLY"} live institution batch cleanup`);
  console.log("\n--- Joel Omino ---");
  const joelMerge = {};
  for (let id = 23; id <= 31; id += 1) joelMerge[id] = JOEL_KEEP.et1;
  joelMerge[55] = JOEL_KEEP.et2;
  joelMerge[46] = JOEL_KEEP.et2;
  joelMerge[51] = JOEL_KEEP.et2; // MT-ALL duplicate marks -> ET2 keeper
  await cleanupInstitutionBatches(JOEL, Object.values(JOEL_KEEP), joelMerge);
  await renumberKeeper(JOEL, JOEL_KEEP.et1, "042/CS/001-A-26-27-01-ET-ALL");
  await renumberKeeper(JOEL, JOEL_KEEP.hs9, "042/CS/001-A-26-27-02-HS-G9");
  await renumberKeeper(JOEL, JOEL_KEEP.et2, "042/CS/001-A-26-27-02-ET-SEL");

  console.log("\n--- Wanyama ---");
  await cleanupInstitutionBatches(WANYAMA, [WANYAMA_KEEP], {});
  await renumberKeeper(WANYAMA, WANYAMA_KEEP, "043/CS/001-A-26-27-02-ET-G789");

  await removeDemoInstitutions();

  const orphanBatches = await query(
    `SELECT id, institution_id, batch_number FROM exam_batch_numbers WHERE institution_id NOT IN (?,?)`,
    [JOEL, WANYAMA]
  );
  for (const b of orphanBatches) {
    console.log(`  delete orphan batch ${b.id} (inst ${b.institution_id}) ${b.batch_number}`);
    await deleteBatchCascade(b.id, b.institution_id);
  }

  const verify = {
    institutions: await query(`SELECT id, institution_name, institution_code FROM institutions ORDER BY id`),
    joel_batches: await query(`SELECT id, batch_number, status FROM exam_batch_numbers WHERE institution_id=?`, [JOEL]),
    wanyama_batches: await query(`SELECT id, batch_number, status FROM exam_batch_numbers WHERE institution_id=?`, [
      WANYAMA
    ]),
    joel_marks: await query(
      `SELECT batch_id, COUNT(*) n FROM exam_marks_records WHERE institution_id=? GROUP BY batch_id`,
      [JOEL]
    ),
    wanyama_marks: await query(
      `SELECT batch_id, COUNT(*) n FROM exam_marks_records WHERE institution_id=? GROUP BY batch_id`,
      [WANYAMA]
    )
  };

  const outPath = path.join(__dirname, "data", "live-cleanup-report.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({ report, verify, at: new Date().toISOString() }, null, 2));
  console.log("\n--- Summary ---");
  console.log(JSON.stringify({ report, verify }, null, 2));
  console.log(`Report written: ${outPath}`);
  process.exit(report.errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
