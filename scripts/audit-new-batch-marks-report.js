"use strict";
/**
 * Full marks audit for Joel Omino + Wanyama new batches.
 * Usage: node scripts/audit-new-batch-marks-report.js [--batch=26-27-02-ET-SEL-001]
 */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const mysql = require("mysql2/promise");

const INSTITUTIONS = [
  { id: 3, label: "Joel Omino Comprehensive School", code: "042/CS/001" },
  { id: 4, label: "Wanyama Comprehensive School", code: "043/CS/001" }
];

const BATCH_PATTERNS = [
  "26-27-02-ET-SEL",
  "26-27-02",
  "ET-SEL-001",
  "2026",
  "2027"
];

function parseArgs() {
  const out = { batchNumber: "" };
  process.argv.slice(2).forEach((arg) => {
    if (arg.startsWith("--batch=")) out.batchNumber = arg.slice(8).trim();
  });
  return out;
}

function markDisplay(m) {
  const code = String(m.special_code || "").trim().toUpperCase();
  if (code === "X" || code === "Y") return code;
  if (m.marks == null || m.marks === "") return "—";
  return String(m.marks);
}

(async () => {
  const args = parseArgs();
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system"
  });
  const query = (...a) => c.query(...a).then(([rows]) => rows);

  const report = { generated_at: new Date().toISOString(), institutions: [] };

  for (const inst of INSTITUTIONS) {
    let batchSql = `SELECT id, batch_number, grade, term, academic_year, status, created_at
      FROM exam_batch_numbers WHERE institution_id = ?`;
    const batchParams = [inst.id];
    if (args.batchNumber) {
      batchSql += ` AND batch_number = ?`;
      batchParams.push(args.batchNumber);
    } else {
      batchSql += ` AND (batch_number LIKE '%26-27%' OR batch_number LIKE '%ET-SEL%' OR academic_year LIKE '%2026%' OR academic_year LIKE '%2027%')`;
    }
    batchSql += ` ORDER BY id DESC LIMIT 20`;
    const batches = await query(batchSql, batchParams).catch(() => []);

    const instBlock = {
      institution_id: inst.id,
      institution: inst.label,
      code: inst.code,
      batches: []
    };

    for (const batch of batches) {
      const marks = await query(
        `SELECT m.learner_id, m.learning_area, m.marks, m.special_code, m.entered_by, m.updated_at,
                COALESCE(u.full_name, u.username, '') AS entered_by_name,
                COALESCE(NULLIF(TRIM(r.grade), ''), l.grade, l.form_name) AS grade,
                COALESCE(NULLIF(TRIM(r.stream), ''), l.stream) AS stream,
                COALESCE(r.learner_name, l.full_name, '') AS learner_name,
                COALESCE(r.admission_number, l.admission_number, '') AS admission_number
         FROM exam_marks_records m
         INNER JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
         LEFT JOIN exam_candidate_registrations r
           ON r.institution_id = m.institution_id AND r.batch_id = m.batch_id AND r.learner_id = m.learner_id
         LEFT JOIN users u ON u.id = m.entered_by
         WHERE m.institution_id = ? AND m.batch_id = ?
         ORDER BY grade, stream, learner_name, learning_area`,
        [inst.id, batch.id]
      ).catch(() => []);

      const byGrade = {};
      marks.forEach((m) => {
        const g = m.grade || "Unknown";
        if (!byGrade[g]) byGrade[g] = { learners: {}, learning_areas: new Set(), entered_by: new Set(), count: 0 };
        byGrade[g].count += 1;
        byGrade[g].learning_areas.add(m.learning_area);
        if (m.entered_by_name) byGrade[g].entered_by.add(m.entered_by_name);
        const lid = m.learner_id;
        if (!byGrade[g].learners[lid]) {
          byGrade[g].learners[lid] = {
            learner_id: lid,
            learner_name: m.learner_name,
            admission_number: m.admission_number,
            stream: m.stream,
            marks: []
          };
        }
        byGrade[g].learners[lid].marks.push({
          learning_area: m.learning_area,
          marks: markDisplay(m),
          entered_by: m.entered_by_name || `user#${m.entered_by || "?"}`,
          updated_at: m.updated_at
        });
      });

      const nominalCount = await query(
        `SELECT COUNT(*) AS c FROM exam_candidate_registrations WHERE institution_id = ? AND batch_id = ?`,
        [inst.id, batch.id]
      ).then((r) => Number(r[0]?.c || 0)).catch(() => 0);

      const grades = Object.keys(byGrade).sort();
      instBlock.batches.push({
        batch_id: batch.id,
        batch_number: batch.batch_number,
        grade: batch.grade,
        term: batch.term,
        academic_year: batch.academic_year,
        status: batch.status,
        nominal_roll_count: nominalCount,
        total_mark_records: marks.length,
        distinct_enterers: [...new Set(marks.map((m) => m.entered_by_name).filter(Boolean))],
        summary_by_grade: grades.map((g) => ({
          grade: g,
          mark_records: byGrade[g].count,
          learners_with_marks: Object.keys(byGrade[g].learners).length,
          learning_areas: [...byGrade[g].learning_areas].sort(),
          entered_by: [...byGrade[g].entered_by].sort()
        })),
        detail_by_grade: grades.map((g) => ({
          grade: g,
          learners: Object.values(byGrade[g].learners)
            .sort((a, b) => String(a.learner_name).localeCompare(String(b.learner_name)))
        }))
      });
    }

    report.institutions.push(instBlock);
  }

  console.log(JSON.stringify(report, null, 2));
  await c.end();
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
