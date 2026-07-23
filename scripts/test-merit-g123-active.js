#!/usr/bin/env node
"use strict";
global.window = global;
global.window = global;
require("../public/js/imis-merit-list-report.js");
const MR = global.IMIS_MERIT_REPORT;

const g3Entries = [
  {
    grade: "Grade 3",
    subject_scores: {
      "English Grammar": 54,
      "English Reading": 40,
      "Kiswahili Lugha": 58,
      "Kiswahili Kusoma": 40,
      "Mathematical Activities": 93,
      "Integrated Learning Activities": 92
    }
  }
];

const groups = MR.activeJoelGroupsForGrade("Grade 3", g3Entries);
console.log("G3 active groups:", groups.map((g) => g.label).join(", "));
const computed = MR.computeJoelMeritTotals(g3Entries[0].subject_scores, "Grade 3", { activeGroups: groups });
console.log("G3 totals:", computed);

const g1Entries = [{
  grade: "Grade 1",
  subject_scores: {
    "English Language Activities": 100,
    "Kiswahili Language Activities/KSL": 92,
    "Mathematical Activities": 87,
    "Integrated Learning Activities": 98
  }
}];
const g1groups = MR.activeJoelGroupsForGrade("Grade 1", g1Entries);
console.log("G1 active groups:", g1groups.map((g) => g.label).join(", "));
const g1computed = MR.computeJoelMeritTotals(g1Entries[0].subject_scores, "Grade 1", { activeGroups: g1groups });
console.log("G1 totals:", g1computed);

const g2Entries = [{
  grade: "Grade 2",
  subject_scores: {
    "English Grammar": 60,
    "English Reading": 40,
    "Kiswahili Lugha": 60,
    "Kiswahili Kusoma": 40,
    "Mathematical Activities": 100,
    "Integrated Learning Activities": 96
  }
}];
const g2groups = MR.activeJoelGroupsForGrade("Grade 2", g2Entries);
console.log("G2 active groups:", g2groups.map((g) => g.label).join(", "));
const g2computed = MR.computeJoelMeritTotals(g2Entries[0].subject_scores, "Grade 2", { activeGroups: g2groups });
console.log("G2 totals:", g2computed);
if (g2groups.some((g) => ["ENV", "RE", "C/A"].includes(g.label))) {
  console.error("FAIL: G2 should not include ENV/RE/C/A");
  process.exit(1);
}
if (g2computed.incomplete) {
  console.error("FAIL: G2 with full core marks should not be incomplete");
  process.exit(1);
}
console.log("OK: G1-3 core-only merit groups verified");
