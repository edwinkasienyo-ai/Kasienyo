#!/usr/bin/env node
"use strict";
/**
 * Audit marks coverage for Joel Omino batch — English/Kiswahili/Integrated Science G1-9
 * and detailed Grade 9 per-stream report.
 *
 * Usage:
 *   node scripts/audit-joel-marks-coverage.js
 *   node scripts/audit-joel-marks-coverage.js --batch-id=83
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { getColumnGroups, entrySubjectsForGrade } = require("../src/services/joelOminoLearningAreaGroups");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const AUDIT_LAS = {
  english: ["English Grammar", "English Composition", "English Literature", "English Reading"],
  kiswahili: ["Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla", "Kiswahili Kusoma"],
  integrated_science: ["Integrated Science", "Integrated Science Paper 1", "Integrated Science Paper 2"]
};

function gradeNum(g) {
  const m = String(g || "").match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

function norm(s) {
  return String(s || "").trim().toLowerCase();
}

function laMatchesGroup(la, groupKey) {
  const names = AUDIT_LAS[groupKey] || [];
  const n = norm(la);
  return names.some((x) => norm(x) === n || n.includes(norm(x).split(" ")[0]));
}

async function resolveBatch(batchIdArg) {
  if (batchIdArg) {
    const rows = await query(
      `SELECT id, batch_number FROM exam_batch_numbers WHERE id=? AND institution_id=? LIMIT 1`,
      [batchIdArg, JOEL_INST]
    );
    if (!rows[0]) throw new Error(`Batch #${batchIdArg} not found`);
    return rows[0];
  }
  const rows = await query(
    `SELECT id, batch_number FROM exam_batch_numbers
     WHERE institution_id=? AND status IN ('active','open','published')
     ORDER BY id DESC LIMIT 1`,
    [JOEL_INST]
  );
  if (!rows[0]) {
    const fallback = await query(
      `SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id=? ORDER BY id DESC LIMIT 1`,
      [JOEL_INST]
    );
    return fallback[0];
  }
  return rows[0];
}

async function main() {
  const batchIdArg = Number(process.argv.find((a) => a.startsWith("--batch-id="))?.split("=")[1] || 0) || null;
  const batch = await resolveBatch(batchIdArg);
  const batchId = Number(batch.id);
  console.log(`[AUDIT] Joel Omino institution #${JOEL_INST}, batch #${batchId} (${batch.batch_number})`);

  const learners = await query(
    `SELECT id, full_name, grade, form_name, stream FROM learners
     WHERE institution_id=? AND status='Active' ORDER BY grade, stream, full_name`,
    [JOEL_INST]
  );

  const marks = await query(
    `SELECT learner_id, learning_area, marks, special_code
     FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [JOEL_INST, batchId]
  );

  const marksByLearner = new Map();
  marks.forEach((m) => {
    if (!marksByLearner.has(m.learner_id)) marksByLearner.set(m.learner_id, []);
    marksByLearner.get(m.learner_id).push(m);
  });

  const grades = [...new Set(learners.map((l) => l.grade || l.form_name).filter(Boolean))].sort(
    (a, b) => gradeNum(a) - gradeNum(b)
  );

  const summary = { batch_id: batchId, batch_number: batch.batch_number, grades: {}, grade9_streams: {} };

  for (const grade of grades) {
    const gNum = gradeNum(grade);
    if (gNum < 1 || gNum > 9) continue;
    const gradeLearners = learners.filter((l) => (l.grade || l.form_name) === grade);
    summary.grades[grade] = { total_learners: gradeLearners.length, subjects: {} };

    for (const [groupKey, las] of Object.entries(AUDIT_LAS)) {
      const relevantLas = entrySubjectsForGrade(grade).filter((la) => laMatchesGroup(la, groupKey));
      if (!relevantLas.length && gNum >= 7) {
        las.forEach((la) => { if (!relevantLas.includes(la)) relevantLas.push(la); });
      }
      if (!relevantLas.length) continue;

      let withAny = 0;
      let withAll = 0;
      const missing = [];
      gradeLearners.forEach((l) => {
        const rows = marksByLearner.get(l.id) || [];
        const hit = relevantLas.filter((la) =>
          rows.some((r) => norm(r.learning_area) === norm(la) && (r.marks != null || r.special_code))
        );
        if (hit.length) withAny += 1;
        if (hit.length >= relevantLas.filter((la) => !/jumla|literature|total/i.test(la)).length) withAll += 1;
        else missing.push({ name: l.full_name, stream: l.stream, has: hit, need: relevantLas });
      });
      summary.grades[grade].subjects[groupKey] = {
        learning_areas: relevantLas,
        learners_with_any_mark: withAny,
        learners_with_entry_parts: withAll,
        learners_missing: gradeLearners.length - withAny,
        missing_sample: missing.slice(0, 5).map((m) => `${m.name} (${m.stream})`)
      };
    }
  }

  const g9 = learners.filter((l) => gradeNum(l.grade || l.form_name) === 9);
  const streams = [...new Set(g9.map((l) => l.stream).filter(Boolean))].sort();
  for (const stream of streams) {
    const pool = g9.filter((l) => norm(l.stream) === norm(stream));
    const allLas = new Set();
    marks.forEach((m) => {
      if (pool.some((l) => l.id === m.learner_id)) allLas.add(m.learning_area);
    });
    const byLa = {};
    [...allLas].sort().forEach((la) => {
      const entered = pool.filter((l) => {
        const rows = marksByLearner.get(l.id) || [];
        return rows.some((r) => norm(r.learning_area) === norm(la) && (r.marks != null || r.special_code));
      });
      const missingNames = pool.filter((l) => !entered.some((e) => e.id === l.id)).map((l) => l.full_name);
      byLa[la] = { entered: entered.length, total: pool.length, missing: missingNames };
    });
    summary.grade9_streams[stream] = {
      total_learners: pool.length,
      learning_areas: byLa
    };
  }

  const outPath = path.join(__dirname, "data", "joel-marks-coverage-audit.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));

  console.log("\n=== G1-9 English / Kiswahili / Integrated Science ===");
  Object.entries(summary.grades).forEach(([grade, g]) => {
    console.log(`\n${grade} (${g.total_learners} learners)`);
    Object.entries(g.subjects || {}).forEach(([subj, s]) => {
      console.log(`  ${subj}: ${s.learners_with_any_mark}/${g.total_learners} have marks, ${s.learners_missing} missing`);
    });
  });

  console.log("\n=== Grade 9 by stream ===");
  Object.entries(summary.grade9_streams).forEach(([stream, s]) => {
    console.log(`\n${stream} (${s.total_learners} learners)`);
    Object.entries(s.learning_areas).forEach(([la, d]) => {
      console.log(`  ${la}: ${d.entered}/${d.total} entered, ${d.missing.length} missing`);
      if (d.missing.length && d.missing.length <= 8) {
        d.missing.forEach((n) => console.log(`    - ${n}`));
      }
    });
  });

  console.log(`\n[AUDIT] Full report: ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
