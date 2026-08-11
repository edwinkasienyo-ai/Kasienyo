#!/usr/bin/env node
"use strict";
/**
 * Joel Omino Grade 9 — comprehensive stream × learning-area × component audit.
 * Output: per stream, per parent LA, per component (PP1/PP2/TOT etc.) with missing learner names.
 *
 * Usage: node scripts/audit-joel-g9-comprehensive.js [--batch=56] [--json]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { getColumnGroups } = require("../src/services/joelOminoLearningAreaGroups");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const GRADE = "Grade 9";
const STREAMS = ["Blue", "Orange", "Violet", "Yellow"];
const BATCH_ARG = Number(process.argv.find((a) => a.startsWith("--batch="))?.split("=")[1] || 0);
const JSON_OUT = process.argv.includes("--json");

/** Instruction #1: Joel Omino Term 2 End Term active batch only — never Mid Term or other terms. */
async function resolveTerm2EndTermBatch() {
  if (BATCH_ARG) {
    const forced = await query(
      `SELECT id, batch_number, term, academic_year, status, exam_session
       FROM exam_batch_numbers WHERE institution_id=? AND id=? LIMIT 1`,
      [JOEL, BATCH_ARG]
    );
    if (!forced[0]) throw new Error(`Batch #${BATCH_ARG} not found`);
    const b = forced[0];
    if (b.term !== "Term 2" || !/end\s*term/i.test(String(b.exam_session || ""))) {
      throw new Error(`Batch #${BATCH_ARG} is not Term 2 End Term — audit aborted.`);
    }
    return b;
  }
  const rows = await query(
    `SELECT id, batch_number, term, academic_year, status, exam_session
     FROM exam_batch_numbers
     WHERE institution_id=? AND status='active'
       AND term='Term 2'
       AND (exam_session='End Term' OR batch_number LIKE '%-02-ET-%')
     ORDER BY
       CASE WHEN batch_number LIKE '%ET-SEL%' THEN 0
            WHEN batch_number LIKE '%ET-ALL%' THEN 1
            ELSE 2 END,
       id DESC
     LIMIT 1`,
    [JOEL]
  );
  if (!rows[0]) throw new Error("No active Term 2 End Term batch found for Joel Omino.");
  return rows[0];
}

function displayComponentLabel(parentLa, compLabel) {
  const p = String(parentLa || "").toLowerCase();
  const c = String(compLabel || "").toUpperCase();
  if (/english/i.test(p)) {
    if (c === "GRM") return "PP1 (Grammar)";
    if (c === "COMP") return "PP2 (Composition)";
    if (c === "TOT") return "Total (Literature)";
  }
  if (/kiswahili/i.test(p)) {
    if (c === "LUG") return "PP1 (Lugha)";
    if (c === "INS") return "PP2 (Insha)";
    if (c === "JUM") return "Total (Jumla)";
  }
  return compLabel;
}

function hasMark(val) {
  if (val == null || val === "" || val === "—") return false;
  const s = String(val).trim().toUpperCase();
  if (s === "X" || s === "Y") return true;
  const n = Number(val);
  return Number.isFinite(n);
}

function pickMark(learnerMarks, subjects) {
  for (const s of subjects) {
    if (hasMark(learnerMarks[s])) return learnerMarks[s];
  }
  return null;
}

function buildAuditSpec() {
  const groups = getColumnGroups(GRADE);
  return groups.map((g) => {
    if (g.components?.length) {
      return {
        parent: g.parentLa || g.entryLabel || g.label,
        key: g.key,
        structured: true,
        components: g.components.map((c) => ({
          label: c.label,
          entryLa: c.entryLa,
          subjects: c.subjects || [c.entryLa],
          total: Boolean(c.total)
        }))
      };
    }
    return {
      parent: g.parentLa || g.label,
      key: g.key,
      structured: false,
      components: [{
        label: g.label,
        entryLa: (g.subjects || [])[0] || g.parentLa,
        subjects: g.subjects || [g.parentLa],
        total: false
      }]
    };
  });
}

(async () => {
  const batch = await resolveTerm2EndTermBatch();
  const batchId = Number(batch.id);

  const spec = buildAuditSpec();
  const report = {
    institution_id: JOEL,
    batch: { id: batch.id, batch_number: batch.batch_number, term: batch.term, status: batch.status },
    grade: GRADE,
    generated_at: new Date().toISOString(),
    parent_learning_areas: spec.length,
    streams: {}
  };

  for (const stream of STREAMS) {
    const learners = await query(
      `SELECT id, full_name FROM learners
       WHERE institution_id=? AND grade=? AND stream=? AND status='Active'
       ORDER BY full_name`,
      [JOEL, GRADE, stream]
    );
    const marks = await query(
      `SELECT m.learner_id, m.learning_area, m.marks, m.special_code
       FROM exam_marks_records m
       INNER JOIN learners l ON l.id=m.learner_id AND l.institution_id=m.institution_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade=? AND l.stream=?`,
      [JOEL, batchId, GRADE, stream]
    );
    const byLearner = {};
    marks.forEach((m) => {
      if (!byLearner[m.learner_id]) byLearner[m.learner_id] = {};
      byLearner[m.learner_id][m.learning_area] = m.marks ?? m.special_code;
    });

    const streamReport = {
      learners_on_roll: learners.length,
      total_mark_rows: marks.length,
      learning_areas: [],
      summary: { complete: [], partial: [], empty: [] }
    };

    for (const la of spec) {
      const compResults = la.components.map((comp) => {
        const missing = learners.filter((l) => !hasMark(pickMark(byLearner[l.id] || {}, comp.subjects)));
        return {
          component: comp.label,
          entry_la: comp.entryLa,
          total: comp.total,
          with_marks: learners.length - missing.length,
          missing_count: missing.length,
          coverage: `${learners.length - missing.length}/${learners.length}`,
          missing_learners: missing.map((x) => x.full_name)
        };
      });
      const parentWithAny = learners.filter((l) =>
        la.components.some((c) => hasMark(pickMark(byLearner[l.id] || {}, c.subjects)))
      ).length;
      const parentComplete = learners.filter((l) =>
        la.components.every((c) => hasMark(pickMark(byLearner[l.id] || {}, c.subjects)))
      ).length;

      const entry = {
        learning_area: la.parent,
        structured: la.structured,
        learners_with_any_mark: parentWithAny,
        learners_fully_marked: parentComplete,
        parent_coverage: `${parentWithAny}/${learners.length}`,
        full_coverage: `${parentComplete}/${learners.length}`,
        components: compResults
      };
      streamReport.learning_areas.push(entry);

      if (parentComplete === learners.length) streamReport.summary.complete.push(la.parent);
      else if (parentWithAny === 0) streamReport.summary.empty.push(la.parent);
      else streamReport.summary.partial.push(la.parent);
    }

    report.streams[stream] = streamReport;
  }

  if (JSON_OUT) {
    const outPath = path.join(__dirname, "data", "joel-g9-comprehensive-audit.json");
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(`Written: ${outPath}`);
  }

  console.log(`\n=== JOEL OMINO GRADE 9 COMPREHENSIVE AUDIT ===`);
  console.log(`Scope: Term 2 End Term ONLY (no Mid Term / other batches)`);
  console.log(`Batch #${batch.id}: ${batch.batch_number} · ${batch.exam_session} · ${batch.term}`);
  console.log(`Generated: ${report.generated_at}\n`);

  for (const stream of STREAMS) {
    const s = report.streams[stream];
    console.log(`\n${"=".repeat(72)}`);
    console.log(`GRADE 9 ${stream.toUpperCase()} — ${s.learners_on_roll} learners · ${s.total_mark_rows} mark rows`);
    console.log(`${"=".repeat(72)}`);
    console.log(`Complete (all learners): ${s.summary.complete.length}/9 — ${s.summary.complete.join(", ") || "—"}`);
    console.log(`Partial: ${s.summary.partial.length}/9 — ${s.summary.partial.join(", ") || "—"}`);
    console.log(`Empty: ${s.summary.empty.length}/9 — ${s.summary.empty.join(", ") || "—"}`);

    for (const la of s.learning_areas) {
      console.log(`\n▸ ${la.learning_area}${la.structured ? " (structured)" : ""} — full ${la.full_coverage}, any ${la.parent_coverage}`);
      for (const c of la.components) {
        const label = displayComponentLabel(la.learning_area, c.component);
        const miss = c.missing_count
          ? ` — missing: ${c.missing_learners.slice(0, 8).join("; ")}${c.missing_learners.length > 8 ? ` (+${c.missing_learners.length - 8} more)` : ""}`
          : "";
        console.log(`    ${label}: ${c.coverage}${miss}`);
      }
    }
  }

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
