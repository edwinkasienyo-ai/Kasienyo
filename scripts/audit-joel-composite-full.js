#!/usr/bin/env node
"use strict";
/**
 * Full Joel Omino structured composite audit — all batches, all structured LAs.
 * Outputs CSV + JSON report; optionally applies corrections.
 *
 * Usage:
 *   node scripts/audit-joel-composite-full.js --dry-run
 *   node scripts/audit-joel-composite-full.js --apply
 *   node scripts/audit-joel-composite-full.js --apply --active-batch   (default)
 *   node scripts/audit-joel-composite-full.js --apply --all-batches
 *   node scripts/audit-joel-composite-full.js --apply --batch-id=83
 */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const {
  getColumnGroups,
  getCompositeEntryConfig,
  sumComponentParts
} = require("../src/services/joelOminoLearningAreaGroups");

const JOEL_CODE = "042/CS/001";
const APPLY = process.argv.includes("--apply");
const DRY_RUN = !APPLY || process.argv.includes("--dry-run");
const ALL_BATCHES = process.argv.includes("--all-batches");
const ACTIVE_BATCH = !ALL_BATCHES || process.argv.includes("--active-batch");
const BATCH_ID = Number(process.argv.find((a) => a.startsWith("--batch-id="))?.split("=")[1] || 0);
const AUTO_NOMINAL = process.argv.includes("--auto-nominal") || APPLY;

function buildCompositeTargets(grade) {
  const targets = [];
  const seen = new Set();
  const add = (target) => {
    const key = target.totalComp.entryLa;
    if (!key || seen.has(key)) return;
    seen.add(key);
    targets.push(target);
  };
  getColumnGroups(grade).forEach((group) => {
    if (group.single) return;
    const totalComp = group.components.find((c) => c.total);
    if (!totalComp?.entryLa) return;
    add({
      group,
      totalComp,
      partComps: group.components.filter((c) => !c.total),
      parentLa: group.parentLa || group.entryLabel
    });
  });
  const n = Number(String(grade).replace(/\D/g, "")) || 0;
  if (n >= 7) {
    ["Integrated Science", "English", "Kiswahili", "English/KSL", "Kiswahili/KSL"].forEach((la) => {
      const cfg = getCompositeEntryConfig(la, grade);
      if (!cfg?.components?.length) return;
      const totalComp = cfg.components.find((c) => c.total);
      if (!totalComp?.entryLa) return;
      add({
        group: null,
        totalComp,
        partComps: cfg.components.filter((c) => !c.total),
        parentLa: la,
        cfg
      });
    });
  }
  return targets;
}

function partLabel(comp) {
  return comp.label || comp.key || comp.entryLa;
}

function hasNumeric(v) {
  return typeof v === "number" && !Number.isNaN(v);
}

function isUnifiedTotalOnly(marksMap, target) {
  const totalLa = target.totalComp.entryLa;
  if (!hasNumeric(marksMap[totalLa])) return false;
  const hasPart = target.partComps.some((c) => {
    const aliases = [c.entryLa, ...(c.subjects || [])].filter(Boolean);
    return aliases.some((a) => hasNumeric(marksMap[a]));
  });
  return !hasPart;
}

function computeCorrectTotal(marksMap, target, grade) {
  if (target.group && isUnifiedTotalOnly(marksMap, target)) return { skip: true, reason: "unified-total-only" };
  const resolved = {};
  const partsEntered = [];
  target.partComps.forEach((c) => {
    const la = c.entryLa || (c.subjects || [])[0];
    const aliases = [la, ...(c.subjects || [])].filter(Boolean);
    let val = null;
    for (const a of aliases) {
      if (marksMap[a] != null && typeof marksMap[a] === "number") {
        val = marksMap[a];
        break;
      }
    }
    if (val != null) {
      resolved[c.key] = val;
      partsEntered.push({ label: partLabel(c), la, entered: val });
    }
  });
  if (!partsEntered.length) return { skip: true, reason: "no-parts" };
  const correct = sumComponentParts(target.totalComp, resolved, grade);
  return { correct, partsEntered, resolved };
}

function totalFieldLabel(totalComp, parentLa) {
  const lab = totalComp.label || "";
  if (/jum/i.test(lab)) return "Jumla";
  if (/tot/i.test(lab)) return "TOT";
  if (/total/i.test(lab)) return "TOTAL";
  return lab || parentLa;
}

(async () => {
  const [inst] = await query(
    `SELECT id, institution_code, institution_name FROM institutions WHERE institution_code = ? LIMIT 1`,
    [JOEL_CODE]
  );
  if (!inst) {
    console.error("Joel Omino institution not found (code:", JOEL_CODE, ")");
    process.exit(1);
  }
  console.log(`Institution: ${inst.institution_name} (id=${inst.id}, code=${inst.institution_code})`);

  let batches;
  if (BATCH_ID) {
    batches = await query(
      `SELECT id, batch_number, grade, exam_session FROM exam_batch_numbers WHERE institution_id = ? AND id = ?`,
      [inst.id, BATCH_ID]
    );
  } else if (ACTIVE_BATCH) {
    batches = await query(
      `SELECT id, batch_number, grade, exam_session FROM exam_batch_numbers
       WHERE institution_id = ? ORDER BY id DESC LIMIT 1`,
      [inst.id]
    );
    console.log("Scope: ACTIVE BATCH ONLY (latest batch for Joel Omino)");
  } else {
    batches = await query(
      `SELECT id, batch_number, grade, exam_session FROM exam_batch_numbers
       WHERE institution_id = ? ORDER BY id DESC LIMIT 3`,
      [inst.id]
    );
    console.log("Scope: last 3 batches");
  }
  if (!batches.length) {
    console.error("No batches found");
    process.exit(1);
  }

  const learnerNames = new Map();
  const learnersMeta = await query(
    `SELECT id, full_name, grade, stream FROM learners WHERE institution_id = ?`,
    [inst.id]
  );
  learnersMeta.forEach((l) => learnerNames.set(l.id, { name: l.full_name, grade: l.grade, stream: l.stream }));

  const rowKey = (r) => `${r.batch_id}|${r.learner_id}|${r.total_la}|${r.status}`;

  async function resolveCandidateRegistrationId(batch, learnerId, learnerName, grade, stream) {
    const fromMarks = await query(
      `SELECT candidate_registration_id FROM exam_marks_records
       WHERE institution_id = ? AND batch_id = ? AND learner_id = ?
         AND candidate_registration_id IS NOT NULL AND candidate_registration_id > 0
       LIMIT 1`,
      [inst.id, batch.id, learnerId]
    );
    if (fromMarks.length && fromMarks[0].candidate_registration_id) {
      return fromMarks[0].candidate_registration_id;
    }

    const existing = await query(
      `SELECT id FROM exam_candidate_registrations
       WHERE institution_id = ? AND batch_id = ? AND learner_id = ? LIMIT 1`,
      [inst.id, batch.id, learnerId]
    );
    if (existing.length) return existing[0].id;

    if (!AUTO_NOMINAL || DRY_RUN) return null;

    const learner = await query(
      `SELECT id, full_name, admission_number, assessment_number, upi_number, birth_certificate_number, grade, stream
       FROM learners WHERE institution_id = ? AND id = ? LIMIT 1`,
      [inst.id, learnerId]
    );
    if (!learner.length) return null;
    const l = learner[0];
    const sessionId = null;
    await query(
      `INSERT INTO exam_candidate_registrations
        (institution_id, session_id, batch_id, learner_id, admission_number, assessment_number, upi_number,
         birth_certificate_number, learner_name, grade, stream, registration_mode, status, metadata_json)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        inst.id, sessionId, batch.id, learnerId,
        l.admission_number || null, l.assessment_number || null, l.upi_number || null,
        l.birth_certificate_number || null,
        l.full_name || learnerName, grade || l.grade || batch.grade, stream || l.stream || null,
        "audit_auto", "registered",
        JSON.stringify({ audit_nominal_auto: true, source: "audit-joel-composite-full" })
      ]
    );
    const created = await query(
      `SELECT id FROM exam_candidate_registrations
       WHERE institution_id = ? AND batch_id = ? AND learner_id = ? LIMIT 1`,
      [inst.id, batch.id, learnerId]
    );
    return created[0]?.id || null;
  }

  const seenRows = new Set();
  const allRows = [];
  const corrections = [];
  const missingTotals = [];

  for (const batch of batches) {
    console.log(`\nBatch: ${batch.batch_number} (id=${batch.id})`);
    const marks = await query(
      `SELECT m.id, m.learner_id, m.learning_area, m.marks, m.special_code,
              l.grade AS learner_grade, l.stream AS learner_stream, l.full_name
       FROM exam_marks_records m
       LEFT JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
       WHERE m.institution_id = ? AND m.batch_id = ?`,
      [inst.id, batch.id]
    );

    const byLearner = new Map();
    marks.forEach((r) => {
      const grade = r.learner_grade || batch.grade || "";
      const key = `${r.learner_id}|${grade}`;
      if (!byLearner.has(key)) {
        byLearner.set(key, {
          learnerId: r.learner_id,
          grade,
          stream: r.learner_stream || "",
          name: r.full_name,
          map: {}
        });
      }
      const e = byLearner.get(key);
      if (r.learner_stream) e.stream = r.learner_stream;
      if (r.full_name) e.name = r.full_name;
      const code = String(r.special_code || "").toUpperCase();
      if (code === "X" || code === "Y") e.map[r.learning_area] = code;
      else if (r.marks != null && r.marks !== "") e.map[r.learning_area] = Number(r.marks);
    });

    for (const [, { learnerId, grade, stream, name, map }] of byLearner) {
      const meta = learnerNames.get(learnerId) || {};
      const learnerName = name || meta.name || `Learner #${learnerId}`;
      const gradeStream = `${grade || meta.grade || "?"} / ${stream || meta.stream || "?"}`;
      const targets = buildCompositeTargets(grade || meta.grade || batch.grade);

      for (const target of targets) {
        const totalLa = target.totalComp.entryLa;
        const result = computeCorrectTotal(map, target, grade || meta.grade);
        if (result.skip) continue;

        const stored = map[totalLa];
        const storedNum = typeof stored === "number" ? stored : null;
        const partsStr = result.partsEntered.map((p) => `${p.label}=${p.entered}`).join(", ");
        const totalLabel = totalFieldLabel(target.totalComp, target.parentLa);

        const row = {
          batch: batch.batch_number,
          batch_id: batch.id,
          grade_stream: gradeStream,
          learner_id: learnerId,
          learner_name: learnerName,
          subject: target.parentLa,
          parts_entered: partsStr,
          system_total_before: storedNum,
          correct_total: result.correct,
          total_field: totalLabel,
          total_la: totalLa,
          status: "ok"
        };

        if (storedNum == null && result.correct != null) {
          row.status = "missing-total";
          row.system_total_before = null;
          if (!seenRows.has(rowKey(row))) {
            seenRows.add(rowKey(row));
            missingTotals.push(row);
            allRows.push(row);
          }
        } else if (storedNum != null && result.correct != null && Math.abs(storedNum - result.correct) >= 0.05) {
          row.status = "wrong-total";
          if (!seenRows.has(rowKey(row))) {
            seenRows.add(rowKey(row));
            corrections.push({ ...row, before: storedNum, after: result.correct, institution_id: inst.id });
            allRows.push(row);
          }
        }
      }
    }
  }

  const ts = Date.now();
  const reportDir = path.join(__dirname, "../reports");
  fs.mkdirSync(reportDir, { recursive: true });
  const jsonPath = path.join(reportDir, `joel-composite-audit-${ts}.json`);
  const csvPath = path.join(reportDir, `joel-composite-audit-${ts}.csv`);

  const csvHeader = "Batch,Grade/Stream,Learner,Subject,Parts Entered,System Total Before,Correct Total,Total Field,Status\n";
  const csvBody = allRows.map((r) =>
    [
      r.batch,
      `"${r.grade_stream}"`,
      `"${String(r.learner_name).replace(/"/g, '""')}"`,
      `"${r.subject}"`,
      `"${r.parts_entered}"`,
      r.system_total_before ?? "",
      r.correct_total ?? "",
      r.total_field,
      r.status
    ].join(",")
  ).join("\n");
  const perLearnerPath = path.join(reportDir, `joel-composite-per-learner-${ts}.csv`);
  const byLearnerReport = new Map();
  allRows.forEach((r) => {
    const k = `${r.learner_id}|${r.learner_name}`;
    if (!byLearnerReport.has(k)) {
      byLearnerReport.set(k, { name: r.learner_name, grade_stream: r.grade_stream, items: [] });
    }
    byLearnerReport.get(k).items.push(r);
  });
  const plHeader = "Learner,Grade/Stream,Subject,Parts Entered,Was,System Now,Correct,Field,Status\n";
  const plBody = [];
  [...byLearnerReport.values()].sort((a, b) => a.name.localeCompare(b.name)).forEach((learner) => {
    learner.items.forEach((r) => {
      plBody.push([
        `"${String(learner.name).replace(/"/g, '""')}"`,
        `"${learner.grade_stream}"`,
        `"${r.subject}"`,
        `"${r.parts_entered}"`,
        r.system_total_before ?? "",
        r.status === "wrong-total" ? r.system_total_before : (r.system_total_before ?? ""),
        r.correct_total ?? "",
        r.total_field,
        r.status
      ].join(","));
    });
  });
  fs.writeFileSync(perLearnerPath, plHeader + plBody.join("\n"));
  fs.writeFileSync(csvPath, csvHeader + csvBody);
  fs.writeFileSync(jsonPath, JSON.stringify({
    institution: inst,
    generated_at: new Date().toISOString(),
    mode: DRY_RUN ? "dry-run" : "apply",
    wrong_totals: corrections.length,
    missing_totals: missingTotals.length,
    rows: allRows,
    corrections
  }, null, 2));

  console.log(`\n=== SUMMARY ===`);
  console.log(`Wrong totals: ${corrections.length}`);
  console.log(`Missing totals (parts entered but TOT/Jumla/Total row missing): ${missingTotals.length}`);
  if (missingTotals.length && DRY_RUN) {
    console.log("  → On --apply, learners are auto-added to nominal roll if they already have marks in this batch.");
  }
  console.log(`Report CSV: ${csvPath}`);
  console.log(`Per-learner CSV: ${perLearnerPath}`);
  console.log(`Report JSON: ${jsonPath}`);

  console.log(`\n--- Sample corrections (up to 15) ---`);
  corrections.slice(0, 15).forEach((c) => {
    console.log(
      `${c.grade_stream} | ${c.learner_name} | ${c.subject} | ${c.parts_entered} | was ${c.before} → should be ${c.after} (${c.total_field})`
    );
  });

  if (DRY_RUN) {
    console.log("\nDRY RUN — no database changes. Re-run with --apply to correct.");
    process.exit(0);
  }

  if (!corrections.length && !missingTotals.length) {
    console.log("\nNothing to correct.");
    process.exit(0);
  }

  const backupPath = path.join(reportDir, `joel-composite-backup-${ts}.json`);
  const toFix = [...corrections];
  for (const m of missingTotals) {
    toFix.push({ ...m, before: null, after: m.correct_total, institution_id: inst.id });
  }

  let updated = 0;
  let inserted = 0;
  let skipped = 0;
  let nominalAuto = 0;
  const batchById = new Map(batches.map((b) => [b.id, b]));
  for (const c of toFix) {
    const existing = await query(
      `SELECT id, marks FROM exam_marks_records
       WHERE institution_id = ? AND batch_id = ? AND learner_id = ? AND learning_area = ? LIMIT 1`,
      [inst.id, c.batch_id, c.learner_id, c.total_la]
    );
    if (existing.length) {
      await query(
        `UPDATE exam_marks_records SET marks = ?, special_code = NULL, updated_at = NOW()
         WHERE id = ?`,
        [c.after, existing[0].id]
      );
      updated += 1;
    } else {
      const batch = batchById.get(c.batch_id);
      const [g, st] = String(c.grade_stream).split("/").map((s) => s.trim());
      const hadReg = await query(
        `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
        [inst.id, c.batch_id, c.learner_id]
      );
      const regId = batch
        ? await resolveCandidateRegistrationId(batch, c.learner_id, c.learner_name, g, st)
        : null;
      if (!hadReg.length && regId) nominalAuto += 1;
      if (!regId) {
        skipped += 1;
        continue;
      }
      const gradeVal = g && g !== "?" ? g : null;
      const streamVal = st && st !== "?" ? st : null;
      await query(
        `INSERT INTO exam_marks_records
          (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, status, metadata_json)
         VALUES (?,?,?,?,?,?,?,?)`,
        [
          inst.id, c.batch_id, c.learner_id, regId, c.total_la, c.after,
          "entered",
          JSON.stringify({ composite_total: true, audit_fix: ts, grade: gradeVal, stream: streamVal })
        ]
      );
      inserted += 1;
    }
  }
  const fixLog = path.join(reportDir, `joel-composite-corrections-applied-${ts}.json`);
  fs.writeFileSync(fixLog, JSON.stringify({ updated, inserted, skipped, nominalAuto, corrections: toFix }, null, 2));
  console.log(`\nApplied: ${updated} updated, ${inserted} inserted, ${nominalAuto} auto-registered on nominal roll, ${skipped} skipped. Log: ${fixLog}`);

  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
