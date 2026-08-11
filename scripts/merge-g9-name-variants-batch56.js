#!/usr/bin/env node
"use strict";
/**
 * Merge G9 name-variant duplicate learners → canonical register name.
 * Transfers marks on batch #56, then deactivates or hard-deletes duplicate.
 * Usage: node scripts/merge-g9-name-variants-batch56.js [--dry-run] [--hard-delete]
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const DRY = process.argv.includes("--dry-run");
const HARD = process.argv.includes("--hard-delete");

/** variant spelling → canonical register full_name */
const VARIANT_TO_CANONICAL = {
  "ERICK JUNIOR": "ERICK JUNIOR OBILO",
  "ERICK JUNIOR O.": "ERICK JUNIOR OBILO",
  "FIDELLIS OMULLO": "FIDELIS OMULO",
  "FIDELIS OMULLO": "FIDELIS OMULO",
  "GRANNIS NYAMBOKI": "GRANIS NYAMBEKI",
  "GRANNIS NYAMBEKI": "GRANIS NYAMBEKI",
  "LEON HENRY OMONDI": "LEON HENRY",
  "NICOLE JACKY ATIENO": "NICOLE ATIENO",
  "NICOLE JACKY A.": "NICOLE ATIENO",
  "NICOLE JACKY": "NICOLE ATIENO",
  "ANSELM KISIA": "ANSLEM KIZIA",
  "ANSELM KIZIAH": "ANSLEM KIZIA",
  "ANSLEM KISIA": "ANSLEM KIZIA",
  "LEILA PAVINE": "LEILA PAVINE AKINYI",
  "LEILA PARRINE": "LEILA PAVINE AKINYI",
  "EVY MARION AKINYI": "EVY MARION",
  "IVY MARIAN": "EVY MARION",
  "FABRIGRAS OMANDI": "FABRIGAS OMONDI",
  "KACH NYOK": "KOCH NYOK ABIEM",
  "KOCH NYOK": "KOCH NYOK ABIEM",
  "LOCH NYOCK": "KOCH NYOK ABIEM",
  "VIDAHWHITE ASWINA": "VIDAH WHITE",
  "VIDAHWHITE AZWINA": "VIDAH WHITE",
  "IDAH WHITE": "VIDAH WHITE",
  "AVRIL CATE ACHIENG": "AVRIL CATE ACHIENG",
  "DOREEN OKETCH": "DORINE ATIENO OKEC",
  "DOREEN OKOTCH": "DORINE ATIENO OKEC",
  "AGOROL MA": "AGOROT ATEM",
  "BRANNAM BRIGHTON": "BRANAM BRIGHTONE",
  "BRANNAM BRIGHTONE": "BRANAM BRIGHTONE",
  "CLIDE AMONY": "CLYDE ANTONY",
  "CLIDE ANTONY": "CLYDE ANTONY",
  "PHREZIAH AKINYI": "PHRAIZIA AKINYI",
  "PHRASIA AKINYI": "PHRAIZIA AKINYI",
  "EVANCE OSANO": "EVANS OMONDI",
  "KEVIN DINDO": "KEVINE OINDO",
  "KEVIN GADO": "KEVINE OINDO",
  "EMANUEL CLOUDE": "EMMANUEL CLAUDE",
  "KEYLA ANIE": "KEILA ANGIE",
  "VONRAI VELEAR": "VONIA VEALER",
  "LIZI AM": "LIZI ANN",
  "APRIL CATE": "AVRIL CATE ACHIENG",
  "DOREEN OCHUODHO": "Doreen Ochwedho",
  "DOREEN OKOTCH OCHUODHO": "Doreen Ochwedho",
  "DOREEN OKETCH": "DORINE ATIENO OKEC",
  "MITCHELLE KHANDY": "MICHELLE KHANDY",
  "MITCHOLLE KHANDY": "MICHELLE KHANDY",
  "YODAR VOLEAR": "VONIA VEALER",
  "YODAR VOLCAR": "VONIA VEALER",
  "COLINCE OCHIENG": "COLLINS OCHIENG",
  "LINCON SEBESTIAN": "LINCON SEBASTIAN",
  "FLORENCE ACHIENG": "FLORENCE ACHIENG",
  "JOYCE AMONDI": "JOYCE AMONDI",
  "POLICUP OCHIENG": "POLYCARP OCHIENG",
  "NICOLE BRAVIA": "NICOLE BRAVIA",
  "ARTHUR ALLAN": "ARTHUR ALLAN",
  "BRANAM BRIGHTONE": "BRANAM BRIGHTONE",
  "ERICK OBILO": "ERICK JUNIOR OBILO",
  "ERICK OBILLO": "ERICK JUNIOR OBILO",
  "NAPHLALI OTIENO": "NAPHTALI OTIENO",
  "NICOLE ATIENO J": "NICOLE ATIENO",
  "ELIZABATH ATIENO": "ELIZABETH ATIENO",
  "EVANCE OSANO": "EVANS OMONDI",
  "BRAMMY WAREN": "BRAMY WAREN",
  "BRIAN MUHUMA": "BRIAN MUHUMA",
  "SHARLET LOHAN": "SHARLET LOHAN",
  "AVril Carto": "AVRIL CATE ACHIENG",
  "AVRIL CARTO": "AVRIL CATE ACHIENG",
  "BRIAN MUCHURRA": "BRIAN MUHUMA",
  "ONIA VEALER": "Vonia Velear",
  "VONRAI VELEAR": "Vonia Velear",
  "IVIEN ROZYL": "Vivien Rozy",
  "RANNAM BRIGHTON": "BRANAM BRIGHTONE",
  "BRANNAM BRIGHTONE": "BRANAM BRIGHTONE",
  "NAFTALLY OTIENO": "NAPHTALI OTIENO",
  "ICTOR NDEGE": "Victor Ndogo",
  "IDAH WHITE": "VIDAH WHITE",
  "IOLA AKINYI": "Viola Akiniyi",
  "VIOLA AKINYI": "Viola Akiniyi",
  "LAILA PARVIN": "LEILA AKINYI",
  "LEILA PAVINE": "LEILA AKINYI",
  "LEILA PARRINE": "LEILA AKINYI",
  "LORLA PARRIN": "LEILA AKINYI",
  "MAGARET JOEL ARWA": "MARGARET JAEL",
  "BARRY KLARREN": "Barry Klarren"
};

async function findActive(name, stream) {
  const n = normalizeName(name);
  const rows = await query(
    `SELECT id, full_name, grade, stream, admission_number, status
     FROM learners WHERE institution_id=? AND grade='Grade 9' AND status='Active'`,
    [JOEL]
  );
  const hit = rows.filter((r) => normalizeName(r.full_name) === n);
  if (stream) {
    const s = hit.filter((r) => String(r.stream).toLowerCase() === String(stream).toLowerCase());
    if (s.length) return s[0];
  }
  return hit[0] || null;
}

async function ensureReg(target, stream) {
  const ex = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [JOEL, BATCH, target.id]
  );
  if (ex[0]?.id) return Number(ex[0].id);
  const ins = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,1)`,
    [JOEL, BATCH, target.id, target.full_name, target.admission_number || "", "Grade 9", stream || target.stream, "registered"]
  );
  return Number(ins.insertId);
}

async function transferMarks(fromId, toId, regId) {
  const marks = await query(
    `SELECT id, learning_area, marks FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND learner_id=?`,
    [JOEL, BATCH, fromId]
  );
  for (const m of marks) {
    await query(
      `INSERT INTO exam_marks_records
       (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status)
       VALUES (?,?,?,?,?,?,NULL,1,'entered')
       ON DUPLICATE KEY UPDATE marks=VALUES(marks), updated_at=NOW()`,
      [JOEL, BATCH, toId, regId, m.learning_area, m.marks]
    );
  }
  await query(`DELETE FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=?`, [JOEL, BATCH, fromId]);
  return marks.length;
}

async function removeDuplicateLearner(learnerId) {
  if (HARD) {
    try {
      await query(`DELETE FROM academic_marks WHERE institution_id=? AND learner_id=?`, [JOEL, learnerId]);
      await query(`DELETE FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=?`, [JOEL, learnerId]);
      await query(`DELETE FROM learners WHERE institution_id=? AND id=?`, [JOEL, learnerId]);
    } catch (e) {
      if (e.code === "ER_ROW_IS_REFERENCED_2") {
        await query(`UPDATE learners SET status='Inactive', updated_at=NOW() WHERE id=? AND institution_id=?`, [learnerId, JOEL]);
      } else throw e;
    }
  } else {
    await query(`UPDATE learners SET status='Inactive', updated_at=NOW() WHERE id=? AND institution_id=?`, [learnerId, JOEL]);
  }
}

(async () => {
  console.log(`[variants] G9 name-variant merge batch #${BATCH} (${DRY ? "DRY-RUN" : "APPLY"}${HARD ? ", HARD-DELETE" : ""})`);
  let merged = 0;
  let removed = 0;

  for (const [variant, canonical] of Object.entries(VARIANT_TO_CANONICAL)) {
    if (normalizeName(variant) === normalizeName(canonical)) continue;
    const dupes = (await query(
      `SELECT id, full_name, stream, admission_number FROM learners
       WHERE institution_id=? AND grade='Grade 9' AND status='Active'`,
      [JOEL]
    )).filter((r) => normalizeName(r.full_name) === normalizeName(variant));

    for (const dupe of dupes) {
      const target = await findActive(canonical, dupe.stream);
      if (!target || target.id === dupe.id) {
        console.log(`  SKIP ${dupe.full_name} (#${dupe.id}) → ${canonical}: canonical not found`);
        continue;
      }
      console.log(`  ${dupe.full_name} (#${dupe.id}) → ${target.full_name} (#${target.id})`);
      if (!DRY) {
        const regId = await ensureReg(target, dupe.stream);
        const n = await transferMarks(dupe.id, target.id, regId);
        await removeDuplicateLearner(dupe.id);
        merged += n;
      }
      removed += 1;
    }
  }

  // Literal duplicate names (same normalized name, multiple IDs same stream)
  const all = await query(
    `SELECT id, full_name, stream, admission_number FROM learners
     WHERE institution_id=? AND grade='Grade 9' AND status='Active' ORDER BY stream, full_name, id`,
    [JOEL]
  );
  const groups = new Map();
  for (const r of all) {
    const key = `${r.stream}|${normalizeName(r.full_name)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  for (const [, list] of groups) {
    if (list.length < 2) continue;
    const canonical = list.find((r) => !String(r.admission_number || "").startsWith("JOC/G9/")) || list[0];
    for (const dupe of list) {
      if (dupe.id === canonical.id) continue;
      console.log(`  DUP ${dupe.full_name} (#${dupe.id}) → ${canonical.full_name} (#${canonical.id})`);
      if (!DRY) {
        const regId = await ensureReg(canonical, dupe.stream);
        merged += await transferMarks(dupe.id, canonical.id, regId);
        await removeDuplicateLearner(dupe.id);
      }
      removed += 1;
    }
  }

  console.log(`\n[variants] Removed ${removed} duplicate learner(s), mark rows merged: ${merged}`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
