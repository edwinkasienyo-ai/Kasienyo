"use strict";

/**
 * Spec v2 Section 5 — regression: institution / grade merit surfaces must match numerically.
 * Usage: node scripts/test-merit-surface-consistency.js [institution_id] [batch_number]
 */

require("dotenv").config();
const { query } = require("../src/config/db");
const { generate: generateMeritList } = require("../src/services/meritListService");

const INSTITUTION_ID = Number(process.argv[2] || process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH_NUMBER = process.argv[3] || "26-27-02-MT-ALL-001";

function extractMeans(report) {
  const rows = (report?.fullMeritByGrade || []).flatMap((s) => s.rows || []);
  return rows
    .map((r) => ({
      key: `${r.adm || ""}|${r.name || ""}|${r.stream || ""}`,
      pct: Number(r.pct != null ? r.pct : r.mean),
      stPos: r.stPos,
      gdPos: r.gdPos
    }))
    .filter((r) => Number.isFinite(r.pct));
}

function diffMeans(a, b, label) {
  const mapB = new Map(b.map((r) => [r.key, r]));
  const mismatches = [];
  a.forEach((row) => {
    const other = mapB.get(row.key);
    if (!other) return;
    if (Math.abs(row.pct - other.pct) > 0.01) {
      mismatches.push({ key: row.key, a: row.pct, b: other.pct, label });
    }
  });
  return mismatches;
}

async function main() {
  const baseOpts = {
    batch_number: BATCH_NUMBER,
    user: { full_name: "Merit Consistency Test", role: "SYSTEM" }
  };
  const institution = await generateMeritList(query, INSTITUTION_ID, { level: "institution" }, baseOpts);
  if (institution?.error) {
    console.error("FAIL:", institution.error);
    process.exit(1);
  }
  const grades = [...new Set((institution.fullMeritByGrade || []).map((s) => {
    const m = String(s.grade || "").match(/grade\s*(\d+)/i);
    return m ? `Grade ${m[1]}` : null;
  }).filter(Boolean))];

  let failed = false;
  for (const grade of grades.slice(0, 3)) {
    const scoped = await generateMeritList(query, INSTITUTION_ID, { level: "grade", grade }, baseOpts);
    if (scoped?.error) {
      console.warn(`WARN grade ${grade}:`, scoped.error);
      continue;
    }
    const instRows = extractMeans(institution).filter((r) => r.key.includes(grade.replace("Grade ", "Gr.")) || true);
    const gradeRows = extractMeans(scoped);
    const instFiltered = extractMeans(institution).filter((row) =>
      gradeRows.some((g) => g.key === row.key)
    );
    const mismatches = diffMeans(instFiltered, gradeRows, grade);
    if (mismatches.length) {
      failed = true;
      console.error(`FAIL ${grade}: ${mismatches.length} pct mismatch(es)`, mismatches.slice(0, 5));
    } else {
      console.log(`OK ${grade}: ${gradeRows.length} learners match institution surface`);
    }
  }

  const schoolMeanInst = Number(String(institution?.schoolKpi?.meanScore || "").replace("%", ""));
  const recomputed = extractMeans(institution);
  const mean = recomputed.length
    ? Math.round((recomputed.reduce((s, r) => s + r.pct, 0) / recomputed.length) * 100) / 100
    : null;
  if (mean != null && Math.abs(mean - schoolMeanInst) > 0.05) {
    failed = true;
    console.error(`FAIL school mean: report=${schoolMeanInst}% recomputed=${mean}%`);
  } else {
    console.log(`OK school mean: ${schoolMeanInst}%`);
  }

  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
