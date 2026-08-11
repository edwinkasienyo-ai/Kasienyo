#!/usr/bin/env node
"use strict";
/** Patch g9-zonal-pdf-authority.json INT SCI from photo session via register name matching. */
const fs = require("fs");
const path = require("path");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
const { roundMarkToWhole } = require("../src/utils/markRounding");

const ROOT = path.join(__dirname, "..");
const SESSION = path.join(__dirname, "data", "g9-integrated-science-session1-voy.json");
const REG = path.join(ROOT, "public", "data", "g9-master-register-authority.json");
const ZONAL = path.join(ROOT, "public", "data", "g9-zonal-pdf-authority.json");
const STREAMS = ["Orange", "Yellow", "Violet"];

function num(v) {
  const n = roundMarkToWhole(v);
  return n == null || n < 0 || n > 100 ? null : n;
}

function loadPhotoRows() {
  const session = JSON.parse(fs.readFileSync(SESSION, "utf8"));
  return (session.learners || [])
    .filter((l) => STREAMS.includes(l.stream))
    .map((l) => {
      const pp1 = num(l.pp1), pp2 = num(l.pp2);
      if (pp1 == null || pp2 == null) return null;
      return { stream: l.stream, name: l.name, pp1, pp2, tot: pp1 + pp2 };
    })
    .filter(Boolean);
}

const PHOTO_NAME_ALIASES = {
  "STANLEY DAIRUS": "Stanley Dirus"
};

function findPhoto(photoRows, stream, regName) {
  const nk = normalizeName(regName);
  const alias = PHOTO_NAME_ALIASES[nk];
  if (alias) {
    const hit = photoRows.find((r) => r.stream === stream && normalizeName(r.name) === normalizeName(alias));
    if (hit) return hit;
  }
  const regLast = nk.split(" ").pop();
  const pool = [{ full_name: regName, stream }];
  const candidates = [];
  for (const row of photoRows) {
    if (row.stream !== stream) continue;
    if (normalizeName(row.name) === nk) return row;
    const m = matchParsedLearnerToDb({ full_name: row.name, stream }, pool);
    if (m) candidates.push(row);
  }
  const lastMatch = candidates.filter((r) => normalizeName(r.name).split(" ").pop() === regLast);
  return lastMatch[0] || candidates[0] || null;
}

function patchEntry(zonal, regName, pp1, pp2, tot) {
  let ok = false;
  const entry = zonal.byName?.[regName];
  if (entry?.marks) {
    entry.marks.is1 = pp1;
    entry.marks.is2 = pp2;
    entry.marks.isTot = tot;
    ok = true;
  }
  const idx = (zonal.learners || []).findIndex((l) => normalizeName(l.name) === normalizeName(regName));
  if (idx >= 0 && zonal.learners[idx].marks) {
    zonal.learners[idx].marks.is1 = pp1;
    zonal.learners[idx].marks.is2 = pp2;
    zonal.learners[idx].marks.isTot = tot;
    ok = true;
  }
  return ok;
}

const photoRows = loadPhotoRows();
const reg = JSON.parse(fs.readFileSync(REG, "utf8"));
const zonal = JSON.parse(fs.readFileSync(ZONAL, "utf8"));
let patched = 0;
let noPhoto = 0;

for (const stream of STREAMS) {
  for (const e of reg.streams[stream] || []) {
    const photo = findPhoto(photoRows, stream, e.name);
    if (!photo) { noPhoto++; continue; }
    if (patchEntry(zonal, e.name, photo.pp1, photo.pp2, photo.tot)) patched++;
  }
}

fs.writeFileSync(ZONAL, JSON.stringify(zonal, null, 2) + "\n");
fs.copyFileSync(ZONAL, path.join(__dirname, "data", "g9-zonal-pdf-authority.json"));
console.log(`Patched ${patched} zonal entries, ${noPhoto} register rows without photo match`);
