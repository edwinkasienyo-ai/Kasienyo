#!/usr/bin/env node
"use strict";
/** Find G9 Active learners with JOC/G9 auto admission numbers (likely import dupes). */
require("dotenv").config();
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);

(async () => {
  const rows = await query(
    `SELECT id, full_name, stream, admission_number, status
     FROM learners WHERE institution_id=? AND grade='Grade 9' AND status='Active'
     ORDER BY stream, full_name`,
    [JOEL]
  );
  const joc = rows.filter((r) => /JOC\/G9\//i.test(String(r.admission_number || "")));
  const byStream = {};
  for (const r of rows) {
    byStream[r.stream] = (byStream[r.stream] || 0) + 1;
  }
  // Fuzzy: same first+last token, different middle
  const groups = new Map();
  for (const r of rows) {
    const parts = normalizeName(r.full_name).split(/\s+/);
    const key = `${r.stream}|${parts[0]}|${parts[parts.length - 1]}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const fuzzy = [...groups.entries()].filter(([, list]) => list.length > 1);

  console.log(JSON.stringify({
    active_by_stream: byStream,
    total_active: rows.length,
    joc_g9_count: joc.length,
    joc_g9_sample: joc.slice(0, 20),
    fuzzy_name_groups: fuzzy.slice(0, 25).map(([k, list]) => ({
      key: k,
      learners: list.map((r) => ({ id: r.id, name: r.full_name, adm: r.admission_number }))
    }))
  }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
