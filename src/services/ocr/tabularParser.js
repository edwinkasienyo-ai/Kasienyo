"use strict";

const MARK_HEADER_ALIASES = {
  pp1: ["pp1", "paper 1", "paper1", "p1", "part 1", "part1", "grm", "grammar", "lugha", "read", "reading"],
  pp2: ["pp2", "paper 2", "paper2", "p2", "part 2", "part2", "comp", "composition", "insha", "write", "writing"],
  pp3: ["pp3", "paper 3", "paper3", "p3", "part 3", "part3"],
  tot: ["tot", "total", "jum", "jumla", "sum", "marks", "score", "mark"],
  unified: ["mark", "marks", "score", "total"]
};

function cleanCell(v) {
  if (v == null) return "";
  return String(v).replace(/\u00a0/g, " ").trim();
}

function normalizeHeader(v) {
  return cleanCell(v).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function detectComponentKey(header, selectedComponents = []) {
  const h = normalizeHeader(header);
  if (!h) return null;
  if (/^no\.?$|^s\/n|^sn$|^#|^adm|^admission|^name$|^learner|^student/.test(h)) return null;
  for (const [key, aliases] of Object.entries(MARK_HEADER_ALIASES)) {
    if (aliases.some((a) => h === a || h.includes(a))) return key;
  }
  if (selectedComponents.length === 1) return selectedComponents[0];
  return h.replace(/\s+/g, "_");
}

function parseMarkValue(raw) {
  const s = cleanCell(raw).toUpperCase();
  if (!s) return null;
  if (s === "X" || s === "Y") return s;
  const m = s.match(/^-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

function rowLooksLikeHeader(cells = []) {
  const joined = cells.map(normalizeHeader).join(" ");
  return /name|learner|student|pp1|pp2|paper|mark|score|total|grm|comp|adm/.test(joined);
}

function parseTabularRows(rows, options = {}) {
  const selectedComponents = (options.selectedComponents || []).map((c) => String(c).toLowerCase());
  const dataRows = (rows || []).map((r) => (Array.isArray(r) ? r.map(cleanCell) : [])).filter((r) => r.some(Boolean));
  if (!dataRows.length) return [];

  let headerIdx = 0;
  if (rowLooksLikeHeader(dataRows[0])) headerIdx = 0;
  else if (dataRows.length > 1 && rowLooksLikeHeader(dataRows[1])) headerIdx = 1;

  const headers = dataRows[headerIdx] || [];
  const colMap = headers.map((h, idx) => ({ idx, key: detectComponentKey(h, selectedComponents) }));
  const nameIdx = headers.findIndex((h) => /name|learner|student/i.test(cleanCell(h)));
  const startRow = headerIdx + 1;

  return dataRows.slice(startRow).map((cells, rowNum) => {
    let extractedName = "";
    if (nameIdx >= 0) extractedName = cleanCell(cells[nameIdx]);
    else {
      extractedName = cleanCell(cells.find((c, i) => i > 0 && /[a-z]/i.test(c) && !/^\d+$/.test(c)));
      if (!extractedName) extractedName = cleanCell(cells[1] || cells[0]);
    }
    if (!extractedName || /^total$/i.test(extractedName)) return null;

    const extractedValues = {};
    colMap.forEach(({ idx, key }) => {
      if (!key || idx === nameIdx) return;
      const val = parseMarkValue(cells[idx]);
      if (val != null) extractedValues[key] = val;
    });
    if (!Object.keys(extractedValues).length) {
      const nums = cells.map(parseMarkValue).filter((v) => v != null && typeof v === "number");
      if (nums.length === 1) extractedValues.unified = nums[0];
      else if (nums.length >= 2) {
        if (selectedComponents.includes("pp1") || selectedComponents.includes("both")) extractedValues.pp1 = nums[0];
        if (selectedComponents.includes("pp2") || selectedComponents.includes("both")) extractedValues.pp2 = nums[1];
        if (selectedComponents.includes("tot")) extractedValues.tot = nums[nums.length - 1];
      }
    }
    if (!Object.keys(extractedValues).length) return null;
    return { extractedName, extractedValues, sourceRow: rowNum + startRow + 1 };
  }).filter(Boolean);
}

function parseTextRows(text, options = {}) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const rows = lines.map((line) => {
    if (line.includes("\t")) return line.split("\t").map(cleanCell);
    const parts = line.split(/\s{2,}|,|;/).map(cleanCell).filter(Boolean);
    if (parts.length >= 2) return parts;
    const tokens = line.split(/\s+/);
    if (tokens.length < 2) return [line];
    const nums = [];
    let nameParts = [];
    tokens.forEach((t) => {
      if (/^-?\d+(?:\.\d+)?$/.test(t) || /^[XYxy]$/.test(t)) nums.push(t);
      else nameParts.push(t);
    });
    return [nameParts.join(" "), ...nums];
  });
  return parseTabularRows(rows, options);
}

module.exports = { parseTabularRows, parseTextRows, parseMarkValue, detectComponentKey };
