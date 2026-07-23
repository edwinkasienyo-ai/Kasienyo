#!/usr/bin/env node
"use strict";
/**
 * Tier 1.9 — verify mean calculation rules A and B.
 */
const {
  computeLearnerCurriculumTotal,
  computeSubjectStreamMean
} = require("../src/utils/marksMeanCalculation");

let failed = 0;

function assert(label, cond, detail = "") {
  if (!cond) {
    failed += 1;
    console.error(`FAIL ${label}${detail ? `: ${detail}` : ""}`);
  } else {
    console.log(`OK ${label}`);
  }
}

// Rule A — full curriculum denominator (8 LAs, 6×50 + 2×X = 300/800 = 37.5%)
{
  const scores = [
    { marks: 50, special_code: null },
    { marks: 50, special_code: null },
    { marks: null, special_code: "X" },
    { marks: null, special_code: "X" },
    { marks: 50, special_code: null },
    { marks: 50, special_code: null },
    { marks: 50, special_code: null },
    { marks: 50, special_code: null }
  ];
  const r = computeLearnerCurriculumTotal(scores, 8);
  assert("Rule A curriculum pct", r.meanPct === 37.5, `got ${r.meanPct}`);
  assert("Rule A grand total", r.grandTotal === 300, `got ${r.grandTotal}`);
}

// Rule A — Y cancels learner
{
  const scores = [{ marks: 80, special_code: null }, { marks: null, special_code: "Y" }];
  const r = computeLearnerCurriculumTotal(scores, 2);
  assert("Rule A Y cancelled", r.hasCancelled === true);
}

// Rule B — exclude X/Y/I from subject mean denominator
{
  const records = [
    { marks: 60, special_code: null },
    { marks: 80, special_code: null },
    { marks: null, special_code: "X" },
    { marks: null, special_code: "Y" },
    { marks: null, special_code: "I" }
  ];
  const r = computeSubjectStreamMean(records);
  assert("Rule B mean", r.mean === 70, `got ${r.mean}`);
  assert("Rule B count", r.learnerCount === 2, `got ${r.learnerCount}`);
  assert("Rule B excluded", r.excluded === 3, `got ${r.excluded}`);
}

process.exit(failed ? 1 : 0);
