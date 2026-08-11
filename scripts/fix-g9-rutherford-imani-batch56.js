#!/usr/bin/env node
"use strict";
/** ONLY RUTHERFORD IMANI — maths, INT SCI pp1/pp2/total, CRE, AGR, CA, PT. Batch #56. */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { query } = require("../src/config/db");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const dryRun = !process.argv.includes("--apply");
const LEARNER_NAME = "RUTHERFORD IMANI";

/** Verified: Blue maths photo 87; INT PP1=69 (audit); user PP2=20 total=89; Blue photos AGR/CA/PT; CRE user 92 */
const MARKS = {
  "Mathematics": 87,
  "Integrated Science Paper 1": 69,
  "Integrated Science Paper 2": 20,
  "Integrated Science": 89,
  "Christian Religious Education": 92,
  "Agriculture and Nutrition": 98,
  "Creative Arts and Sports": 89,
  "Pre-Technical Studies": 88
};

const LA_TRY = {
  "Christian Religious Education": ["Christian Religious Education Activities", "Religious Education", "CRE"],
  "Agriculture and Nutrition": ["Agriculture"],
  "Creative Arts and Sports": ["Creative Arts"]
};

const ZONAL_PATCH = {
  maths: 87,
  is1: 69,
  is2: 20,
  isTot: 89,
  cre: 92,
  agric: 98,
  ca: 89,
  pt: 88
};

const AUDIT_BEFORE = {
  maths: 17,
  is1: 69,
  is2: 98,
  isTot: 99,
  cre: 89,
  agric: 88,
  ca: 88,
  pt: 98
};

function norm(s) {
  return String(s || "").toUpperCase().replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim();
}

function patchZonalAuthority() {
  const paths = [
    path.join(__dirname, "..", "public", "data", "g9-zonal-pdf-authority.json"),
    path.join(__dirname, "data", "g9-zonal-pdf-authority.json")
  ];
  const report = { patched: [], skipped: [] };
  for (const fp of paths) {
    if (!fs.existsSync(fp)) {
      report.skipped.push({ file: fp, reason: "missing" });
      continue;
    }
    const data = JSON.parse(fs.readFileSync(fp, "utf8"));
    const key = LEARNER_NAME;
    const entry = data.byName?.[key];
    if (!entry) {
      report.skipped.push({ file: fp, reason: "learner not in byName" });
      continue;
    }
    Object.assign(entry.marks, ZONAL_PATCH);
    const idx = (data.learners || []).findIndex((l) => norm(l.name) === norm(key));
    if (idx >= 0) Object.assign(data.learners[idx].marks, ZONAL_PATCH);
    if (!dryRun) {
      try {
        fs.writeFileSync(fp, JSON.stringify(data, null, 2) + "\n");
        report.patched.push(fp);
      } catch (e) {
        report.skipped.push({ file: fp, reason: e.code || e.message });
      }
    } else {
      report.patched.push(fp);
    }
  }
  return report;
}

async function upsertMark(learnerId, regId, la, marks) {
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,'entered',?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=NULL, status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [JOEL, BATCH, learnerId, regId, la, marks, USER_ID,
      JSON.stringify({ source: "g9-rutherford-imani-batch56", at: new Date().toISOString() })]
  );
}

async function writeMark(learnerId, regId, la, val) {
  const aliases = LA_TRY[la] || [];
  const tried = [la, ...aliases];
  for (const name of tried) {
    const ex = await query(
      `SELECT id, marks FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=? LIMIT 1`,
      [JOEL, BATCH, learnerId, name]
    );
    if (ex.length) {
      await upsertMark(learnerId, regId, name, val);
      return name;
    }
  }
  await upsertMark(learnerId, regId, la, val);
  return la;
}

(async () => {
  console.log(`[g9-rutherford] ${dryRun ? "DRY-RUN" : "APPLY"} — ${LEARNER_NAME} only`);

  const learners = await query(
    `SELECT id, full_name, stream FROM learners
     WHERE institution_id=? AND status='Active' AND grade='Grade 9'`,
    [JOEL]
  );
  const hit = learners.find((l) => norm(l.full_name) === norm(LEARNER_NAME));
  if (!hit) {
    console.error(`${LEARNER_NAME} not found in DB`);
    process.exit(1);
  }

  const reg = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? ORDER BY id DESC LIMIT 1`,
    [JOEL, hit.id]
  );
  const regId = reg[0]?.id || null;

  const corrections = [];
  for (const [la, val] of Object.entries(MARKS)) {
    const field = Object.entries({
      maths: "Mathematics",
      is1: "Integrated Science Paper 1",
      is2: "Integrated Science Paper 2",
      isTot: "Integrated Science",
      cre: "Christian Religious Education",
      agric: "Agriculture and Nutrition",
      ca: "Creative Arts and Sports",
      pt: "Pre-Technical Studies"
    }).find(([, v]) => v === la)?.[0];
    const before = field ? AUDIT_BEFORE[field] : null;
    if (!dryRun && regId) {
      const usedLa = await writeMark(hit.id, regId, la, val);
      console.log(`  ${usedLa} → ${val}`);
    } else {
      console.log(`  ${la} → ${val} (was ${before ?? "?"})`);
    }
    corrections.push({ learning_area: la, before, after: val });
  }

  const zonal = patchZonalAuthority();
  console.log("  Zonal authority:", zonal);

  const outReport = {
    learner: LEARNER_NAME,
    learner_id: hit.id,
    stream: hit.stream,
    batch: BATCH,
    dry_run: dryRun,
    corrections,
    photo_sources: {
      mathematics: "Blue wave11 photo → 87",
      integrated_science_pp1: "Composite audit PP1=69 (unchanged)",
      integrated_science_pp2: "User correction 98→20 (was confused with SST/pre-tech)",
      integrated_science_total: "69+20=89",
      agriculture: "Blue wave11 photo → 98",
      creative_arts: "Blue wave11 photo → 89",
      pre_technical: "Blue wave11 photo → 88",
      cre: "User specified → 92"
    },
    zonal
  };
  const reportPath = path.join(__dirname, "data", "g9-rutherford-imani-fix-report.json");
  if (!dryRun) fs.writeFileSync(reportPath, JSON.stringify(outReport, null, 2));

  if (!dryRun) {
    const mod = spawnSync(process.execPath, [path.join(__dirname, "vps-g9-process-moderation-batch56.js")], {
      stdio: "inherit",
      cwd: path.join(__dirname, "..")
    });
    if (mod.status !== 0) process.exit(mod.status || 1);
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
