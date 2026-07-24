#!/usr/bin/env node
"use strict";
const ExcelJS = require("exceljs");
const fs = require("fs");
const path = require("path");

async function main() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Marks");
  ws.addRow(["Name", "PP1", "PP2"]);
  ws.addRow(["JANE DOE", 31, 12]);
  ws.addRow(["JON SMITH", 28, 15]);
  ws.addRow(["MARYANNE WHITNEY", 25, 18]);
  const out = path.join(__dirname, "data", "joel-ocr-smoke-sample.xlsx");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await wb.xlsx.writeFile(out);
  console.log("Wrote", out);
}
main().catch((e) => { console.error(e); process.exit(1); });
