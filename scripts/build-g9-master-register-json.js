#!/usr/bin/env node
"use strict";
/** Parse G9 master register PDFs into scripts/data/g9-master-register-authority.json */
const fs = require("fs");
const path = require("path");
const pdf = require("pdf-parse");

const PDFS = {
  Blue: "C:/Users/PSC-0013/Downloads/grade-9-blue-master-register (1).pdf",
  Orange: "C:/Users/PSC-0013/Downloads/grade-9-orange-master-register (1).pdf",
  Violet: "C:/Users/PSC-0013/Downloads/grade-9-violet-master-register (1).pdf",
  Yellow: "C:/Users/PSC-0013/Downloads/grade-9-yellow-master-register (1).pdf"
};

function parseRegisterText(text, stream) {
  const entries = [];
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^(\d+)([A-Z][A-Z\s.'/-]+?)(?:—|ASM\/|BC\/)/);
    if (!m) continue;
    const no = Number(m[1]);
    const name = m[2].trim().replace(/\s+/g, " ");
    const status = /Active/.test(line) ? "Active" : "Inactive";
    const linM = line.match(/LIN-(\d+)/);
    const bcM = line.match(/BC\/JOC\/G9\/(\d{5})/);
    entries.push({
      no, name, stream,
      lin: linM ? `LIN-${linM[1]}` : null,
      bc: bcM ? `BC/JOC/G9/${bcM[1]}` : null,
      status
    });
  }
  const seen = new Set();
  return entries.filter((e) => {
    const key = `${e.no}|${e.name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

(async () => {
  const out = { generated_at: new Date().toISOString(), streams: {}, totals: {} };
  for (const [stream, pdfPath] of Object.entries(PDFS)) {
    if (!fs.existsSync(pdfPath)) {
      console.error("Missing:", pdfPath);
      process.exit(1);
    }
    const buf = fs.readFileSync(pdfPath);
    const parsed = await pdf(buf);
    const entries = parseRegisterText(parsed.text, stream);
    const active = entries.filter((e) => e.status === "Active");
    out.streams[stream] = active;
    out.totals[stream] = active.length;
    console.log(`${stream}: ${active.length} active / ${entries.length} parsed`);
  }
  out.totals.all = Object.values(out.totals).reduce((a, b) => a + b, 0);
  const dest = path.join(__dirname, "data", "g9-master-register-authority.json");
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, JSON.stringify(out, null, 2));
  const pubDest = path.join(__dirname, "..", "public", "data", "g9-master-register-authority.json");
  fs.mkdirSync(path.dirname(pubDest), { recursive: true });
  fs.writeFileSync(pubDest, JSON.stringify(out));
  console.log(`Wrote ${dest} — total active: ${out.totals.all}`);
})().catch((e) => { console.error(e); process.exit(1); });
