"use strict";

const mammoth = require("mammoth");
const ExcelJS = require("exceljs");
const { parseTabularRows, parseTextRows } = require("./tabularParser");
const { runHandwritingOcr } = require("./cloudOcrProvider");

async function readXlsxRows(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];
  const rows = [];
  sheet.eachRow((row) => {
    const cells = [];
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cells[colNumber - 1] = cell.value == null ? "" : (cell.value?.text ?? cell.value?.result ?? cell.value);
    });
    rows.push(cells);
  });
  return rows;
}

async function extractFromFile(file, options = {}) {
  if (!file?.buffer) throw new Error("Uploaded file is empty.");
  const ext = String(file.originalname || "upload").split(".").pop().toLowerCase();

  if (ext === "xlsx" || ext === "xls") {
    const rows = await readXlsxRows(file.buffer);
    return parseTabularRows(rows, options);
  }

  if (ext === "docx") {
    const { value: text } = await mammoth.extractRawText({ buffer: file.buffer });
    return parseTextRows(text, options);
  }

  if (["pdf", "jpg", "jpeg", "png"].includes(ext)) {
    const ocrText = await runHandwritingOcr(file.buffer, ext);
    return parseTextRows(ocrText, options);
  }

  throw new Error(`Unsupported file type: .${ext}. Use PDF, JPG, PNG, DOCX, or XLSX.`);
}

module.exports = { extractFromFile, readXlsxRows };
