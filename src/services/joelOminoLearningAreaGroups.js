"use strict";

/** Joel Omino — composite learning-area columns (PP1/PP2/TOT for JS G7–9, GRM/COMP for lower primary, etc.). */

function gradeNum(grade) {
  const m = String(grade || "").match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

function isSpecialMarkCode(v) {
  const c = String(v ?? "").trim().toUpperCase();
  return c === "X" || c === "Y";
}

/** Canonical key for learning-area name comparison (case, spacing, &/and). */
function normalizeLaKey(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\s*&\s*/g, " and ")
    .replace(/\s*\/\s*/g, "/");
}

function laKeysMatch(a, b) {
  const na = normalizeLaKey(a);
  const nb = normalizeLaKey(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.startsWith(`${nb}/`) || nb.startsWith(`${na}/`)) return true;
  const minLen = Math.min(na.length, nb.length);
  if (minLen >= 10 && (na.includes(nb) || nb.includes(na))) return true;
  return false;
}

function readMarkVal(raw) {
  if (raw == null || raw === "") return null;
  if (isSpecialMarkCode(raw)) return String(raw).toUpperCase();
  if (typeof raw === "string") {
    const trimmed = String(raw).trim();
    if (/^[XYxy]$/.test(trimmed)) return trimmed.toUpperCase();
    const numMatch = trimmed.match(/^-?\d+(?:\.\d+)?/);
    if (numMatch) {
      const n = Number(numMatch[0]);
      if (Number.isFinite(n)) return n;
    }
  }
  const n = Number(raw);
  if (!Number.isNaN(n)) return n;
  return null;
}

/** True only for numeric component parts that should drive a derived TOT/JUM (not X/Y placeholders). */
function hasNumericComponentPart(val) {
  return typeof val === "number" && !Number.isNaN(val);
}

function expandAliasList(aliases) {
  const out = [];
  const seen = new Set();
  const add = (name) => {
    const s = String(name || "").trim();
    if (!s) return;
    const nk = normalizeLaKey(s);
    if (seen.has(nk)) return;
    seen.add(nk);
    out.push(s);
  };
  (aliases || []).forEach((alias) => {
    add(alias);
    (SUBJECT_ALIASES[alias] || []).forEach(add);
  });
  return out;
}

function pickSubjectMark(subjectMarks, aliases, depth = 0) {
  const marks = subjectMarks || {};
  const expanded = expandAliasList(aliases);
  for (const alias of expanded) {
    const val = readMarkVal(marks[alias]);
    if (val != null) return val;
  }
  for (const alias of expanded) {
    const normAlias = normalizeLaKey(alias);
    for (const [key, raw] of Object.entries(marks)) {
      const normKey = normalizeLaKey(key);
      if (normKey === normAlias || laKeysMatch(key, alias)) {
        const val = readMarkVal(raw);
        if (val != null) return val;
      }
    }
  }
  if (depth < 1) {
    for (const alias of expanded) {
      for (const [canonical, aliasList] of Object.entries(SUBJECT_ALIASES)) {
        if (!aliasList.some((a) => laKeysMatch(a, alias) || laKeysMatch(canonical, alias))) continue;
        const val = pickSubjectMark(marks, [canonical, ...aliasList], depth + 1);
        if (val != null) return val;
      }
    }
  }
  return null;
}

/** Exact-key mark lookup (no fuzzy laKeysMatch) — avoids parent TOT bleeding into GRM/READ checks. */
function firstDirectMark(subjectMarks, aliases) {
  const marks = subjectMarks || {};
  for (const alias of expandAliasList(aliases)) {
    const val = readMarkVal(marks[alias]);
    if (val != null) return val;
  }
  for (const alias of expandAliasList(aliases)) {
    const normAlias = normalizeLaKey(alias);
    for (const [key, raw] of Object.entries(marks)) {
      if (normalizeLaKey(key) === normAlias) {
        const val = readMarkVal(raw);
        if (val != null) return val;
      }
    }
  }
  return null;
}


/** All mark-map keys that may hold data for a merit column group. */
function collectGroupMarkAliases(group) {
  const names = new Set();
  if (!group) return [];
  if (group.parentLa) names.add(group.parentLa);
  if (group.entryLabel) names.add(group.entryLabel);
  if (group.single) {
    (group.subjects || []).forEach((s) => names.add(s));
  } else {
    (group.components || []).forEach((comp) => {
      if (comp.entryLa) names.add(comp.entryLa);
      (comp.subjects || []).forEach((s) => names.add(s));
    });
  }
  return expandAliasList([...names]);
}

const _laMismatchWarned = new Set();

function warnUnmatchedLa(group, subjectMarks, grade) {
  if (process.env.MERIT_LA_DEBUG !== "1") return;
  if (process.env.NODE_ENV === "production") return;
  const marks = subjectMarks || {};
  const hasAnyMark = Object.values(marks).some((v) => readMarkVal(v) != null);
  if (!hasAnyMark) return;
  const aliases = collectGroupMarkAliases(group);
  const matched = aliases.some((a) => pickSubjectMark(marks, [a]) != null);
  if (matched) return;
  const warnKey = `${grade}|${group?.key || group?.parentLa}`;
  if (_laMismatchWarned.has(warnKey)) return;
  _laMismatchWarned.add(warnKey);
  const markKeys = Object.keys(marks).filter((k) => readMarkVal(marks[k]) != null);
  console.debug(
    `[merit-la] Grade ${grade}: no mark match for "${group?.parentLa}" (group ${group?.key}). ` +
    `Mark keys present: ${markKeys.slice(0, 8).join(", ")}${markKeys.length > 8 ? "…" : ""}`
  );
}

/** Resolve a mark for a group: exact/alias/fuzzy match, then component rollup. */
function resolveMarkFromSubjectMap(subjectMarks, group, grade) {
  if (!group) return null;
  const marks = subjectMarks || {};
  const direct = pickSubjectMark(marks, collectGroupMarkAliases(group));
  if (direct != null) return direct;
  if (!group.single) {
    const rolled = resolveGroup(marks, group, grade).total;
    if (rolled != null) return rolled;
  }
  warnUnmatchedLa(group, marks, grade);
  return null;
}

function firstMark(subjectMarks, aliases) {
  return pickSubjectMark(subjectMarks, aliases);
}

function allSubjectsForGrade(grade) {
  const names = new Set();
  getColumnGroups(grade).forEach((group) => {
    if (group.single) {
      (group.subjects || []).forEach((s) => names.add(s));
    } else {
      (group.components || []).forEach((comp) => {
        (comp.subjects || []).forEach((s) => names.add(s));
      });
    }
  });
  return [...names];
}

/** Entry subjects only — excludes TOT/JUM total columns (English Literature, Kiswahili Jumla, etc.). */
function entrySubjectsForGrade(grade) {
  const names = new Set();
  getColumnGroups(grade).forEach((group) => {
    if (group.single) {
      (group.subjects || []).forEach((s) => names.add(s));
    } else {
      (group.components || []).forEach((comp) => {
        if (!comp.total) {
          (comp.subjects || []).forEach((s) => names.add(s));
        }
      });
    }
  });
  return [...names];
}

/** Fills X/Y on entry subjects only (never TOT/JUM). Does not affect merit column visibility — use groupHasBatchData(). */
function fillAbsentSubjects(subjectMarks, grade, absentCode = "X") {
  const out = { ...(subjectMarks || {}) };
  entrySubjectsForGrade(grade).forEach((la) => {
    if (out[la] == null || out[la] === "") out[la] = absentCode;
  });
  return out;
}

function resolveIntegratedScienceMark(subjectMarks) {
  const direct = firstMark(subjectMarks, ["Integrated Science"]);
  if (direct != null) return direct;
  const p1 = firstMark(subjectMarks, ["Integrated Science Paper 1", "Integrated Science Theory"]);
  const p2 = firstMark(subjectMarks, ["Integrated Science Paper 2", "Integrated Science Practical"]);
  const p3 = firstMark(subjectMarks, ["Integrated Science Paper 3"]);
  const nums = [p1, p2, p3].filter((v) => typeof v === "number" && !Number.isNaN(v));
  if (nums.length) return nums.reduce((a, b) => a + b, 0);
  if (p1 != null && p2 != null && typeof p1 === "number" && typeof p2 === "number") return p1 + p2;
  if (p1 != null) return p1;
  if (p2 != null) return p2;
  if (p3 != null) return p3;
  return null;
}

/** Grade 7–9 — CBC marks-entry names (English/KSL, Religious Education, etc.). */
const GRADE_7_9_GROUPS = [
  {
    key: "english",
    label: "ENG",
    parentLa: "English/KSL",
    entryLabel: "English/KSL",
    components: [
      { key: "grm", label: "GRM", subjects: ["English Grammar", "GRM"], entryLa: "English Grammar" },
      { key: "comp", label: "COMP", subjects: ["English Composition", "COMP"], entryLa: "English Composition" },
      {
        key: "tot",
        label: "TOT",
        subjects: ["English Literature", "English"],
        entryLa: "English Literature",
        total: true,
        sumKeys: ["grm", "comp"]
      }
    ]
  },
  {
    key: "kiswahili",
    label: "KSW",
    parentLa: "Kiswahili/KSL",
    entryLabel: "Kiswahili/KSL",
    components: [
      { key: "lug", label: "LUG", subjects: ["Kiswahili Lugha", "LUG"], entryLa: "Kiswahili Lugha" },
      { key: "ins", label: "INS", subjects: ["Kiswahili Insha", "INS"], entryLa: "Kiswahili Insha" },
      {
        key: "jum",
        label: "JUM",
        subjects: ["Kiswahili Jumla", "Kiswahili"],
        entryLa: "Kiswahili Jumla",
        total: true,
        sumKeys: ["lug", "ins"]
      }
    ]
  },
  { key: "mathematics", label: "MAT", parentLa: "Mathematics", single: true, subjects: ["Mathematics"] },
  { key: "integrated_science", label: "INTS", parentLa: "Integrated Science", single: true, subjects: ["Integrated Science", "Integrated Science Paper 1", "Integrated Science Paper 2"] },
  { key: "agriculture", label: "AGRIC", parentLa: "Agriculture and Nutrition", single: true, subjects: ["Agriculture and Nutrition", "Agriculture & Nutrition", "Agriculture"] },
  { key: "social_studies", label: "SST", parentLa: "Social Studies", single: true, subjects: ["Social Studies"] },
  { key: "re", label: "CRE", parentLa: "Religious Education", single: true, subjects: ["Religious Education", "CRE", "Religious Education Activities", "Christian Religious Education Activities", "RE"] },
  { key: "creative_arts", label: "CA", parentLa: "Creative Arts and Sports", single: true, subjects: ["Creative Arts and Sports", "Creative Arts", "Sports & PE"] },
  { key: "pre_technical", label: "PT", parentLa: "Pre-Technical Studies", single: true, subjects: ["Pre-Technical Studies", "Pre-Technical Studies 2"] }
];

const GRADE_1_3_GROUPS = [
  {
    key: "literacy",
    label: "LITERACY",
    parentLa: "Literacy Activities (English/Braille)",
    entryLabel: "Literacy Activities (English/Braille)",
    components: [
      { key: "grm", label: "GRM", subjects: ["English Grammar", "GRM"], entryLa: "English Grammar" },
      { key: "read", label: "READ", subjects: ["English Reading", "READ"], entryLa: "English Reading" },
      {
        key: "tot",
        label: "TOT",
        subjects: ["English Literature", "English"],
        entryLa: "English Literature",
        total: true,
        sumKeys: ["grm", "read"]
      }
    ]
  },
  {
    key: "kiswahili_activities",
    label: "KIS ACT",
    parentLa: "Kiswahili Language Activities/KSL",
    entryLabel: "Kiswahili Language Activities/KSL",
    components: [
      { key: "lug", label: "LUG", subjects: ["Kiswahili Lugha", "LUG"], entryLa: "Kiswahili Lugha" },
      { key: "kus", label: "KUS", subjects: ["Kiswahili Kusoma", "KUS"], entryLa: "Kiswahili Kusoma" },
      {
        key: "jumla",
        label: "Jumla",
        subjects: ["Kiswahili Jumla", "Kiswahili", "JUM"],
        entryLa: "Kiswahili Jumla",
        total: true,
        sumKeys: ["lug", "kus"]
      }
    ]
  },
  {
    key: "indigenous",
    label: "IND LANG",
    parentLa: "Indigenous Language Activities",
    single: true,
    subjects: ["Indigenous Language Activities"]
  },
  {
    key: "mathematics",
    label: "MATHS",
    parentLa: "Mathematical Activities",
    single: true,
    subjects: ["Mathematical Activities", "Mathematics"]
  },
  {
    key: "ila",
    label: "ILA",
    parentLa: "Integrated Learning Activities",
    single: true,
    subjects: ["Integrated Learning Activities"]
  },
  {
    key: "environmental",
    label: "ENV",
    parentLa: "Environmental Activities",
    single: true,
    subjects: ["Environmental Activities"]
  },
  {
    key: "religious",
    label: "RE",
    parentLa: "Religious Education Activities",
    single: true,
    subjects: ["Religious Education Activities", "Christian Religious Education Activities", "CRE"]
  },
  {
    key: "creative_arts",
    label: "C/A",
    parentLa: "Creative Arts Activities",
    single: true,
    subjects: ["Creative Arts Activities", "Creative Activities", "Creative Arts", "Movement and Creative Activities"]
  }
];

/** Grade 1 merit list only — compact columns (TOT→ENG/KSL, Jumla→KIS/KSL). G2–3 keep composite columns. */
const GRADE_1_MERIT_GROUPS = [
  {
    key: "english_ksl",
    label: "ENG/KSL",
    parentLa: "English/KSL",
    single: true,
    rollupGroupKey: "literacy",
    subjects: ["English Literature", "English", "Literacy Activities (English/Braille)"]
  },
  {
    key: "kiswahili_ksl",
    label: "KIS/KSL",
    parentLa: "Kiswahili/KSL",
    single: true,
    rollupGroupKey: "kiswahili_activities",
    subjects: ["Kiswahili Jumla", "Kiswahili", "Kiswahili Language Activities/KSL"]
  },
  {
    key: "mathematics",
    label: "MATHS",
    parentLa: "Mathematical Activities",
    single: true,
    subjects: ["Mathematical Activities", "Mathematics"]
  },
  {
    key: "ila",
    label: "ILA",
    parentLa: "Integrated Learning Activities",
    single: true,
    subjects: ["Integrated Learning Activities"]
  },
  {
    key: "environmental",
    label: "ENV",
    parentLa: "Environmental Activities",
    single: true,
    subjects: ["Environmental Activities"]
  },
  {
    key: "religious",
    label: "RE",
    parentLa: "Religious Education Activities",
    single: true,
    subjects: ["Religious Education Activities", "Christian Religious Education Activities", "CRE"]
  },
  {
    key: "creative_arts",
    label: "C/A",
    parentLa: "Creative Arts Activities",
    single: true,
    subjects: ["Creative Arts Activities", "Creative Activities", "Creative Arts"]
  }
];
/** @deprecated — use GRADE_1_3_GROUPS */
const GRADE_1_3_FLAT = GRADE_1_3_GROUPS;

const GRADE_4_6_GROUPS = [
  {
    key: "english",
    label: "ENG/KSL",
    parentLa: "English/KSL",
    single: true,
    subjects: ["English/KSL", "English Number", "English"]
  },
  {
    key: "kiswahili",
    label: "KIS/KSL",
    parentLa: "Kiswahili/KSL",
    single: true,
    subjects: ["Kiswahili/KSL", "Kiswahili/Kenya Sign Language", "Kiswahili"]
  },
  { key: "mathematics", label: "MATHS", parentLa: "Mathematics", single: true, subjects: ["Mathematics"] },
  {
    key: "science",
    label: "SCI/TECH",
    parentLa: "Science and Technology",
    single: true,
    subjects: ["Science and Technology", "Science & Technology", "Integrated Science"]
  },
  {
    key: "agriculture",
    label: "AGRIC",
    parentLa: "Agriculture and Nutrition",
    single: true,
    subjects: ["Agriculture and Nutrition", "Agriculture & Nutrition", "Agriculture"]
  },
  { key: "social_studies", label: "SST", parentLa: "Social Studies", single: true, subjects: ["Social Studies", "SST", "SSTRE", "Social Studies/CAS", "SST/CAS"] },
  { key: "sstre", label: "SSTRE", parentLa: "SSTRE", single: true, subjects: ["SSTRE"] },
  {
    key: "re",
    label: "RE",
    parentLa: "Religious Education",
    single: true,
    subjects: ["Religious Education", "CRE", "Religious Education Activities", "RE"]
  },
  { key: "creative_arts", label: "C/A", parentLa: "Creative Arts", single: true, subjects: ["Creative Arts"] }
];

/** @deprecated — use GRADE_4_6_GROUPS */
const GRADE_4_6_FLAT = GRADE_4_6_GROUPS;

/** Grade 6 Southern Zone cluster assessment — five combined columns (ENG, KISWA, MATHS, INT.SCI, SST/CAS). */
const GRADE_6_CLUSTER_GROUPS = [
  { key: "english", label: "ENG", parentLa: "English", single: true, subjects: ["English", "English/KSL", "English Number", "English Grammar", "English Composition", "English Literature"] },
  { key: "kiswahili", label: "KISWA", parentLa: "Kiswahili", single: true, subjects: ["Kiswahili", "Kiswahili/KSL", "Kiswahili/Kenya Sign Language", "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla", "LUG", "INS", "JUM"] },
  { key: "mathematics", label: "MATHS", parentLa: "Mathematics", single: true, subjects: ["Mathematics"] },
  { key: "integrated_science", label: "INT.SCI", parentLa: "Integrated Science", single: true, subjects: ["Integrated Science", "Science and Technology", "Science & Technology"] },
  { key: "sst_cas", label: "SST/CAS", parentLa: "Social Studies/CAS", single: true, subjects: ["Social Studies/CAS", "SST/CAS", "Social Studies", "SST"] }
];

/**
 * Permanent column exclusions:
 *   - IND LANG: G1–3 not offered.
 *   - SSTRE: never a separate learning area — it is the SAME as Social Studies (SST).
 *     Excluded for ALL grades so SST and SSTRE are always treated as one LA (its marks
 *     are folded into Social Studies via the group's subject aliases, so totals are correct).
 */
function applyGradeColumnExclusions(groups, grade) {
  const n = gradeNum(grade);
  let out = groups || [];
  if (n >= 1 && n <= 3) {
    out = out.filter((g) => g.key !== "indigenous" && g.label !== "IND LANG");
  }
  out = out.filter((g) => g.key !== "sstre" && g.label !== "SSTRE");
  return out;
}

function getColumnGroups(grade) {
  const n = gradeNum(grade);
  let groups;
  if (n >= 7) groups = GRADE_7_9_GROUPS;
  else if (n === 6) groups = GRADE_6_CLUSTER_GROUPS;
  else if (n >= 4 && n <= 5) groups = GRADE_4_6_GROUPS;
  else if (n >= 1 && n <= 3) groups = GRADE_1_3_GROUPS;
  else groups = GRADE_1_3_GROUPS;
  return applyGradeColumnExclusions(groups, grade);
}

/** Merit list / PDF columns — Grade 1 uses compact 4-column layout only. */
function getMeritColumnGroups(grade) {
  const n = gradeNum(grade);
  if (n === 1) return applyGradeColumnExclusions(GRADE_1_MERIT_GROUPS, grade);
  return getColumnGroups(grade);
}

const MAX_JOEL_MARK = 100;

/** Cap every displayed/stored mark at 0–100 (mandatory for all grades and components). */
function normalizeDisplayPct(val) {
  if (val == null || val === "") return null;
  if (isSpecialMarkCode(val)) return String(val).toUpperCase();
  const n = Number(val);
  if (Number.isNaN(n)) return null;
  const rounded = Math.round(n * 10) / 10;
  return Math.min(MAX_JOEL_MARK, Math.max(0, rounded));
}

/** Remove parent LA rows that must never drive TOT/JUM (derived from components only). */
function sanitizeJoelSubjectMarks(subjectMarks, grade) {
  const out = { ...(subjectMarks || {}) };
  const n = gradeNum(grade);
  if (n >= 7) {
    const engParent = firstMark(out, ["English", "English/KSL", "English Literature"]);
    const grm = firstDirectMark(out, ["English Grammar", "GRM"]);
    const comp = firstDirectMark(out, ["English Composition", "COMP"]);
    const kisParent = firstMark(out, ["Kiswahili", "Kiswahili/KSL", "Kiswahili Jumla"]);
    const lug = firstDirectMark(out, ["Kiswahili Lugha", "LUG"]);
    const ins = firstDirectMark(out, ["Kiswahili Insha", "INS"]);
    if (typeof engParent === "number" && grm == null && comp == null) {
      out["English Literature"] = engParent;
    }
    if (typeof kisParent === "number" && lug == null && ins == null) {
      out["Kiswahili Jumla"] = kisParent;
    }
    ["English", "English/KSL"].forEach((k) => { delete out[k]; });
    ["Kiswahili", "Kiswahili/KSL"].forEach((k) => { delete out[k]; });
    const grm2 = firstDirectMark(out, ["English Grammar", "GRM"]);
    const comp2 = firstDirectMark(out, ["English Composition", "COMP"]);
    const lug2 = firstDirectMark(out, ["Kiswahili Lugha", "LUG"]);
    const ins2 = firstDirectMark(out, ["Kiswahili Insha", "INS"]);
    if (hasNumericComponentPart(grm2) || hasNumericComponentPart(comp2)) {
      delete out["English Literature"];
    }
    if (hasNumericComponentPart(lug2) || hasNumericComponentPart(ins2)) {
      delete out["Kiswahili Jumla"];
    }
  }
  if (n >= 1 && n <= 3) {
    const grm = firstDirectMark(out, ["English Grammar", "GRM"]);
    const read = firstDirectMark(out, ["English Reading", "READ"]);
    const lug = firstDirectMark(out, ["Kiswahili Lugha", "LUG"]);
    const kus = firstDirectMark(out, ["Kiswahili Kusoma", "KUS"]);
    const engParent = firstMark(out, [
      "English Literature", "English", "TOT",
      "Literacy Activities (English/Braille)",
      "Literacy Activities",
      "English Language Activities"
    ]);
    const kisParent = firstMark(out, [
      "Kiswahili Jumla", "Kiswahili", "JUM", "Jumla",
      "Kiswahili Language Activities/KSL",
      "Kiswahili Language Activities",
      "Kiswahili Language Activities/Kenya Sign Language Activities"
    ]);
    if (typeof engParent === "number" && grm == null && read == null) {
      out["English Literature"] = engParent;
    }
    if (typeof kisParent === "number" && lug == null && kus == null) {
      out["Kiswahili Jumla"] = kisParent;
    }
    ["English", "TOT"].forEach((k) => { delete out[k]; });
    ["Kiswahili", "JUM", "Jumla"].forEach((k) => { delete out[k]; });
    [
      "Literacy Activities (English/Braille)",
      "Literacy Activities",
      "English Language Activities",
      "Kiswahili Language Activities/KSL",
      "Kiswahili Language Activities",
      "Kiswahili Language Activities/Kenya Sign Language Activities"
    ].forEach((k) => {
      if (hasNumericComponentPart(grm) || hasNumericComponentPart(read)) delete out[k];
      if (hasNumericComponentPart(lug) || hasNumericComponentPart(kus)) delete out[k];
    });
    const grm2 = firstDirectMark(out, ["English Grammar", "GRM"]);
    const read2 = firstDirectMark(out, ["English Reading", "READ"]);
    const lug2 = firstDirectMark(out, ["Kiswahili Lugha", "LUG"]);
    const kus2 = firstDirectMark(out, ["Kiswahili Kusoma", "KUS"]);
    if (hasNumericComponentPart(grm2) || hasNumericComponentPart(read2)) {
      delete out["English Literature"];
    }
    if (hasNumericComponentPart(lug2) || hasNumericComponentPart(kus2)) {
      delete out["Kiswahili Jumla"];
    }
  }
  if (n === 5) {
    const sst = firstMark(out, ["Social Studies", "SST"]);
    const sstre = firstMark(out, ["SSTRE"]);
    if (sst == null && sstre != null) {
      out["Social Studies"] = sstre;
    }
    delete out.SSTRE;
  }
  if (n >= 4 && n <= 6) {
    const intSci = firstMark(out, ["Integrated Science"]);
    if (intSci != null && firstMark(out, ["Science and Technology"]) == null) {
      out["Science and Technology"] = intSci;
    }
    const sstCas = firstMark(out, ["Social Studies/CAS", "SST/CAS"]);
    if (sstCas != null && firstMark(out, ["Social Studies"]) == null) {
      out["Social Studies"] = sstCas;
    }
    const sst = firstMark(out, ["Social Studies"]);
    if (sst != null && firstMark(out, ["Social Studies/CAS"]) == null) {
      out["Social Studies/CAS"] = sst;
    }
    const eng = firstMark(out, ["English"]);
    if (eng != null && firstMark(out, ["English/KSL"]) == null) out["English/KSL"] = eng;
    const kis = firstMark(out, ["Kiswahili"]);
    if (kis != null && firstMark(out, ["Kiswahili/KSL"]) == null) out["Kiswahili/KSL"] = kis;
    if (n === 6) {
      const kisCluster = firstMark(out, ["Kiswahili", "Kiswahili/KSL", "Kiswahili Jumla", "Kiswahili Lugha", "Kiswahili Insha"]);
      if (kisCluster != null && typeof kisCluster === "number") out.Kiswahili = kisCluster;
      const engCluster = firstMark(out, ["English", "English/KSL", "English Literature", "English Grammar", "English Composition"]);
      if (engCluster != null && typeof engCluster === "number") out.English = engCluster;
    }
  }
  return out;
}

/** Copy marks to alias keys — never copy composite totals onto part columns (GRM/READ/LUG/KUS). */
function coalesceMarksMapAliases(marksMap, grade) {
  const out = { ...(marksMap || {}) };
  const keys = Object.keys(marksMap || {});
  if (!keys.length) return out;
  const { parts: partLas, totals: totalLas } = compositePartEntryLas(grade);
  const aliasPool = new Set();
  getColumnGroups(grade).forEach((group) => {
    (group.subjects || []).forEach((s) => aliasPool.add(s));
    (group.components || []).forEach((comp) => {
      (comp.subjects || []).forEach((s) => aliasPool.add(s));
      if (comp.entryLa) aliasPool.add(comp.entryLa);
      if (comp.label) aliasPool.add(comp.label);
      if (comp.key) aliasPool.add(comp.key);
    });
    if (group.parentLa) aliasPool.add(group.parentLa);
    if (group.entryLabel) aliasPool.add(group.entryLabel);
    (SUBJECT_ALIASES[group.parentLa] || []).forEach((s) => aliasPool.add(s));
  });

  const isTotalKey = (k) => {
    const name = String(k || "").trim();
    if (totalLas.has(name)) return true;
    return getColumnGroups(grade).some((group) => {
      if (group.single) return false;
      return (group.components || []).some((comp) => comp.total && (
        laKeysMatch(name, comp.entryLa)
        || (comp.subjects || []).some((s) => laKeysMatch(name, s))
      ));
    });
  };
  const isPartKey = (k) => {
    const name = String(k || "").trim();
    if (partLas.has(name)) return true;
    return getColumnGroups(grade).some((group) => {
      if (group.single) return false;
      return (group.components || []).some((comp) => !comp.total && (
        laKeysMatch(name, comp.entryLa)
        || (comp.subjects || []).some((s) => laKeysMatch(name, s))
      ));
    });
  };

  keys.forEach((key) => {
    const val = marksMap[key];
    if (val == null && val !== 0) return;
    if (isSpecialMarkCode(val)) return;
    const fromTotal = isTotalKey(key);
    aliasPool.forEach((alias) => {
      if (!laKeysMatch(key, alias)) return;
      if (fromTotal && isPartKey(alias)) return;
      if (isPartKey(key) && isPartKey(alias) && !areSameCompositePartLa(key, alias, grade)) return;
      if (isPartKey(alias) && !isPartKey(key) && !areSameCompositePartLa(key, alias, grade)) return;
      if (out[alias] === undefined) out[alias] = val;
      if (out[key] === undefined) out[key] = val;
    });
    getColumnGroups(grade).forEach((group) => {
      (group.components || []).forEach((comp) => {
        if (!comp.entryLa) return;
        if (fromTotal && !comp.total) return;
        if (laKeysMatch(key, comp.label) || laKeysMatch(key, comp.key)) {
          if (!comp.total && isPartKey(key) && !areSameCompositePartLa(key, comp.entryLa, grade)) return;
          if (out[comp.entryLa] === undefined) out[comp.entryLa] = val;
        }
        (comp.subjects || []).forEach((sub) => {
          if (!laKeysMatch(key, sub) || out[comp.entryLa] !== undefined) return;
          if (!comp.total && isPartKey(key) && !areSameCompositePartLa(key, comp.entryLa, grade)) return;
          out[comp.entryLa] = val;
        });
      });
    });
  });
  return out;
}

function explicitTotalForComponent(subjectMarks, component) {
  const key = component.entryLa
    || (component.subjects || []).find((s) => !["English", "Kiswahili"].includes(s));
  if (!key) return null;
  return firstMark(subjectMarks, [key]);
}

/**
 * Single rule for Joel TOT/JUM across merit list, assessment report, moderation, dashboard.
 * 1) GRM+COMP / LUG+INS when all components numeric (capped 0–100)
 * 2) Else stored English Literature / Kiswahili Jumla
 * 3) Never parent English / Kiswahili rows
 */
function componentPartsPresent(resolved, sumKeys) {
  return (sumKeys || []).some((k) => {
    const v = resolved[k];
    return v != null && v !== "" && (typeof v === "number" || isSpecialMarkCode(v));
  });
}

function componentNumericPartsPresent(resolved, sumKeys) {
  return (sumKeys || []).some((k) => {
    const v = resolved[k];
    return typeof v === "number" && !Number.isNaN(v);
  });
}

function g123GroupTotalOnly(subjectMarks, group, grade) {
  const n = gradeNum(grade);
  if (n < 1 || n > 3 || group?.single) return false;
  return compositeGroupTotalOnly(subjectMarks, group, grade);
}

function resolveJoelCompositeTotal(subjectMarks, component, resolved, grade, group) {
  const sumKeys = component.sumKeys || [];
  const explicitTotal = explicitTotalForComponent(subjectMarks, component);
  const explicitDirect = firstDirectMark(
    subjectMarks,
    [component.entryLa, ...(component.subjects || [])].filter(Boolean)
  );

  if (group && compositeGroupTotalOnly(subjectMarks, group, grade)) {
    if (typeof explicitDirect === "number" && !Number.isNaN(explicitDirect)) {
      return normalizeDisplayPct(explicitDirect);
    }
    if (typeof explicitTotal === "number" && !Number.isNaN(explicitTotal)) {
      return normalizeDisplayPct(explicitTotal);
    }
    if (isSpecialMarkCode(explicitTotal)) return explicitTotal;
    return null;
  }

  const hasNumericParts = componentNumericPartsPresent(resolved, sumKeys);

  if (hasNumericParts) {
    const derived = sumComponentParts(component, resolved, grade);
    if (derived != null && !isSpecialMarkCode(derived)) return derived;
    if (isSpecialMarkCode(derived)) {
      if (typeof explicitTotal === "number" && !Number.isNaN(explicitTotal)) {
        return normalizeDisplayPct(explicitTotal);
      }
      return derived;
    }
  }

  if (componentNumericPartsPresent(resolved, sumKeys)) return null;
  if (typeof explicitTotal === "number" && !Number.isNaN(explicitTotal)) {
    return normalizeDisplayPct(explicitTotal);
  }
  if (isSpecialMarkCode(explicitTotal)) return explicitTotal;
  return null;
}

/** Split stored TOT/JUM equally into component parts (e.g. TOT 70 → GRM 35, READ 35). */
function splitEvenNumericTotal(total, partCount) {
  const n = Number(total);
  if (!Number.isFinite(n) || partCount < 1) return [];
  if (partCount === 1) return [normalizeDisplayPct(n)];
  if (Number.isInteger(n)) {
    const base = Math.floor(n / partCount);
    const rem = n - base * partCount;
    const parts = Array(partCount).fill(base);
    parts[parts.length - 1] += rem;
    return parts.map(normalizeDisplayPct);
  }
  const each = Math.round((n / partCount) * 10) / 10;
  const parts = Array(partCount).fill(each);
  const diff = Math.round((n - each * partCount) * 10) / 10;
  if (diff !== 0) parts[parts.length - 1] = normalizeDisplayPct(parts[parts.length - 1] + diff);
  return parts;
}

function compositePartEntryLas(grade) {
  const parts = new Set();
  const totals = new Set();
  const registerComp = (comp) => {
    const entryLa = comp.entryLa || (comp.subjects || [])[0];
    const bucket = comp.total ? totals : parts;
    if (entryLa) bucket.add(entryLa);
    (comp.subjects || []).forEach((s) => bucket.add(s));
    if (comp.label) bucket.add(comp.label);
    if (comp.key) bucket.add(String(comp.key).toUpperCase());
  };
  getColumnGroups(grade).forEach((group) => {
    if (group.single) return;
    (group.components || []).forEach(registerComp);
  });
  const n = gradeNum(grade);
  if (n >= 7) {
    ["Integrated Science", "English", "Kiswahili", "English/KSL", "Kiswahili/KSL"].forEach((parentLa) => {
      const cfg = getCompositeEntryConfig(parentLa, grade);
      (cfg?.components || []).forEach(registerComp);
    });
  }
  return { parts, totals };
}

/** True when only the composite total exists (no direct PP1/PP2/GRM/READ marks in source). */
function compositeGroupTotalOnly(subjectMarks, group, grade) {
  if (group?.single) return false;
  const totalComp = (group.components || []).find((c) => c.total);
  const partComps = (group.components || []).filter((c) => !c.total);
  if (!totalComp || !partComps.length) return false;
  const totalDirect = firstDirectMark(subjectMarks, compositeTotalAliases(group, totalComp));
  if (!hasNumericComponentPart(totalDirect)) return false;
  const hasDirectPart = partComps.some((c) =>
    hasNumericComponentPart(firstDirectMark(subjectMarks, c.subjects))
  );
  return !hasDirectPart;
}

function reconcileEntryConfigCompositeMarks(out, grade) {
  const n = gradeNum(grade);
  if (n < 7) return;
  ["Integrated Science", "English", "Kiswahili", "English/KSL", "Kiswahili/KSL"].forEach((parentLa) => {
    const cfg = getCompositeEntryConfig(parentLa, grade);
    if (!cfg?.components?.length) return;
    const totalComp = cfg.components.find((c) => c.total);
    const partComps = cfg.components.filter((c) => !c.total);
    if (!totalComp || !partComps.length) return;
    const resolved = {};
    partComps.forEach((c) => {
      const part = firstDirectMark(out, [c.entryLa, ...(c.subjects || [])].filter(Boolean));
      if (typeof part === "number" && !Number.isNaN(part)) resolved[c.key] = normalizeDisplayPct(part);
    });
    const presentParts = (totalComp.sumKeys || []).filter((k) => {
      const v = resolved[k];
      return typeof v === "number" && !Number.isNaN(v);
    });
    if (presentParts.length) {
      const partialResolved = { ...resolved };
      (totalComp.sumKeys || []).forEach((k) => {
        if (!presentParts.includes(k)) partialResolved[k] = undefined;
      });
      const derived = sumComponentParts(totalComp, partialResolved, grade);
      if (derived != null && typeof derived === "number" && !Number.isNaN(derived) && totalComp.entryLa) {
        out[totalComp.entryLa] = derived;
      }
      return;
    }
    const totalVal = firstDirectMark(out, [totalComp.entryLa, ...(totalComp.subjects || [])].filter(Boolean));
    if (!hasNumericComponentPart(totalVal)) return;
    const hasDirectPart = partComps.some((c) =>
      hasNumericComponentPart(firstDirectMark(out, [c.entryLa, ...(c.subjects || [])].filter(Boolean)))
    );
    if (hasDirectPart) return;
    partComps.forEach((c) => {
      if (c.entryLa) delete out[c.entryLa];
      (c.subjects || []).forEach((sub) => { delete out[sub]; });
    });
    if (totalComp.entryLa) out[totalComp.entryLa] = normalizeDisplayPct(Number(totalVal));
  });
}

/** Fix composite marks: G1–3 total-only keeps TOT/Jumla (never split); JS may split when appropriate. */
function normalizeJoelCompositePartsFromTotal(out, group, grade) {
  const partComps = (group.components || []).filter((c) => !c.total);
  const totalComp = (group.components || []).find((c) => c.total);
  if (!totalComp || partComps.length < 2) return;

  const n = gradeNum(grade);
  const g123 = n >= 1 && n <= 3;

  const totalVal = firstDirectMark(out, compositeTotalAliases(group, totalComp));
  const partEntries = partComps.map((c) => ({
    comp: c,
    entryLa: c.entryLa || (c.subjects || [])[0],
    val: firstDirectMark(out, c.subjects)
  }));
  const numericParts = partEntries.filter((p) => hasNumericComponentPart(p.val));
  const totalEntry = totalComp.entryLa || (totalComp.subjects || [])[0];
  const hasTotal = hasNumericComponentPart(totalVal);

  const deleteAllParts = () => {
    partEntries.forEach((p) => {
      if (p.entryLa) delete out[p.entryLa];
    });
  };

  if (hasTotal && !numericParts.length) {
    if (totalEntry) out[totalEntry] = normalizeDisplayPct(Number(totalVal));
    deleteAllParts();
    return;
  }

  if (hasTotal && numericParts.length === partEntries.length
    && numericParts.every((p) => Number(p.val) === Number(totalVal))) {
    deleteAllParts();
    if (totalEntry) out[totalEntry] = normalizeDisplayPct(Number(totalVal));
    return;
  }

  if (hasTotal && numericParts.length === partEntries.length) {
    const sum = numericParts.reduce((s, p) => s + Number(p.val), 0);
    const allSame = numericParts.every((p) => Number(p.val) === Number(numericParts[0].val));
    if (g123 && allSame && Math.abs(sum - Number(totalVal)) < 0.05) {
      deleteAllParts();
      if (totalEntry) out[totalEntry] = normalizeDisplayPct(Number(totalVal));
      return;
    }
    if (g123 && allSame && sum > Number(totalVal) + 0.05) {
      deleteAllParts();
      if (totalEntry) out[totalEntry] = normalizeDisplayPct(Number(totalVal));
      return;
    }
    // JS (Grade 4+): every sub-paper carries a genuine entered value; keep each
    // verbatim (equal sub-paper marks are not merged/split). The composite total
    // is reconciled from the sum of parts downstream.
    return;
  }

  if (!hasTotal && numericParts.length === partEntries.length && g123) {
    const v0 = Number(numericParts[0].val);
    if (numericParts.every((p) => Number(p.val) === v0)) deleteAllParts();
  }
}

function compositeTotalAliases(group, totalComp) {
  const names = new Set();
  (totalComp?.subjects || []).forEach((s) => names.add(s));
  if (totalComp?.entryLa) names.add(totalComp.entryLa);
  if (totalComp?.label) names.add(totalComp.label);
  if (totalComp?.key) names.add(String(totalComp.key).toUpperCase());
  if (group?.parentLa) names.add(group.parentLa);
  if (group?.entryLabel) names.add(group.entryLabel);
  return expandAliasList([...names]);
}

function splitCompositeTotalIntoParts(out, group) {
  const partComps = (group.components || []).filter((c) => !c.total);
  const totalComp = (group.components || []).find((c) => c.total);
  if (!totalComp || !partComps.length) return;
  const totalVal = firstMark(out, compositeTotalAliases(group, totalComp));
  if (!hasNumericComponentPart(totalVal)) return;

  const numericParts = partComps.filter((c) => hasNumericComponentPart(firstDirectMark(out, c.subjects)));
  if (!numericParts.length) {
    const splits = splitEvenNumericTotal(totalVal, partComps.length);
    partComps.forEach((c, i) => {
      const entryLa = c.entryLa || (c.subjects || [])[0];
      if (entryLa && splits[i] != null) out[entryLa] = splits[i];
    });
    return;
  }

  // Partial component entry — keep blank parts empty; never backfill from total.
  if (numericParts.length < partComps.length) return;

  const missingParts = partComps.filter((c) => !hasNumericComponentPart(firstDirectMark(out, c.subjects)));
  if (!missingParts.length) return;

  let remainder = totalVal;
  numericParts.forEach((c) => {
    remainder -= Number(firstDirectMark(out, c.subjects));
  });
  if (remainder <= 0) remainder = totalVal;
  const splits = splitEvenNumericTotal(remainder, missingParts.length);
  missingParts.forEach((c, i) => {
    const entryLa = c.entryLa || (c.subjects || [])[0];
    if (entryLa && splits[i] != null) out[entryLa] = splits[i];
  });
}

/** Normalize Joel composite marks on load — derive TOT/JUM from components when parts exist. */
function reconcileJoelCompositeMarksInMap(marksMap, grade) {
  const out = sanitizeJoelSubjectMarks({ ...(marksMap || {}) }, grade);

  getColumnGroups(grade).forEach((group) => {
    if (group.single) return;
    normalizeJoelCompositePartsFromTotal(out, group, grade);
    if (compositeGroupTotalOnly(out, group, grade)) {
      (group.components || []).filter((c) => !c.total).forEach((comp) => {
        const entryLa = comp.entryLa || (comp.subjects || [])[0];
        if (entryLa) delete out[entryLa];
        (comp.subjects || []).forEach((sub) => {
          if (firstDirectMark(out, [sub]) != null) delete out[sub];
        });
      });
    }
    const resolved = {};
    group.components.forEach((comp) => {
      if (!comp.total) {
        const part = firstDirectMark(out, comp.subjects);
        resolved[comp.key] = typeof part === "number" ? normalizeDisplayPct(part) : part;
      }
    });
    group.components.forEach((comp) => {
      if (!comp.total) return;
      const sumKeys = comp.sumKeys || [];
      const presentParts = sumKeys.filter((k) => {
        const v = resolved[k];
        return typeof v === "number" && !Number.isNaN(v);
      });
      if (!presentParts.length) return;
      const entryLa = comp.entryLa || (comp.subjects || [])[0];
      if (presentParts.length < sumKeys.length) {
        const partialResolved = { ...resolved };
        sumKeys.forEach((k) => {
          if (!presentParts.includes(k)) partialResolved[k] = undefined;
        });
        const partial = sumComponentParts(comp, partialResolved, grade);
        if (partial != null && typeof partial === "number" && !Number.isNaN(partial)) {
          if (entryLa) out[entryLa] = partial;
        } else if (entryLa) {
          delete out[entryLa];
          (comp.subjects || []).forEach((la) => {
            if (la !== entryLa) delete out[la];
          });
        }
        return;
      }
      if (!componentNumericPartsPresent(resolved, comp.sumKeys)) return;
      const derived = sumComponentParts(comp, resolved, grade);
      if (derived == null || isSpecialMarkCode(derived)) return;
      if (entryLa) out[entryLa] = derived;
      (comp.subjects || []).forEach((la) => {
        if (la === entryLa) return;
        const v = readMarkVal(out[la]);
        if (typeof v === "number" && Math.abs(v - Number(derived)) > 0.05) delete out[la];
      });
      if (group.parentLa && group.parentLa !== entryLa) {
        const pv = readMarkVal(out[group.parentLa]);
        if (typeof pv === "number" && Math.abs(pv - Number(derived)) > 0.05) delete out[group.parentLa];
      }
    });
  });
  reconcileEntryConfigCompositeMarks(out, grade);
  return out;
}

/** Sum component parts; always capped at MAX_JOEL_MARK (100). */
function combineComponentMarks(numericParts) {
  if (!numericParts.length) return null;
  if (numericParts.length === 1) return normalizeDisplayPct(numericParts[0]);
  const sum = numericParts.reduce((a, b) => a + b, 0);
  return normalizeDisplayPct(sum);
}

/** Sum component parts (Mode B structured only); blank parts excluded — never backfilled or duplicated. */
function sumComponentParts(component, resolved, grade) {
  const sumKeys = component.sumKeys || [];
  if (!sumKeys.length) return null;
  const parts = sumKeys.map((k) => resolved[k]);
  const numericParts = parts.filter((v) => typeof v === "number" && !Number.isNaN(v));
  if (numericParts.length) return combineComponentMarks(numericParts);
  const special = parts.find((v) => isSpecialMarkCode(v));
  return special || null;
}

function resolveComponentValue(subjectMarks, component, resolved, grade, group) {
  if (!component.total) {
    if (group && compositeGroupTotalOnly(subjectMarks, group, grade)) return null;
    const part = firstDirectMark(subjectMarks, component.subjects);
    if (!hasNumericComponentPart(part)) return part == null ? null : part;
    return normalizeDisplayPct(part);
  }
  return resolveJoelCompositeTotal(subjectMarks, component, resolved, grade, group);
}

function findGroupForLa(la, grade) {
  const groups = getColumnGroups(grade || "Grade 9");
  const name = String(la || "").trim();
  let group = groups.find((g) => g.parentLa === name || g.entryLabel === name);
  if (group) return group;
  return groups.find((g) =>
    laKeysMatch(g.parentLa, name)
    || laKeysMatch(g.entryLabel, name)
    || (SUBJECT_ALIASES[g.parentLa] || []).some((a) => laKeysMatch(a, name))
    || (SUBJECT_ALIASES[name] || []).some((a) => laKeysMatch(a, g.parentLa))
  ) || null;
}

function resolveGroup(subjectMarks, group, grade) {
  if (group.single && group.rollupGroupKey && gradeNum(grade) === 1) {
    const source = GRADE_1_3_GROUPS.find((g) => g.key === group.rollupGroupKey);
    if (source) {
      const inner = resolveGroup(subjectMarks, source, grade);
      return {
        group,
        components: { mk: inner.total },
        total: inner.total,
        cells: [{ key: group.key, label: group.label, value: inner.total }]
      };
    }
  }
  if (group.single) {
    let val = pickSubjectMark(subjectMarks, collectGroupMarkAliases(group));
    if (val == null) warnUnmatchedLa(group, subjectMarks, grade);
    if (group.key === "integrated_science" && !isSpecialMarkCode(val)) {
      val = resolveIntegratedScienceMark(subjectMarks) ?? val;
    }
    return {
      group,
      components: { mk: val },
      total: val,
      cells: [{ key: group.key, label: group.label, value: val }]
    };
  }

  const totalOnly = compositeGroupTotalOnly(subjectMarks, group, grade);
  const resolved = {};
  group.components.forEach((comp) => {
    if (!comp.total) {
      resolved[comp.key] = totalOnly
        ? null
        : resolveComponentValue(subjectMarks, comp, resolved, grade, group);
    }
  });
  group.components.forEach((comp) => {
    if (comp.total) resolved[comp.key] = resolveComponentValue(subjectMarks, comp, resolved, grade, group);
  });

  const cells = group.components.map((comp) => ({
    key: comp.key,
    label: comp.label,
    value: resolved[comp.key]
  }));
  const totalComp = group.components.find((c) => c.total);
  const total = totalComp ? resolved[totalComp.key] : null;

  return { group, components: resolved, total, cells };
}

function learnerHasCancelledMark(subjectMarks) {
  return Object.values(subjectMarks || {}).some((v) => isSpecialMarkCode(v) && String(v).toUpperCase() === "Y");
}

function buildJoelMeritRow(subjectMarks, grade, activeGroups = null) {
  const marks = reconcileJoelCompositeMarksInMap(subjectMarks, grade);
  const groups = activeGroups?.length ? activeGroups : getMeritColumnGroups(grade);
  const {
    learnerPctFromGrandTotal,
    isIncompleteMeritRecord
  } = require("./meritListCalculationService");

  if (learnerHasCancelledMark(marks)) {
    const cells = [];
    groups.forEach((group) => {
      if (group.single) {
        cells.push({ groupKey: group.key, groupLabel: group.label, colSpan: 1, label: group.label, value: "Y" });
      } else {
        group.components.forEach((comp) => {
          cells.push({
            groupKey: group.key,
            groupLabel: group.label,
            label: comp.label,
            value: "Y",
            isTotal: Boolean(comp.total)
          });
        });
      }
    });
    return {
      cells,
      canonicalTotals: groups.map(() => "Y"),
      laTotals: groups.map((g) => ({ la: g.parentLa, value: "Y" })),
      grandTotal: "Y",
      meanPct: "Y",
      satLaCount: 0,
      totalLaCount: groups.length,
      incomplete: false,
      hasCancelled: true,
      groups
    };
  }

  const cells = [];
  const canonicalTotals = [];
  const laTotals = [];
  let grandTotal = 0;
  let numericLaCount = 0;
  let curriculumLaCount = 0;
  let missingOrAbsentLaCount = 0;
  let allAbsentX = true;

  groups.forEach((group) => {
    const row = resolveGroup(marks, group, grade);
    if (group.single) {
      cells.push({ groupKey: group.key, groupLabel: group.label, colSpan: 1, label: group.label, value: row.total });
    } else {
      row.cells.forEach((c) => {
        cells.push({
          groupKey: group.key,
          groupLabel: group.label,
          label: c.label,
          value: c.value,
          isTotal: group.components.find((x) => x.key === c.key)?.total
        });
      });
    }

    const total = row.total;
    if (isSpecialMarkCode(total) && String(total).toUpperCase() === "Y") {
      canonicalTotals.push("Y");
      return;
    }

    curriculumLaCount += 1;

    if (typeof total === "number" && !Number.isNaN(total) && total > 0) {
      numericLaCount += 1;
      grandTotal += total;
      allAbsentX = false;
      canonicalTotals.push(total);
      laTotals.push({ la: group.parentLa, value: total });
    } else if (isSpecialMarkCode(total) && String(total).toUpperCase() === "X") {
      missingOrAbsentLaCount += 1;
      canonicalTotals.push("X");
      allAbsentX = allAbsentX && true;
      laTotals.push({ la: group.parentLa, value: "X" });
    } else {
      missingOrAbsentLaCount += 1;
      allAbsentX = false;
      canonicalTotals.push(isSpecialMarkCode(total) ? total : null);
      laTotals.push({ la: group.parentLa, value: null });
    }
  });

  const incomplete = isIncompleteMeritRecord(missingOrAbsentLaCount);
  let meanPct;
  if (allAbsentX && numericLaCount === 0) {
    meanPct = "X";
  } else if (curriculumLaCount > 0) {
    meanPct = learnerPctFromGrandTotal(grandTotal, curriculumLaCount);
  } else {
    meanPct = 0;
  }

  return {
    cells,
    canonicalTotals,
    laTotals,
    grandTotal: numericLaCount ? grandTotal : (allAbsentX ? "X" : grandTotal),
    meanPct,
    satLaCount: numericLaCount,
    totalLaCount: curriculumLaCount,
    curriculumLaCount,
    missingOrAbsentLaCount,
    incomplete,
    hasCancelled: false,
    groups
  };
}

/** True when this group has at least one numeric mark for the learner (X/Y/absent codes do not count). */
function groupHasBatchData(group, subjectMarks) {
  const aliases = collectGroupMarkAliases(group);
  const val = pickSubjectMark(subjectMarks, aliases);
  if (typeof val === "number" && !Number.isNaN(val)) return true;
  if (group.single) return false;
  return group.components.some((comp) => {
    const part = pickSubjectMark(subjectMarks, expandAliasList(comp.subjects || []));
    return typeof part === "number" && !Number.isNaN(part);
  });
}

/** Exclude LA column groups with no numeric marks for any learner in this batch. */
function filterGroupsForBatch(groups, subjectMarkMap, learnerRows) {
  const ids = (learnerRows || []).map((r) => r.id);
  return (groups || []).filter((group) =>
    ids.some((id) => groupHasBatchData(group, subjectMarkMap.get(id) || {}))
  );
}

function resolveActiveGroupsForGrade(grade, subjectMarkMap, learnerRows) {
  return filterGroupsForBatch(getColumnGroups(grade), subjectMarkMap, learnerRows);
}

function isCompositeEntryLa(laName, grade) {
  return Boolean(getCompositeEntryConfig(laName, grade));
}

function isEnglishLa(name) {
  const n = String(name || "").trim();
  if (/english\s*(grammar|composition|literature|reading)/i.test(n)) return false;
  if (/literacy\s*activities/i.test(n)) return true;
  return /^english(\s+language|\s*\/\s*ksl)?$/i.test(n) || /^english\/ksl$/i.test(n);
}

function isKiswahiliLa(name) {
  const n = String(name || "").trim();
  if (/kiswahili\s*(lugha|insha|jumla|kusoma)/i.test(n)) return false;
  if (/kiswahili\s*language\s*activities/i.test(n)) return true;
  return /^kiswahili(\s+language|\s*\/\s*ksl)?$/i.test(n) || /^ksl$/i.test(n) || /kenya\s*sign\s*language/i.test(n);
}

function isIntegratedScienceLa(name) {
  const n = String(name || "").trim();
  if (/integrated\s*science\s*paper\s*[123]/i.test(n)) return false;
  return /^integrated\s*science$/i.test(n);
}

/** GRM/READ/LUG/KUS/PP1/PP2 etc. — never alias across sibling parts. */
function isCompositePartEntryLa(laName) {
  const n = String(laName || "").trim();
  if (!n) return false;
  if (/english\s*(grammar|composition|literature|reading)/i.test(n)) return true;
  if (/kiswahili\s*(lugha|insha|jumla|kusoma)/i.test(n)) return true;
  if (/integrated\s*science\s*paper\s*[123]/i.test(n)) return true;
  if (/^(grm|read|comp|lug|ins|kus|jum|jumla|tot)$/i.test(n)) return true;
  if (/^pp\s*[123]$/i.test(n)) return true;
  return false;
}

function compositePartParentsForGrade(grade) {
  const parents = new Set();
  getColumnGroups(grade).forEach((group) => {
    if (!group.single && group.parentLa) parents.add(group.parentLa);
  });
  if (gradeNum(grade) >= 7) {
    ["Integrated Science", "English", "Kiswahili", "English/KSL", "Kiswahili/KSL"].forEach((p) => parents.add(p));
  }
  return [...parents];
}

/** Map UI labels PP1/PP2/PP3 (incl. "English/KSL PP1") to component key within a parent LA. */
function resolvePpLabelToComponentKey(la, parentLa) {
  const n = String(la || "").trim();
  if (!n) return null;
  let m = n.match(/^pp\s*([123])$/i) || n.match(/^pp([123])$/i);
  if (!m) m = n.match(/\bpp\s*([123])\b/i) || n.match(/\bpp([123])\b(?!\d)/i);
  const p = String(parentLa || n || "");
  if (!m) {
    if (/^(grm|grammar)$/i.test(n) || /\bgrm\b/i.test(n)) {
      if (/english|literacy/i.test(p)) return "grm";
    }
    if (/^(comp|composition)$/i.test(n) || /\bcomp\b/i.test(n)) {
      if (/english/i.test(p)) return "comp";
    }
    if (/^(read|reading)$/i.test(n) || /\bread\b/i.test(n)) {
      if (/english|literacy/i.test(p)) return "read";
    }
    if (/^(lug|lugha)$/i.test(n) || /\blug\b/i.test(n)) {
      if (/kiswahili/i.test(p)) return "lug";
    }
    if (/^(ins|insha)$/i.test(n) || /\bins\b/i.test(n)) {
      if (/kiswahili/i.test(p)) return "ins";
    }
    if (/^(kus|kusoma)$/i.test(n) || /\bkus\b/i.test(n)) {
      if (/kiswahili/i.test(p)) return "kus";
    }
    return null;
  }
  const num = m[1];
  const parentHint = /english/i.test(p) ? "english"
    : /kiswahili/i.test(p) ? "kiswahili"
      : /integrated\s*science/i.test(p) ? "is"
        : /literacy|english.*braille/i.test(p) ? "literacy"
          : /kiswahili\s*language\s*activities/i.test(p) ? "kla"
            : (/english/i.test(n) ? "english" : /kiswahili/i.test(n) ? "kiswahili" : "");
  if (parentHint === "english" || parentHint === "literacy") {
    if (num === "1") return "grm";
    if (num === "2") return parentHint === "literacy" ? "read" : "comp";
    return null;
  }
  if (parentHint === "kiswahili" || parentHint === "kla") {
    if (num === "1") return "lug";
    if (num === "2") return parentHint === "kla" ? "kus" : "ins";
    return null;
  }
  if (parentHint === "is") {
    if (num === "1") return "pp1";
    if (num === "2") return "pp2";
    if (num === "3") return "pp3";
    return null;
  }
  return null;
}

/** Canonical DB key for one composite part (PP1/GRM/LUG ≠ PP2/COMP/INS). */
function canonicalCompositePartEntryLa(laName, grade) {
  const la = String(laName || "").trim();
  if (!la) return la;
  for (const parent of compositePartParentsForGrade(grade)) {
    const cfg = getCompositeEntryConfig(parent, grade);
    if (!cfg?.components?.length) continue;
    for (const comp of cfg.components) {
      if (comp.total) continue;
      const entryLa = comp.entryLa || (comp.subjects || [])[0];
      if (!entryLa) continue;
      const ppKey = resolvePpLabelToComponentKey(la, parent);
      if (ppKey && String(comp.key || "").toLowerCase() === ppKey) return entryLa;
      const aliases = [entryLa, comp.label, String(comp.key || "").toUpperCase(), ...(comp.subjects || [])];
      if (aliases.some((alias) => alias && laKeysMatch(la, alias))) return entryLa;
    }
  }
  return la;
}

function areSameCompositePartLa(a, b, grade) {
  const left = String(a || "").trim();
  const right = String(b || "").trim();
  if (!left || !right) return false;
  if (normalizeLaKey(left) === normalizeLaKey(right)) return true;
  if (!isCompositePartEntryLa(left) || !isCompositePartEntryLa(right)) return false;
  return canonicalCompositePartEntryLa(left, grade) === canonicalCompositePartEntryLa(right, grade);
}

/** Query aliases for one composite part only — never sibling PP1/PP2/GRM/READ/LUG/KUS. */
function expandCompositePartQueryNames(learningArea, grade) {
  const la = String(learningArea || "").trim();
  if (!la) return [];
  const canonical = canonicalCompositePartEntryLa(la, grade);
  const names = new Set([la, canonical]);
  (SUBJECT_ALIASES[la] || []).forEach((alias) => {
    if (areSameCompositePartLa(alias, canonical, grade)) names.add(alias);
  });
  Object.entries(SUBJECT_ALIASES).forEach(([key, vals]) => {
    if (areSameCompositePartLa(key, canonical, grade)) names.add(key);
    vals.forEach((v) => {
      if (areSameCompositePartLa(v, canonical, grade)) names.add(v);
    });
  });
  return [...names].filter(Boolean);
}

function integratedScienceEntryComponents(threePaper = false) {
  const components = [
    { key: "pp1", label: "PP1", entryLa: "Integrated Science Paper 1", sumKeys: [] },
    { key: "pp2", label: "PP2", entryLa: "Integrated Science Paper 2", sumKeys: [] }
  ];
  if (threePaper) {
    components.push({ key: "pp3", label: "PP3", entryLa: "Integrated Science Paper 3", sumKeys: [] });
  }
  const sumKeys = components.map((c) => c.key);
  components.push({
    key: "tot",
    label: "Total",
    entryLa: "Integrated Science",
    total: true,
    sumKeys
  });
  return components;
}

function getCompositeEntryConfig(laName, grade, opts = {}) {
  const name = String(laName || "").trim();
  const n = gradeNum(grade);
  if (n >= 7 && isIntegratedScienceLa(name)) {
    const threePaper = Boolean(opts.threePaper || opts.hasPaper3);
    return {
      parentLa: name,
      components: integratedScienceEntryComponents(threePaper)
    };
  }
  const groups = getColumnGroups(grade);
  const group = groups.find((g) => {
    if (g.single) return false;
    if (g.parentLa === name || g.entryLabel === name) return true;
    if (isEnglishLa(g.parentLa)) return isEnglishLa(name);
    if (isKiswahiliLa(g.parentLa)) return isKiswahiliLa(name);
    if (/literacy activities/i.test(g.parentLa)) {
      return /literacy activities|english\/braille/i.test(name);
    }
    if (/kiswahili language activities/i.test(g.parentLa)) {
      return /kiswahili language activities|ksl/i.test(name);
    }
    return false;
  });
  if (!group) return null;
  return {
    parentLa: name,
    components: group.components.map((c) => ({
      key: c.key,
      label: c.label,
      entryLa: c.entryLa || c.subjects[0],
      total: Boolean(c.total),
      sumKeys: c.sumKeys || []
    }))
  };
}

function allEntrySubjectNames(laName, grade) {
  const cfg = getCompositeEntryConfig(laName, grade);
  if (!cfg) return [laName];
  return cfg.components.map((c) => c.entryLa);
}

/** Legacy alias map for non-grouped lookups. */
const SUBJECT_ALIASES = {
  GRM: ["GRM", "English Grammar"],
  READ: ["READ", "English Reading"],
  COMP: ["COMP", "English Composition"],
  LUG: ["LUG", "Kiswahili Lugha"],
  INS: ["INS", "Kiswahili Insha"],
  KUS: ["KUS", "Kiswahili Kusoma"],
  JUM: ["JUM", "Kiswahili Jumla", "Kiswahili"],
  Mathematics: ["Mathematics", "Mathematical Activities"],
  English: ["English", "English Composition", "English Grammar", "English Literature", "English Reading"],
  "English Literature": ["English Literature", "English", "TOT", "Literacy Activities (English/Braille)", "Literacy Activities", "English Language Activities"],
  Kiswahili: ["Kiswahili", "Kiswahili Insha", "Kiswahili Jumla", "Kiswahili Kusoma", "Kiswahili Lugha"],
  "Kiswahili Jumla": ["Kiswahili Jumla", "Kiswahili", "JUM", "Jumla", "Kiswahili Language Activities/KSL", "Kiswahili Language Activities"],
  "Literacy Activities (English/Braille)": [
    "Literacy Activities (English/Braille)",
    "English Language Activities",
    "English Grammar",
    "English Reading",
    "English"
  ],
  "Kiswahili Language Activities/KSL": [
    "Kiswahili Language Activities/KSL",
    "Kiswahili Language Activities/Kenya Sign Language Activities",
    "Kiswahili Lugha",
    "Kiswahili Kusoma",
    "Kiswahili"
  ],
  "Mathematical Activities": ["Mathematical Activities", "Mathematics"],
  "Environmental Activities": ["Environmental Activities"],
  "Religious Education Activities": ["Religious Education Activities", "Christian Religious Education Activities", "CRE"],
  "Movement and Creative Activities": ["Movement and Creative Activities", "Creative Activities", "Creative Arts"],
  "Integrated Learning Activities": ["Integrated Learning Activities"],
  "Creative Arts Activities": ["Creative Arts Activities", "Creative Activities", "Creative Arts", "Movement and Creative Activities"],
  "Indigenous Language Activities": ["Indigenous Language Activities"],
  CRE: ["CRE", "Christian Religious Education Activities", "Religious Education Activities"],
  "Creative Arts": ["Creative Arts", "Movement and Creative Activities", "Creative Activities"],
  Music: ["Music"],
  "Physical Education": ["Physical Education", "Sports & PE"],
  "English/KSL": ["English/KSL", "English Number", "English", "English Grammar", "English Composition", "English Literature", "English Reading"],
  "Kiswahili/KSL": ["Kiswahili/KSL", "Kiswahili/Kenya Sign Language", "Kiswahili", "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla", "Kiswahili Kusoma"],
  "Science and Technology": ["Science and Technology", "Science & Technology", "Integrated Science"],
  "Science & Technology": ["Science & Technology", "Science and Technology", "Integrated Science"],
  "Integrated Science": ["Integrated Science", "Integrated Science Paper 1", "Integrated Science Paper 2", "Integrated Science Paper 3", "Science and Technology"],
  "Social Studies": ["Social Studies", "SST", "SSTRE", "Social Studies/CAS", "SST/CAS"],
  SSTRE: ["SSTRE", "Social Studies", "SST"],
  "Agriculture and Nutrition": ["Agriculture and Nutrition", "Agriculture & Nutrition", "Agriculture"],
  "Agriculture & Nutrition": ["Agriculture & Nutrition", "Agriculture and Nutrition", "Agriculture"],
  Agriculture: ["Agriculture", "Agriculture & Nutrition", "Agriculture and Nutrition"],
  "Pre-Technical Studies": ["Pre-Technical Studies", "Pre-Technical Studies 2"],
  "Religious Education": ["Religious Education", "CRE", "Religious Education Activities", "Christian Religious Education Activities"],
  "Creative Arts and Sports": ["Creative Arts and Sports", "Creative Arts", "Sports & PE", "Movement and Creative Activities", "Creative Activities"]
};

function pickMarkForLaLegacy(subjectMarks, la, grade) {
  const group = findGroupForLa(la, grade);
  if (group) return resolveGroup(subjectMarks, group, grade).total;
  const aliases = SUBJECT_ALIASES[la] || [la];
  return firstMark(subjectMarks, aliases);
}

/** Single source of truth: Joel LA display mark (TOT/JUM composite, capped 0–100). */
function resolveJoelLaDisplayMark(subjectMarks, la, grade) {
  const marks = sanitizeJoelSubjectMarks(subjectMarks, grade);
  const raw = pickMarkForLaLegacy(marks, la, grade);
  if (raw == null || raw === "") return null;
  if (typeof raw === "string") return raw;
  return normalizeDisplayPct(raw);
}

function buildLaColumnMeta(groups) {
  const columnGroups = [];
  const flatLabels = [];
  groups.forEach((group) => {
    if (group.single) {
      columnGroups.push({ label: group.label, cols: [{ label: group.label, single: true }] });
      flatLabels.push(group.label);
    } else {
      columnGroups.push({
        label: group.label,
        cols: group.components.map((c) => ({ label: c.label, total: Boolean(c.total) }))
      });
      group.components.forEach((c) => flatLabels.push(c.label));
    }
  });
  return { columnGroups, flatLabels };
}

function resolveJoelGradeFilter(params, learnerMeans) {
  if (params?.grade_filter) return params.grade_filter;
  const grades = [...new Set((learnerMeans || []).map((r) => r.grade).filter(Boolean))];
  if (grades.length === 1) return grades[0];
  return null;
}

/** Infer Joel composite band from mark-map keys (never returns All). */
function inferJoelGradeFromMarkKeys(marksMap) {
  const keys = Object.keys(marksMap || {}).map((k) => String(k).toLowerCase());
  if (!keys.length) return null;
  const has = (frag) => keys.some((k) => k.includes(frag));
  if (has("kiswahili insha") || has("english composition") || has("english grammar")) {
    return "Grade 9";
  }
  if (has("kiswahili kusoma") || has("english reading")) {
    return "Grade 2";
  }
  if (has("english/ksl") || has("science and technology") || has("kiswahili/ksl")) {
    return "Grade 5";
  }
  if (has("kiswahili lugha") && has("kiswahili insha")) {
    return "Grade 9";
  }
  if (has("kiswahili lugha") && has("kiswahili kusoma")) {
    return "Grade 2";
  }
  return null;
}

function stripLegacyJoelFlatSubjectKeys(subjectMarks, grade) {
  const out = { ...(subjectMarks || {}) };
  const n = gradeNum(grade);
  if (n >= 7) {
    delete out.English;
    delete out.Kiswahili;
  } else if (n >= 1 && n <= 3) {
    delete out.English;
    delete out.Kiswahili;
    delete out.JUM;
    delete out.Jumla;
  }
  return out;
}

function resolvePhantomPartitionGrade(learnerId, fallbackGrade, learnerGrades) {
  const lid = Number(learnerId);
  if (learnerGrades && lid && learnerGrades.get(lid)) return learnerGrades.get(lid);
  return fallbackGrade || "Grade 7";
}

function parseMarksRecordMeta(m) {
  if (!m?.metadata_json) return {};
  if (typeof m.metadata_json === "object") return m.metadata_json;
  try {
    return JSON.parse(String(m.metadata_json));
  } catch (_) {
    return {};
  }
}

function markRowUserEdited(m) {
  const meta = parseMarksRecordMeta(m);
  return meta.user_edited === true || meta.user_edited === 1 || meta.user_edited === "1";
}

/** When sibling composite parts carry identical marks, earlier parts may be legacy mirror copies (PP2-only save bug). */
function partitionPhantomCompositePartMarks(markRows, grade, opts = {}) {
  const learnerGrades = opts.learnerGrades || null;
  const rows = [...(markRows || [])];
  const dropIdx = new Set();
  const byLearner = new Map();
  rows.forEach((m, idx) => {
    const lid = Number(m.learner_id);
    if (!byLearner.has(lid)) byLearner.set(lid, []);
    byLearner.get(lid).push({ m, idx });
  });
  byLearner.forEach((entries, lid) => {
    const g = resolvePhantomPartitionGrade(lid, grade, learnerGrades);
    getColumnGroups(g).forEach((group) => {
      if (group.single) return;
      const partComps = (group.components || []).filter((c) => !c.total);
      if (partComps.length < 2) return;
      const totalComp = (group.components || []).find((c) => c.total);
      const matched = partComps.map((c) => {
        const entryLa = c.entryLa || (c.subjects || [])[0];
        const hit = entries.find(({ m }) => areSameCompositePartLa(m.learning_area, entryLa, g));
        if (!hit) return null;
        const val = Number(hit.m.marks);
        if (!Number.isFinite(val)) return null;
        return { comp: c, entryLa, ...hit, val };
      }).filter(Boolean);
      if (matched.length < 2) return;
      const vals = matched.map((x) => x.val);
      if (!vals.every((v) => v === vals[0])) return;
      const sumAllParts = vals.reduce((s, v) => s + v, 0);
      let totalVal = null;
      if (totalComp) {
        const totalEntry = totalComp.entryLa || (totalComp.subjects || [])[0];
        const totalHit = entries.find(({ m }) => areSameCompositePartLa(m.learning_area, totalEntry, g));
        if (totalHit) totalVal = Number(totalHit.m.marks);
      }
      // Legitimate entry: total equals sum of parts (e.g. PP1=33 + PP2=33 → TOT=66).
      if (Number.isFinite(totalVal) && Math.abs(totalVal - sumAllParts) < 0.05) return;
      // All parts explicitly user-edited in metadata — keep each mark verbatim.
      if (matched.length === partComps.length && matched.every((x) => markRowUserEdited(x.m))) return;
      const ordered = partComps
        .map((c) => matched.find((x) => x.comp.key === c.key))
        .filter(Boolean);
      for (let i = 0; i < ordered.length - 1; i += 1) {
        const partEntryLa = ordered[i].entryLa || (ordered[i].comp?.entryLa);
        entries.forEach(({ m, idx }) => {
          if (partEntryLa && areSameCompositePartLa(m.learning_area, partEntryLa, g)) dropIdx.add(idx);
        });
      }
      if (totalComp) {
        const totalEntry = totalComp.entryLa || (totalComp.subjects || [])[0];
        entries.forEach(({ m, idx }) => {
          if (!areSameCompositePartLa(m.learning_area, totalEntry, g)) return;
          const tv = Number(m.marks);
          // Legacy mirror total only (matches one part, not sum of parts).
          if (Number.isFinite(tv) && Math.abs(tv - vals[0]) < 0.05 && Math.abs(sumAllParts - vals[0]) > 0.05) {
            dropIdx.add(idx);
          }
        });
      }
    });
  });
  const kept = rows.filter((_, idx) => !dropIdx.has(idx));
  const purge = rows.filter((_, idx) => dropIdx.has(idx));
  return { kept, purge };
}

function dropMirroredCompositePartMarks(markRows, grade) {
  return partitionPhantomCompositePartMarks(markRows, grade).kept;
}

function isPhantomCompositePartMark(markRows, learnerId, learningArea, grade) {
  const lid = Number(learnerId);
  const la = String(learningArea || "").trim();
  if (!lid || !la || !isCompositePartEntryLa(la)) return false;
  const learnerRows = (markRows || []).filter((m) => Number(m.learner_id) === lid);
  const { purge } = partitionPhantomCompositePartMarks(learnerRows, grade);
  return purge.some((m) => areSameCompositePartLa(m.learning_area, la, grade));
}

function resolveJoelColumnGroupsForReport(params, learnerMeans, subjectMarkMap, isJoel) {
  if (!isJoel) return { laColumnGroups: null, laShort: null };
  const grade = resolveJoelGradeFilter(params, learnerMeans) || "Grade 9";
  const allGroups = getMeritColumnGroups(grade);
  const groups = allGroups;
  const meta = buildLaColumnMeta(groups);
  return { laColumnGroups: meta.columnGroups, laShort: meta.flatLabels, grade, learningAreas: groups.map((g) => g.parentLa), activeGroups: groups };
}

module.exports = {
  gradeNum,
  getColumnGroups,
  getMeritColumnGroups,
  applyGradeColumnExclusions,
  buildJoelMeritRow,
  filterGroupsForBatch,
  resolveActiveGroupsForGrade,
  groupHasBatchData,
  isCompositeEntryLa,
  getCompositeEntryConfig,
  integratedScienceEntryComponents,
  allEntrySubjectNames,
  allSubjectsForGrade,
  entrySubjectsForGrade,
  fillAbsentSubjects,
  sumComponentParts,
  isSpecialMarkCode,
  pickMarkForLaLegacy,
  resolveJoelLaDisplayMark,
  resolveJoelCompositeTotal,
  reconcileJoelCompositeMarksInMap,
  normalizeJoelCompositePartsFromTotal,
  compositePartEntryLas,
  isCompositePartEntryLa,
  canonicalCompositePartEntryLa,
  areSameCompositePartLa,
  expandCompositePartQueryNames,
  coalesceMarksMapAliases,
  dropMirroredCompositePartMarks,
  partitionPhantomCompositePartMarks,
  isPhantomCompositePartMark,
  sanitizeJoelSubjectMarks,
  splitEvenNumericTotal,
  compositeTotalAliases,
  normalizeDisplayPct,
  buildLaColumnMeta,
  resolveJoelColumnGroupsForReport,
  resolveJoelGradeFilter,
  inferJoelGradeFromMarkKeys,
  stripLegacyJoelFlatSubjectKeys,
  resolveGroup,
  firstMark,
  firstDirectMark,
  pickSubjectMark,
  normalizeLaKey,
  laKeysMatch,
  collectGroupMarkAliases,
  resolveMarkFromSubjectMap,
  findGroupForLa,
  SUBJECT_ALIASES
};
