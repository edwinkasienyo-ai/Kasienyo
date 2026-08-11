#!/usr/bin/env node
"use strict";
/** Export g9-comprehensive-marks-list.json to CSV for review */
const fs = require("fs");
const path = require("path");
const IN = path.join(__dirname, "data", "g9-comprehensive-marks-list.json");
const OUT = path.join(__dirname, "data", "g9-comprehensive-marks-list.csv");
const data = JSON.parse(fs.readFileSync(IN, "utf8"));
const headers = ["Rank", "Stream", "Name", "Eng PP1", "Eng PP2", "Eng Tot", "Kis PP1", "Kis PP2", "Kis Tot", "Maths", "Int PP1", "Int PP2", "Int Tot", "SST", "CRE", "Agric", "CA", "Pre-Tec", "Grand Total"];
const lines = [headers.join(",")];
for (const r of data.ranked_learners || []) {
  const m = r.marks || {};
  lines.push([
    r.rank, r.stream, `"${r.name}"`,
    m.eng_pp1 ?? "", m.eng_pp2 ?? "", m.eng_total ?? "",
    m.kis_pp1 ?? "", m.kis_pp2 ?? "", m.kis_total ?? "",
    m.maths ?? "", m.int_pp1 ?? "", m.int_pp2 ?? "", m.int_total ?? "",
    m.sst ?? "", m.cre ?? "", m.agric ?? "", m.ca ?? "", m.pre_tec ?? "",
    m.grand_total ?? ""
  ].join(","));
}
fs.writeFileSync(OUT, lines.join("\n"));
console.log(`Wrote ${lines.length - 1} rows → ${OUT}`);
