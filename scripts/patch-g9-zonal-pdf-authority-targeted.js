#!/usr/bin/env node
"use strict";
/** Patch g9-zonal-pdf-authority.json for script positions 83, 208, 219–267 from whole-school CSV. */
const fs = require("fs");
const path = require("path");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const DATA = path.join(__dirname, "data");
const PUB = path.join(__dirname, "..", "public", "data", "g9-zonal-pdf-authority.json");
const SRC = path.join(DATA, "g9-zonal-pdf-authority.json");
const WS_CSV = path.join(DATA, "whole-school-marks-26-27-02-MT-ALL-001.csv");
const REG_PATH = path.join(__dirname, "..", "public", "data", "g9-master-register-authority.json");

const TARGET = new Set([83, 208, ...Array.from({ length: 49 }, (_, i) => 219 + i)]);

const BYNAME_ALIASES = {
  "ERICK JUNIOR": "ERICK JUNIOR OBILO",
  "NICOLE JACKY ATIENO": "NICOLE ATIENO",
  "LEON HENRY OMONDI": "LEON HENRY"
};

const EDWIN = { is1: 42, is2: 10, isTot: 52, agric: 54, ca: 56, pt: 44, cre: null };

function norm(s) {
  return normalizeName(String(s || ""));
}

function cap(v) {
  if (v == null || v === "" || v === "-" || String(v).toUpperCase() === "X") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n >= 100 ? 99 : Math.round(n * 100) / 100;
}

function loadRegister() {
  const reg = JSON.parse(fs.readFileSync(REG_PATH, "utf8"));
  const out = [];
  for (const [stream, list] of Object.entries(reg.streams || {})) {
    for (const e of list) out.push({ ...e, stream: e.stream || stream });
  }
  return out;
}

function loadWholeSchool() {
  const map = new Map();
  if (!fs.existsSync(WS_CSV)) return map;
  for (const line of fs.readFileSync(WS_CSV, "utf8").split(/\r?\n/)) {
    if (!line.includes("Grade 9") || !line.includes("LIN-")) continue;
    const parts = line.match(/("(?:[^"]|"")*"|[^,]+)(?=\s*,|\s*$)/g);
    if (!parts || parts.length < 19) continue;
    const c = parts.map((p) => p.replace(/^"|"$/g, "").replace(/""/g, '"'));
    if (c[1] !== "Grade 9") continue;
    const key = `${c[2]}|${norm(c[3])}`;
    map.set(key, {
      eng1: cap(c[5]), eng2: cap(c[6]), engTot: cap(c[7]),
      kis1: cap(c[8]), kis2: cap(c[9]), kisTot: cap(c[10]),
      maths: cap(c[11]), is1: cap(c[12]), is2: cap(c[13]), isTot: cap(c[14]),
      sst: cap(c[15]), cre: cap(c[16]), agric: cap(c[17]), pt: cap(c[18]), ca: cap(c[19])
    });
  }
  return map;
}

function findStream(register, name) {
  const nk = norm(name);
  const alias = BYNAME_ALIASES[nk];
  const hit = register.find((e) => norm(e.name) === nk || (alias && norm(e.name) === norm(alias)));
  return hit?.stream || null;
}

function marksFor(name, stream, wsMap) {
  const nk = norm(name);
  const alias = BYNAME_ALIASES[nk];
  const keys = [
    stream && `${stream}|${nk}`,
    stream && alias && `${stream}|${norm(alias)}`,
    ...Array.from(wsMap.keys()).filter((k) => k.endsWith(`|${nk}`) || (alias && k.endsWith(`|${norm(alias)}`)))
  ].filter(Boolean);
  for (const k of keys) {
    const m = wsMap.get(k);
    if (m && Object.values(m).some((v) => v != null)) return { ...m };
  }
  return {};
}

function mergeMarks(base, patch) {
  const out = { ...(base || {}) };
  for (const [k, v] of Object.entries(patch || {})) {
    if (v != null) out[k] = v;
  }
  return out;
}

function grandTotal(m) {
  const parts = [m.engTot, m.kisTot, m.maths, m.isTot, m.sst, m.cre, m.agric, m.ca, m.pt];
  let sum = 0;
  let any = false;
  for (const p of parts) {
    if (p != null) { sum += Number(p); any = true; }
  }
  return any ? sum : null;
}

const zonal = JSON.parse(fs.readFileSync(SRC, "utf8"));
const register = loadRegister();
const wsMap = loadWholeSchool();
let patched = 0;

for (let i = 0; i < zonal.learners.length; i++) {
  const pos = i + 1;
  if (!TARGET.has(pos)) continue;
  const row = zonal.learners[i];
  const stream = findStream(register, row.name) || row.stream;
  let marks = marksFor(row.name, stream, wsMap);
  if (pos === 208 && norm(row.name) === norm("EDWIN ODHIAMBO")) {
    marks = mergeMarks(marks, EDWIN);
  }
  if (norm(row.name) === norm("ERICK JUNIOR")) {
    const obilo = marksFor("ERICK JUNIOR OBILO", stream, wsMap);
    marks = mergeMarks(obilo, marks);
  }
  if (norm(row.name) === norm("NICOLE JACKY ATIENO")) {
    const nicole = marksFor("NICOLE ATIENO", stream, wsMap);
    marks = mergeMarks(nicole, marks);
  }
  if (Object.keys(marks).length) {
    row.marks = mergeMarks(row.marks, marks);
    row.marks.total = grandTotal(row.marks);
    patched += 1;
  }
  if (pos === 83 && norm(row.name) === norm("LEILA PAVINE AKINYI")) row.gender = "F";
  if (pos === 208 && norm(row.name) === norm("EDWIN ODHIAMBO")) row.gender = "M";

  const names = [row.name, BYNAME_ALIASES[norm(row.name)]].filter(Boolean);
  for (const nm of names) {
    const key = norm(nm);
    if (!zonal.byName) zonal.byName = {};
    zonal.byName[key] = zonal.byName[key] || { name: nm, gender: row.gender, marks: {} };
    zonal.byName[key].marks = mergeMarks(zonal.byName[key].marks, row.marks);
    zonal.byName[key].gender = row.gender ?? zonal.byName[key].gender;
    zonal.byName[key].marks.total = grandTotal(zonal.byName[key].marks);
  }
}

zonal.generated_at = new Date().toISOString();
zonal.patched_positions = [...TARGET].sort((a, b) => a - b);

fs.mkdirSync(path.dirname(PUB), { recursive: true });
fs.writeFileSync(SRC, JSON.stringify(zonal, null, 2));
fs.writeFileSync(PUB, JSON.stringify(zonal, null, 2));
console.log(`[patch-zonal-auth] Patched ${patched} learner rows → ${PUB}`);
