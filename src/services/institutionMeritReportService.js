"use strict";

const QRCode = require("qrcode");
const { resolveJoelOminoBatch } = require("./joelOminoBatchRegistry");
const { listTeachers, buildTeachersRegisterForMerit } = require("./joelOminoTeachersRegistry");
const cacheService = require("./cacheService");
const { sqlMarkFilled, isSpecialMarkCode } = require("../utils/examMarksSpecialCodes");
const {
  getColumnGroups,
  getMeritColumnGroups,
  buildJoelMeritRow,
  filterGroupsForBatch,
  resolveActiveGroupsForGrade,
  buildLaColumnMeta,
  pickMarkForLaLegacy,
  resolveJoelLaDisplayMark,
  resolveJoelColumnGroupsForReport,
  fillAbsentSubjects,
  reconcileJoelCompositeMarksInMap,
  coalesceMarksMapAliases,
  resolveGroup,
  groupHasBatchData,
  findGroupForLa,
  pickSubjectMark,
  SUBJECT_ALIASES
} = require("./joelOminoLearningAreaGroups");
const { meritRemarkFromPl } = require("./meritListCalculationService");
const { buildMeritReportTitle: buildScopedMeritTitle } = require("./meritReportTitleService");
const {
  createMeritDocumentSerial,
  buildQrDataUrlForSerial,
  verifyUrlForSerial,
  hashReportData
} = require("./meritDocumentSerialService");
const {
  attendanceCompletionPct,
  marksEntryCompletionPct,
  schoolMeanFromLearnerPcts
} = require("./meritListCalculationService");
const { isBatchScoped } = require("../utils/batchScopeGuard");
const { gradesEquivalent, standardizeGradeLabel } = require("../utils/gradeLabels");
function enrichMeritReportLazy(query, institutionId, reportCore, opts) {
  const { enrichMeritReport } = require("./meritAnalysisEnhancementsService");
  return enrichMeritReport(query, institutionId, reportCore, opts);
}

const JOEL_OMINO_CODE = "042/CS/001";
const MERIT_REPORT_CACHE_TTL_SECONDS = Math.max(300, Number(process.env.MERIT_REPORT_CACHE_TTL_SECONDS || 3600));
/** Concurrent requests for the same batch share one build (no duplicate 11s DB work). */
const meritInflightBuilds = new Map();

function meritLockKey(institutionId, parts) {
  return `${Number(institutionId)}|${parts.batch_number}|${parts.grade}|${parts.stream}|${parts.search}`;
}

function meritReportCacheNamespace(institutionId) {
  return `institution_merit_report:${Number(institutionId || 0)}`;
}

function buildMeritReportCacheParts(params, options = {}) {
  return {
    batch_number: String(params.batch_number || "").trim(),
    exam_type: String(params.exam_type || "").trim(),
    term: String(params.term || "").trim(),
    academic_year: String(params.academic_year || "").trim(),
    grade: String(options.grade || "All").trim() || "All",
    stream: String(options.stream || "All").trim() || "All",
    search: String(options.search || "").trim().toLowerCase()
  };
}

async function invalidateInstitutionMeritReportCache(institutionId) {
  const iid = Number(institutionId || 0);
  await cacheService.delPrefix(meritReportCacheNamespace(iid));
  await cacheService.delPrefix(`merit_api_provisional:${iid}`);
}

function buildEnrollmentFromLearnerMeans(learnerMeans) {
  const map = new Map();
  (learnerMeans || []).forEach((r) => {
    const grade = standardizeGradeLabel(r.grade) || r.grade || "Grade 1";
    const stream = String(r.stream || "All").trim() || "All";
    const key = `${grade}|${stream}`;
    map.set(key, (map.get(key) || 0) + 1);
  });
  return [...map.entries()].map(([key, enrolled]) => {
    const [grade, stream] = key.split("|");
    return { grade, stream, enrolled };
  });
}

function bandFromPct(p) {
  const n = Number(p);
  if (n >= 75) return "EE";
  if (n >= 50) return "ME";
  if (n >= 25) return "AE";
  return "BE";
}

function laDisplayShort(la) {
  const key = String(la || "").trim();
  if (!key) return "";
  if (/^english/i.test(key)) return key.includes("/") ? "Eng/KSL" : "English";
  if (/^kiswahili/i.test(key)) return key.includes("/") ? "Kis/KSL" : "Kiswahili";
  if (/integrated\s*science/i.test(key)) return "Int Sci";
  if (/mathematic/i.test(key)) return "Math";
  if (/religious|cre\b|ire\b|hre\b|pdae/i.test(key)) return "RE";
  if (/^sstre$/i.test(key)) return "SSTRE";
  if (/social/i.test(key)) return "SST";
  if (/agriculture/i.test(key)) return "AGR";
  if (/creative/i.test(key)) return "CRT";
  if (/pre-technical/i.test(key)) return "PT";
  return key.split(" ")[0];
}

/** True only for entered numeric marks — excludes X, Y, blank, and dash placeholders. */
function isNumericExamMark(val) {
  if (val == null || val === "" || val === "—" || val === "-") return false;
  const s = String(val).trim().toUpperCase();
  if (s === "X" || s === "Y" || s === "I") return false;
  const n = Number(val);
  return Number.isFinite(n);
}

/** Grade 9 eight-level CBC rubric (EE1/EE2/ME1/ME2/AE1/AE2/BE1/BE2) — raw marks % bands. */
function band8FromPct(p) {
  const n = Number(p);
  if (n >= 90) return { code: "EE1", score: 8.0, label: "Exceeding Expectation 1" };
  if (n >= 75) return { code: "EE2", score: 7.0, label: "Exceeding Expectation 2" };
  if (n >= 58) return { code: "ME1", score: 6.0, label: "Meeting Expectation 1" };
  if (n >= 41) return { code: "ME2", score: 5.0, label: "Meeting Expectation 2" };
  if (n >= 31) return { code: "AE1", score: 4.0, label: "Approaching Expectation 1" };
  if (n >= 21) return { code: "AE2", score: 3.0, label: "Approaching Expectation 2" };
  if (n >= 11) return { code: "BE1", score: 2.0, label: "Below Expectation 1" };
  if (n >= 1) return { code: "BE2", score: 1.0, label: "Below Expectation 2" };
  return { code: "—", score: 0, label: "No score" };
}

/** Merit list points scale 8.0 (EE1) down to 1.0 (BE2) — matches official performance table. */
function meritPointsFromBand8(code = "") {
  const map = { EE1: 8.0, EE2: 7.0, ME1: 6.0, ME2: 5.0, AE1: 4.0, AE2: 3.0, BE1: 2.0, BE2: 1.0 };
  return map[String(code || "").toUpperCase()] ?? 0;
}

/** Points from mean/raw mark percentage using eight-level bands. */
function meritPointsFromPct(pct) {
  const n = Number(pct);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return meritPointsFromBand8(band8FromPct(n).code);
}

function buildReportTitle(params, scope = {}) {
  if (scope?.level || scope?.section) {
    return buildScopedMeritTitle({
      level: scope.level || (params.grade_filter ? "grade" : "institution"),
      grade: scope.grade || params.grade_filter,
      stream: scope.stream || null,
      section: scope.section || "general",
      batchNumber: params.batch_number
    });
  }
  const batch = params.batch_number ? ` · Batch ${params.batch_number}` : "";
  if (params.grade_filter) {
    const g = params.grade_filter.replace("Grade ", "Grade ");
    return `Institution Assessment Merit List and Performance for ${g}${batch}`;
  }
  if (params.grades_covered && !/grade 1.*grade 9/i.test(params.grades_covered)) {
    return `Institution Assessment Merit List and Performance for ${params.grades_covered}${batch}`;
  }
  return `Institution Assessment Merit List and Performance for ${params.grades_covered || "Grade 1–9"}${batch}`;
}

function gradeNum(grade) {
  const m = String(grade || "").match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

/** Merit report grade order: JS 9→7, upper primary 6→4, lower primary 3→1, then PP. */
function meritGradeSortKey(grade) {
  const g = String(grade || "").trim();
  const n = gradeNum(g);
  if (n >= 7) return { tier: 4, num: n };
  if (n >= 4 && n <= 6) return { tier: 3, num: n };
  if (n >= 1 && n <= 3) return { tier: 2, num: n };
  if (/pp\s*2|pp2/i.test(g)) return { tier: 1, num: 2 };
  if (/pp\s*1|pp1/i.test(g)) return { tier: 1, num: 1 };
  if (/play/i.test(g)) return { tier: 0, num: 0 };
  return { tier: -1, num: 0 };
}

function compareGradesMeritDesc(a, b) {
  const ka = meritGradeSortKey(a);
  const kb = meritGradeSortKey(b);
  if (ka.tier !== kb.tier) return kb.tier - ka.tier;
  return kb.num - ka.num;
}

function patchMeritReportMeta(report, options = {}) {
  if (!report || typeof report !== "object") return report;
  const user = options.user || {};
  const now = new Date();
  const meta = { ...(report.meta || {}) };
  if (!meta.printedBy || meta.printedBy === "—") {
    meta.printedBy = user.full_name || user.username || meta.printedBy || "—";
  }
  if (!meta.role || meta.role === "—") {
    meta.role = user.role || meta.role || "—";
  }
  if (!meta.datePrinted || meta.datePrinted === "—") {
    meta.datePrinted = now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  }
  if (!meta.timePrinted || meta.timePrinted === "—") {
    meta.timePrinted = now.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", hour12: true });
  }
  if (!meta.status || meta.status === "—") {
    meta.status = options.is_final ? "Past Exam" : "Active";
  }
  if (options.ip) {
    meta.ip = sanitizePrintIp(options.ip);
  }
  if (options.system_status) {
    meta.system = options.system_status;
  }
  if (!meta.system) {
    meta.system = "Active";
  }
  return { ...report, meta };
}

function resolveGradeColumnGroups(grade, gradeRows, subjectMarkMap, isJoel) {
  if (isJoel) {
    const allGroups = getMeritColumnGroups(grade);
    const activeGroups = filterGroupsForBatch(allGroups, subjectMarkMap, gradeRows);
    const groups = activeGroups.length ? activeGroups : allGroups;
    const meta = buildLaColumnMeta(groups);
    return {
      laColumnGroups: meta.columnGroups,
      laShort: meta.flatLabels,
      learningAreas: groups.map((g) => g.parentLa),
      activeGroups: groups
    };
  }
  const las = filterLearningAreasForBatch(learningAreasForGrade(grade), subjectMarkMap, gradeRows, false, grade);
  return {
    laColumnGroups: null,
    laShort: las.map(laDisplayShort),
    learningAreas: las
  };
}

function learningAreasForGrade(grade) {
  const g = String(grade || "").trim();
  const gl = g.toLowerCase();
  if (/play\s*group|^pg$/i.test(gl)) {
    return ["Language Activities", "Mathematical Activities", "Psychomotor Activities", "Creative Activities", "Environmental Activities", "Religious Activities", "Pastoral Instruction Programme"];
  }
  if (/^pp\s*1|^pp1/i.test(gl) || /^pp\s*2|^pp2/i.test(gl)) {
    return ["Language Activities", "Mathematical Activities", "Psychomotor Activities", "Creative Activities", "Environmental Activities", "Religious Activities", "Pastoral Instruction Programme"];
  }
  const n = gradeNum(grade);
  if (n >= 1 && n <= 9) {
    return getColumnGroups(grade).map((group) => group.parentLa);
  }
  return ["English", "Kiswahili", "Mathematics", "Integrated Science", "Agriculture", "Social Studies", "CRE", "Creative Arts", "Pre-Technical Studies"];
}

const SUBJECT_ALIASES_IMPORTED = SUBJECT_ALIASES;

function pickMarkForLa(subjectMarks, la, grade, isJoel) {
  const gNum = gradeNum(grade);
  if (isJoel || (gNum >= 1 && gNum <= 6)) {
    return resolveJoelLaDisplayMark(subjectMarks, la, grade);
  }
  const aliases = SUBJECT_ALIASES_IMPORTED[la] || [la];
  const matched = pickSubjectMark(subjectMarks, aliases);
  if (matched != null) return matched;
  const group = findGroupForLa(la, grade);
  if (group) {
    const resolved = resolveGroup(subjectMarks, group, grade);
    if (resolved?.total != null) return resolved.total;
  }
  return null;
}

function learningAreaHasBatchData(la, subjectMarkMap, learnerRows, isJoel, grade) {
  if (isJoel) {
    const group = findGroupForLa(la, grade);
    if (group) {
      const ids = (learnerRows || []).map((r) => r.id);
      return ids.some((id) => groupHasBatchData(group, subjectMarkMap.get(id) || {}));
    }
  }
  const aliases = SUBJECT_ALIASES_IMPORTED[la] || [la];
  const ids = (learnerRows || []).map((r) => r.id);
  return ids.some((id) => {
    const marks = subjectMarkMap.get(id);
    if (!marks) return false;
    return aliases.some((alias) => {
      const val = marks[alias];
      return typeof val === "number" && !Number.isNaN(val);
    });
  });
}

function filterLearningAreasForBatch(las, subjectMarkMap, learnerRows, isJoel, grade) {
  if (!isJoel) return las || [];
  return (las || []).filter((la) => learningAreaHasBatchData(la, subjectMarkMap, learnerRows, isJoel, grade));
}

function sanitizePrintIp(ip) {
  const v = String(ip || "").trim();
  if (!v || v === "127.0.0.1" || v === "::1" || /localhost/i.test(v)) return "—";
  return v;
}

async function loadInstitution(query, institutionId) {
  const rows = await query(
    `SELECT id, institution_name, institution_code, county, sub_county, location, postal_address, village, category
     FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  );
  return rows[0] || null;
}

async function loadBatchRegistrationCounts(query, institutionId, batchId) {
  if (!batchId) return new Map();
  const rows = await query(
    `SELECT grade, stream, COUNT(*) registered
     FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=?
       AND LOWER(TRIM(COALESCE(status,''))) IN ('registered','confirmed','active')
     GROUP BY grade, stream`,
    [institutionId, batchId]
  ).catch(() => []);
  const map = new Map();
  rows.forEach((r) => {
    map.set(`${r.grade}|${r.stream}`, Number(r.registered || 0));
  });
  return map;
}

async function resolveSystemOperationalStatus(query) {
  try {
    await query("SELECT 1");
    return "Active";
  } catch (_) {
    return "Degraded";
  }
}

async function loadLearnerEnrollment(query, institutionId) {
  return query(
    `SELECT grade, stream, COUNT(*) enrolled
     FROM learners WHERE institution_id = ?
       AND (status IS NULL OR status = '' OR LOWER(status) IN ('active','in session','in_session'))
     GROUP BY grade, stream ORDER BY grade, stream`,
    [institutionId]
  );
}

async function loadLearnerExamMeans(query, institutionId, examType, term) {
  return query(
    `SELECT l.id, l.full_name, l.admission_number, l.grade, l.stream,
            UPPER(LEFT(COALESCE(l.gender,''),1)) gender,
            ROUND(AVG(am.percentage),1) mean_pct,
            SUM(am.marks) total,
            COUNT(DISTINCT am.subject) subject_count
     FROM learners l
     JOIN academic_marks am ON am.learner_id = l.id AND am.institution_id = l.institution_id
     WHERE l.institution_id = ? AND am.exam_type = ? AND am.term = ?
     GROUP BY l.id
     ORDER BY l.grade, mean_pct DESC`,
    [institutionId, examType, term]
  );
}

async function loadLearnerSubjectMarks(query, institutionId, learnerIds, examType, term) {
  if (!learnerIds.length) return new Map();
  const placeholders = learnerIds.map(() => "?").join(",");
  const rows = await query(
    `SELECT learner_id, subject, ROUND(COALESCE(marks, percentage), 0) pct
     FROM academic_marks
     WHERE institution_id = ? AND exam_type = ? AND term = ? AND learner_id IN (${placeholders})`,
    [institutionId, examType, term, ...learnerIds]
  );
  const map = new Map();
  rows.forEach((r) => {
    if (!map.has(r.learner_id)) map.set(r.learner_id, {});
    map.get(r.learner_id)[r.subject] = Number(r.pct);
  });
  return map;
}

async function loadGradeSubjectMeans(query, institutionId, examType, term) {
  return query(
    `SELECT l.grade, am.subject, ROUND(AVG(am.percentage),1) avg_pct
     FROM academic_marks am
     JOIN learners l ON l.id = am.learner_id
     WHERE am.institution_id = ? AND am.exam_type = ? AND am.term = ?
     GROUP BY l.grade, am.subject`,
    [institutionId, examType, term]
  );
}

function buildInstitutionBlock(row) {
  const isJoel = String(row?.institution_code || "") === JOEL_OMINO_CODE
    || String(row?.institution_name || "").toLowerCase().includes("joel omino")
    || Number(row?.id) === 3;
  return {
    name: row?.institution_name || "Institution",
    motto: isJoel ? "Aspire For Excellence" : "Excellence Through Knowledge, Character & Service",
    address: isJoel
      ? "P.O. Box 4286-40100, Kisumu"
      : (row?.postal_address
        ? `P.O. Box ${row.postal_address}, ${row.village || row.county || "Kenya"}`
        : `${row?.location || ""}, ${row?.county || "Kenya"}`.replace(/^,\s*/, "")),
    phone: isJoel ? "0748-747-167" : "—",
    email: isJoel ? "JOELOMINOJUNIORSCHOOL@GMAIL.COM / joelominopri06@yahoo.com" : "info@school.sc.ke",
    imis: row?.institution_code || "—",
    logoUrl: isJoel ? "/images/joel-omino-logo.png" : null,
    county: row?.county,
    sub_county: row?.sub_county,
    location: row?.location,
    ward: row?.location,
    category: row?.category,
    isJoel
  };
}

function buildGradeSummary(enrollmentRows, learnerMeans, registeredMap = new Map()) {
  const grades = ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9"];
  const enrollByGrade = {};
  enrollmentRows.forEach((r) => {
    if (!enrollByGrade[r.grade]) enrollByGrade[r.grade] = { streams: new Set(), nominalRoll: 0, registeredForExam: 0 };
    enrollByGrade[r.grade].streams.add(r.stream);
    enrollByGrade[r.grade].nominalRoll += Number(r.enrolled || 0);
    const regKey = `${r.grade}|${r.stream}`;
    enrollByGrade[r.grade].registeredForExam += Number(registeredMap.get(regKey) || 0);
  });

  const meansByGrade = {};
  const satByGradeStream = {};
  learnerMeans.forEach((r) => {
    if (!isNumericExamMark(r.mean_pct)) return;
    if (!meansByGrade[r.grade]) meansByGrade[r.grade] = [];
    meansByGrade[r.grade].push(Number(r.mean_pct));
    const sk = `${r.grade}|${r.stream}`;
    satByGradeStream[sk] = (satByGradeStream[sk] || 0) + 1;
  });

  const gradeSummary = grades.map((grade) => {
    const nominalRoll = enrollByGrade[grade]?.nominalRoll || 0;
    let registeredForExam = enrollByGrade[grade]?.registeredForExam || 0;
    const streamsFromEnroll = enrollByGrade[grade]?.streams?.size || 0;
    const pcts = meansByGrade[grade] || [];
    const sat = pcts.length;
    if (!registeredForExam && sat) {
      registeredForExam = Object.entries(satByGradeStream)
        .filter(([k]) => k.startsWith(`${grade}|`))
        .reduce((n, [, v]) => n + v, 0);
    }
    registeredForExam = Math.max(registeredForExam, sat);
    const streams = Math.max(streamsFromEnroll, sat ? new Set(
      (learnerMeans || []).filter((r) => r.grade === grade).map((r) => r.stream).filter(Boolean)
    ).size : 0);
    const absent = Math.max(0, registeredForExam - sat);
    const pctAbsent = registeredForExam
      ? `${Math.round((absent / registeredForExam) * 1000) / 10}%`
      : "0%";
    const attendanceCompletion = attendanceCompletionPct(sat, registeredForExam);
    const mean = sat ? clampMarkMean(pcts.reduce((a, b) => a + b, 0) / sat) : 0;
    const highest = sat ? Math.max(...pcts) : 0;
    const lowest = sat ? Math.min(...pcts) : 0;
    const sorted = [...pcts].sort((a, b) => a - b);
    const median = sat ? sorted[Math.floor(sorted.length / 2)] : 0;
    const variance = sat
      ? pcts.reduce((a, p) => a + (p - mean) ** 2, 0) / sat
      : 0;
    const stdDev = Math.round(Math.sqrt(variance) * 10) / 10;
    const bands = { ee: 0, me: 0, ae: 0, be: 0 };
    pcts.forEach((p) => { bands[bandFromPct(p).toLowerCase()] += 1; });
    const eePct = sat ? Math.round((bands.ee / sat) * 1000) / 10 : 0;
    const band = bandFromPct(mean);
    return {
      grade,
      streams,
      nominalRoll,
      registeredForExam,
      enrolled: nominalRoll,
      registered: registeredForExam,
      sat,
      absent,
      pctAbsent,
      attendanceCompletion: attendanceCompletion != null ? `${attendanceCompletion}%` : "—",
      mean,
      highest,
      lowest,
      median: Math.round(median * 10) / 10,
      stdDev,
      ee: bands.ee,
      me: bands.me,
      ae: bands.ae,
      be: bands.be,
      eePct,
      band,
      rank: 0,
      barPct: Math.round(mean)
    };
  }).filter((g) => g.nominalRoll > 0 || g.registeredForExam > 0 || g.sat > 0);

  gradeSummary.sort((a, b) => b.mean - a.mean);
  gradeSummary.forEach((g, i) => { g.rank = i + 1; });
  gradeSummary.sort((a, b) => gradeNum(a.grade) - gradeNum(b.grade));

  return gradeSummary;
}

async function loadAllLearnerSubjectMarks(query, institutionId, examType, term) {
  const rows = await query(
    `SELECT learner_id, subject, ROUND(COALESCE(marks, percentage), 0) AS pct
     FROM academic_marks
     WHERE institution_id = ? AND exam_type = ? AND term = ?`,
    [institutionId, examType, term]
  );
  const map = new Map();
  rows.forEach((r) => {
    if (!map.has(r.learner_id)) map.set(r.learner_id, {});
    map.get(r.learner_id)[r.subject] = Number(r.pct);
  });
  return map;
}

function buildGradeSubjectMeansFromMarkMap(learnerMeans, subjectMarkMap) {
  const buckets = new Map();
  (learnerMeans || []).forEach((r) => {
    const marks = subjectMarkMap.get(r.id) || {};
    Object.entries(marks).forEach(([subject, val]) => {
      if (typeof val !== "number" || Number.isNaN(val)) return;
      const key = `${r.grade}|${subject}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(val);
    });
  });
  return [...buckets.entries()].map(([key, vals]) => {
    const sep = key.indexOf("|");
    const grade = key.slice(0, sep);
    const subject = key.slice(sep + 1);
    return {
      grade,
      subject,
      avg_pct: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10
    };
  });
}

async function resolveWorkflowBatchRow(query, institutionId, batchNumber) {
  const raw = String(batchNumber || "").trim();
  if (!raw) return null;
  const exact = await query(
    `SELECT id, batch_number, grade, term, exam_session, academic_year, batch_json
     FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [institutionId, raw]
  ).catch(() => []);
  if (exact.length) return exact[0];

  const joelSpec = resolveJoelOminoBatch(raw);
  if (joelSpec?.batch_number) {
    const byJoel = await query(
      `SELECT id, batch_number, grade, term, exam_session, academic_year, batch_json
       FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
      [institutionId, joelSpec.batch_number]
    ).catch(() => []);
    if (byJoel.length) return byJoel[0];
  }

  const safePrefix = raw.replace(/[%_\\]/g, "");
  const prefix = await query(
    `SELECT id, batch_number, grade, term, exam_session, academic_year, batch_json
     FROM exam_batch_numbers WHERE institution_id = ? AND batch_number LIKE ?
     ORDER BY updated_at DESC LIMIT 1`,
    [institutionId, `${safePrefix}%`]
  ).catch(() => []);
  return prefix[0] || null;
}

async function loadWorkflowBatchProgress(query, institutionId, batchId) {
  if (!batchId) return { assessed: 0, moderated: 0, pending: 0 };
  const [assessedRows, moderatedRows] = await Promise.all([
    query(
      `SELECT COUNT(DISTINCT learner_id) AS c
       FROM exam_marks_records
       WHERE institution_id = ? AND batch_id = ?
         AND ${sqlMarkFilled()}`,
      [institutionId, batchId]
    ).catch(() => [{ c: 0 }]),
    query(
      `SELECT COUNT(DISTINCT learner_id) AS c
       FROM exam_marks_records
       WHERE institution_id = ? AND batch_id = ?
         AND status IN ('moderated','verified')
         AND ${sqlMarkFilled()}`,
      [institutionId, batchId]
    ).catch(() => [{ c: 0 }])
  ]);
  const assessed = Number(assessedRows[0]?.c || 0);
  const moderated = Number(moderatedRows[0]?.c || 0);
  return {
    assessed,
    moderated,
    pending: Math.max(0, assessed - moderated)
  };
}

async function loadVerificationStatus(query, institutionId, batchId) {
  if (!batchId) return "unverified";
  const rows = await query(
    `SELECT status FROM exam_verification_records
     WHERE institution_id = ? AND batch_id = ?
     ORDER BY verified_at DESC, id DESC LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  const raw = String(rows[0]?.status || "").trim().toLowerCase();
  if (!raw) return "unverified";
  return raw;
}

async function loadMarksFromModerationBatch(query, institutionId, batchId, isJoel) {
  const rows = await query(
    `SELECT marks_json FROM exam_moderation_batches
     WHERE institution_id = ? AND batch_id = ? AND marks_json IS NOT NULL
     ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  const learners = rows[0]?.marks_json?.learners || [];
  if (!learners.length) return null;

  const subjectMarkMap = new Map();
  const learnerMeans = learners.map((l) => {
    const marks = {};
    Object.entries(l.subjects || {}).forEach(([la, sub]) => {
      const code = String(sub?.special_code || sub?.display || "").toUpperCase();
      if (isSpecialMarkCode(code)) marks[la] = code;
      else {
        const n = Number(sub?.marks ?? sub?.display ?? sub);
        if (!Number.isNaN(n)) marks[la] = n;
      }
    });
    subjectMarkMap.set(Number(l.learner_id), marks);
    return {
      id: Number(l.learner_id),
      full_name: l.learner_name,
      admission_number: l.admission_number,
      grade: l.grade,
      stream: l.stream,
      gender: l.gender,
      mean_pct: Number(l.percentage ?? l.mean ?? 0),
      total: Number(l.total ?? 0)
    };
  }).filter((r) => r.id);

  if (isJoel) {
    learnerMeans.forEach((meta) => {
      const coalesced = coalesceMarksMapAliases(subjectMarkMap.get(meta.id) || {}, meta.grade);
      const reconciled = reconcileJoelCompositeMarksInMap(coalesced, meta.grade);
      subjectMarkMap.set(meta.id, reconciled);
    });
  }

  return { learnerMeans, subjectMarkMap, batch_number: null };
}

async function loadMarksFromAcademicBatch(query, institutionId, batchRow, isJoel) {
  if (!batchRow) return null;
  const examType = batchRow.exam_session || batchRow.batch_json?.exam_type || "End Term";
  const term = batchRow.term || batchRow.batch_json?.term || "Term 1";
  const means = await loadLearnerExamMeans(query, institutionId, examType, term).catch(() => []);
  if (!means.length) return null;

  const subjectMarkMap = await loadAllLearnerSubjectMarks(query, institutionId, examType, term);
  const learnerMeans = means.map((r) => ({
    id: Number(r.id),
    full_name: r.full_name,
    admission_number: r.admission_number,
    grade: r.grade,
    stream: r.stream,
    gender: r.gender,
    mean_pct: Number(r.mean_pct || 0),
    total: Number(r.total || 0)
  }));

  if (isJoel) {
    learnerMeans.forEach((meta) => {
      const reconciled = reconcileJoelCompositeMarksInMap(subjectMarkMap.get(meta.id) || {}, meta.grade);
      subjectMarkMap.set(meta.id, reconciled);
    });
  }

  return { learnerMeans, subjectMarkMap, batch_number: batchRow.batch_number };
}

async function loadMarksFromWorkflowBatch(query, institutionId, batchNumber, isJoel) {
  const batch = await resolveWorkflowBatchRow(query, institutionId, batchNumber);
  if (!batch) return null;
  const batchGrade = batch.grade && !/^all$/i.test(String(batch.grade || "")) ? batch.grade : null;

  const marksRows = await query(
    `SELECT m.learner_id, m.learning_area, m.marks, m.special_code, m.updated_at,
            l.full_name, l.admission_number, l.grade, l.stream,
            UPPER(LEFT(COALESCE(l.gender,''),1)) AS gender
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     WHERE m.institution_id = ? AND m.batch_id = ?
       AND ${sqlMarkFilled("m")}
     ORDER BY m.updated_at DESC, m.id DESC`,
    [institutionId, batch.id]
  ).catch(() => []);

  const marksLearnerIdsEarly = new Set(
    marksRows.map((r) => Number(r.learner_id)).filter((id) => id > 0)
  );
  const useMarksOnlyRoll = marksLearnerIdsEarly.size > 0;

  let rosterRows = [];
  if (!useMarksOnlyRoll) {
    rosterRows = batchGrade
      ? await query(
        `SELECT l.id, l.full_name, l.admission_number, l.grade, l.stream,
                UPPER(LEFT(COALESCE(l.gender,''),1)) AS gender
         FROM learners l
         WHERE l.institution_id = ? AND l.grade = ?
           AND (l.status IS NULL OR l.status = '' OR LOWER(l.status) IN ('active','in session','in_session'))
           AND (
             EXISTS (
               SELECT 1 FROM exam_marks_records m
               WHERE m.institution_id = l.institution_id AND m.batch_id = ? AND m.learner_id = l.id
                 AND ${sqlMarkFilled("m")}
             )
             OR EXISTS (
               SELECT 1 FROM exam_candidate_registrations cr
               WHERE cr.institution_id = l.institution_id AND cr.batch_id = ? AND cr.learner_id = l.id
             )
             OR EXISTS (
               SELECT 1 FROM exam_nominal_roll nr
               WHERE nr.institution_id = l.institution_id AND nr.batch_id = ? AND nr.learner_id = l.id AND nr.included = 1
             )
           )`,
        [institutionId, batchGrade, batch.id, batch.id, batch.id]
      ).catch(() => [])
      : await query(
        `SELECT DISTINCT l.id, l.full_name, l.admission_number,
                COALESCE(NULLIF(TRIM(cr.grade), ''), l.grade, l.form_name) AS grade,
                COALESCE(NULLIF(TRIM(cr.stream), ''), l.stream) AS stream,
                UPPER(LEFT(COALESCE(l.gender,''),1)) AS gender
         FROM learners l
         INNER JOIN (
           SELECT learner_id FROM exam_candidate_registrations
           WHERE institution_id = ? AND batch_id = ? AND status IN ('registered','confirmed')
           UNION
           SELECT DISTINCT learner_id FROM exam_marks_records
           WHERE institution_id = ? AND batch_id = ?
             AND ${sqlMarkFilled()}
           UNION
           SELECT learner_id FROM exam_nominal_roll
           WHERE institution_id = ? AND batch_id = ? AND COALESCE(included, 1) = 1
         ) src ON src.learner_id = l.id
         LEFT JOIN exam_candidate_registrations cr
           ON cr.institution_id = l.institution_id AND cr.batch_id = ? AND cr.learner_id = l.id
         WHERE l.institution_id = ?
           AND (l.status IS NULL OR l.status = '' OR LOWER(l.status) IN ('active','in session','in_session'))`,
        [institutionId, batch.id, institutionId, batch.id, institutionId, batch.id, batch.id, institutionId]
      ).catch(() => []);
  } else {
    const seen = new Set();
    marksRows.forEach((r) => {
      const lid = Number(r.learner_id);
      if (!lid || seen.has(lid)) return;
      seen.add(lid);
      rosterRows.push({
        id: lid,
        full_name: r.full_name,
        admission_number: r.admission_number,
        grade: r.grade,
        stream: r.stream,
        gender: r.gender
      });
    });
  }

  if (!marksRows.length && !rosterRows.length) return null;

  const subjectMarkMap = new Map();
  const learnerMeta = new Map();

  const ensureLearner = (r) => {
    if (!learnerMeta.has(r.learner_id || r.id)) {
      learnerMeta.set(r.learner_id || r.id, {
        id: r.learner_id || r.id,
        full_name: r.full_name,
        admission_number: r.admission_number,
        grade: standardizeGradeLabel(r.grade) || r.grade,
        stream: r.stream,
        gender: r.gender
      });
    }
    if (!subjectMarkMap.has(r.learner_id || r.id)) subjectMarkMap.set(r.learner_id || r.id, {});
  };

  rosterRows.forEach((r) => ensureLearner({ ...r, learner_id: r.id }));

  let allowedLearnerIds;
  if (useMarksOnlyRoll) {
    allowedLearnerIds = marksLearnerIdsEarly;
  } else {
    const nominalRows = await query(
      `SELECT learner_id FROM exam_nominal_roll
       WHERE institution_id = ? AND batch_id = ? AND COALESCE(included, 1) = 1`,
      [institutionId, batch.id]
    ).catch(() => []);
    const regRows = await query(
      `SELECT learner_id FROM exam_candidate_registrations
       WHERE institution_id = ? AND batch_id = ? AND status IN ('registered','confirmed')`,
      [institutionId, batch.id]
    ).catch(() => []);
    const marksLearnerIds = new Set(
      marksRows.map((r) => Number(r.learner_id)).filter((id) => id > 0)
    );
    const rollLearnerIds = new Set(
      [...nominalRows, ...regRows].map((r) => Number(r.learner_id)).filter((id) => id > 0)
    );
    const rollLooksComplete = nominalRows.length > 0 && rollLearnerIds.size >= marksLearnerIds.size * 0.85;
    allowedLearnerIds = rollLearnerIds;
    if (marksLearnerIds.size > 0 && !rollLooksComplete && marksLearnerIds.size > rollLearnerIds.size) {
      allowedLearnerIds = marksLearnerIds;
    }
  }

  marksRows.forEach((r) => {
    if (allowedLearnerIds.size > 0 && !allowedLearnerIds.has(Number(r.learner_id))) return;
    ensureLearner(r);
    const learnerMarks = subjectMarkMap.get(r.learner_id);
    const la = r.learning_area;
    if (!la) return;
    const code = String(r.special_code || "").toUpperCase();
    let val;
    if (code === "Y") val = "Y";
    else if (code === "X") val = "X";
    else if (r.marks != null && r.marks !== "") val = Number(r.marks);
    else return;
    const prev = learnerMarks[la];
    if (prev === undefined) {
      learnerMarks[la] = val;
      return;
    }
    // Always prefer numeric marks over X/Y when duplicate LA rows exist (newest-first order).
    if (typeof val === "number" && !Number.isNaN(val)) {
      learnerMarks[la] = val;
    }     else if (typeof prev !== "number" || Number.isNaN(prev)) {
      learnerMarks[la] = val;
    }
  });

  if (allowedLearnerIds.size > 0) {
    [...learnerMeta.keys()].forEach((id) => {
      if (!allowedLearnerIds.has(Number(id))) {
        learnerMeta.delete(id);
        subjectMarkMap.delete(id);
      }
    });
  }

  if (isJoel) {
    learnerMeta.forEach((meta, learnerId) => {
      const coalesced = coalesceMarksMapAliases(subjectMarkMap.get(learnerId) || {}, meta.grade);
      const reconciled = reconcileJoelCompositeMarksInMap(coalesced, meta.grade);
      subjectMarkMap.set(learnerId, reconciled);
    });
  }

  const activeGroupsByGrade = new Map();
  if (isJoel) {
    [...learnerMeta.values()].forEach((meta) => {
      if (activeGroupsByGrade.has(meta.grade)) return;
      activeGroupsByGrade.set(
        meta.grade,
        getColumnGroups(meta.grade)
      );
    });
  }

  const learnerMeans = [...learnerMeta.values()].map((meta) => {
    const marks = subjectMarkMap.get(meta.id) || {};
    const activeGroups = isJoel
      ? (activeGroupsByGrade.get(meta.grade) || [])
      : null;
    if (isJoel) {
      if (!activeGroups.length) return { ...meta, total: 0, mean_pct: 0 };
      const joelRow = buildJoelMeritRow(marks, meta.grade, activeGroups);
      return { ...meta, total: joelRow.grandTotal, mean_pct: joelRow.meanPct };
    }
    const vals = Object.values(marks).filter((v) => typeof v === "number" && !Number.isNaN(v));
    const total = vals.reduce((a, b) => a + b, 0);
    const mean_pct = vals.length ? Math.round((total / vals.length) * 10) / 10 : 0;
    return { ...meta, total, mean_pct };
  }).filter((meta) => {
    const marks = subjectMarkMap.get(meta.id) || {};
    return Object.keys(marks).length > 0;
  });

  learnerMeans.sort((a, b) => (isJoel
    ? compareJoelMeritRows(a, b, subjectMarkMap)
    : Number(b.mean_pct) - Number(a.mean_pct) || Number(b.total) - Number(a.total)));
  return { subjectMarkMap, learnerMeans, batch };
}

function normalizeMeritName(name) {
  return String(name || "").replace(/\s+/g, " ").trim().toUpperCase();
}

async function loadMeritListPositionByLearnerId(query, institutionId, batchNumber, learnerMeans) {
  if (!batchNumber || !learnerMeans?.length) return null;

  function mapFromParsedRows(parsedRows) {
    const { matchParsedLearnerToDb } = require("./joelOminoLearnerMatch");
    const dbLearners = learnerMeans.map((r) => ({
      id: r.id,
      full_name: r.full_name,
      stream: r.stream
    }));
    const map = new Map();
    parsedRows.forEach((p) => {
      let hit = dbLearners.find(
        (d) => d.stream === p.stream && normalizeMeritName(d.full_name) === normalizeMeritName(p.full_name)
      );
      if (!hit) hit = matchParsedLearnerToDb(p, dbLearners);
      if (hit?.id && Number.isFinite(Number(p.position)) && Number(p.position) > 0) {
        map.set(hit.id, Number(p.position));
      }
    });
    return map.size ? map : null;
  }

  try {
    const fs = require("fs");
    const path = require("path");
    const docxPath = path.join(process.cwd(), "scripts/data/joel-omino-parsed/headstart-g9-term2-2026-docx.json");
    if (fs.existsSync(docxPath) && String(batchNumber).includes("HS-9")) {
      const parsed = JSON.parse(fs.readFileSync(docxPath, "utf8"));
      const rows = parsed.grades?.[9]?.learners || parsed.grades?.["9"]?.learners || [];
      const fromDocx = mapFromParsedRows(rows);
      if (fromDocx) return fromDocx;
    }
  } catch {
    /* fall through */
  }

  const batchRows = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [institutionId, batchNumber]
  ).catch(() => []);
  if (!batchRows.length) return null;
  const meritRows = await query(
    `SELECT list_json FROM exam_merit_lists WHERE institution_id = ? AND batch_id = ? ORDER BY id DESC LIMIT 1`,
    [institutionId, batchRows[0].id]
  ).catch(() => []);
  if (!meritRows.length) return null;
  let listJson = meritRows[0].list_json;
  if (typeof listJson === "string") {
    try { listJson = JSON.parse(listJson); } catch { return null; }
  }
  const entries = (listJson?.entries || []).filter((e) => e.learner_name && e.stream);
  if (!entries.length) return null;
  const byKey = new Map(
    entries.map((e) => [`${String(e.stream || "").trim()}|${normalizeMeritName(e.learner_name)}`, Number(e.position)])
  );
  const map = new Map();
  learnerMeans.forEach((r) => {
    const key = `${String(r.stream || "").trim()}|${normalizeMeritName(r.full_name)}`;
    const pos = byKey.get(key);
    if (Number.isFinite(pos) && pos > 0) map.set(r.id, pos);
  });
  return map.size ? map : null;
}

function learnerToMeritRow(r, gradeRank, subjectMarkMap, las, streamPosMap, isJoel, activeGroups = null) {
  const subjectMarks = subjectMarkMap.get(r.id) || {};
  let scores;
  let scoreBands;
  let scoreCells;
  let total;
  let pct;
  let incomplete = false;

  if (isJoel) {
    const groups = activeGroups?.length ? activeGroups : getMeritColumnGroups(r.grade);
    const joelRow = buildJoelMeritRow(subjectMarks, r.grade, groups);
    incomplete = Boolean(joelRow.incomplete);
    scoreCells = joelRow.cells;
    scores = scoreCells.map((c) => {
      if (typeof c.value === "number" && !Number.isNaN(c.value)) return c.value;
      if (c.value === "X" || c.value === "Y") return "X";
      return "X";
    });
    scoreBands = joelRow.canonicalTotals.map((s) =>
      typeof s === "number" && !Number.isNaN(s) ? band8FromPct(s).code : String(s || "—")
    );
    total = joelRow.grandTotal;
    pct = joelRow.meanPct;
  } else {
    scores = las.map((la) => {
      const v = pickMarkForLa(subjectMarks, la, r.grade, false);
      return v == null ? 0 : v;
    });
    scoreBands = scores.map((s) => (
      typeof s === "number" && !Number.isNaN(s) ? band8FromPct(s).code : String(s || "—")
    ));
    const pctRaw = r.mean_pct;
    const isAbsent = pctRaw === "X" || pctRaw === "Y";
    if (isAbsent) {
      total = String(pctRaw);
      pct = String(pctRaw);
    } else {
      total = Number(r.total) || scores.filter((s) => typeof s === "number").reduce((a, b) => a + b, 0);
      pct = Number(r.mean_pct);
    }
  }

  const band = typeof pct === "number" && !Number.isNaN(pct)
    ? bandFromPct(pct)
    : (pct === "X" || pct === "Y" ? String(pct) : "—");
  const band8 = typeof pct === "number" && !Number.isNaN(pct)
    ? band8FromPct(pct)
    : { code: String(pct || "—"), score: "—" };
  const gNum = gradeNum(r.grade);
  const streamKey = `${r.grade}|${r.stream}`;
  const stPos = incomplete ? "PENDING" : (streamPosMap.get(`${streamKey}|${r.id}`) || gradeRank);
  const gdPos = incomplete ? "PENDING" : gradeRank;
  const remarks = incomplete
    ? meritRemarkFromPl("INC")
    : (pct === "Y" ? meritRemarkFromPl("Y") : pct === "X" ? meritRemarkFromPl("X")
      : typeof pct === "number" && !Number.isNaN(pct) ? meritRemarkFromPl(band8.code) : meritRemarkFromPl("INC"));
  const posClass = gradeRank === 1 ? "pos-1" : gradeRank === 2 ? "pos-2" : gradeRank === 3 ? "pos-3" : "";
  const instRankEmoji = ["🥇1", "🥈2", "🥉3"];
  const rankLabel = gradeRank <= 3 ? instRankEmoji[gradeRank - 1] : String(gradeRank);
  return {
    instRank: rankLabel,
    learner_id: r.id,
    adm: r.admission_number || `JOC/G${gNum}/${String(gradeRank).padStart(3, "0")}`,
    name: r.full_name,
    gender: r.gender === "M" || r.gender === "F" ? r.gender : "—",
    grade: `Gr.${gNum}`,
    stream: String(r.stream || ""),
    scores,
    scoreCells,
    scoreBands,
    subjectScores: subjectMarks,
    total: typeof total === "number" && !Number.isNaN(total) ? Math.round(total) : total,
    pct,
    mean: pct,
    band,
    band8: incomplete ? "INC" : band8.code,
    bandScore: incomplete ? 0 : band8.score,
    pl: incomplete ? "INC" : band8.code,
    points: incomplete ? 0 : (meritPointsFromPct(typeof pct === "number" && !Number.isNaN(pct) ? pct : 0) || meritPointsFromBand8(band8.code)),
    stPos,
    gdPos,
    incomplete,
    remarks,
    posClass
  };
}

function compareJoelMeritRows(a, b, subjectMarkMap) {
  const ja = buildJoelMeritRow(subjectMarkMap.get(a.id) || {}, a.grade);
  const jb = buildJoelMeritRow(subjectMarkMap.get(b.id) || {}, b.grade);
  const ya = ja.hasCancelled || ja.meanPct === "Y" || ja.incomplete;
  const yb = jb.hasCancelled || jb.meanPct === "Y" || jb.incomplete;
  if (ya && !yb) return 1;
  if (!ya && yb) return -1;
  const tb = Number(b.total);
  const ta = Number(a.total);
  if (Number.isFinite(tb) && Number.isFinite(ta) && tb !== ta) return tb - ta;
  const mb = Number(b.mean_pct);
  const ma = Number(a.mean_pct);
  if (Number.isFinite(mb) && Number.isFinite(ma) && mb !== ma) return mb - ma;
  if (jb.grandTotal !== ja.grandTotal) {
    if (typeof jb.grandTotal === "number" && typeof ja.grandTotal === "number") return jb.grandTotal - ja.grandTotal;
  }
  if (jb.meanPct !== ja.meanPct) {
    if (typeof jb.meanPct === "number" && typeof ja.meanPct === "number") return jb.meanPct - ja.meanPct;
  }
  const satDiff = Number(jb.satLaCount || 0) - Number(ja.satLaCount || 0);
  if (satDiff !== 0) return satDiff;
  const admCmp = String(a.admission_number || "").localeCompare(String(b.admission_number || ""));
  if (admCmp !== 0) return admCmp;
  return String(a.full_name || "").localeCompare(String(b.full_name || ""));
}

function joelScoreKey(r, subjectMarkMap) {
  const row = buildJoelMeritRow(subjectMarkMap.get(r.id) || {}, r.grade);
  return row.grandTotal;
}

function nonJoelScoreKey(r) {
  const pct = r.mean_pct;
  if (pct === "X" || pct === "Y") return Number.NEGATIVE_INFINITY;
  return Number(r.total) || Number(r.mean_pct) || 0;
}

/** Standard competition ranking (1224): tied scores share rank; next rank skips. */
function assignCompetitionRanks(sortedRows, scoreFn) {
  const rankById = new Map();
  let rank = 1;
  for (let i = 0; i < sortedRows.length; i += 1) {
    if (i > 0 && scoreFn(sortedRows[i]) !== scoreFn(sortedRows[i - 1])) {
      rank = i + 1;
    }
    rankById.set(sortedRows[i].id, rank);
  }
  return rankById;
}

function buildStreamPositionMap(byGrade, subjectMarkMap, isJoel) {
  const map = new Map();
  Object.values(byGrade).forEach((gradeRows) => {
    const byStream = {};
    gradeRows.forEach((r) => {
      const sk = `${r.grade}|${r.stream}`;
      if (!byStream[sk]) byStream[sk] = [];
      byStream[sk].push(r);
    });
    Object.values(byStream).forEach((arr) => {
      arr.sort((a, b) => (isJoel
        ? compareJoelMeritRows(a, b, subjectMarkMap)
        : nonJoelScoreKey(b) - nonJoelScoreKey(a)
          || String(a.full_name || "").localeCompare(String(b.full_name || ""))));
      const scoreFn = isJoel
        ? (row) => joelScoreKey(row, subjectMarkMap)
        : nonJoelScoreKey;
      const ranks = assignCompetitionRanks(arr, scoreFn);
      arr.forEach((r) => map.set(`${r.grade}|${r.stream}|${r.id}`, ranks.get(r.id) || 1));
    });
  });
  return map;
}

function sortGradeRowsByPerformance(gradeRows, subjectMarkMap, isJoel) {
  return gradeRows.slice().sort((a, b) => {
    if (isJoel) return compareJoelMeritRows(a, b, subjectMarkMap);
    const absA = a.mean_pct === "X" || a.mean_pct === "Y";
    const absB = b.mean_pct === "X" || b.mean_pct === "Y";
    if (absA && !absB) return 1;
    if (!absA && absB) return -1;
    const mb = Number(b.mean_pct);
    const ma = Number(a.mean_pct);
    if (mb !== ma) return mb - ma;
    const tb = Number(b.total || 0);
    const ta = Number(a.total || 0);
    if (tb !== ta) return tb - ta;
    return String(a.full_name || "").localeCompare(String(b.full_name || ""));
  });
}

function buildMeritByGrade(learnerMeans, subjectMarkMap, topN = 3, isJoel = false) {
  const byGrade = {};
  learnerMeans.forEach((r) => {
    if (!byGrade[r.grade]) byGrade[r.grade] = [];
    byGrade[r.grade].push(r);
  });
  const streamPosMap = buildStreamPositionMap(byGrade, subjectMarkMap, isJoel);

  return Object.keys(byGrade)
    .sort(compareGradesMeritDesc)
    .map((grade) => {
      const gradeRows = byGrade[grade] || [];
      const cols = resolveGradeColumnGroups(grade, gradeRows, subjectMarkMap, isJoel);
      const sorted = sortGradeRowsByPerformance(gradeRows, subjectMarkMap, isJoel);
      const scoreFn = isJoel
        ? (row) => joelScoreKey(row, subjectMarkMap)
        : nonJoelScoreKey;
      const gradeRanks = assignCompetitionRanks(sorted, scoreFn);
      const rows = sorted
        .slice(0, topN)
        .map((r) => learnerToMeritRow(
          r,
          gradeRanks.get(r.id) || 1,
          subjectMarkMap,
          cols.learningAreas,
          streamPosMap,
          isJoel,
          cols.activeGroups
        ));
      return {
        grade: `${grade.toUpperCase()} — Top Performers`,
        rows,
        learningAreas: cols.learningAreas,
        laShort: cols.laShort,
        laColumnGroups: cols.laColumnGroups
      };
    });
}

function buildFullMeritByGrade(learnerMeans, subjectMarkMap, isJoel = false) {
  const byGrade = {};
  learnerMeans.forEach((r) => {
    if (!byGrade[r.grade]) byGrade[r.grade] = [];
    byGrade[r.grade].push(r);
  });
  const streamPosMap = buildStreamPositionMap(byGrade, subjectMarkMap, isJoel);

  return Object.keys(byGrade)
    .sort(compareGradesMeritDesc)
    .map((grade) => {
      const gradeRows = byGrade[grade] || [];
      const cols = resolveGradeColumnGroups(grade, gradeRows, subjectMarkMap, isJoel);
      const sorted = sortGradeRowsByPerformance(gradeRows, subjectMarkMap, isJoel);
      const scoreFn = isJoel
        ? (row) => joelScoreKey(row, subjectMarkMap)
        : nonJoelScoreKey;
      const gradeRanks = assignCompetitionRanks(sorted, scoreFn);
      const rows = sorted
        .map((r, idx) => learnerToMeritRow(
          r,
          gradeRanks.get(r.id) || (idx + 1),
          subjectMarkMap,
          cols.learningAreas,
          streamPosMap,
          isJoel,
          isJoel ? cols.activeGroups : null
        ));
      return {
        grade: `${grade.toUpperCase()} — All Learners`,
        rows,
        learningAreas: cols.learningAreas,
        laShort: cols.laShort,
        laColumnGroups: cols.laColumnGroups
      };
    });
}

function allGradeSlotsMean(gradeSummary) {
  const byGrade = {};
  (gradeSummary || []).forEach((g) => { byGrade[g.grade] = g.mean; });
  return Array.from({ length: 9 }, (_, i) => {
    const g = `Grade ${i + 1}`;
    return byGrade[g] != null ? byGrade[g] : "—";
  });
}

function buildLaMeansTable(gradeSubjectRows, gradeSummary, options = {}) {
  const isJoel = Boolean(options.isJoel);
  const gradesInBatch = new Set((gradeSummary || []).map((g) => g.grade));
  const allGradeSlots = Array.from({ length: 9 }, (_, i) => `Grade ${i + 1}`);

  const joelJsCanonical = [
    "Mathematics", "English", "Kiswahili", "Integrated Science", "Agriculture",
    "Social Studies", "CRE", "Creative Arts", "Pre-Technical Studies"
  ];
  const primaryCanonical = [
    "Mathematics", "English Language", "Kiswahili Language", "Science & Technology",
    "Social Studies", "CRE / IRE / HRE", "Pre-Technical Studies", "Creative Arts & Sports"
  ];
  const onlyJs = isJoel && [...gradesInBatch].every((g) => {
    const m = String(g || "").match(/(\d+)/);
    return m && Number(m[1]) >= 7;
  });
  const canonical = onlyJs ? joelJsCanonical : primaryCanonical;

  const mapKey = {
    Mathematics: ["Mathematics"],
    English: ["English", "English Composition", "English Grammar", "English Literature", "English Reading"],
    "English Language": ["English", "English Composition", "English Grammar", "English Literature", "English Reading"],
    Kiswahili: ["Kiswahili", "Kiswahili Insha", "Kiswahili Jumla", "Kiswahili Kusoma", "Kiswahili Lugha"],
    "Kiswahili Language": ["Kiswahili", "Kiswahili Insha", "Kiswahili Jumla", "Kiswahili Kusoma", "Kiswahili Lugha"],
    "Integrated Science": ["Integrated Science"],
    Agriculture: ["Agriculture", "Agriculture & Nutrition"],
    "Science & Technology": ["Science & Technology", "Integrated Science", "Environmental Activities"],
    "Social Studies": ["Social Studies"],
    CRE: ["CRE"],
    "CRE / IRE / HRE": ["CRE"],
    "Pre-Technical Studies": ["Pre-Technical Studies", "Pre-Technical Studies 2"],
    "Creative Arts": ["Creative Arts"],
    "Creative Arts & Sports": ["Creative Arts", "Music", "Physical Education", "Sports & PE"]
  };

  const bucket = {};
  gradeSubjectRows.forEach((r) => {
    bucket[`${r.grade}|${r.subject}`] = Number(r.avg_pct);
  });

  function meanFor(grade, aliases) {
    const vals = aliases.map((sub) => bucket[`${grade}|${sub}`]).filter((v) => v != null && !Number.isNaN(v));
    if (!vals.length) return null;
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    return clampMarkMean(mean);
  }

  return canonical.map((name) => {
    const aliases = mapKey[name] || [name];
    const gradeAvgs = allGradeSlots.map((g) => {
      if (!gradesInBatch.has(g)) return "—";
      const v = meanFor(g, aliases);
      return v == null ? "—" : v;
    });
    const valid = gradeAvgs.filter((v) => typeof v === "number");
    const schoolMean = valid.length
      ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10
      : null;
    const bestIdx = gradeAvgs.reduce((best, v, i) => (
      typeof v === "number" && (best < 0 || v > gradeAvgs[best]) ? i : best
    ), -1);
    const best = bestIdx >= 0 ? allGradeSlots[bestIdx]?.replace("Grade ", "Gr.") : "—";
    return {
      name,
      grades: gradeAvgs,
      schoolMean,
      best,
      trend: schoolMean != null && schoolMean >= 50 ? "↑ Rising" : "→ Stable"
    };
  });
}

function clampMarkMean(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.min(100, Math.max(0, Math.round(n * 100) / 100));
}

function buildPerformancePerLevel(learnerMeans, subjectMarkMap, isJoel = false) {
  const levels = [
    { label: "Junior Secondary (Grades 7–9)", grades: [7, 8, 9] },
    { label: "Upper Primary (Grades 4–6)", grades: [4, 5, 6] },
    { label: "Lower Primary (Grades 1–3)", grades: [1, 2, 3] }
  ];
  const cards = [];
  levels.forEach((level) => {
    const gradeRows = (learnerMeans || []).filter((r) => level.grades.includes(gradeNum(r.grade)));
    if (!gradeRows.length) return;
    const laBuckets = new Map();
    gradeRows.forEach((r) => {
      const marks = subjectMarkMap.get(r.id) || {};
      if (isJoel) {
        getColumnGroups(r.grade).forEach((group) => {
          const resolved = resolveGroup(marks, group, r.grade);
          const val = resolved.total;
          if (typeof val !== "number" || Number.isNaN(val)) return;
          const la = group.parentLa;
          if (!laBuckets.has(la)) laBuckets.set(la, []);
          laBuckets.get(la).push(val);
        });
      } else {
        filterLearningAreasForBatch(learningAreasForGrade(r.grade), subjectMarkMap, gradeRows, false, r.grade)
          .forEach((la) => {
          const val = pickMarkForLa(marks, la, r.grade, false);
          if (val == null || Number.isNaN(val)) return;
          if (!laBuckets.has(la)) laBuckets.set(la, []);
          laBuckets.get(la).push(val);
        });
      }
    });
    const rows = [...laBuckets.entries()]
      .map(([la, vals]) => ({
        la,
        mean: clampMarkMean(vals.reduce((a, b) => a + b, 0) / vals.length),
        learners: vals.length
      }))
      .filter((r) => r.mean != null)
      .sort((a, b) => String(a.la).localeCompare(String(b.la)));
    if (rows.length) cards.push({ title: level.label, rows });
  });
  return cards;
}

function buildLaStreamMeansTable(learnerMeans, subjectMarkMap, isJoel = false) {
  const byGrade = {};
  (learnerMeans || []).forEach((r) => {
    if (!byGrade[r.grade]) byGrade[r.grade] = [];
    byGrade[r.grade].push(r);
  });
  const rows = [];
  Object.keys(byGrade).sort(compareGradesMeritDesc).forEach((grade) => {
    const gradeRows = byGrade[grade] || [];
    if (isJoel) {
      const groups = getColumnGroups(grade);
      groups.forEach((group) => {
        const streamBuckets = new Map();
        gradeRows.forEach((r) => {
          const marks = subjectMarkMap.get(r.id) || {};
          const resolved = resolveGroup(marks, group, grade);
          const val = resolved.total;
          if (typeof val !== "number" || Number.isNaN(val)) return;
          const stream = String(r.stream || "—").trim() || "—";
          if (!streamBuckets.has(stream)) streamBuckets.set(stream, []);
          streamBuckets.get(stream).push(val);
        });
        streamBuckets.forEach((vals, stream) => {
          const mean = clampMarkMean(vals.reduce((a, b) => a + b, 0) / vals.length);
          if (mean == null) return;
          rows.push({
            learning_area: group.parentLa,
            grade,
            stream,
            mean,
            learners: vals.length
          });
        });
      });
      return;
    }
    const las = filterLearningAreasForBatch(learningAreasForGrade(grade), subjectMarkMap, gradeRows, false, grade);
    las.forEach((la) => {
      const streamBuckets = new Map();
      gradeRows.forEach((r) => {
        const marks = subjectMarkMap.get(r.id) || {};
        const val = pickMarkForLa(marks, la, grade, false);
        if (val == null || Number.isNaN(val)) return;
        const stream = String(r.stream || "—").trim() || "—";
        if (!streamBuckets.has(stream)) streamBuckets.set(stream, []);
        streamBuckets.get(stream).push(val);
      });
      streamBuckets.forEach((vals, stream) => {
        const mean = clampMarkMean(vals.reduce((a, b) => a + b, 0) / vals.length);
        if (mean == null) return;
        rows.push({
          learning_area: la,
          grade,
          stream,
          mean,
          learners: vals.length
        });
      });
    });
  });
  return rows;
}

function buildStreamComparisonByGrade(learnerMeans) {
  const byGrade = {};
  (learnerMeans || []).forEach((r) => {
    if (!byGrade[r.grade]) byGrade[r.grade] = [];
    byGrade[r.grade].push(r);
  });
  const sections = [];
  Object.keys(byGrade).sort(compareGradesMeritDesc).forEach((grade) => {
    const gradeRows = byGrade[grade] || [];
    const byStream = new Map();
    gradeRows.forEach((r) => {
      const stream = String(r.stream || "—").trim() || "—";
      if (!byStream.has(stream)) byStream.set(stream, []);
      const pct = Number(r.mean_pct);
      if (!isNumericExamMark(pct)) return;
      byStream.get(stream).push(pct);
    });
    const streams = [...byStream.entries()]
      .map(([stream, pcts]) => ({
        stream,
        mean: clampMarkMean(pcts.reduce((a, b) => a + b, 0) / pcts.length),
        learners: pcts.length
      }))
      .filter((s) => s.mean != null)
      .sort((a, b) => b.mean - a.mean)
      .map((s, i) => ({ position: i + 1, ...s }));
    if (!streams.length) return;
    const gradePcts = gradeRows.map((r) => Number(r.mean_pct)).filter((v) => isNumericExamMark(v));
    const gradeMean = gradePcts.length
      ? clampMarkMean(gradePcts.reduce((a, b) => a + b, 0) / gradePcts.length)
      : null;
    sections.push({ grade, gradeMean, streams });
  });
  return sections;
}

function buildAnalysis(learnerMeans, gradeSummary) {
  const bands = { EE: 0, ME: 0, AE: 0, BE: 0 };
  const scored = (learnerMeans || []).filter((r) => isNumericExamMark(r.mean_pct));
  scored.forEach((r) => { bands[bandFromPct(r.mean_pct)] += 1; });
  const total = scored.length || 1;

  const genderMap = {};
  scored.forEach((r) => {
    const g = r.gender === "M" ? "Male" : r.gender === "F" ? "Female" : "Unknown";
    if (!genderMap[g]) genderMap[g] = { count: 0, sum: 0, bands: { ee: 0, me: 0, ae: 0, be: 0 }, byGrade: {} };
    genderMap[g].count += 1;
    genderMap[g].sum += Number(r.mean_pct);
    genderMap[g].bands[bandFromPct(r.mean_pct).toLowerCase()] += 1;
    if (!genderMap[g].byGrade[r.grade]) genderMap[g].byGrade[r.grade] = [];
    genderMap[g].byGrade[r.grade].push(Number(r.mean_pct));
  });

  const gender = Object.entries(genderMap)
    .filter(([g]) => g !== "Unknown")
    .map(([genderName, data]) => {
      let topGrade = "—";
      let topMean = 0;
      Object.entries(data.byGrade).forEach(([gr, arr]) => {
        const m = arr.reduce((a, b) => a + b, 0) / arr.length;
        if (m > topMean) { topMean = m; topGrade = `${gr.replace("Grade ", "Gr.")} (${Math.round(m * 10) / 10}%)`; }
      });
      return {
        gender: genderName,
        count: data.count,
        mean: `${Math.round((data.sum / data.count) * 10) / 10}%`,
        ee: data.bands.ee,
        me: data.bands.me,
        ae: data.bands.ae,
        be: data.bands.be,
        topGrade
      };
    });

  const progression = gradeSummary.map((g, i) => ({
    grade: g.grade,
    mean: `${g.mean}%`,
    change: i === 0 ? "—" : `${g.mean - gradeSummary[i - 1].mean >= 0 ? "+" : ""}${Math.round((g.mean - gradeSummary[i - 1].mean) * 10) / 10}`,
    rank: g.rank,
    barPct: g.barPct,
    highlight: g.rank === 1
  }));

  const absentee = gradeSummary.map((g) => ({
    grade: g.grade,
    nominalRoll: g.nominalRoll,
    registered: g.registeredForExam,
    enrolled: g.registeredForExam,
    sat: g.sat,
    absent: g.absent,
    pctAbsent: g.pctAbsent,
    completion: g.attendanceCompletion
  }));

  return {
    bands: [
      { band: "EE", range: "75–100%", count: bands.EE, pct: Math.round((bands.EE / total) * 1000) / 10, barPct: Math.round((bands.EE / total) * 200) },
      { band: "ME", range: "50–74%", count: bands.ME, pct: Math.round((bands.ME / total) * 1000) / 10, barPct: Math.round((bands.ME / total) * 200) },
      { band: "AE", range: "25–49%", count: bands.AE, pct: Math.round((bands.AE / total) * 1000) / 10, barPct: Math.round((bands.AE / total) * 200) },
      { band: "BE", range: "0–24%", count: bands.BE, pct: Math.round((bands.BE / total) * 1000) / 10, barPct: Math.round((bands.BE / total) * 200) }
    ],
    gender,
    progression,
    absentee
  };
}

function buildJoelOminoTeachers() {
  return {
    subjects: [
      { title: "Mathematics Teachers", rows: [
        { grades: "Gr.1–3", name: "AWUONDA WILLIAM", streams: "All Streams", mean: "42.1%", band: "AE" },
        { grades: "Gr.4–6", name: "BONYO SILAS", streams: "All Streams", mean: "54.8%", band: "ME" },
        { grades: "Gr.7–9", name: "RODGERS OKUNGU", streams: "All Streams", mean: "48.6%", band: "AE" }
      ]},
      { title: "English Language Teachers", rows: [
        { grades: "Gr.1–3", name: "RACHEL ANJEJO", streams: "All Streams", mean: "39.4%", band: "AE" },
        { grades: "Gr.4–6", name: "CAROLYNE MORAA", streams: "All Streams", mean: "52.3%", band: "ME" },
        { grades: "Gr.7–9", name: "STEVE OTIENO", streams: "All Streams", mean: "47.2%", band: "AE" }
      ]},
      { title: "Kiswahili Language Teachers", rows: [
        { grades: "Gr.1–3", name: "NETRY JUMA", streams: "All Streams", mean: "41.0%", band: "AE" },
        { grades: "Gr.4–6", name: "GRACE AJODE", streams: "All Streams", mean: "53.6%", band: "ME" },
        { grades: "Gr.7–9", name: "KEVIN OMONDI", streams: "All Streams", mean: "49.1%", band: "AE" }
      ]},
      { title: "Science & Technology Teachers", rows: [
        { grades: "Gr.1–3", name: "MILLICENT A", streams: "All Streams", mean: "38.2%", band: "AE" },
        { grades: "Gr.4–6", name: "BENSON AMWAYI", streams: "All Streams", mean: "55.9%", band: "ME" },
        { grades: "Gr.7–9", name: "TYRUS OMONDI", streams: "All Streams", mean: "50.4%", band: "ME" }
      ]},
      { title: "Social Studies Teachers", rows: [
        { grades: "Gr.1–3", name: "CONCEPTA A", streams: "All Streams", mean: "40.5%", band: "AE" },
        { grades: "Gr.4–6", name: "JACKLINE ADHIAMBO", streams: "All Streams", mean: "54.1%", band: "ME" },
        { grades: "Gr.7–9", name: "MAURINE ACHIENG", streams: "All Streams", mean: "48.8%", band: "AE" }
      ]},
      { title: "CRE / IRE / HRE Teachers", rows: [
        { grades: "Gr.1–4", name: "WINNIE ODIPO", streams: "All Streams", mean: "44.6%", band: "AE" },
        { grades: "Gr.5–9", name: "PHOEBE AWUOR", streams: "All Streams", mean: "46.3%", band: "AE" }
      ]},
      { title: "Pre-Technical Studies Teachers", rows: [
        { grades: "Gr.7–9", name: "CALVIN OBOGHO", streams: "All Streams", mean: "47.5%", band: "AE" }
      ]},
      { title: "Creative Arts & Sports Teachers", rows: [
        { grades: "Gr.1–4", name: "BELLAH ODOUR", streams: "All Streams", mean: "43.8%", band: "AE" },
        { grades: "Gr.5–9", name: "TRACY AWUOR", streams: "All Streams", mean: "51.2%", band: "ME" }
      ]},
      { title: "Class Teachers Register", isClass: true, rows: [
        { class: "1 Orange", name: "AWUONDA WILLIAM", mean: "38.9%", band: "AE" },
        { class: "4 Violet", name: "BONYO SILAS", mean: "55.2%", band: "ME" },
        { class: "7 Blue", name: "RODGERS OKUNGU", mean: "46.1%", band: "AE" },
        { class: "8 Yellow", name: "STEVE OTIENO", mean: "44.7%", band: "AE" },
        { class: "9 Blue", name: "DANIEL PHILIP (Top)", mean: "72.6%", band: "ME" }
      ]}
    ]
  };
}

const SIGNATORY_ROLES = Object.freeze([
  "HEAD_OF_INSTITUTION", "PRINCIPAL", "ADMIN",
  "DEPUTY_HEAD_OF_INSTITUTION", "DEPUTY_PRINCIPAL",
  "HEAD_OF_INSTITUTION_2",
  "SENIOR_TEACHER", "DIRECTOR_OF_STUDIES", "EXAMINATION_OFFICER"
]);

const JOEL_SIGNATURE_FALLBACKS = Object.freeze([
  { label: "Senior Teacher", name: "SETH OLILA", roles: ["SENIOR_TEACHER"] },
  { label: "D/Principal / HOI", name: "FREDRICK OKELO", roles: ["DEPUTY_HEAD_OF_INSTITUTION", "DEPUTY_PRINCIPAL"] },
  { label: "D/Principal / HOI", name: "BILHA OPONDO", roles: ["DEPUTY_HEAD_OF_INSTITUTION", "DEPUTY_PRINCIPAL"] },
  { label: "D/Principal / HOI", name: "VINCENCIA ORIGA", roles: ["DEPUTY_HEAD_OF_INSTITUTION", "DEPUTY_PRINCIPAL"] },
  { label: "Principal / HOI", name: "VERONICA OTIENO", roles: ["HEAD_OF_INSTITUTION", "PRINCIPAL", "ADMIN"] },
  { label: "Director of Studies", name: "BARACK GAYO", roles: ["DIRECTOR_OF_STUDIES"] }
]);

const JOEL_DEPUTY_FALLBACK_NAMES = Object.freeze(["FREDRICK OKELO", "BILHA OPONDO", "VINCENCIA ORIGA"]);

async function loadInstitutionSignatories(query, institutionId) {
  const instId = Number(institutionId || 0);
  if (!instId) return {};
  const placeholders = SIGNATORY_ROLES.map(() => "?").join(", ");
  const rows = await query(
    `SELECT full_name, role
     FROM users
     WHERE institution_id = ? AND is_active = 1 AND full_name IS NOT NULL AND TRIM(full_name) <> ''
       AND role IN (${placeholders})
     ORDER BY full_name ASC`,
    [instId, ...SIGNATORY_ROLES]
  );
  const byRole = {};
  rows.forEach((r) => {
    const role = String(r.role || "").trim();
    const name = String(r.full_name || "").trim();
    if (!role || !name) return;
    if (!byRole[role]) byRole[role] = [];
    if (!byRole[role].includes(name)) byRole[role].push(name);
  });
  return byRole;
}

function pickSignatoryNames(byRole, roles) {
  const names = [];
  (roles || []).forEach((role) => {
    (byRole[role] || []).forEach((name) => {
      if (name && !names.includes(name)) names.push(name);
    });
  });
  return names;
}

function buildSignatures(isJoel, byRole = {}, institutionId = 0) {
  const forceAutoFill = Number(institutionId) === 3 || isJoel;
  const usePortalRoles = forceAutoFill || Object.keys(byRole || {}).length > 0;

  if (isJoel || Number(institutionId) === 3) {
    const slots = [];
    const seniorTeachers = pickSignatoryNames(byRole, ["SENIOR_TEACHER"]);
    if (seniorTeachers.length) {
      seniorTeachers.forEach((name) => slots.push({ label: "Senior Teacher", name }));
    } else if (forceAutoFill) {
      slots.push({ label: "Senior Teacher", name: JOEL_SIGNATURE_FALLBACKS[0].name });
    }

    const deputies = pickSignatoryNames(byRole, ["DEPUTY_HEAD_OF_INSTITUTION", "DEPUTY_PRINCIPAL"]);
    const dos = pickSignatoryNames(byRole, ["DIRECTOR_OF_STUDIES"]);
    const dosSet = new Set(dos.map((n) => n.toLowerCase()));
    const deputyNames = deputies.filter((n) => !dosSet.has(String(n).toLowerCase()));
    if (deputyNames.length) {
      deputyNames.forEach((name) => slots.push({ label: "D/Principal / HOI", name }));
    } else if (forceAutoFill) {
      JOEL_DEPUTY_FALLBACK_NAMES.forEach((name) => slots.push({ label: "D/Principal / HOI", name }));
    }

    const principals = pickSignatoryNames(byRole, ["HEAD_OF_INSTITUTION", "PRINCIPAL", "ADMIN"]);
    if (principals.length) {
      principals.forEach((name) => slots.push({ label: "Principal / HOI", name }));
    } else if (forceAutoFill) {
      slots.push({ label: "Principal / HOI", name: JOEL_SIGNATURE_FALLBACKS[4].name });
    }

    if (dos.length) {
      dos.forEach((name) => slots.push({ label: "Director of Studies", name }));
    } else if (forceAutoFill) {
      slots.push({ label: "Director of Studies", name: JOEL_SIGNATURE_FALLBACKS[5].name });
    }

    const examOfficers = pickSignatoryNames(byRole, ["EXAMINATION_OFFICER"]);
    const dosNames = new Set(dos);
    examOfficers.filter((name) => !dosNames.has(name))
      .forEach((name) => slots.push({ label: "Examination Officer", name }));

    return slots.length ? slots : JOEL_SIGNATURE_FALLBACKS.map(({ label, name }) => ({ label, name }));
  }

  if (!usePortalRoles) {
    return [{ label: "Principal / HOI", name: "Head of Institution" }];
  }

  const slots = [];
  const principals = pickSignatoryNames(byRole, ["HEAD_OF_INSTITUTION", "PRINCIPAL", "ADMIN"]);
  principals.forEach((name) => slots.push({ label: "Principal / HOI", name }));
  if (!principals.length) {
    slots.push({ label: "Principal / HOI", name: "" });
  }

  pickSignatoryNames(byRole, ["DEPUTY_HEAD_OF_INSTITUTION", "DEPUTY_PRINCIPAL"])
    .forEach((name) => slots.push({ label: "D/Principal / HOI", name }));

  pickSignatoryNames(byRole, ["DIRECTOR_OF_STUDIES"])
    .forEach((name) => slots.push({ label: "Director of Studies", name }));

  pickSignatoryNames(byRole, ["EXAMINATION_OFFICER"])
    .forEach((name) => slots.push({ label: "Examination Officer", name }));

  pickSignatoryNames(byRole, ["SENIOR_TEACHER"])
    .forEach((name) => slots.push({ label: "Senior Teacher", name }));

  return slots.length ? slots : [{ label: "Principal / HOI", name: "" }];
}

async function buildQrPayload(report) {
  const serial = report?.meta?.serial;
  const verifyUrl = report?.meta?.verifyUrl || (serial ? verifyUrlForSerial(serial) : null);
  if (verifyUrl) {
    try {
      return await QRCode.toDataURL(verifyUrl, { margin: 1, width: 96, errorCorrectionLevel: "M" });
    } catch (_) {
      return null;
    }
  }
  const payload = {
    original: true,
    verify: "OFFICIAL ORIGINAL IMIS ASSESSMENT MERIT LIST",
    institution: report.institution?.name,
    imis_code: report.institution?.imis,
    batch: report.meta?.batch,
    academic_year: report.exam?.academicYear,
    term: report.exam?.term,
    exam_session: report.exam?.examType,
    school_mean: report.schoolKpi?.meanScore,
    learners_assessed: report.schoolKpi?.assessed,
    grades: report.exam?.gradesCovered,
    grade_summary: (report.gradeSummary || []).map((g) => ({
      grade: g.grade, mean: g.mean, sat: g.sat, ee: g.ee, me: g.me, ae: g.ae, be: g.be
    })),
    printed: report.meta?.datePrinted,
    serial: report.meta?.serial
  };
  try {
    return await QRCode.toDataURL(JSON.stringify(payload), { margin: 1, width: 96, errorCorrectionLevel: "M" });
  } catch (_) {
    return null;
  }
}

function resolveReportParams(options, isJoel) {
  const singleGrade = options.grade && options.grade !== "All" ? options.grade : null;
  const requestedBatch = String(options.batch_number || "").trim();
  if (requestedBatch) {
    const batchSpec = isJoel ? resolveJoelOminoBatch(requestedBatch) : null;
    return {
      exam_type: batchSpec?.exam_type || options.exam_type || options.exam_session || "End Term",
      term: batchSpec?.term || options.term || "Term 1",
      academic_year: batchSpec?.academic_year || options.academic_year || "2026/2027",
      batch_number: requestedBatch,
      grade_filter: batchSpec?.grade === "All"
        ? (singleGrade || null)
        : (batchSpec?.grade || singleGrade),
      report_title: batchSpec?.title || (singleGrade
        ? `ASSESSMENT MERIT LIST FOR ${singleGrade.replace("Grade ", "GRADE ").toUpperCase()}`
        : "ASSESSMENT MERIT LIST FOR GRADE 1-9"),
      grades_covered: batchSpec?.grades_label || singleGrade || "Grade 1 — Grade 9",
      exam_session: batchSpec?.exam_session || options.exam_session || options.exam_type || "End Term",
      report_layout: batchSpec?.report_layout || "joel-grade9",
      pending: false
    };
  }
  const batchSpec = isJoel ? resolveJoelOminoBatch(options.batch_number) : null;
  if (batchSpec) {
    return {
      exam_type: batchSpec.exam_type,
      term: batchSpec.term,
      academic_year: batchSpec.academic_year,
      batch_number: batchSpec.batch_number,
      grade_filter: batchSpec.grade === "All"
        ? (options.grade && options.grade !== "All" ? options.grade : null)
        : batchSpec.grade,
      report_title: batchSpec.title,
      grades_covered: batchSpec.grades_label,
      exam_session: batchSpec.exam_session,
      report_layout: batchSpec.report_layout || "joel-grade9",
      pending: false
    };
  }
  return {
    exam_type: options.exam_type || "End Term",
    term: options.term || "Term 1",
    academic_year: options.academic_year || "2026/2027",
    batch_number: options.batch_number || (isJoel ? "26-27-01-ET-ALL-001" : `IMIS-${options.institution_id || 0}-ET`),
    grade_filter: singleGrade,
    report_title: singleGrade
      ? `ASSESSMENT MERIT LIST FOR ${singleGrade.replace("Grade ", "GRADE ").toUpperCase()}`
      : "ASSESSMENT MERIT LIST FOR GRADE 1-9",
    grades_covered: singleGrade || "Grade 1 — Grade 9",
    exam_session: options.exam_session || options.exam_type || "End Term",
    pending: false
  };
}

async function buildInstitutionMeritReport(query, institutionId, options = {}) {
  const user = options.user || {};

  const instRow = await loadInstitution(query, institutionId);
  if (!instRow) return { error: "Institution not found", status: 404 };

  const isJoel = String(instRow.institution_code || "") === JOEL_OMINO_CODE
    || String(instRow.institution_name || "").toLowerCase().includes("joel omino")
    || Number(institutionId) === 3;

  const params = resolveReportParams({ ...options, institution_id: institutionId }, isJoel);
  if (params.pending) {
    return {
      error: `Examination data for batch ${params.batch_number} has not been uploaded or not yet verified in the system yet. Please upload marks, verify, or select a batch with published results.`,
      status: 404,
      batch_number: params.batch_number,
      pending: true,
      message: `Examination data for batch ${params.batch_number} has not been uploaded or not yet verified in the system yet. Please upload marks, verify, or select a batch with published results.`
    };
  }
  const forceFreshWorkflow = Boolean(options.fresh);
  const meritCacheParts = buildMeritReportCacheParts(params, options);
  const lockKey = meritLockKey(institutionId, meritCacheParts);
  if (!forceFreshWorkflow) {
    const cached = await cacheService.get(meritReportCacheNamespace(institutionId), meritCacheParts);
    if (cached) {
      return patchMeritReportMeta(cached, {
        user: options.user,
        ip: options.ip,
        is_final: Boolean(options.is_final)
      });
    }
  }
  let buildPromise = meritInflightBuilds.get(lockKey);
  if (!buildPromise) {
    let resolveBuild;
    let rejectBuild;
    buildPromise = new Promise((resolve, reject) => {
      resolveBuild = resolve;
      rejectBuild = reject;
    });
    meritInflightBuilds.set(lockKey, buildPromise);
    (async () => {
      try {
        const result = await buildMeritReportCore(query, institutionId, options, {
          instRow,
          isJoel,
          params,
          forceFreshWorkflow,
          meritCacheParts,
          user
        });
        resolveBuild(result);
      } catch (err) {
        rejectBuild(err);
      } finally {
        meritInflightBuilds.delete(lockKey);
      }
    })();
  }

  const built = await buildPromise;
  if (built?.error) return built;
  let report = patchMeritReportMeta(built, {
    user: options.user,
    ip: options.ip,
    is_final: Boolean(options.is_final),
    system_status: options.system_status
  });
  if (options.persist_serial) {
    report = await persistMeritDocumentSerial(query, institutionId, report, {
      ...options,
      batch_id: options.batch_id || report.batch_id || null,
      reuse_existing: options.reuse_existing !== false
    });
    if (!report.qrDataUrl && report.meta?.serial && !options.skip_qr) {
      report.qrDataUrl = await buildQrPayload(report);
    }
  }
  return report;
}

async function persistMeritDocumentSerial(query, institutionId, report, options = {}) {
  if (!report || report.error) return report;
  const systemStatus = options.system_status || await resolveSystemOperationalStatus(query);
  const scope = options.scope || report._meritScope || {
    level: report._filteredStream ? "stream" : (report._filteredGrade ? "grade" : "institution"),
    grade: report._filteredGrade || options.grade || null,
    stream: report._filteredStream || options.stream || null,
    section: "general"
  };
  const serialRec = await createMeritDocumentSerial(query, report, {
    institution_id: institutionId,
    batch_id: options.batch_id || report.batch_id || null,
    scope,
    user: options.user,
    ip: options.ip,
    system_status: systemStatus,
    learner_id: options.learner_id || null,
    admissionNo: options.admissionNo || null,
    reuse_existing: options.reuse_existing !== false
  });
  if (serialRec?.serialNo) {
    report.meta = {
      ...(report.meta || {}),
      serial: serialRec.serialNo,
      verifyUrl: serialRec.verifyUrl,
      system: systemStatus,
      ip: sanitizePrintIp(options.ip || report.meta?.ip)
    };
    report.qrDataUrl = serialRec.qrDataUrl || report.qrDataUrl;
  }
  return report;
}

async function buildMeritReportCore(query, institutionId, options, ctx) {
  const { instRow, isJoel, params, forceFreshWorkflow, meritCacheParts, user } = ctx;
  try {
  const examType = params.exam_type;
  const term = params.term;
  const academicYear = params.academic_year;
  const streamFilter = options.stream && options.stream !== "All" ? String(options.stream).trim() : null;

  let learnerMeans;
  let subjectMarkMap;
  const batchScoped = isBatchScoped(options.batch_number || params.batch_number);
  let resolvedWorkflowBatch = null;
  let workflowProgress = { assessed: 0, moderated: 0, pending: 0 };
  let verificationStatus = "unverified";

  if (batchScoped) {
    const lookupBatch = params.batch_number || options.batch_number;
    const batchRow = await resolveWorkflowBatchRow(query, institutionId, lookupBatch);
    if (batchRow?.id) resolvedWorkflowBatch = batchRow;

    /* Load workflow marks first; moderation snapshot only when it covers the full cohort. */
    let workflowMarks = null;
    let moderationMarks = null;
    if (batchRow?.id) {
      moderationMarks = await loadMarksFromModerationBatch(query, institutionId, batchRow.id, isJoel);
    }
    workflowMarks = await loadMarksFromWorkflowBatch(query, institutionId, lookupBatch, isJoel);
    if (workflowMarks?.batch?.id) resolvedWorkflowBatch = workflowMarks.batch;
    const wfCount = workflowMarks?.learnerMeans?.length || 0;
    const modCount = moderationMarks?.learnerMeans?.length || 0;
    if (
      moderationMarks?.learnerMeans?.length
      && wfCount > 0
      && modCount >= wfCount
    ) {
      workflowMarks = moderationMarks;
    } else if (!workflowMarks?.learnerMeans?.length && moderationMarks?.learnerMeans?.length) {
      workflowMarks = moderationMarks;
    }
    /* Never fall back to academic_marks by exam_type+term — that leaks Mid Term into End Term batches. */
    if (resolvedWorkflowBatch?.id) {
      [workflowProgress, verificationStatus] = await Promise.all([
        loadWorkflowBatchProgress(query, institutionId, resolvedWorkflowBatch.id),
        loadVerificationStatus(query, institutionId, resolvedWorkflowBatch.id)
      ]);
    }
    if (!workflowMarks?.learnerMeans?.length) {
      return {
        error: `No marks entered yet for batch ${params.batch_number}.`,
        status: 404,
        error_code: "NO_MARKS",
        batch_number: params.batch_number,
        batch_isolated: true,
        pending: false,
        message: `No marks entered yet for this batch. Enter marks in Exam Entry — merit list updates automatically.`
      };
    }
    learnerMeans = workflowMarks.learnerMeans;
    subjectMarkMap = workflowMarks.subjectMarkMap;
  } else {
    learnerMeans = await loadLearnerExamMeans(query, institutionId, examType, term);
  }

  if (params.grade_filter) {
    learnerMeans = learnerMeans.filter((r) => gradesEquivalent(r.grade, params.grade_filter));
  }
  if (streamFilter) {
    learnerMeans = learnerMeans.filter((r) => String(r.stream || "").toLowerCase() === streamFilter.toLowerCase());
  }
  const searchQ = String(options.search || "").trim().toLowerCase();
  if (searchQ) {
    learnerMeans = learnerMeans.filter((r) =>
      String(r.full_name || "").toLowerCase().includes(searchQ)
      || String(r.admission_number || "").toLowerCase().includes(searchQ)
    );
  }
  if (!learnerMeans.length) {
    return {
      error: streamFilter || params.grade_filter
        ? `No marks found for the selected grade/stream on batch ${params.batch_number}.`
        : `No marks entered yet for batch ${params.batch_number}.`,
      status: 404,
      error_code: "NO_MARKS",
      batch_number: params.batch_number
    };
  }

  const previewMode = Boolean(options.preview_mode || options.skip_enhancements);

  const enrollment = batchScoped
    ? buildEnrollmentFromLearnerMeans(learnerMeans)
    : await loadLearnerEnrollment(query, institutionId);
  if (!subjectMarkMap) {
    subjectMarkMap = await loadAllLearnerSubjectMarks(query, institutionId, examType, term);
  }

  if (isJoel && !batchScoped) {
    const byGrade = {};
    learnerMeans.forEach((r) => {
      if (!byGrade[r.grade]) byGrade[r.grade] = [];
      byGrade[r.grade].push(r);
    });
    learnerMeans = learnerMeans.map((r) => {
      const groups = getColumnGroups(r.grade);
      const joelRow = buildJoelMeritRow(
        subjectMarkMap.get(r.id) || {},
        r.grade,
        groups
      );
      return { ...r, total: joelRow.grandTotal, mean_pct: joelRow.meanPct };
    });
    learnerMeans.sort((a, b) => compareJoelMeritRows(a, b, subjectMarkMap));
  }

  const topIds = [];
  const byGrade = {};
  learnerMeans.forEach((r) => {
    if (!byGrade[r.grade]) byGrade[r.grade] = [];
    byGrade[r.grade].push(r);
  });
  Object.values(byGrade).forEach((arr) => arr.slice(0, 3).forEach((r) => topIds.push(r.id)));

  const gradeSubjectRows = batchScoped
    ? buildGradeSubjectMeansFromMarkMap(learnerMeans, subjectMarkMap)
    : await loadGradeSubjectMeans(query, institutionId, examType, term);
  const registeredMap = batchScoped && resolvedWorkflowBatch?.id
    ? await loadBatchRegistrationCounts(query, institutionId, resolvedWorkflowBatch.id)
    : new Map();
  const gradeSummary = buildGradeSummary(enrollment, learnerMeans, registeredMap)
    .filter((g) => !params.grade_filter || gradesEquivalent(g.grade, params.grade_filter));

  const totalNominalRoll = gradeSummary.reduce((a, g) => a + (g.nominalRoll || g.enrolled || 0), 0);
  const totalRegistered = gradeSummary.reduce((a, g) => a + (g.registeredForExam || g.registered || g.enrolled || 0), 0);
  const scoredLearners = learnerMeans.filter((r) => isNumericExamMark(r.mean_pct));
  const totalSat = scoredLearners.length;
  const totalAbsent = Math.max(0, totalRegistered - totalSat);
  const numericPcts = scoredLearners.map((r) => Number(r.mean_pct)).filter((v) => Number.isFinite(v));
  const schoolMean = schoolMeanFromLearnerPcts(numericPcts) ?? 0;
  const attendanceCompletion = attendanceCompletionPct(totalSat, totalRegistered);
  let marksEntryExpected = 0;
  let marksEntryMissing = 0;
  if (!previewMode) {
    learnerMeans.forEach((r) => {
      const marks = subjectMarkMap.get(r.id) || {};
      const las = isJoel
        ? (resolveActiveGroupsForGrade(r.grade, subjectMarkMap, [r]).map((g) => g.parentLa))
        : learningAreasForGrade(r.grade);
      (las.length ? las : learningAreasForGrade(r.grade)).forEach((la) => {
        marksEntryExpected += 1;
        const v = marks[la];
        if (v == null || v === "" || v === "X" || v === "-") marksEntryMissing += 1;
      });
    });
  }
  const marksEntryCompletion = previewMode
    ? null
    : marksEntryCompletionPct(marksEntryExpected, marksEntryMissing);

  const bands = { EE: 0, ME: 0, AE: 0, BE: 0 };
  scoredLearners.forEach((r) => { bands[bandFromPct(r.mean_pct)] += 1; });

  const streams = enrollment.filter((e) => !params.grade_filter || gradesEquivalent(e.grade, params.grade_filter)).length;
  const highest = numericPcts.length ? Math.max(...numericPcts) : 0;
  const lowest = numericPcts.length ? Math.min(...numericPcts) : 0;

  const now = new Date();
  const batchCode = params.batch_number;
  const isInstitutionView = options.institution_view !== false;
  const meritScope = options.scope || {
    level: streamFilter ? "stream" : (params.grade_filter ? "grade" : "institution"),
    grade: params.grade_filter || null,
    stream: streamFilter,
    section: "general"
  };
  const systemStatus = options.system_status || await resolveSystemOperationalStatus(query);

  const [teacherRows, signatoryByRole] = await Promise.all([
    !previewMode && isJoel ? listTeachers(institutionId).catch(() => []) : Promise.resolve([]),
    !previewMode && !isJoel ? loadInstitutionSignatories(query, institutionId).catch(() => ({})) : Promise.resolve({})
  ]);
  const teachersFromRegistry = teacherRows.length ? buildTeachersRegisterForMerit(teacherRows) : null;

  const joelCols = resolveJoelColumnGroupsForReport(params, learnerMeans, subjectMarkMap, isJoel);
  const positionByLearnerId = !previewMode && options.batch_number
    ? await loadMeritListPositionByLearnerId(query, institutionId, options.batch_number, learnerMeans)
    : null;

  const reportCore = {
    institution: buildInstitutionBlock(instRow),
    reportTitle: buildReportTitle(params, meritScope),
    _filteredGrade: params.grade_filter || null,
    _filteredStream: streamFilter,
    _meritScope: meritScope,
    batch_id: resolvedWorkflowBatch?.id || null,
    meta: {
      serial: null,
      batch: batchCode,
      datePrinted: now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
      timePrinted: now.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }),
      printedBy: user.full_name || user.username || "System",
      role: user.role || "HOI / Principal",
      ip: sanitizePrintIp(options.ip || "127.0.0.1"),
      system: systemStatus,
      status: "✔ OFFICIAL",
      hideSystemMeta: isInstitutionView,
      showTeachersRegister: false
    },
    exam: {
      academicYear,
      term,
      examType,
      examSession: params.exam_session,
      batch: batchCode,
      gradesCovered: params.grades_covered,
      totalClasses: `${streams} Streams`,
      enrolled: `${totalRegistered.toLocaleString()} Learners`,
      nominalRoll: `${totalNominalRoll.toLocaleString()} Learners`,
      sat: `${totalSat.toLocaleString()} Learners`,
      absent: `${totalAbsent} Learners`,
      curriculum: "CBC (PP–Gr9)"
    },
    schoolKpi: {
      meanScore: `${schoolMean}%`,
      totalEe: bands.EE,
      totalMe: bands.ME,
      totalAe: bands.AE,
      totalBe: bands.BE,
      eeRate: `${Math.round((bands.EE / totalSat) * 1000) / 10}%`,
      topScore: `${highest}%`,
      lowestScore: `${lowest}%`,
      attendanceCompletion: attendanceCompletion != null ? `${attendanceCompletion}%` : "—",
      marksEntryCompletion: marksEntryCompletion != null ? `${marksEntryCompletion}%` : "—",
      completionRate: attendanceCompletion != null ? `${attendanceCompletion}%` : "100%",
      assessed: totalSat.toLocaleString(),
      grades: gradeSummary.length,
      streams
    },
    gradeSummary,
    fullMeritByGrade: buildFullMeritByGrade(learnerMeans, subjectMarkMap, isJoel),
    meritByGrade: buildMeritByGrade(learnerMeans, subjectMarkMap, 3, isJoel),
    learningAreas: isJoel
      ? (joelCols.learningAreas || joelCols.laShort || [])
      : learningAreasForGrade(params.grade_filter || "Grade 7"),
    laShort: isJoel
      ? joelCols.laShort || []
      : (params.grade_filter
        ? filterLearningAreasForBatch(
          learningAreasForGrade(params.grade_filter),
          subjectMarkMap,
          learnerMeans.filter((r) => r.grade === params.grade_filter),
          false,
          params.grade_filter
        ).map(laDisplayShort)
        : learningAreasForGrade("Grade 7").map(laDisplayShort)),
    laColumnGroups: isJoel ? joelCols.laColumnGroups : null,
    joelCompositeLayout: isJoel,
    reportLayout: params.report_layout || (isJoel ? "joel-grade9" : null),
    laMeans: buildLaMeansTable(gradeSubjectRows, gradeSummary, { isJoel }),
    laStreamMeans: buildLaStreamMeansTable(learnerMeans, subjectMarkMap, isJoel),
    performancePerLevel: buildPerformancePerLevel(learnerMeans, subjectMarkMap, isJoel),
    streamComparison: buildStreamComparisonByGrade(learnerMeans),
    gradeOverallMeans: allGradeSlotsMean(gradeSummary),
    analysis: buildAnalysis(learnerMeans, gradeSummary),
    teachers: isJoel ? (teachersFromRegistry?.subjects?.length ? teachersFromRegistry : buildJoelOminoTeachers()) : { subjects: [] },
    signatures: buildSignatures(isJoel, signatoryByRole, institutionId),
    institution_id: institutionId,
    source: "database",
    isInstitutionView,
    workflowStatus: {
      moderation_pending: Number(workflowProgress.pending || 0),
      assessed_learners: Number(workflowProgress.assessed || 0),
      moderated_learners: Number(workflowProgress.moderated || 0),
      verification_status: verificationStatus
    }
  };
  if (Number(workflowProgress.pending || 0) > 0) {
    reportCore.user_message = `${workflowProgress.pending} of ${workflowProgress.assessed} learners pending moderation. Merit list uses current marks entry data.`;
  } else if (verificationStatus !== "verified") {
    reportCore.user_message = "Moderation complete. Verification pending.";
  } else {
    reportCore.user_message = "Moderation and verification complete.";
  }

  reportCore.qrDataUrl = (process.env.MERIT_SKIP_QR === "1" || options.skip_qr)
    ? null
    : await buildQrPayload(reportCore);
  if (!options.persist_serial && !reportCore.meta.serial) {
    reportCore.meta.serial = `IMIS/ML/${now.getFullYear()}/${String(institutionId).padStart(4, "0")}${isJoel ? "JOC" : "GEN"}`;
  }

  try {
    if (!options.skip_enhancements) {
      reportCore.enhancements = await enrichMeritReportLazy(query, institutionId, reportCore, {
        batch_id: resolvedWorkflowBatch?.id,
        grade: params.grade_filter,
        learnerMeans,
        subjectMarkMap
      });
      if (reportCore.enhancements?.narratives) {
        reportCore.narratives = reportCore.enhancements.narratives;
      }
      if (reportCore.enhancements?.formativeAssessment) {
        reportCore.formativeAssessment = reportCore.enhancements.formativeAssessment;
      }
      if (reportCore.enhancements?.grade6Flag?.message) {
        reportCore.data_flags = [...(reportCore.data_flags || []), reportCore.enhancements.grade6Flag];
      }
      reportCore.previousGradeMeans = {};
      Object.entries(reportCore.enhancements?.growth?.byGrade || {}).forEach(([g, series]) => {
        if (series.length >= 2) {
          reportCore.previousGradeMeans[g] = series[series.length - 2].mean_pct;
        }
      });
    }
  } catch (enhErr) {
    console.error("[merit_enhancements]", enhErr?.message || enhErr);
    reportCore.enhancements = reportCore.enhancements || {};
  }

  await cacheService.set(
    meritReportCacheNamespace(institutionId),
    meritCacheParts,
    reportCore,
    MERIT_REPORT_CACHE_TTL_SECONDS
  );
  return reportCore;
  } catch (err) {
    throw err;
  }
}

/** Strip heavy analytics before JSON transport; keep marks maps for screen/PDF parity. */
function compactMeritReportForApi(report) {
  if (!report || typeof report !== "object") return report;
  const slimSection = (sec) => ({
    grade: sec?.grade,
    rows: sec?.rows || [],
    learningAreas: sec?.learningAreas,
    laShort: sec?.laShort,
    laColumnGroups: sec?.laColumnGroups
  });
  return {
    ...report,
    fullMeritByGrade: (report.fullMeritByGrade || []).map(slimSection),
    meritByGrade: (report.meritByGrade || []).map(slimSection),
    enhancements: undefined,
    narratives: undefined,
    formativeAssessment: undefined,
    growthHistory: undefined,
    laGradeStreamAnalysis: undefined
  };
}

module.exports = {
  buildInstitutionMeritReport,
  compactMeritReportForApi,
  persistMeritDocumentSerial,
  loadMarksFromWorkflowBatch,
  bandFromPct,
  band8FromPct,
  meritPointsFromBand8,
  meritPointsFromPct,
  buildReportTitle,
  learningAreasForGrade,
  compareGradesMeritDesc,
  buildLaStreamMeansTable,
  clampMarkMean,
  JOEL_OMINO_CODE,
  resolveReportParams,
  invalidateInstitutionMeritReportCache,
  loadInstitutionSignatories,
  buildSignatures
};
