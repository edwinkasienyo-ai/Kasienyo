"use strict";

function clean(v) {
  if (v == null) return "";
  return String(v).trim();
}

function gradeMatchVariants(grade) {
  const g = clean(grade);
  if (!g || /^all$/i.test(g)) return [];
  const lower = g.toLowerCase().replace(/\s+/g, " ");
  if (/play\s*group|^pg$/i.test(lower)) return ["Play Group", "PG", "play group"];
  if (/^pp\s*1$|^pp1$/i.test(lower)) return ["PP1", "pp1", "PP 1"];
  if (/^pp\s*2$|^pp2$/i.test(lower)) return ["PP2", "pp2", "PP 2"];
  const variants = new Set([g]);
  const num = g.match(/(\d+)/);
  if (num && !/^pp/i.test(g)) {
    variants.add(num[1]);
    variants.add(`Grade ${num[1]}`);
    variants.add(`Form ${num[1]}`);
  }
  if (/^grade\s+/i.test(g)) {
    variants.add(g.replace(/^grade\s+/i, "").trim());
  }
  return [...variants].filter(Boolean);
}

function normalizeGradeKey(grade) {
  const raw = clean(grade).toLowerCase();
  const m = raw.match(/grade\s*(\d+)/);
  if (m) return `g${m[1]}`;
  const fm = raw.match(/form\s*(\d+)/);
  if (fm) return `f${fm[1]}`;
  if (/^pp\s*1|^pp1/.test(raw)) return "pp1";
  if (/^pp\s*2|^pp2/.test(raw)) return "pp2";
  return raw.replace(/\s+/g, "");
}

function gradesEquivalent(a, b) {
  const ga = clean(a);
  const gb = clean(b);
  if (!ga || !gb) return false;
  if (ga.toLowerCase() === gb.toLowerCase()) return true;
  const aVars = new Set(gradeMatchVariants(ga).map((v) => clean(v).toLowerCase()));
  const bVars = new Set(gradeMatchVariants(gb).map((v) => clean(v).toLowerCase()));
  if ([...aVars].some((v) => bVars.has(v))) return true;
  return normalizeGradeKey(ga) === normalizeGradeKey(gb);
}

function buildGradeColumnWhere(alias = "", grade) {
  const variants = gradeMatchVariants(grade);
  if (!variants.length) return { sql: "", params: [] };
  const col = alias ? `${alias}.` : "";
  const placeholders = variants.map(() => "?").join(", ");
  return {
    sql: ` AND (${col}grade IN (${placeholders}) OR ${col}form_name IN (${placeholders}))`,
    params: [...variants, ...variants]
  };
}

/** Tables with only `grade` (no form_name) — e.g. exam_candidate_registrations */
function buildGradeColumnWhereGradeOnly(alias = "", grade) {
  const variants = gradeMatchVariants(grade);
  if (!variants.length) return { sql: "", params: [] };
  const col = alias ? `${alias}.` : "";
  const placeholders = variants.map(() => "?").join(", ");
  return {
    sql: ` AND ${col}grade IN (${placeholders})`,
    params: [...variants]
  };
}

/** Grade filter on marks rows via joined learner/nominal columns */
function buildGradeJoinWhere(aliasPrefix, grade) {
  const variants = gradeMatchVariants(grade);
  if (!variants.length) return { sql: "", params: [] };
  const placeholders = variants.map(() => "?").join(", ");
  const p = aliasPrefix ? `${aliasPrefix}.` : "";
  const cols = [`${p}c.grade`, `${p}l.grade`, `${p}l.form_name`];
  const clause = cols.map((c) => `${c} IN (${placeholders})`).join(" OR ");
  return {
    sql: ` AND (${clause})`,
    params: [...variants, ...variants, ...variants]
  };
}

/** Canonical display label e.g. "6" / "Gr 6" / "GRADE 6" -> "Grade 6" */
function standardizeGradeLabel(grade) {
  const g = clean(grade);
  if (!g) return "";
  if (/^all$/i.test(g)) return "All";
  if (/^pp\s*1$|^pp1$/i.test(g)) return "PP1";
  if (/^pp\s*2$|^pp2$/i.test(g)) return "PP2";
  if (/play\s*group/i.test(g)) return "Play Group";
  const num = g.match(/(\d+)/);
  if (num) {
    const n = Number(num[1]);
    if (/form/i.test(g) && n >= 1 && n <= 4) return `Form ${n}`;
    if (n >= 1 && n <= 12) return `Grade ${n}`;
  }
  if (/^grade\s+/i.test(g)) {
    const m = g.match(/grade\s*(\d+)/i);
    if (m) return `Grade ${m[1]}`;
  }
  return g;
}

function isPrePrimaryGradeLabel(grade = "") {
  const g = String(grade || "").trim().toLowerCase().replace(/\s+/g, " ");
  return /play\s*group|^pg$|^pp\s*1$|^pp1$|^pp\s*2$|^pp2$|^ppa$/i.test(g);
}

function buildStreamColumnWhere(alias = "", stream) {
  const s = clean(stream);
  if (!s || /^all$/i.test(s)) return { sql: "", params: [] };
  const col = alias ? `${alias}.` : "";
  return {
    sql: ` AND LOWER(TRIM(COALESCE(${col}stream, ''))) = LOWER(?)`,
    params: [s]
  };
}

module.exports = {
  clean,
  gradeMatchVariants,
  normalizeGradeKey,
  gradesEquivalent,
  standardizeGradeLabel,
  buildGradeColumnWhere,
  buildGradeColumnWhereGradeOnly,
  buildGradeJoinWhere,
  buildStreamColumnWhere,
  isPrePrimaryGradeLabel
};
