#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const USER = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const REBUILD = process.argv.includes("--rebuild");

function parseJson(v, fb) {
  if (v == null) return fb;
  if (typeof v === "object") return v;
  try { return JSON.parse(v); } catch (_) { return fb; }
}

(async () => {
  const over = await query(
    `SELECT l.full_name, l.stream, m.learning_area, m.marks
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND m.marks>100
     ORDER BY l.stream, l.full_name`,
    [JOEL, BATCH]
  );

  if (REBUILD || over.length) {
    console.log(`[audit] marks>100: ${over.length}${REBUILD ? " (rebuild requested)" : " — running composite fix + moderation"}`);
    try {
      const { spawnSync } = require("child_process");
      const path = require("path");
      spawnSync(process.execPath, [path.join(__dirname, "fix-g9-composite-from-photo-batch56.js")], { stdio: "inherit", cwd: path.join(__dirname, "..") });
    } catch (e) {
      console.warn("[audit] composite fix:", e.message);
    }
    console.log("[audit] Rebuilding moderation + merit list...");
    await wf.processModeration(query, JOEL, BATCH, { incremental: false }, USER);
    await wf.generateMeritList(query, JOEL, BATCH, USER);
  }

  const meritRow = await query(
    `SELECT list_json, generated_at FROM exam_merit_lists
     WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
    [JOEL, BATCH]
  );
  const listJson = parseJson(meritRow[0]?.list_json, {});
  const entries = (listJson.entries || []).filter((e) => String(e.grade || "").includes("9"));
  entries.sort((a, b) => {
    const pa = Number(a.position || 9999);
    const pb = Number(b.position || 9999);
    if (pa !== pb) return pa - pb;
    return Number(b.total || 0) - Number(a.total || 0);
  });
  const top10 = entries.slice(0, 10).map((e, i) => ({
    rank: e.position || i + 1,
    name: e.learner_name,
    stream: e.stream,
    total: e.total,
    mean: e.mean,
    percentage: e.percentage,
    band: e.cbc_band || e.achievement
  }));

  const overAfter = await query(
    `SELECT COUNT(*) n FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND m.marks>100`,
    [JOEL, BATCH]
  );

  console.log(JSON.stringify({
    merit_generated_at: meritRow[0]?.generated_at || null,
    g9_merit_entries: entries.length,
    marks_over_100_before: over.length,
    marks_over_100_after: Number(overAfter[0]?.n || 0),
    top10
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
