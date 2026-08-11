const fs = require("fs");
const path = require("path");
const DATA = path.join(__dirname, "data");
const w4 = require(path.join(DATA, "joel-handwritten-marks-batch83-wave4.json"));
const w2 = require(path.join(DATA, "joel-handwritten-marks-batch83-wave2.json"));

function normName(n) {
  return String(n || "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");
}

function skipMark(row) {
  const v = row.mark;
  if (v == null || v === "" || v === "-" || String(v).toUpperCase() === "X") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function mapMarks(rows) {
  return rows
    .map((r) => {
      const mark = skipMark(r);
      if (mark == null) return null;
      return { name: r.name, mark };
    })
    .filter(Boolean);
}

function mapSci(rows) {
  return rows.map((r) => {
    const out = { name: r.name };
    if (r.pp1 != null && r.pp1 !== "" && r.pp1 !== "-") out.pp1 = Number(r.pp1);
    if (r.pp2 != null && r.pp2 !== "" && r.pp2 !== "-") out.pp2 = Number(r.pp2);
    if (out.pp1 == null && out.pp2 == null) return null;
    return out;
  }).filter(Boolean);
}

const sst = w4.sections.find((s) => s.subject === "social_studies" && s.stream === "Yellow");
const ag = w4.sections.find((s) => s.subject === "agriculture" && s.stream === "Yellow");
const cre = w4.sections.find((s) => s.subject === "cre" && s.stream === "Yellow");
const sciPp2 = w4.sections.find((s) => s.subject === "integrated_science" && s.stream === "Orange");
const sciPp1 = w2.sections.find(
  (s) => s.grade === "Grade 9" && s.stream === "Orange" && s.subject === "integrated_science"
);

const agZonal = ag.learners.slice(0, 32).filter((l) => !/edwin/i.test(l.name) || skipMark(l) != null);
const agZonalClean = agZonal
  .map((r) => {
    if (/edwin/i.test(r.name) && String(r.mark).toUpperCase() === "X") return null;
    const mark = skipMark(r);
    if (mark == null) return null;
    return { name: r.name, mark };
  })
  .filter(Boolean);

let agMain = ag.learners.slice(32);
const sideNames = ["Wendy Achieng", "Purity Achieng", "Zaddock Otieno"];
const have = new Set(agMain.map((l) => normName(l.name)));
for (const sn of sideNames) {
  if (!have.has(normName(sn))) {
    const found = ag.learners.find((l) => normName(l.name) === normName(sn));
    if (found) agMain.push(found);
  }
}
const agMainClean = mapMarks(agMain);

const pp2Map = new Map(sciPp2.learners.map((l) => [normName(l.name), l]));
const mergedSci = [];
const seen = new Set();
for (const l of sciPp1.learners) {
  const key = normName(l.name);
  seen.add(key);
  const p2 = pp2Map.get(key);
  const row = { name: l.name };
  if (l.pp1 != null) row.pp1 = Number(l.pp1);
  if (p2 && p2.pp2 != null) row.pp2 = Number(p2.pp2);
  if (row.pp1 != null || row.pp2 != null) mergedSci.push(row);
}
for (const l of sciPp2.learners) {
  const key = normName(l.name);
  if (seen.has(key)) continue;
  mergedSci.push({ name: l.name, pp2: Number(l.pp2) });
}

const wave5 = {
  batch_number: "26-27-02-ET-SEL-001",
  wave: 5,
  source: "WhatsApp photos 2026-07-23",
  sections: [
    {
      sheet: "SST 9 Yellow 1-32",
      grade: "Grade 9",
      stream: "Yellow",
      subject: "social_studies",
      learners: mapMarks(sst.learners.slice(0, 32))
    },
    {
      sheet: "SST 9 Yellow 33-64",
      grade: "Grade 9",
      stream: "Yellow",
      subject: "social_studies",
      learners: mapMarks(sst.learners.slice(32))
    },
    {
      sheet: "GRADE 9 AGRICULTURE 33-64 + side",
      grade: "Grade 9",
      stream: "Yellow",
      subject: "agriculture",
      learners: agMainClean
    },
    {
      sheet: "GRADE 9 ZONAL AGRICULTURE",
      grade: "Grade 9",
      stream: "Yellow",
      subject: "agriculture",
      learners: agZonalClean
    },
    {
      sheet: "SCI PP2 Orange",
      grade: "Grade 9",
      stream: "Orange",
      subject: "integrated_science",
      learners: mapSci(sciPp2.learners.map((l) => ({ name: l.name, pp2: l.pp2 })))
    },
    {
      sheet: "Integrated Science Orange full",
      grade: "Grade 9",
      stream: "Orange",
      subject: "integrated_science",
      learners: mapSci(mergedSci)
    },
    {
      sheet: "CRE 9 YELLOW 1-32",
      grade: "Grade 9",
      stream: "Yellow",
      subject: "cre",
      learners: mapMarks(cre.learners.slice(0, 32))
    },
    {
      sheet: "CRE 9 YELLOW 33-64",
      grade: "Grade 9",
      stream: "Yellow",
      subject: "cre",
      learners: mapMarks(cre.learners.slice(32))
    }
  ]
};

const out = path.join(DATA, "joel-handwritten-marks-batch83-wave5.json");
fs.writeFileSync(out, JSON.stringify(wave5, null, 2));
console.log("Wrote", out);
wave5.sections.forEach((s) => console.log(s.sheet, s.learners.length));
