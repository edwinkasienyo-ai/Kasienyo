"use strict";
const fs = require("fs");
const html = fs.readFileSync("public/dashboard.html", "utf8");
const re = /script src="([^"]+)"/g;
let m;
const scripts = [];
while ((m = re.exec(html))) scripts.push(m[1]);

function isExamLazy(clean) {
  const lower = clean.toLowerCase();
  return /imis-exam|exam-v2|imis-merit|marks-entry-wizard|html2pdf|merit-grade-analytics|imis-exam-ocr|imis-marks-entry-wizard|marks-entry-window-comms|modules\/examinations/.test(
    lower
  );
}

const exam = scripts.filter((s) => isExamLazy(s.split("?")[0]));
console.log("count", exam.length);
exam.forEach((s) => console.log(s));
