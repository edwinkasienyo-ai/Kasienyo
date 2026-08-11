#!/usr/bin/env node
"use strict";
/** Review G123 photo import fuzzy matches for possible duplicates. */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const REPORT = path.join(__dirname, "..", "reports", "g123-photo-import-report.json");
const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);

function tokens(n) {
  return normalizeName(n).split(/\s+/).filter((t) => t.length > 1);
}

function score(a, b) {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.length || !tb.length) return 0;
  const set = new Set(ta);
  let shared = 0;
  tb.forEach((t) => { if (set.has(t)) shared += 1; });
  let s = shared / Math.max(ta.length, tb.length);
  if (ta[ta.length - 1] === tb[tb.length - 1]) s += 0.15;
  return s;
}

async function main() {
  const report = JSON.parse(fs.readFileSync(REPORT, "utf8"));
  const learners = await query(
    "SELECT id, full_name, grade, stream FROM learners WHERE institution_id=? AND status='Active'",
    [JOEL_INST]
  );
  const fuzzy = [];
  for (const sec of report.sections || []) {
    for (const l of sec.learners || []) {
      if (l.match !== "fuzzy" && l.match !== "reversed") continue;
      const sheet = l.sheet_name;
      const db = l.db_name;
      if (normalizeName(sheet) === normalizeName(db)) continue;
      const sameStream = learners.filter((x) =>
        x.grade === sec.grade
        && String(x.stream).toLowerCase() === String(sec.stream).toLowerCase()
        && normalizeName(x.full_name) !== normalizeName(db)
      );
      const dupCandidates = sameStream
        .map((x) => ({ ...x, score: score(sheet, x.full_name) }))
        .filter((x) => x.score >= 0.55)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);
      fuzzy.push({
        grade: sec.grade,
        stream: sec.stream,
        sheet_name: sheet,
        matched_to: db,
        learner_id: l.learner_id,
        possible_duplicates: dupCandidates.map((c) => ({
          id: c.id,
          name: c.full_name,
          score: Math.round(c.score * 100) / 100
        }))
      });
    }
  }
  const out = path.join(__dirname, "..", "reports", "g123-fuzzy-match-review.json");
  fs.writeFileSync(out, JSON.stringify({ reviewed_at: new Date().toISOString(), fuzzy_count: fuzzy.length, items: fuzzy }, null, 2) + "\n");
  console.log(`Fuzzy matches: ${fuzzy.length}`);
  const risky = fuzzy.filter((f) => f.possible_duplicates.length > 0);
  console.log(`With possible duplicate register names: ${risky.length}`);
  risky.forEach((f) => {
    console.log(`\n${f.grade} ${f.stream}: sheet "${f.sheet_name}" → "${f.matched_to}"`);
    f.possible_duplicates.forEach((d) => console.log(`  ? also similar: ${d.name} (${d.score}) id=${d.id}`));
  });
  console.log(`\nFull report: ${out}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
