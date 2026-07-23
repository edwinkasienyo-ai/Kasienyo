#!/usr/bin/env node
"use strict";

/**
 * Joel Omino (#3) Grades 1–8: audit learner names vs midterm PDFs and fix truncated
 * initials (e.g. VICTOR → ICTOR when Orange stream letter O was eaten).
 *
 * Usage:
 *   node scripts/audit-fix-learner-names-g1-8-joel.js --dry-run
 *   node scripts/audit-fix-learner-names-g1-8-joel.js --apply
 *   node scripts/audit-fix-learner-names-g1-8-joel.js --dry-run --grade=5
 */

require("dotenv").config();

const fs = require("fs");
const path = require("path");
const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const PDF_DIR = process.env.JOEL_OMINO_PDF_DIR || "C:/Users/PSC-0013/Downloads";
const GRADE_FILES = {
  1: "GRADE ONE E T ONE 2026.pdf",
  2: "GRADE 2 E T ONE 2026.pdf",
  3: "GRADE 3 E T ONE 2026.pdf",
  4: "GRADE 4 E T ONE 2026.pdf",
  5: "GRADE FIVE 2026 E T0NE.pdf",
  6: "GRADE 6 END TERM 1_260405_191325.pdf",
  7: "GRADE 7 END TERM 1 2026_260405_191210.pdf",
  8: "Copy of GRADE_EIGHT_ET_ONE_2026(1)_260405_191411.pdf"
};

function parseArgs(argv) {
  const dryRun = !argv.includes("--apply");
  const gradeArg = argv.find((a) => a.startsWith("--grade="));
  const gradeFilter = gradeArg ? Number(gradeArg.split("=")[1]) : 0;
  const skipModeration = argv.includes("--skip-moderation");
  return { dryRun, gradeFilter, skipModeration };
}

function titleCaseName(name) {
  return String(name || "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function splitNameParts(fullName) {
  const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { first_name: "Learner", last_name: "Unknown" };
  if (parts.length === 1) return { first_name: parts[0], last_name: parts[0] };
  return {
    first_name: parts[0],
    middle_name: parts.length > 2 ? parts.slice(1, -1).join(" ") : null,
    last_name: parts[parts.length - 1]
  };
}

function isLikelySystemLearner(row) {
  const adm = String(row.admission_number || "");
  if (/^LIN-/i.test(adm)) return true;
  if (row.created_at && row.updated_at) {
    const c = new Date(row.created_at).getTime();
    const u = new Date(row.updated_at).getTime();
    if (Math.abs(u - c) < 60000) return true;
  }
  return true;
}

async function main() {
  const { dryRun, gradeFilter, skipModeration } = parseArgs(process.argv.slice(2));
  const { query } = require("../src/config/db");
  const { parseGradeText, normalizeName, splitNameParts: pdfSplit } = require("../src/services/joelOminoPdfParser");
  const {
    buildParsedLearnerLookup,
    matchDbLearnerToParsed,
    eatenInitialVariants,
    isValidNameFix,
    lastNameToken
  } = require("../src/services/joelOminoLearnerMatch");
  const pdf = require("pdf-parse");
  const USER_ID = Number(process.env.IMIS_SCRIPT_USER_ID || 1);

  console.log(`[IMIS] Learner name audit — Joel Omino #${JOEL_INST}, Grades 1–8`);
  console.log(`[IMIS] PDF dir: ${PDF_DIR}`);
  console.log(`[IMIS] Mode: ${dryRun ? "DRY-RUN" : "APPLY"}`);

  const grades = gradeFilter ? [gradeFilter] : [1, 2, 3, 4, 5, 6, 7, 8];
  const report = {
    grades: {},
    summary: { fixes_planned: 0, already_correct: 0, skipped_suspicious: 0, unmatched_pdf: 0, unmatched_db: 0 }
  };
  const allFixes = [];

  for (const gradeNum of grades) {
    const gradeLabel = `Grade ${gradeNum}`;
    const pdfFile = path.join(PDF_DIR, GRADE_FILES[gradeNum] || "");
    const gradeReport = {
      grade: gradeLabel,
      pdf_file: pdfFile,
      pdf_found: fs.existsSync(pdfFile),
      streams: {},
      fixes: [],
      already_correct: [],
      unmatched_pdf: [],
      unmatched_db: []
    };

    if (!gradeReport.pdf_found) {
      console.warn(`[WARN] Missing PDF for ${gradeLabel}: ${pdfFile}`);
      report.grades[gradeNum] = gradeReport;
      continue;
    }

    const text = (await pdf(fs.readFileSync(pdfFile))).text || "";
    const parsedLearners = parseGradeText(gradeNum, text);
    const lookup = buildParsedLearnerLookup(parsedLearners);

    const dbRows = await query(
      `SELECT id, full_name, first_name, middle_name, last_name, admission_number, grade, stream, created_at, updated_at
       FROM learners
       WHERE institution_id = ? AND grade = ?
       ORDER BY stream, full_name`,
      [JOEL_INST, gradeLabel]
    );

    const matchedDbIds = new Set();

    for (const db of dbRows) {
      if (!isLikelySystemLearner(db)) continue;
      let hit = matchDbLearnerToParsed(db, lookup);
      if (!hit) {
        for (const variant of eatenInitialVariants(db.stream, db.full_name)) {
          hit = lookup.byExactKey.get(`${db.stream}|${variant}`);
          if (hit) break;
        }
      }
      if (!hit) {
        const last = lastNameToken(db.full_name);
        const bucket = lookup.byStreamLast.get(`${db.stream}|${last}`) || [];
        if (bucket.length === 1) hit = bucket[0];
      }

      if (!hit) {
        gradeReport.unmatched_db.push({
          learner_id: db.id,
          stream: db.stream,
          db_name: db.full_name,
          admission_number: db.admission_number
        });
        report.summary.unmatched_db += 1;
        continue;
      }

      matchedDbIds.add(db.id);
      const pdfNorm = normalizeName(hit.full_name);
      const dbNorm = normalizeName(db.full_name);
      if (pdfNorm === dbNorm) {
        gradeReport.already_correct.push({ stream: db.stream, name: db.full_name });
        report.summary.already_correct += 1;
        continue;
      }

      if (!isValidNameFix(db.full_name, hit.full_name, db.stream)) {
        gradeReport.skipped_suspicious = gradeReport.skipped_suspicious || [];
        gradeReport.skipped_suspicious.push({
          stream: db.stream,
          db_name: db.full_name,
          pdf_name: hit.full_name,
          reason: "Did not pass chopped-initial validation"
        });
        report.summary.skipped_suspicious += 1;
        continue;
      }

      const fix = {
        learner_id: db.id,
        grade: gradeLabel,
        stream: db.stream,
        admission_number: db.admission_number,
        db_name: db.full_name,
        pdf_name: hit.full_name,
        corrected_name: titleCaseName(hit.full_name)
      };
      gradeReport.fixes.push(fix);
      allFixes.push(fix);
      report.summary.fixes_planned += 1;

      if (!gradeReport.streams[db.stream]) gradeReport.streams[db.stream] = [];
      gradeReport.streams[db.stream].push(fix);
    }

    parsedLearners.forEach((p) => {
      const key = `${p.stream}|${normalizeName(p.full_name)}`;
      const dbHit = dbRows.find((d) => {
        if (d.stream !== p.stream) return false;
        if (normalizeName(d.full_name) === normalizeName(p.full_name)) return true;
        return eatenInitialVariants(d.stream, d.full_name).some(
          (v) => normalizeName(v) === normalizeName(p.full_name)
        );
      });
      if (!dbHit) {
        gradeReport.unmatched_pdf.push({ stream: p.stream, pdf_name: p.full_name });
        report.summary.unmatched_pdf += 1;
      }
    });

    report.grades[gradeNum] = gradeReport;

    console.log(`\n=== ${gradeLabel} ===`);
    console.log(`PDF learners: ${parsedLearners.length} | DB learners: ${dbRows.length}`);
    console.log(`Fixes planned: ${gradeReport.fixes.length} | Already correct: ${gradeReport.already_correct.length}`);
    Object.keys(gradeReport.streams).sort().forEach((stream) => {
      console.log(`\n  Stream: ${stream}`);
      gradeReport.streams[stream].forEach((f, i) => {
        console.log(`    ${i + 1}. ${f.db_name} → ${f.corrected_name}`);
      });
    });
    if (gradeReport.unmatched_db.length) {
      console.log(`  Unmatched in DB (no PDF match): ${gradeReport.unmatched_db.length}`);
    }
  }

  const outDir = path.join(__dirname, "data");
  fs.mkdirSync(outDir, { recursive: true });
  const reportPath = path.join(outDir, "learner-name-audit-g1-8-report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\n[IMIS] Full report: ${reportPath}`);
  console.log(`[IMIS] Summary: ${report.summary.fixes_planned} fixes, ${report.summary.already_correct} OK`);

  if (dryRun) {
    console.log("\n[IMIS] Dry-run complete. Re-run with --apply to update names.");
    process.exit(report.summary.fixes_planned ? 0 : 0);
  }

  if (!allFixes.length) {
    console.log("[IMIS] No name fixes needed.");
    process.exit(0);
  }

  let updated = 0;
  let academicUpdated = 0;
  for (const fix of allFixes) {
    const parts = splitNameParts(fix.corrected_name);
    await query(
      `UPDATE learners SET full_name = ?, first_name = ?, middle_name = ?, last_name = ?, updated_at = NOW()
       WHERE id = ? AND institution_id = ?`,
      [fix.corrected_name, parts.first_name, parts.middle_name, parts.last_name, fix.learner_id, JOEL_INST]
    );
    // Merit list reads academic_marks.learner_name for some views — keep it in sync.
    const acaRes = await query(
      `UPDATE academic_marks SET learner_name = ?, updated_at = NOW()
       WHERE institution_id = ? AND learner_id = ?`,
      [fix.corrected_name, JOEL_INST, fix.learner_id]
    ).catch(() => null);
    if (acaRes && acaRes.affectedRows) academicUpdated += acaRes.affectedRows;
    await query(
      `UPDATE exam_marks_records SET metadata_json = JSON_SET(COALESCE(metadata_json, '{}'), '$.learner_name', ?)
       WHERE institution_id = ? AND learner_id = ?`,
      [fix.corrected_name, JOEL_INST, fix.learner_id]
    ).catch(() => null);
    updated += 1;
  }

  console.log(`\n[IMIS] Updated ${updated} learner name(s) in learners table.`);
  console.log(`[IMIS] Updated ${academicUpdated} academic_marks name row(s).`);

  // Refresh moderation snapshots that store learner_name (these power the workflow merit view),
  // then invalidate the institution merit cache. This is light compared to full re-moderation.
  await refreshModerationSnapshotNames(query, JOEL_INST, allFixes);

  try {
    const meritSvc = require("../src/services/institutionMeritReportService");
    if (typeof meritSvc.invalidateInstitutionMeritReportCache === "function") {
      await meritSvc.invalidateInstitutionMeritReportCache(JOEL_INST);
      console.log("[IMIS] Institution merit report cache invalidated.");
    }
  } catch (e) {
    console.warn(`[IMIS] Cache invalidation warning: ${e.message}`);
  }

  console.log("[IMIS] Done. Hard-refresh merit/nominal lists in UI (Ctrl+Shift+R).");
  process.exit(0);
}

/** Update learner_name inside stored moderation marks_json so the workflow merit view shows new names. */
async function refreshModerationSnapshotNames(query, institutionId, fixes) {
  const { normalizeName } = require("../src/services/joelOminoPdfParser");
  if (!fixes.length) return;
  const learnerIds = fixes.map((f) => f.learner_id);
  const idSet = new Set(learnerIds.map(Number));
  const nameById = new Map(fixes.map((f) => [Number(f.learner_id), f.corrected_name]));
  // Map OLD normalized name -> corrected, for snapshot entries lacking learner_id.
  const nameByOld = new Map(fixes.map((f) => [normalizeName(f.db_name), f.corrected_name]));

  const resolveNew = (lid, currentName) => {
    if (idSet.has(Number(lid)) && nameById.has(Number(lid))) return nameById.get(Number(lid));
    const byOld = nameByOld.get(normalizeName(currentName));
    return byOld || null;
  };

  const modRows = await query(
    `SELECT id, marks_json FROM exam_moderation_batches WHERE institution_id = ?`,
    [institutionId]
  ).catch(() => []);
  let touched = 0;
  for (const row of modRows) {
    let json = row.marks_json;
    if (typeof json === "string") { try { json = JSON.parse(json); } catch { continue; } }
    if (!json || !Array.isArray(json.learners)) continue;
    let changed = false;
    json.learners.forEach((l) => {
      const next = resolveNew(l.learner_id, l.learner_name);
      if (next && l.learner_name !== next) {
        l.learner_name = next;
        changed = true;
      }
    });
    if (changed) {
      await query(`UPDATE exam_moderation_batches SET marks_json = ?, updated_at = NOW() WHERE id = ?`,
        [JSON.stringify(json), row.id]).catch(() => null);
      touched += 1;
    }
  }

  const meritRows = await query(
    `SELECT id, list_json FROM exam_merit_lists WHERE institution_id = ?`,
    [institutionId]
  ).catch(() => []);
  for (const row of meritRows) {
    let json = row.list_json;
    if (typeof json === "string") { try { json = JSON.parse(json); } catch { continue; } }
    if (!json || !Array.isArray(json.entries)) continue;
    let changed = false;
    json.entries.forEach((e) => {
      const next = resolveNew(e.learner_id, e.learner_name);
      if (next && e.learner_name !== next) {
        e.learner_name = next;
        changed = true;
      }
    });
    if (changed) {
      await query(`UPDATE exam_merit_lists SET list_json = ? WHERE id = ?`,
        [JSON.stringify(json), row.id]).catch(() => null);
      touched += 1;
    }
  }
  if (touched) console.log(`[IMIS] Refreshed learner names in ${touched} moderation/merit snapshot(s).`);
}

main().catch((err) => {
  console.error("[IMIS] Failed:", err.message || err);
  process.exit(1);
});
