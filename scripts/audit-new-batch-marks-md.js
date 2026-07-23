"use strict";
/** Human-readable marks audit — Joel Omino (3) + Wanyama (4). */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const mysql = require("mysql2/promise");
const fs = require("fs");
const path = require("path");

const INSTITUTIONS = [
  { id: 3, label: "Joel Omino Comprehensive School" },
  { id: 4, label: "Wanyama Comprehensive School" }
];

function markDisplay(m) {
  const code = String(m.special_code || "").trim().toUpperCase();
  if (code === "X" || code === "Y") return code;
  if (m.marks == null || m.marks === "") return "—";
  return String(m.marks);
}

(async () => {
  const batchFilter = process.argv.find((a) => a.startsWith("--batch="))?.slice(8) || "";
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system"
  });
  const query = (...a) => c.query(...a).then(([rows]) => rows);

  const lines = [`# Saved marks audit`, `Generated: ${new Date().toISOString()}`, ""];

  for (const inst of INSTITUTIONS) {
    lines.push(`## ${inst.label} (institution_id=${inst.id})`, "");
    let batchSql = `SELECT id, batch_number, grade, term, academic_year FROM exam_batch_numbers WHERE institution_id = ?`;
    const params = [inst.id];
    if (batchFilter) {
      batchSql += ` AND batch_number = ?`;
      params.push(batchFilter);
    } else {
      batchSql += ` AND (batch_number LIKE '%26-27%' OR batch_number LIKE '%ET-SEL%')`;
    }
    batchSql += ` ORDER BY id DESC LIMIT 10`;
    const batches = await query(batchSql, params);

    if (!batches.length) {
      lines.push("_No matching batches found._", "");
      continue;
    }

    for (const batch of batches) {
      const marks = await query(
        `SELECT m.learner_id, m.learning_area, m.marks, m.special_code, m.updated_at,
                COALESCE(u.full_name, u.username, '') AS entered_by_name,
                COALESCE(NULLIF(TRIM(r.grade), ''), l.grade, l.form_name) AS grade,
                COALESCE(NULLIF(TRIM(r.stream), ''), l.stream) AS stream,
                COALESCE(r.learner_name, l.full_name, '') AS learner_name
         FROM exam_marks_records m
         INNER JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
         LEFT JOIN exam_candidate_registrations r ON r.institution_id = m.institution_id AND r.batch_id = m.batch_id AND r.learner_id = m.learner_id
         LEFT JOIN users u ON u.id = m.entered_by
         WHERE m.institution_id = ? AND m.batch_id = ?
         ORDER BY grade, stream, learner_name, learning_area`,
        [inst.id, batch.id]
      );
      const nominal = await query(
        `SELECT COUNT(*) AS c FROM exam_candidate_registrations WHERE institution_id = ? AND batch_id = ?`,
        [inst.id, batch.id]
      ).then((r) => Number(r[0]?.c || 0));

      lines.push(`### Batch \`${batch.batch_number}\` (id=${batch.id})`);
      lines.push(`- Nominal roll: **${nominal}** learners`);
      lines.push(`- Total mark records: **${marks.length}**`);
      lines.push(`- Entered by: ${[...new Set(marks.map((m) => m.entered_by_name).filter(Boolean))].join(", ") || "—"}`);
      lines.push("");

      const byGrade = {};
      marks.forEach((m) => {
        const g = m.grade || "Unknown";
        if (!byGrade[g]) byGrade[g] = {};
        const stream = m.stream || "—";
        if (!byGrade[g][stream]) byGrade[g][stream] = {};
        const lid = m.learner_id;
        if (!byGrade[g][stream][lid]) {
          byGrade[g][stream][lid] = { name: m.learner_name, marks: [] };
        }
        byGrade[g][stream][lid].marks.push({
          la: m.learning_area,
          val: markDisplay(m),
          by: m.entered_by_name || "?"
        });
      });

      Object.keys(byGrade).sort().forEach((grade) => {
        lines.push(`#### ${grade}`, "");
        Object.keys(byGrade[grade]).sort().forEach((stream) => {
          lines.push(`**Stream: ${stream}**`, "");
          lines.push("| Learner | Learning area | Mark | Entered by |");
          lines.push("|---------|---------------|------|------------|");
          Object.values(byGrade[grade][stream])
            .sort((a, b) => String(a.name).localeCompare(String(b.name)))
            .forEach((learner) => {
              learner.marks.sort((a, b) => a.la.localeCompare(b.la)).forEach((mk) => {
                lines.push(`| ${learner.name} | ${mk.la} | ${mk.val} | ${mk.by} |`);
              });
            });
          lines.push("");
        });
      });
    }
  }

  const outPath = path.join(process.cwd(), "reports", "new-batch-marks-audit.md");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, lines.join("\n"), "utf8");
  console.log(outPath);
  console.log(lines.slice(0, 80).join("\n"));
  await c.end();
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
