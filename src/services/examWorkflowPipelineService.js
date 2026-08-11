"use strict";

const crypto = require("crypto");
const {
  parseEatMs,
  eatNowMs
} = require("../utils/kenyaTime");
const {
  buildPrefixedBatchNumber,
  fetchInstitutionCode,
  nextInstitutionPrefixedSeq,
  assignBatchNumber,
  formatTermCode
} = require("../utils/batchNumberFormat");
const {
  computeSubjectStreamMean
} = require("../utils/marksMeanCalculation");
const { sqlMarkFilled, isSpecialMarkCode: isFilledSpecialCode, markRecordFilled } = require("../utils/examMarksSpecialCodes");
const curriculumSvc = require("./examPlanningCurriculumService");
const { listSessions } = require("./examPlanningSessionService");
const paperSvc = require("./examPaperGenerationService");
const { learningAreasForGrade, invalidateInstitutionMeritReportCache } = require("./institutionMeritReportService");
const { scheduleMeritReportPrewarm } = require("./assessmentAcademic/reports/provisionalMeritListService");
const { getCached } = require("../utils/getCached");
const redisService = require("./redisService");
const meritListReportSvc = require("./meritListService");
const institutionExamProfile = require("./institutionExamProfile");
const { sendOpsAlert } = require("./opsAlertService");
const { learnerPctFromGrandTotal } = require("./meritListCalculationService");
const { supersedeBatchSerials } = require("./meritDocumentSerialService");
const marksEntrySuspension = require("./marksEntrySuspensionService");
const examBatchScope = require("./assessmentAcademic/examBatchScopeService");
const {
  buildJoelMeritRow,
  getColumnGroups,
  resolveGroup,
  reconcileJoelCompositeMarksInMap,
  coalesceMarksMapAliases,
  isCompositePartEntryLa,
  areSameCompositePartLa,
  expandCompositePartQueryNames,
  canonicalCompositePartEntryLa,
  dropMirroredCompositePartMarks,
  partitionPhantomCompositePartMarks,
  isPhantomCompositePartMark,
  resolveJoelLaDisplayMark,
  laKeysMatch,
  pickSubjectMark,
  firstMark,
  SUBJECT_ALIASES,
  getCompositeEntryConfig,
  isSpecialMarkCode,
  normalizeDisplayPct,
  inferJoelGradeFromMarkKeys,
  stripLegacyJoelFlatSubjectKeys,
  gradeNum: joelGradeNum
} = require("./joelOminoLearningAreaGroups");
const {
  buildMarksEntryAuthorizationEmail,
  buildExamEntryWindowOpenedBroadcastEmail,
  buildExamEntryWindowClosedBroadcastEmail,
  buildExamEntryWindowDeadlineReminderEmail,
  formatEntryDateTimeEAT,
  normalizeEntryDatetime
} = require("./emailTemplateService");
const { resolveCanonicalStaffName, findUserForProfile, resolveStaffContactEmail } = require("./institutionStaffIdentitySyncService");
const { syncFromLearnerRegistry } = require("./institutionLearnerIdentitySyncService");
const cacheService = require("./cacheService");
const {
  gradeMatchVariants,
  gradesEquivalent,
  standardizeGradeLabel,
  buildGradeColumnWhere,
  buildGradeColumnWhereGradeOnly,
  buildGradeJoinWhere,
  buildStreamColumnWhere
} = require("../utils/gradeLabels");

const JOEL_OMINO_CODE = "042/CS/001";

async function isJoelInstitution(query, institutionId) {
  return institutionExamProfile.usesCompositeMerit(query, institutionId);
}

async function attachExamProfile(query, institutionId, payload) {
  const exam_profile = await institutionExamProfile.loadInstitutionExamProfile(query, institutionId);
  return { ...payload, exam_profile };
}

/** Standard competition ranking (1224): tied scores share rank; next rank skips. */
function assignCompetitionRanks(sorted, scoreFn) {
  const rankByIndex = new Map();
  let rank = 1;
  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && scoreFn(sorted[i]) !== scoreFn(sorted[i - 1])) {
      rank = i + 1;
    }
    rankByIndex.set(i, rank);
  }
  return rankByIndex;
}

function joelParentLearningAreas(grade) {
  const groups = getColumnGroups(grade || "Grade 9");
  return groups.map((g) => g.parentLa);
}

function resolveModerationLaScore(row, la, grade, joel) {
  if (!joel) {
    const sub = row.subjects?.[la];
    if (!sub) return null;
    const code = clean(sub?.special_code).toUpperCase();
    if (code === "X" || code === "Y" || code === "I") return null;
    const disp = String(sub?.display ?? "").trim();
    const dispUp = disp.toUpperCase();
    if (dispUp === "X" || dispUp === "Y" || dispUp === "I" || disp === "—" || disp === "-") return null;
    const raw = sub?.marks ?? (disp && disp !== "0" ? disp : null);
    if (raw == null || raw === "") return null;
    const score = Number(raw);
    return Number.isFinite(score) && score > 0 ? score : null;
  }
  const g = row.grade || grade || "Grade 7";
  const marks = learnerSubjectMarksFromModerationRow(row);
  const groups = getColumnGroups(g);
  const group = groups.find((grp) =>
    laKeysMatch(grp.parentLa, la) || laKeysMatch(grp.label, la) || laKeysMatch(grp.entryLabel, la)
  );
  if (!group) return null;
  const resolved = resolveGroup(marks, group, g);
  const val = resolved?.total;
  if (val === "Y" || val === "X" || val === "I") return null;
  if (typeof val === "number" && !Number.isNaN(val) && val > 0) return val;
  return null;
}

/** Learner overall mean for grade/stream averages (numeric only; Y/X learners excluded). */
function learnerNumericMeanForAggregate(l) {
  const m = l?.mean;
  return typeof m === "number" && Number.isFinite(m) ? m : null;
}

function resolveMeritListLearningAreas(learners, modGrade, batch, joel) {
  const grades = [...new Set((learners || []).map((l) => clean(l.grade || modGrade)).filter(Boolean))];
  if (joel && grades.length) {
    return [...new Set(grades.flatMap((g) => joelParentLearningAreas(g)))];
  }
  const batchLasRaw = (batch?.batch_json?.grade_memory?.learning_areas || batch?.batch_json?.learning_areas || [])
    .map((l) => l.learning_area || l.name)
    .filter(Boolean);
  const modLas = [];
  return batchLasRaw.length ? batchLasRaw : modLas;
}

function learnerSubjectMarksFromModerationRow(row) {
  const subjectMarks = {};
  Object.entries(row.subjects || {}).forEach(([la, sub]) => {
    const code = clean(sub?.special_code).toUpperCase();
    if (code === "X" || code === "Y" || code === "I") {
      subjectMarks[la] = code;
      return;
    }
    let raw = sub?.marks;
    if (raw == null || raw === "") {
      const disp = sub?.display;
      if (disp != null && disp !== "" && disp !== "0" && !["X", "Y", "I"].includes(String(disp).toUpperCase())) {
        raw = disp;
      }
    }
    if (raw != null && raw !== "" && !Number.isNaN(Number(raw))) subjectMarks[la] = Number(raw);
  });
  const grade = row.grade || "Grade 7";
  if (!Object.keys(subjectMarks).length) return subjectMarks;
  return reconcileJoelCompositeMarksInMap(coalesceMarksMapAliases(subjectMarks, grade), grade);
}

/** Totals and mean from parent learning areas that actually have marks posted (component parts excluded). */
function moderationStatsFromRow(row, grade, joel) {
  const g = row.grade || grade || "Grade 7";
  if (joel) {
    const subjectMarks = learnerSubjectMarksFromModerationRow(row);
    const joelRow = buildJoelMeritRow(subjectMarks, g);
    const total = joelRow.grandTotal;
    const mean = joelRow.meanPct;
    const sat = Number(joelRow.satLaCount || 0);
    if (total === "Y" || mean === "Y" || joelRow.hasCancelled) {
      return { total: "Y", enteredCount: 0, mean: "Y", percentage: "Y" };
    }
    if (total === "X" && mean === "X" && sat === 0) {
      return { total: "X", enteredCount: 0, mean: "X", percentage: "X" };
    }
    if (typeof total === "number" && !Number.isNaN(total) && sat > 0) {
      const meanNum = typeof mean === "number" && !Number.isNaN(mean)
        ? Math.round(mean * 10) / 10
        : Math.round((total / sat) * 10) / 10;
      return { total, enteredCount: sat, mean: meanNum, percentage: meanNum };
    }
    return { total: 0, enteredCount: 0, mean: 0, percentage: 0 };
  }
  const parentLas = learningAreasForGrade(g);
  let hasY = false;
  let grandTotal = 0;
  let curriculumCount = 0;
  let satLaCount = 0;
  parentLas.forEach((la) => {
    const sub = row.subjects?.[la];
    const code = clean(sub?.special_code).toUpperCase();
    const disp = String(sub?.display || "").trim().toUpperCase();
    if (code === "Y" || disp === "Y") {
      hasY = true;
      return;
    }
    curriculumCount += 1;
    let raw = sub?.marks;
    if (raw == null || raw === "") {
      if (disp != null && disp !== "" && disp !== "0" && disp !== "X") raw = disp;
    }
    if (code === "X" || disp === "X" || code === "I" || disp === "I" || raw == null || raw === "") return;
    const val = Number(raw);
    if (Number.isNaN(val) || val < 0) return;
    grandTotal += val;
    if (val > 0) satLaCount += 1;
  });
  if (hasY) {
    return { total: "Y", enteredCount: 0, mean: "Y", percentage: "Y" };
  }
  if (!curriculumCount) {
    return { total: 0, enteredCount: 0, mean: 0, percentage: 0 };
  }
  const allX = parentLas.every((la) => {
    const sub = row.subjects?.[la];
    const code = clean(sub?.special_code).toUpperCase();
    return code === "X" || String(sub?.display || "").toUpperCase() === "X";
  });
  if (allX && !satLaCount) {
    return { total: "X", enteredCount: 0, mean: "X", percentage: "X" };
  }
  const pct = learnerPctFromGrandTotal(grandTotal, curriculumCount);
  return {
    total: grandTotal,
    enteredCount: satLaCount,
    mean: pct,
    percentage: pct
  };
}

/** Numeric sort key: Y last, X next-to-last, numeric totals by score (X with partial marks ranks normally). */
function moderationLearnerRankScore(r) {
  const t = r?.total;
  const m = r?.mean;
  if (t === "Y" || m === "Y") return Number.NEGATIVE_INFINITY;
  if (typeof t === "number" && Number.isFinite(t)) return t;
  const n = Number(t);
  if (Number.isFinite(n)) return n;
  if (t === "X" || m === "X") return Number.NEGATIVE_INFINITY + 1;
  return Number.NEGATIVE_INFINITY + 2;
}

function compareModerationLearners(a, b) {
  const diff = moderationLearnerRankScore(b) - moderationLearnerRankScore(a);
  if (diff !== 0) return diff;
  const mb = typeof b.mean === "number" ? b.mean : Number(b.mean);
  const ma = typeof a.mean === "number" ? a.mean : Number(a.mean);
  if (Number.isFinite(mb) && Number.isFinite(ma) && mb !== ma) return mb - ma;
  return String(a.learner_name || "").localeCompare(String(b.learner_name || ""));
}

function moderationAchievementFromPosted(posted) {
  if (posted.percentage === "Y" || posted.mean === "Y") return "Y";
  if (posted.percentage === "X" || posted.mean === "X") return "X";
  return cbcBandFromPercent(posted.percentage);
}

/** Sum learner totals for exam_moderation_batches.total_marks (DECIMAL column — never string-concat). */
function safeSumLearnerTotals(learners = []) {
  return (learners || []).reduce((sum, row) => {
    const val = Number(row?.total);
    return Number.isFinite(val) ? sum + val : sum;
  }, 0);
}

function gradeNumFromLabel(grade) {
  const m = String(grade || "").match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

function clean(v) {
  if (v == null) return "";
  return String(v).trim();
}

function normalizePersonNameUpper(v) {
  const s = clean(v);
  return s ? s.toUpperCase() : "";
}

function normalizeLearnerNameFields(row) {
  if (!row || typeof row !== "object") return row;
  const out = { ...row };
  if (out.learner_name != null) out.learner_name = normalizePersonNameUpper(out.learner_name) || out.learner_name;
  if (out.full_name != null) out.full_name = normalizePersonNameUpper(out.full_name) || out.full_name;
  return out;
}

function learnerActiveSql(alias = "") {
  const p = alias ? `${alias}.` : "";
  return `(${p}status IS NULL OR ${p}status = '' OR LOWER(${p}status) IN ('active', 'in session', 'in_session', 'continuing'))`;
}

const JOEL_OMINO_STREAMS_FOUR = Object.freeze(["Blue", "Orange", "Violet", "Yellow"]);
const JOEL_OMINO_STREAMS_THREE = Object.freeze(["Orange", "Violet", "Yellow"]);

async function isJoelOminoInstitution(query, institutionId) {
  const profile = await institutionExamProfile.loadInstitutionExamProfile(query, institutionId);
  return Boolean(profile.stream_bands);
}

function joelOminoStreamsForGrade(grade) {
  const n = joelGradeNum(grade);
  if (n >= 7 && n <= 9) return [...JOEL_OMINO_STREAMS_FOUR];
  if (n >= 1 && n <= 6) return [...JOEL_OMINO_STREAMS_THREE];
  return [];
}

function normalizeJoelOminoStreamsForGrade(grade, streams = [], opts = {}) {
  if (opts.examProfile?.stream_bands) {
    return institutionExamProfile.normalizeStreamsForGrade(opts.examProfile, grade, streams);
  }
  const cleaned = [...new Set((streams || []).map((s) => clean(s)).filter(Boolean))];
  if (opts.isJoel === false) return cleaned.sort((a, b) => a.localeCompare(b));
  const n = joelGradeNum(grade);
  const defaults = joelOminoStreamsForGrade(grade);
  const filtered = cleaned.filter((s) => !(n >= 1 && n <= 6 && s.toLowerCase() === "blue"));
  if (!defaults.length) return filtered.sort((a, b) => a.localeCompare(b));
  if (!filtered.length) return [...defaults];
  return [...new Set([...defaults, ...filtered])].sort((a, b) => a.localeCompare(b));
}

async function loadBatchForManualEdit(query, institutionId, body = {}) {
  const batchId = Number(body.batch_id) || 0;
  const batchNumber = clean(body.editing_batch_number || body.batch_number);
  if (!batchId && !batchNumber) return null;
  if (batchNumber) {
    const byNumber = await query(
      `SELECT * FROM exam_batch_numbers
       WHERE institution_id = ? AND batch_number = ? AND status != 'archived'
       LIMIT 1`,
      [institutionId, batchNumber]
    ).catch(() => []);
    if (byNumber[0]) return mapRow(byNumber[0]);
  }
  if (batchId) {
    const byId = await query(
      `SELECT * FROM exam_batch_numbers
       WHERE institution_id = ? AND id = ? AND status != 'archived'
       LIMIT 1`,
      [institutionId, batchId]
    ).catch(() => []);
    if (byId[0]) return mapRow(byId[0]);
  }
  return null;
}

async function listStreamsForGrade(query, institutionId, grade = "") {
  const resolvedGrade = clean(grade);
  const allGrades = /^all$/i.test(resolvedGrade);
  const variants = allGrades ? [] : gradeMatchVariants(resolvedGrade);
  const streams = new Set();

  try {
    const instParams = [institutionId];
    let instSql = `SELECT DISTINCT stream_name FROM institution_streams
      WHERE institution_id = ? AND COALESCE(is_active, 1) = 1`;
    if (variants.length) {
      const placeholders = variants.map(() => "?").join(", ");
      instSql += ` AND (grade_or_form IN (${placeholders}) OR grade_or_form IS NULL OR grade_or_form = '')`;
      instParams.push(...variants);
    }
    instSql += ` ORDER BY stream_name LIMIT 100`;
    const instRows = await query(instSql, instParams);
    instRows.forEach((r) => {
      const name = clean(r.stream_name);
      if (name) streams.add(name);
    });
  } catch (_) {
    /* institution_streams optional */
  }

  try {
    const learnerParams = [institutionId];
    let learnerSql = `SELECT DISTINCT stream FROM learners
      WHERE institution_id = ? AND ${learnerActiveSql()}
      AND stream IS NOT NULL AND stream != ''`;
    if (variants.length) {
      const placeholders = variants.map(() => "?").join(", ");
      learnerSql += ` AND (grade IN (${placeholders}) OR form_name IN (${placeholders}))`;
      learnerParams.push(...variants, ...variants);
    }
    learnerSql += ` ORDER BY stream LIMIT 100`;
    const learnerRows = await query(learnerSql, learnerParams);
    learnerRows.forEach((r) => {
      const name = clean(r.stream);
      if (name) streams.add(name);
    });
  } catch (_) {
    /* keep institution_streams only */
  }

  let out = [...streams].sort((a, b) => a.localeCompare(b));
  if (!allGrades && resolvedGrade && await isJoelOminoInstitution(query, institutionId)) {
    out = normalizeJoelOminoStreamsForGrade(resolvedGrade, out, { isJoel: true });
  }
  return out;
}

function parseJson(val, fallback = null) {
  if (val == null) return fallback;
  if (typeof val === "object") return val;
  try {
    return JSON.parse(val);
  } catch (_) {
    return fallback;
  }
}

function jsonStr(obj) {
  return JSON.stringify(obj == null ? {} : obj);
}

function mapRow(row) {
  if (!row) return null;
  const out = { ...row };
  if (row.mapping_json != null) out.mapping_json = parseJson(row.mapping_json, {});
  if (row.batch_json != null) out.batch_json = parseJson(row.batch_json, {});
  if (row.schedule_json != null) out.schedule_json = parseJson(row.schedule_json, {});
  if (row.plan_json != null) out.plan_json = parseJson(row.plan_json, {});
  if (row.grades_json != null) out.grades_json = parseJson(row.grades_json, []);
  if (row.streams_json != null) out.streams_json = parseJson(row.streams_json, []);
  if (row.learning_areas_json != null) out.learning_areas_json = parseJson(row.learning_areas_json, []);
  if (row.papers_json != null) out.papers_json = parseJson(row.papers_json, []);
  if (row.metadata_json != null) out.metadata_json = parseJson(row.metadata_json, {});
  if (row.marks_json != null) out.marks_json = compactModerationMarksJson(parseJson(row.marks_json, {}));
  if (row.list_json != null) out.list_json = parseJson(row.list_json, {});
  return out;
}

function compactModerationMarksJson(marksJson) {
  if (!marksJson || !Array.isArray(marksJson.learners)) return marksJson || { learners: [] };
  return {
    ...marksJson,
    learners: marksJson.learners.map((learner) => {
      const subjects = {};
      Object.entries(learner.subjects || {}).forEach(([la, sub]) => {
        const code = clean(sub?.special_code).toUpperCase();
        if (code === "X" || code === "Y") {
          subjects[la] = sub;
          return;
        }
        const val = sub?.marks;
        if (val != null && val !== "" && !Number.isNaN(Number(val))) {
          subjects[la] = sub;
        }
      });
      return { ...learner, subjects };
    })
  };
}

const moderationProcessState = new Map();
const MODERATION_LIST_CACHE_MS = 15000;
const MODERATION_PROCESS_DEBOUNCE_MS = 45000;
const MARKS_ENTRY_CACHE_TTL_SECONDS = Math.max(30, Number(process.env.MARKS_ENTRY_CACHE_TTL_SECONDS || 90));
const SKIP_MODERATION_ON_MARKS_SAVE = process.env.IMIS_SKIP_MODERATION_ON_SAVE === "1";

const ENTRY_AUTH_LIST_CACHE_MS = 15000;
const learnerScopeCache = new Map();
const LEARNER_SCOPE_CACHE_MS = 30000;

function moderationCacheKey(institutionId, batchId) {
  return `${institutionId}:${batchId || "all"}`;
}

function entryAuthCacheKey(institutionId, batchId) {
  return `${institutionId}:${batchId || "all"}`;
}

function invalidateEntryAuthListCache(institutionId, batchId) {
  void cacheService.del("exam_entry_auth", { institutionId, batchId: batchId || null });
  void cacheService.del("exam_entry_auth", { institutionId, batchId: "all" });
}

function invalidateModerationListCache(institutionId, batchId) {
  void cacheService.del("exam_moderation", { institutionId, batchId: batchId || null });
  void cacheService.del("exam_moderation", { institutionId, batchId: "all" });
}

function invalidateMarksEntryCache() {
  void cacheService.delPrefix("marks_entry");
}

/** One canonical moderation row per batch — duplicate grade rows caused stale 1949-learner snapshots to win over fresh data. */
async function saveModerationSnapshot(query, institutionId, batchId, batchGrade, marksJson, totalMarks, userId) {
  const grade = clean(batchGrade) || "All";
  const checksum = computeModerationChecksum(marksJson);
  await query(
    `DELETE FROM exam_moderation_batches WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  ).catch(() => null);
  try {
    await query(
      `INSERT INTO exam_moderation_batches (institution_id, batch_id, grade, marks_json, moderation_checksum, total_marks, status, processed_by, processed_at)
       VALUES (?,?,?,?,?,?,?,?,NOW())`,
      [institutionId, batchId, grade, jsonStr(marksJson), checksum, totalMarks, "processed", userId]
    );
  } catch (err) {
    if (!String(err?.message || "").includes("moderation_checksum")) throw err;
    await query(
      `INSERT INTO exam_moderation_batches (institution_id, batch_id, grade, marks_json, total_marks, status, processed_by, processed_at)
       VALUES (?,?,?,?,?,?,?,NOW())`,
      [institutionId, batchId, grade, jsonStr(marksJson), totalMarks, "processed", userId]
    );
  }
  invalidateModerationListCache(institutionId, batchId);
  return { moderation_checksum: checksum };
}

function invalidateMeritReportCache(institutionId, batchId) {
  void invalidateInstitutionMeritReportCache(institutionId);
  if (batchId) scheduleMeritReportPrewarm(institutionId, batchId);
}

function meritSnapshotCacheKey(institutionId, batchId) {
  return `merit-snapshot:${Number(institutionId)}:${Number(batchId)}`;
}

async function invalidateMeritSnapshotCache(institutionId, batchId) {
  if (!institutionId || !batchId) return;
  await redisService.del(meritSnapshotCacheKey(institutionId, batchId)).catch(() => {});
}

/** Server-side merit snapshot — replaces client buildFromMeritListJson on tab open. */
async function buildMeritSnapshot(query, institutionId, batchId, userId, opts = {}) {
  const bid = Number(batchId || 0);
  if (!bid) return { error: "batch_id required.", status: 400 };
  const forceFresh = Boolean(opts.fresh);
  const cacheKey = meritSnapshotCacheKey(institutionId, bid);

  const compute = async () => {
    const batch = await getBatch(query, institutionId, bid);
    if (!batch) return { error: "Batch not found.", status: 404 };

    let listJson = null;
    let generatedAt = null;
    const stored = await getMeritList(query, institutionId, bid);
    if (stored?.list_json?.entries?.length) {
      listJson = stored.list_json;
      generatedAt = stored.generated_at || listJson.generated_at || null;
    } else {
      const modRows = await listModeration(query, institutionId, bid);
      const mod = modRows.find((m) => m.marks_json?.learners?.length) || modRows[0];
      if (mod?.marks_json?.learners?.length) {
        listJson = {
          batch_id: bid,
          generated_at: mod.processed_at || new Date().toISOString(),
          entries: mod.marks_json.learners.map((l, i) => ({
            position: l.position || i + 1,
            learner_id: l.learner_id || l.id,
            learner_name: l.learner_name,
            grade: l.grade,
            stream: l.stream,
            mean: l.mean,
            total: l.total,
            cbc_band: l.cbc_band || l.achievement_level,
            subject_scores: l.subjects || l.subject_scores || {}
          })),
          learning_areas: mod.marks_json.learning_areas || []
        };
        generatedAt = listJson.generated_at;
      } else if (opts.allowGenerate) {
        const gen = await generateMeritList(query, institutionId, bid, userId);
        if (gen?.error) return { error: gen.error, status: gen.status || 400, list_json: null, report: null };
        listJson = gen.list_json;
        generatedAt = listJson?.generated_at || new Date().toISOString();
      }
    }

    let report = null;
    if (opts.includeReport && listJson?.entries?.length) {
      report = await meritListReportSvc.generate(query, institutionId, {
        level: "institution",
        grade: batch.grade && !/^all$/i.test(String(batch.grade)) ? batch.grade : null,
        stream: null
      }, {
        batch_number: batch.batch_number,
        batch_id: bid,
        fresh: false
      }).catch(() => null);
      if (report?.error) report = null;
    }

    return {
      batch_id: bid,
      batch_number: batch.batch_number,
      list_json: listJson,
      report,
      generated_at: generatedAt || new Date().toISOString(),
      source: "snapshot",
      entry_count: listJson?.entries?.length || 0
    };
  };

  if (forceFresh) {
    await invalidateMeritSnapshotCache(institutionId, bid);
    return compute();
  }
  return getCached(cacheKey, compute, 300);
}

let _examMarksManualOverrideCol = null;
async function examMarksHasManualOverride(query) {
  if (_examMarksManualOverrideCol != null) return _examMarksManualOverrideCol;
  try {
    const rows = await query(
      `SELECT COUNT(*) AS c FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name = 'exam_marks_records' AND column_name = 'manual_override'`
    );
    _examMarksManualOverrideCol = Number(rows?.[0]?.c || 0) > 0;
  } catch (_) {
    _examMarksManualOverrideCol = false;
  }
  return _examMarksManualOverrideCol;
}

/** Rebuild moderation without silently losing the write under lock contention (skipped run leaves a stale snapshot). */
async function processModerationEnsured(query, institutionId, batchId, userId, attempts = 4) {
  let res = await processModeration(query, institutionId, batchId, {}, userId);
  for (let i = 0; res && res.skipped && i < attempts; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    res = await processModeration(query, institutionId, batchId, {}, userId);
  }
  return res;
}

function scheduleProcessModeration(query, institutionId, batchId, body, userId, opts = {}) {
  const key = moderationCacheKey(institutionId, batchId);
  const immediate = Boolean(opts.immediate);
  const delayMs = immediate ? 0 : MODERATION_PROCESS_DEBOUNCE_MS;
  const st = moderationProcessState.get(key) || { timer: null, running: false, pending: false };

  if (st.running && !immediate) {
    st.pending = true;
    moderationProcessState.set(key, st);
    return;
  }

  if (st.timer) clearTimeout(st.timer);

  const run = async () => {
    const active = moderationProcessState.get(key) || {};
    active.timer = null;
    active.pending = false;
    moderationProcessState.set(key, active);
    try {
      invalidateModerationListCache(institutionId, batchId);
      const modResult = await processModeration(query, institutionId, batchId, body || {}, userId);
      invalidateModerationListCache(institutionId, batchId);
      if (
        modResult
        && !modResult.skipped
        && !modResult.error
        && process.env.IMIS_SKIP_AUTO_MERIT_REGEN !== "1"
      ) {
        await generateMeritList(query, institutionId, batchId, userId).catch((err) => {
          console.error("[generateMeritList] auto-regen after moderation failed:", err?.message || err);
          void sendOpsAlert("merit_cascade", "Merit list auto-regeneration failed after moderation", {
            institutionId,
            batchId,
            userId,
            error: err?.message || String(err)
          });
        });
      }
    } catch (err) {
      console.error("[processModeration] scheduled run failed:", err?.message || err);
      void sendOpsAlert("moderation_cascade", "Scheduled moderation run failed", {
        institutionId,
        batchId,
        userId,
        error: err?.message || String(err)
      });
    } finally {
      const fin = moderationProcessState.get(key) || {};
      if (fin.pending) {
        fin.pending = false;
        moderationProcessState.set(key, fin);
        scheduleProcessModeration(query, institutionId, batchId, body, userId, { immediate: true });
      } else {
        moderationProcessState.set(key, fin);
      }
    }
  };

  if (delayMs <= 0) {
    setImmediate(run);
  } else {
    st.timer = setTimeout(run, delayMs);
    moderationProcessState.set(key, st);
  }
}

async function getInstitutionLevel(query, institutionId) {
  try {
    const rows = await query(
      `SELECT institution_level, category, category_code FROM institutions WHERE id = ? LIMIT 1`,
      [institutionId]
    );
    const r = rows[0];
    if (!r) return "";
    return clean(r.institution_level || r.category_code || r.category);
  } catch (_) {
    return "";
  }
}

const cbcLibrary = require("../config/cbcLibrary");

function gradesForInstitution(institutionLevel) {
  const code = cbcLibrary.normalizeInstitutionLevelCode(institutionLevel, institutionLevel);
  const grades = cbcLibrary.getGradesForInstitutionLevelCode(code);
  if (grades?.length) return grades;
  const cms = cbcLibrary.getGradesForInstitutionLevelCode("CMS");
  if (cms?.length) return cms;
  return allSystemGrades().length ? allSystemGrades() : ["Grade 7", "Grade 8", "Grade 9"];
}

function allSystemGrades() {
  const { CBC_LEVELS } = require("../config/constants");
  const grades = [];
  (CBC_LEVELS || []).forEach((level) => {
    (level.grades || []).forEach((g) => grades.push(g));
  });
  return [...new Set(grades)];
}

function getIncludedStrandGrades(grade) {
  const m = String(grade || "").match(/Grade\s*(\d+)/i);
  const n = m ? parseInt(m[1], 10) : 0;
  if (n >= 9) return ["Grade 7", "Grade 8", "Grade 9"];
  if (n >= 8) return ["Grade 7", "Grade 8"];
  if (n >= 7) return ["Grade 7"];
  return [clean(grade)].filter(Boolean);
}

function gradeMatchesAllowed(resolvedGrade, allowedGrades) {
  if (!resolvedGrade) return true;
  if (/^all$/i.test(resolvedGrade)) return true;
  if (allowedGrades.includes(resolvedGrade)) return true;
  const target = new Set(gradeMatchVariants(resolvedGrade));
  return allowedGrades.some((g) => target.has(g) || gradeMatchVariants(g).some((v) => target.has(v)));
}

function isAllGradeValue(value) {
  return /^all$/i.test(clean(value));
}

function isSelectedGradesValue(value) {
  return /^(__selected__|selected)$/i.test(clean(value));
}

function mergeEntriesIntoLearningAreaMap(learningAreaMap, entries, resolvedGrade, includedStrandGrades) {
  const laNamesFromGrade = new Set(entries.map((e) => clean(e.learning_area)).filter(Boolean));
  entries.forEach((e) => {
    const la = clean(e.learning_area);
    if (!la) return;
    if (laNamesFromGrade.size && !laNamesFromGrade.has(la)) return;
    const entryGrade = clean(e.grade) || clean(e.form_name) || resolvedGrade;
    if (includedStrandGrades.length && !includedStrandGrades.includes(entryGrade)) return;
    const mapKey = isAllGradeValue(resolvedGrade) ? `${entryGrade}::${la}` : la;
    if (!learningAreaMap.has(mapKey)) {
      learningAreaMap.set(mapKey, {
        learning_area: la,
        grade: entryGrade,
        strands: new Map(),
        has_strands: false
      });
    }
    const bucket = learningAreaMap.get(mapKey);
    const strand = clean(e.strand) || "—";
    const strandKey = `${entryGrade}::${strand}`;
    if (!bucket.strands.has(strandKey)) {
      bucket.strands.set(strandKey, { strand, grade: entryGrade, sub_strands: [] });
    }
    const ss = clean(e.sub_strand);
    if (ss && !bucket.strands.get(strandKey).sub_strands.includes(ss)) {
      bucket.strands.get(strandKey).sub_strands.push(ss);
    }
    if (strand && strand !== "—") bucket.has_strands = true;
  });
}

function finalizeLearningAreasFromMap(learningAreaMap, resolvedGrade) {
  const gradeLasAllowed = isAllGradeValue(resolvedGrade)
    ? null
    : new Set((cbcLibrary.getLearningAreasForGrade(resolvedGrade) || []).map((x) => clean(x).toLowerCase()));

  return [...learningAreaMap.values()]
    .map((la) => ({
      learning_area: la.learning_area,
      grade: la.grade || resolvedGrade,
      has_strands: la.has_strands,
      strands: [...la.strands.values()]
        .filter((s) => clean(s.strand) && clean(s.strand) !== "—")
        .map((s) => ({
          strand: s.strand,
          grade: s.grade || la.grade || resolvedGrade,
          sub_strands: s.sub_strands
        }))
    }))
    .map((la) => ({
      ...la,
      has_strands: la.has_strands && la.strands.length > 0
    }))
    .filter((la) => {
      if (!gradeLasAllowed || !gradeLasAllowed.size) return true;
      return gradeLasAllowed.has(clean(la.learning_area).toLowerCase());
    })
    .sort((a, b) => {
      const ga = String(a.grade || "").localeCompare(String(b.grade || ""));
      if (ga !== 0) return ga;
      return a.learning_area.localeCompare(b.learning_area);
    });
}

async function buildAllGradesLearningAreas(query, institutionId, institutionGrades, filters = {}) {
  const learningAreaMap = new Map();
  for (const g of institutionGrades) {
    const entries = await curriculumSvc.listEntries(query, institutionId, {
      grade: g,
      exam_registered: filters.exam_registered !== false ? "1" : undefined
    }).catch(() => []);
    const gradeLasAllowed = new Set(
      (cbcLibrary.getLearningAreasForGrade(g) || []).map((x) => clean(x).toLowerCase())
    );
    const filteredEntries = entries.filter((e) => {
      const la = clean(e.learning_area).toLowerCase();
      if (!la) return false;
      if (!gradeLasAllowed.size) return true;
      return gradeLasAllowed.has(la);
    });
    mergeEntriesIntoLearningAreaMap(learningAreaMap, filteredEntries, "All", [g]);
  }
  return finalizeLearningAreasFromMap(learningAreaMap, "All");
}

async function getCurriculumContext(query, institutionId, grade, filters = {}) {
  const institutionLevel = await getInstitutionLevel(query, institutionId);
  const gradeIsAll =
    isAllGradeValue(grade) ||
    isAllGradeValue(filters.grade) ||
    isSelectedGradesValue(grade) ||
    isSelectedGradesValue(filters.grade);
  const allGradesMode =
    gradeIsAll ||
    filters.all_grades === "1" ||
    filters.all_grades === true ||
    filters.all_grades === "true";
  const institutionGrades = gradesForInstitution(institutionLevel);
  let allowedGrades = allGradesMode ? institutionGrades : institutionGrades;
  const resolvedGrade = allGradesMode ? "All" : clean(grade) || allowedGrades[0] || "";
  if (!allGradesMode && resolvedGrade && !gradeMatchesAllowed(resolvedGrade, allowedGrades)) {
    if (gradeMatchesAllowed(resolvedGrade, allSystemGrades())) {
      allowedGrades = [...new Set([...allowedGrades, resolvedGrade])];
    } else {
      return {
        error: "Grade not available for this institution level.",
        status: 403,
        allowed_grades: allowedGrades,
        grades: allowedGrades
      };
    }
  }

  if (allGradesMode) {
    await curriculumSvc.backfillMissingLevelKeys(query, institutionId).catch(() => {});
    const autoSync = filters.auto_sync !== false && filters.auto_sync !== "0";
    if (autoSync) {
      const { seedJssCoreCurriculumForInstitution } = require("./jssCurriculumSeedService");
      await seedJssCoreCurriculumForInstitution(institutionId, { userId: filters.userId || null }).catch(() => ({}));
      await curriculumSvc.syncSystemEntries(query, institutionId, filters.userId || null).catch(() => {});
      await curriculumSvc.importCatalog(query, institutionId, filters.userId || null, 800).catch(() => {});
    }
    const learning_areas = await buildAllGradesLearningAreas(query, institutionId, institutionGrades, filters);
    const streams = await listStreamsForGrade(query, institutionId, "All");
    const sessions = await listSessions(query, institutionId, { min_status: "Approved" }).catch(() => []);
    const academicYears = [...new Set(sessions.map((s) => clean(s.academic_year)).filter(Boolean))];
    if (!academicYears.length) academicYears.push("2024/2025", "2025/2026", "2026/2027");
    return attachExamProfile(query, institutionId, {
      institution_id: institutionId,
      institution_level: institutionLevel,
      institution_level_code: cbcLibrary.normalizeInstitutionLevelCode(institutionLevel, institutionLevel),
      level_key: "all",
      level_label: "All grades",
      grade: "All",
      grades: ["All", ...institutionGrades],
      allowed_grades: institutionGrades,
      all_grades_mode: true,
      academic_years: academicYears,
      learning_areas,
      streams,
      sessions: sessions.map((s) => ({
        id: s.id,
        examination_name: s.examination_name || s.session_name,
        academic_year: s.academic_year,
        term: s.term,
        status: s.status
      }))
    });
  }

  const lv = curriculumSvc.resolveLevelForGrade(resolvedGrade, filters.form_name);
  const entryFilters = {
    grade: resolvedGrade || undefined,
    level_key: filters.level_key || lv.key || undefined,
    exam_registered: filters.exam_registered !== false ? "1" : undefined
  };

  await curriculumSvc.backfillMissingLevelKeys(query, institutionId).catch(() => {});

  let entries = await curriculumSvc.listEntries(query, institutionId, entryFilters);
  const includedStrandGrades = getIncludedStrandGrades(resolvedGrade);
  let strandEntries = [...entries];
  if (includedStrandGrades.length > 1) {
    for (const g of includedStrandGrades) {
      if (g === resolvedGrade) continue;
      const extra = await curriculumSvc.listEntries(query, institutionId, {
        grade: g,
        exam_registered: entryFilters.exam_registered
      }).catch(() => []);
      strandEntries = strandEntries.concat(extra);
    }
  }
  const autoSync = filters.auto_sync !== false && filters.auto_sync !== "0";
  if (autoSync) {
    const { seedJssCoreCurriculumForInstitution } = require("./jssCurriculumSeedService");
    const seeded = await seedJssCoreCurriculumForInstitution(institutionId, { userId: filters.userId || null }).catch(() => ({}));
    if (!entries.length) {
      await curriculumSvc.syncSystemEntries(query, institutionId, filters.userId || null).catch(() => {});
      await curriculumSvc.importCatalog(query, institutionId, filters.userId || null, 800).catch(() => {});
      await curriculumSvc.backfillMissingLevelKeys(query, institutionId).catch(() => {});
    }
    if (!entries.length || Number(seeded?.insertedCurriculumEntries || 0) > 0) {
      entries = await curriculumSvc.listEntries(query, institutionId, entryFilters);
      strandEntries = [...entries];
      for (const g of includedStrandGrades) {
        if (g === resolvedGrade) continue;
        const extra = await curriculumSvc.listEntries(query, institutionId, {
          grade: g,
          exam_registered: entryFilters.exam_registered
        }).catch(() => []);
        strandEntries = strandEntries.concat(extra);
      }
    }
  }

  const laNamesFromGrade = new Set(
    entries.map((e) => clean(e.learning_area)).filter(Boolean)
  );
  const learningAreaMap = new Map();
  strandEntries.forEach((e) => {
    const la = clean(e.learning_area);
    if (!la) return;
    if (laNamesFromGrade.size && !laNamesFromGrade.has(la)) return;
    const entryGrade = clean(e.grade) || clean(e.form_name) || resolvedGrade;
    if (!includedStrandGrades.includes(entryGrade)) return;
    if (!learningAreaMap.has(la)) {
      learningAreaMap.set(la, { learning_area: la, strands: new Map(), has_strands: false });
    }
    const bucket = learningAreaMap.get(la);
    const strand = clean(e.strand) || "—";
    const strandKey = `${entryGrade}::${strand}`;
    if (!bucket.strands.has(strandKey)) {
      bucket.strands.set(strandKey, { strand, grade: entryGrade, sub_strands: [] });
    }
    const ss = clean(e.sub_strand);
    if (ss && !bucket.strands.get(strandKey).sub_strands.includes(ss)) {
      bucket.strands.get(strandKey).sub_strands.push(ss);
    }
    if (strand && strand !== "—") bucket.has_strands = true;
  });

  if (!learningAreaMap.size) {
    entries.forEach((e) => {
      const la = clean(e.learning_area);
      if (!la) return;
      if (!learningAreaMap.has(la)) {
        learningAreaMap.set(la, { learning_area: la, strands: new Map(), has_strands: false });
      }
      const bucket = learningAreaMap.get(la);
      const strand = clean(e.strand) || "—";
      const entryGrade = clean(e.grade) || clean(e.form_name) || resolvedGrade;
      const strandKey = `${entryGrade}::${strand}`;
      if (!bucket.strands.has(strandKey)) {
        bucket.strands.set(strandKey, { strand, grade: entryGrade, sub_strands: [] });
      }
      const ss = clean(e.sub_strand);
      if (ss && !bucket.strands.get(strandKey).sub_strands.includes(ss)) {
        bucket.strands.get(strandKey).sub_strands.push(ss);
      }
      if (strand && strand !== "—") bucket.has_strands = true;
    });
  }

  const gradeLasAllowed = new Set(
    (cbcLibrary.getLearningAreasForGrade(resolvedGrade) || []).map((x) => clean(x).toLowerCase())
  );

  let learning_areas = [...learningAreaMap.values()].map((la) => ({
    learning_area: la.learning_area,
    has_strands: la.has_strands,
    strands: [...la.strands.values()]
      .filter((s) => clean(s.strand) && clean(s.strand) !== "—")
      .map((s) => ({
        strand: s.strand,
        grade: s.grade || resolvedGrade,
        sub_strands: s.sub_strands
      }))
  })).map((la) => ({
    ...la,
    has_strands: la.has_strands && la.strands.length > 0
  })).filter((la) => {
    if (!gradeLasAllowed.size) return true;
    return gradeLasAllowed.has(clean(la.learning_area).toLowerCase());
  }).sort((a, b) => a.learning_area.localeCompare(b.learning_area));

  const streams = await listStreamsForGrade(query, institutionId, resolvedGrade);

  const sessions = await listSessions(query, institutionId, { min_status: "Approved" }).catch(() => []);

  const academicYears = [...new Set(sessions.map((s) => clean(s.academic_year)).filter(Boolean))];
  if (!academicYears.length) academicYears.push("2024/2025", "2025/2026", "2026/2027");

  return attachExamProfile(query, institutionId, {
    institution_id: institutionId,
    institution_level: institutionLevel,
    institution_level_code: cbcLibrary.normalizeInstitutionLevelCode(institutionLevel, institutionLevel),
    level_key: lv.key,
    level_label: lv.label,
    grade: resolvedGrade,
    grades: allowedGrades,
    all_grades_mode: allGradesMode,
    academic_years: academicYears,
    learning_areas,
    streams,
    sessions: sessions.map((s) => ({
      id: s.id,
      examination_name: s.examination_name || s.session_name,
      academic_year: s.academic_year,
      term: s.term,
      status: s.status
    }))
  });
}

async function listMappings(query, institutionId, filters = {}) {
  const params = [institutionId];
  let sql = `SELECT * FROM exam_assessment_mappings WHERE institution_id = ? AND status != 'archived'`;
  if (filters.academic_year) {
    sql += ` AND academic_year = ?`;
    params.push(clean(filters.academic_year));
  }
  if (filters.term) {
    sql += ` AND term = ?`;
    params.push(clean(filters.term));
  }
  if (filters.grade) {
    sql += ` AND grade = ?`;
    params.push(clean(filters.grade));
  }
  if (filters.status) {
    sql += ` AND status = ?`;
    params.push(clean(filters.status));
  }
  sql += ` ORDER BY updated_at DESC LIMIT 500`;
  const rows = await query(sql, params).catch(() => []);
  return rows.map(mapRow);
}

async function saveMapping(query, institutionId, body, userId) {
  const academicYear = clean(body.academic_year);
  const term = clean(body.term);
  const examSession = clean(body.exam_session);
  const grade = clean(body.grade);
  if (!academicYear || !term || !examSession || !grade) {
    return { error: "academic_year, term, exam_session, and grade are required.", status: 400 };
  }

  const institutionLevel = clean(body.institution_level) || (await getInstitutionLevel(query, institutionId));
  const mappingJson = body.mapping_json || body.mapping || {};
  const learningAreas = mappingJson.learning_areas || [];
  const prefix = clean(body.exam_code_prefix) || `EX/${academicYear.replace(/\//g, "")}/${term.replace(/\s+/g, "")}/${grade.replace(/\s+/g, "")}`;

  learningAreas.forEach((la, idx) => {
    if (!la.exam_code) {
      const code = la.learning_area || la.name || `LA${idx + 1}`;
      la.exam_code = `${prefix}/${code.replace(/\s+/g, "").slice(0, 12).toUpperCase()}`;
    }
  });
  mappingJson.learning_areas = learningAreas;

  let id = Number(body.id || 0);
  if (!id) {
    const existingRows = await query(
      `SELECT id FROM exam_assessment_mappings
       WHERE institution_id = ? AND academic_year = ? AND term = ? AND exam_session = ? AND grade = ? AND status != 'archived'
       ORDER BY updated_at DESC LIMIT 1`,
      [institutionId, academicYear, term, examSession, grade]
    ).catch(() => []);
    if (existingRows[0]?.id) id = Number(existingRows[0].id);
  }

  if (id) {
    await query(
      `UPDATE exam_assessment_mappings SET academic_year=?, term=?, exam_session=?, grade=?, institution_level=?,
       mapping_json=?, exam_code_prefix=?, updated_by=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
      [academicYear, term, examSession, grade, institutionLevel, jsonStr(mappingJson), prefix, userId, id, institutionId]
    );
    return { id, status: "draft", mapping_json: mappingJson };
  }

  const result = await query(
    `INSERT INTO exam_assessment_mappings
     (institution_id, academic_year, term, exam_session, grade, institution_level, status, mapping_json, exam_code_prefix, created_by, updated_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [institutionId, academicYear, term, examSession, grade, institutionLevel, "draft", jsonStr(mappingJson), prefix, userId, userId]
  );
  return { id: result.insertId, status: "draft", mapping_json: mappingJson };
}

async function verifyMapping(query, institutionId, mappingId, userId) {
  const rows = await query(
    `SELECT * FROM exam_assessment_mappings WHERE id = ? AND institution_id = ? LIMIT 1`,
    [mappingId, institutionId]
  );
  if (!rows[0]) return { error: "Mapping not found.", status: 404 };
  const mapped = mapRow(rows[0]);
  const ctx = await getCurriculumContext(query, institutionId, mapped.grade);
  const warnings = [];
  (mapped.mapping_json?.learning_areas || []).forEach((la) => {
    if (la.enabled === false) return;
    const name = la.learning_area || la.name;
    const match = ctx.learning_areas.find((c) => c.learning_area === name);
    const selectedStrands = (la.strands || []).filter((s) => s.selected !== false);
    if (!match?.has_strands && !selectedStrands.length) {
      warnings.push({ learning_area: name, message: "No strands registered in curriculum database." });
    }
  });
  await query(
    `UPDATE exam_assessment_mappings SET status='verified', updated_by=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
    [userId, mappingId, institutionId]
  );
  return { id: mappingId, status: "verified", warnings, mapping: mapped };
}

async function confirmMapping(query, institutionId, mappingId, userId) {
  const rows = await query(
    `SELECT * FROM exam_assessment_mappings WHERE id = ? AND institution_id = ? AND status IN ('verified','draft') LIMIT 1`,
    [mappingId, institutionId]
  );
  if (!rows[0]) return { error: "Mapping not found or not verifiable.", status: 404 };
  await query(
    `UPDATE exam_assessment_mappings SET status='confirmed', updated_by=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
    [userId, mappingId, institutionId]
  );
  return { id: mappingId, status: "confirmed" };
}

async function deleteMapping(query, institutionId, mappingId, userId) {
  await query(
    `UPDATE exam_assessment_mappings SET status='archived', updated_by=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
    [userId, mappingId, institutionId]
  );
  return { id: mappingId, status: "archived" };
}

async function nextBatchSeq(query, institutionId, year, term, grade) {
  const pattern = `BN/${year}/${term}/${grade}/%`;
  const rows = await query(
    `SELECT batch_number FROM exam_batch_numbers WHERE institution_id = ? AND batch_number LIKE ? ORDER BY id DESC LIMIT 1`,
    [institutionId, pattern]
  ).catch(() => []);
  let seq = 1;
  if (rows[0]?.batch_number) {
    const parts = rows[0].batch_number.split("/");
    const last = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(last)) seq = last + 1;
  }
  return String(seq).padStart(3, "0");
}

function formatYearShort(academicYear) {
  const m = String(academicYear || "").match(/(\d{2,4})\s*[\/\-]\s*(\d{2,4})/);
  if (m) return `${m[1].slice(-2)}-${m[2].slice(-2)}`;
  const y = new Date().getFullYear();
  return `${String(y).slice(-2)}-${String(y + 1).slice(-2)}`;
}


function formatGradeCode(grade) {
  const g = clean(grade);
  if (!g || /^all$/i.test(g)) return "ALL";
  if (/^selected$/i.test(g)) return "SEL";
  const ladder = { "Play Group": "PG", PP1: "PP1", PP2: "PP2" };
  if (ladder[g]) return ladder[g];
  const m = g.match(/Grade\s*(\d+)/i);
  if (m) return m[1];
  const fm = g.match(/Form\s*(\d+)/i);
  if (fm) return fm[1];
  return g.replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase() || "G";
}

function formatSessionCode(session) {
  const s = String(session || "").toLowerCase();
  if (/head/.test(s)) return "HS";
  if (/end.*term|summative/.test(s)) return "ET";
  if (/mid/.test(s)) return "MT";
  if (/cat/.test(s)) return "CT";
  if (/mock/.test(s)) return "MK";
  if (/knec|joint/.test(s)) return "KN";
  if (/inter/.test(s)) return "IN";
  return s.split(/\s+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase()).join("").slice(0, 2) || "EX";
}

async function nextCompactBatchSeq(query, institutionId, prefix) {
  return nextInstitutionPrefixedSeq(query, institutionId, prefix);
}

async function assignManualBatchNumber(query, institutionId, scope = {}) {
  const assigned = await assignBatchNumber(query, institutionId, scope, {});
  if (assigned.error) return assigned;
  return assigned;
}

async function finalizeBatchNumber(query, institutionId, compactPrefix, seq) {
  const institutionCode = await fetchInstitutionCode(query, institutionId);
  const compact = `${compactPrefix}-${seq}`;
  return buildPrefixedBatchNumber(institutionCode, compact);
}

function buildCompactBatchNumber(mapped, enabledLas, streams, seq = "001") {
  const prefix = [
    formatYearShort(mapped.academic_year),
    formatTermCode(mapped.term),
    formatSessionCode(mapped.exam_session),
    formatGradeCode(mapped.grade)
  ].join("-");
  return `${prefix}-${seq}`;
}

function cbcBandFromPercent(pct) {
  const p = Number(pct) || 0;
  if (p >= 90) return "EE1";
  if (p >= 75) return "EE2";
  if (p >= 58) return "ME1";
  if (p >= 41) return "ME2";
  if (p >= 31) return "AE1";
  if (p >= 21) return "AE2";
  if (p >= 11) return "BE1";
  if (p >= 1) return "BE2";
  return "—";
}

function normalizeLaDuration(la) {
  const h = la.duration_hours != null ? Number(la.duration_hours) : null;
  const m = la.duration_minutes != null ? Number(la.duration_minutes) : null;
  if (h != null || m != null) {
    const hours = Number.isFinite(h) ? h : 0;
    const mins = Number.isFinite(m) ? m : 0;
    const label = hours && mins ? `${hours}h ${mins}m` : hours ? `${hours}h` : `${mins}m`;
    return { duration_hours: hours, duration_minutes: mins, duration: label, time: la.time || null };
  }
  if (la.duration) {
    const match = String(la.duration).match(/(\d+)\s*h(?:\s*(\d+)\s*m)?/i);
    if (match) {
      const hours = Number(match[1] || 0);
      const mins = Number(match[2] || 0);
      return { duration_hours: hours, duration_minutes: mins, duration: la.duration };
    }
    return { duration: la.duration, duration_hours: 0, duration_minutes: 0 };
  }
  return { duration_hours: 2, duration_minutes: 0, duration: "2h", time: la.time || null };
}

async function generateBatchNumber(query, institutionId, mappingId, userId, options = {}) {
  const rows = await query(
    `SELECT * FROM exam_assessment_mappings WHERE id = ? AND institution_id = ? AND status = 'confirmed' LIMIT 1`,
    [mappingId, institutionId]
  );
  if (!rows[0]) return { error: "Confirmed mapping required before batch generation.", status: 400 };
  const mapped = mapRow(rows[0]);
  const mode = clean(options.mode || "grade").toLowerCase() === "learning_area" ? "learning_area" : "grade";
  const allEnabled = (mapped.mapping_json?.learning_areas || []).filter((la) => la.enabled !== false);
  const pickNames = Array.isArray(options.learning_areas) ? options.learning_areas.map(clean).filter(Boolean) : [];
  const enabledLas = pickNames.length
    ? allEnabled.filter((la) => pickNames.includes(clean(la.learning_area || la.name)))
    : allEnabled;
  if (!enabledLas.length) return { error: "No enabled learning areas to batch.", status: 400 };

  const year = clean(mapped.academic_year).replace(/\//g, "-") || String(new Date().getFullYear());
  const term = clean(mapped.term).replace(/\s+/g, "") || "T1";
  const gradeSlug = clean(mapped.grade).replace(/\s+/g, "") || "G";

  function buildBatchJson(lasSubset) {
    return {
      mapping_id: mappingId,
      academic_year: mapped.academic_year,
      term: mapped.term,
      exam_session: mapped.exam_session,
      grade: mapped.grade,
      institution_level: mapped.institution_level,
      batch_mode: mode,
      learning_areas: lasSubset,
      streams: mapped.mapping_json?.streams || [],
      grade_memory: {
        grade: mapped.grade,
        exam_session: mapped.exam_session,
        streams: mapped.mapping_json?.streams || [],
        learning_areas: lasSubset.map((la) => {
          const dur = normalizeLaDuration(la);
          return {
            learning_area: la.learning_area || la.name,
            enabled: true,
            exam_code: la.exam_code,
            time: la.time,
            duration: dur.duration,
            duration_hours: dur.duration_hours,
            duration_minutes: dur.duration_minutes,
            total_marks: la.total_marks,
            structure: la.structure,
            sub_structure: la.sub_structure,
            section: la.section,
            section_marks: la.section_marks || {},
            strands: (la.strands || []).filter((s) => s.selected !== false).map((s) => ({
              strand: s.strand,
              grade: s.grade || mapped.grade,
              sub_strands: s.sub_strands || []
            }))
          };
        })
      }
    };
  }

  function laCode(la) {
    return clean(la.learning_area || la.name).replace(/[^A-Za-z0-9]/g, "").slice(0, 6).toUpperCase() || "LA";
  }

  if (mode === "learning_area") {
    const created = [];
    for (const la of enabledLas) {
      const subset = [la];
      const batchJson = buildBatchJson(subset);
      const prefix = [
        formatYearShort(mapped.academic_year),
        formatTermCode(mapped.term),
        formatSessionCode(mapped.exam_session),
        formatGradeCode(mapped.grade)
      ].join("-");
      const seq = await nextCompactBatchSeq(query, institutionId, prefix);
      const batchNumber = await finalizeBatchNumber(query, institutionId, prefix, seq);
      const result = await query(
        `INSERT INTO exam_batch_numbers
         (institution_id, mapping_id, batch_number, grade, academic_year, term, exam_session, batch_json, status, created_by)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [institutionId, mappingId, batchNumber, mapped.grade, mapped.academic_year, mapped.term, mapped.exam_session, jsonStr(batchJson), "active", userId]
      );
      created.push({ id: result.insertId, batch_number: batchNumber, learning_area: la.learning_area || la.name });
    }
    return { mode, batches: created, count: created.length, message: `Generated ${created.length} batch number(s) — one per learning area.` };
  }

  async function countLearnersForBatch(grade, streamName) {
    const params = [institutionId, grade, grade];
    let sql = `SELECT COUNT(*) AS total FROM learners WHERE institution_id = ? AND (grade = ? OR form_name = ?) AND deleted_at IS NULL`;
    if (streamName) {
      sql += ` AND LOWER(TRIM(COALESCE(stream, ''))) = LOWER(?)`;
      params.push(streamName);
    }
    const countRows = await query(sql, params).catch(() => [{ total: 0 }]);
    return Number(countRows[0]?.total || 0);
  }

  async function upsertGradeStreamBatch(streamName) {
    const streamArr = streamName ? [streamName] : [];
    const batchJson = buildBatchJson(enabledLas);
    batchJson.stream = streamName || null;
    batchJson.streams = streamArr.length ? streamArr : mapped.mapping_json?.streams || [];
    batchJson.learner_count = await countLearnersForBatch(mapped.grade, streamName);
    batchJson.sync_code = [mapped.grade, streamName || "ALL", mapped.academic_year, mapped.term]
      .filter(Boolean)
      .join("::")
      .toUpperCase();
    const prefix = [
      formatYearShort(mapped.academic_year),
      formatTermCode(mapped.term),
      formatSessionCode(mapped.exam_session),
      formatGradeCode(mapped.grade)
    ].join("-");
    const seq = await nextCompactBatchSeq(query, institutionId, prefix);
    const batchNumber = await finalizeBatchNumber(query, institutionId, prefix, seq);
    const existingBatchRows = await query(
      `SELECT * FROM exam_batch_numbers
       WHERE institution_id = ? AND batch_number = ? AND status = 'active'
       ORDER BY id DESC LIMIT 1`,
      [institutionId, batchNumber]
    ).catch(() => []);
    if (existingBatchRows[0]) {
      const existing = mapRow(existingBatchRows[0]);
      await query(
        `UPDATE exam_batch_numbers SET mapping_id=?, batch_json=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
        [mappingId, jsonStr(batchJson), existing.id, institutionId]
      );
      return {
        id: existing.id,
        batch_number: existing.batch_number,
        stream: streamName || null,
        learner_count: batchJson.learner_count,
        updated: true
      };
    }
    const result = await query(
      `INSERT INTO exam_batch_numbers
       (institution_id, mapping_id, batch_number, grade, academic_year, term, exam_session, batch_json, status, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [institutionId, mappingId, batchNumber, mapped.grade, mapped.academic_year, mapped.term, mapped.exam_session, jsonStr(batchJson), "active", userId]
    );
    return {
      id: result.insertId,
      batch_number: batchNumber,
      stream: streamName || null,
      learner_count: batchJson.learner_count
    };
  }

  const mappedStreams = (mapped.mapping_json?.streams || [])
    .map((s) => clean(s))
    .filter((s) => s && String(s).toLowerCase() !== "all");
  let dbStreams = mappedStreams;
  if (!dbStreams.length) {
    dbStreams = await listStreamsForGrade(query, institutionId, mapped.grade).catch(() => []);
  }
  const streamTargets = dbStreams.length ? dbStreams : [null];
  const created = [];
  for (const streamName of streamTargets) {
    created.push(await upsertGradeStreamBatch(streamName));
  }
  const learnerTotal = created.reduce((sum, item) => sum + Number(item.learner_count || 0), 0);
  return {
    mode: "grade",
    batches: created,
    count: created.length,
    learner_count: learnerTotal,
    message:
      created.length > 1
        ? `Generated ${created.length} batch number(s) for ${mapped.grade} — one per stream with all learning areas synchronized.`
        : `Generated batch for ${mapped.grade} with ${enabledLas.length} learning area(s) and ${learnerTotal} learner(s).`
  };
}

async function findScopeDuplicateBatch(query, institutionId, scope, excludeBatchId = 0) {
  const { academicYear, term, examSession, gradeLabel } = scope;
  const rows = await query(
    `SELECT id, batch_number, status, grade FROM exam_batch_numbers
     WHERE institution_id = ? AND academic_year = ? AND term = ? AND exam_session = ?
       AND grade = ? AND status IN ('active','inactive')
     ORDER BY id DESC`,
    [institutionId, academicYear, term, examSession, gradeLabel]
  ).catch(() => []);
  return rows.filter((row) => !excludeBatchId || Number(row.id) !== Number(excludeBatchId));
}

async function generateManualBatch(query, institutionId, body, userId) {
  const academicYear = clean(body.academic_year);
  const term = clean(body.term);
  const examSession = clean(body.exam_session);
  const grade = clean(body.grade);
  if (!academicYear || !term || !examSession || !grade) {
    return { error: "academic_year, term, exam_session, and grade are required.", status: 400 };
  }

  const isAllGrades = /^all$/i.test(grade);
  const isSelectedGrades = /^selected$|__selected__/i.test(grade)
    || (Array.isArray(body.selected_grades) && body.selected_grades.length > 0);
  const institutionLevel = await getInstitutionLevel(query, institutionId);
  const editBatch = await loadBatchForManualEdit(query, institutionId, body);
  const wantsInPlaceUpdate = Boolean(body.update_in_place || body.batch_id || clean(body.editing_batch_number));
  const excludeBatchId = editBatch?.id || Number(body.batch_id) || 0;
  const scopeGradeLabel = isSelectedGrades ? "Selected" : isAllGrades ? "All" : grade;

  if (!wantsInPlaceUpdate) {
    const duplicates = await findScopeDuplicateBatch(query, institutionId, {
      academicYear,
      term,
      examSession,
      gradeLabel: scopeGradeLabel
    }, excludeBatchId);
    if (duplicates.length) {
      const ref = duplicates.map((row) => row.batch_number).join(", ");
      return {
        error: `A batch already exists for ${academicYear} · ${term} · ${examSession} · ${scopeGradeLabel} (${ref}). Edit the existing batch or archive it before creating another.`,
        status: 409,
        existing_batches: duplicates
      };
    }
  }

  if (isSelectedGrades) {
    const catalogInput = Array.isArray(body.grades_catalog) ? body.grades_catalog : [];
    const selectedInput = Array.isArray(body.selected_grades) ? body.selected_grades : [];
    if (!catalogInput.length) {
      return { error: "Select at least one grade/stream and one learning area per grade.", status: 400 };
    }

    const gradesCatalog = catalogInput.map((row) => {
      const g = clean(row.grade);
      const streams = (Array.isArray(row.streams) ? row.streams : []).map(clean).filter(Boolean);
      const learning_areas = (Array.isArray(row.learning_areas) ? row.learning_areas : [])
        .filter((la) => la && la.enabled !== false)
        .map((la) => ({
          learning_area: clean(la.learning_area || la.name),
          grade: g,
          enabled: true,
          structure: la.structure || "structured",
          sub_structure: la.sub_structure || "ab",
          section_marks: la.section_marks || {},
          total_marks: Number(la.total_marks || 80),
          duration_hours: Number(la.duration_hours ?? 2),
          duration_minutes: Number(la.duration_minutes ?? 0),
          strands: la.strands || []
        }))
        .filter((la) => la.learning_area);
      return { grade: g, streams, learning_areas };
    }).filter((row) => row.grade && row.learning_areas.length);

    if (!gradesCatalog.length) {
      return { error: "Each selected grade must have at least one learning area.", status: 400 };
    }

    const examProfile = await institutionExamProfile.loadInstitutionExamProfile(query, institutionId);
    const isJoel = Boolean(examProfile.stream_bands);
    if (isJoel) {
      gradesCatalog.forEach((row) => {
        row.streams = normalizeJoelOminoStreamsForGrade(row.grade, row.streams, { examProfile });
      });
    }

    const selectedGrades = selectedInput.length
      ? selectedInput.map((row) => ({
        grade: clean(row.grade),
        streams: (Array.isArray(row.streams) ? row.streams : []).map(clean).filter(Boolean)
      })).filter((row) => row.grade)
      : gradesCatalog.map((row) => ({ grade: row.grade, streams: row.streams || [] }));

    if (isJoel) {
      selectedGrades.forEach((row) => {
        row.streams = normalizeJoelOminoStreamsForGrade(row.grade, row.streams, { examProfile });
      });
    }

    const unionLas = gradesCatalog.flatMap((row) => row.learning_areas);
    const gradeLabels = gradesCatalog.map((r) => r.grade);
    const streamFilter = {};
    selectedGrades.forEach((row) => {
      streamFilter[row.grade] = row.streams?.length ? row.streams : null;
    });

    const mappingJson = {
      manual_batch: true,
      selected_grades: true,
      selected_grades_detail: selectedGrades,
      stream_filter: streamFilter,
      grades_catalog: gradesCatalog,
      grades: gradeLabels,
      streams: [],
      learning_areas: unionLas
    };

    const prefix = [
      formatYearShort(academicYear),
      formatTermCode(term),
      formatSessionCode(examSession),
      "SEL"
    ].join("-");

    const batchJson = {
      mapping_id: null,
      academic_year: academicYear,
      term,
      exam_session: examSession,
      grade: "Selected",
      institution_level: institutionLevel,
      batch_mode: "selected_grades",
      selected_grades: selectedGrades,
      stream_filter: streamFilter,
      grades_catalog: gradesCatalog,
      grade_count: gradesCatalog.length,
      learning_area_count: unionLas.length,
      learning_areas: unionLas,
      streams: [],
      grade_memory: {
        grade: "Selected",
        exam_session: examSession,
        selected_grades: true,
        grades_catalog: gradesCatalog,
        learning_areas: unionLas.map((la) => ({
          learning_area: la.learning_area,
          grade: la.grade,
          enabled: true,
          total_marks: la.total_marks || 80,
          structure: la.structure || "structured",
          sub_structure: la.sub_structure || "ab",
          section_marks: la.section_marks || {}
        }))
      }
    };

    if (wantsInPlaceUpdate && !editBatch) {
      const ref = clean(body.editing_batch_number) || String(body.batch_id || "").trim() || "batch";
      return {
        error: `Cannot update batch ${ref} — it was not found. Edit did not create a new batch number.`,
        status: 404
      };
    }

    let batchNumber;
    let batchId;
    let mappingId;
    let updated = false;

    if (editBatch) {
      batchNumber = editBatch.batch_number;
      batchId = editBatch.id;
      mappingId = editBatch.mapping_id;
      updated = true;
      if (mappingId) {
        await query(
          `UPDATE exam_assessment_mappings SET mapping_json=?, status='confirmed', updated_by=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
          [jsonStr(mappingJson), userId, mappingId, institutionId]
        );
      } else {
        const mappingResult = await query(
          `INSERT INTO exam_assessment_mappings
           (institution_id, academic_year, term, exam_session, grade, institution_level, status, mapping_json, exam_code_prefix, created_by, updated_by)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          [
            institutionId,
            academicYear,
            term,
            examSession,
            "Selected",
            institutionLevel,
            "confirmed",
            jsonStr(mappingJson),
            `EX/${academicYear.replace(/\//g, "")}/${term.replace(/\s+/g, "")}/SEL`,
            userId,
            userId
          ]
        );
        mappingId = mappingResult.insertId;
      }
      batchJson.mapping_id = mappingId;
      await query(
        `UPDATE exam_batch_numbers
         SET mapping_id=?, batch_json=?, academic_year=?, term=?, exam_session=?, grade=?, updated_at=NOW()
         WHERE id=? AND institution_id=?`,
        [mappingId, jsonStr(batchJson), academicYear, term, examSession, "Selected", batchId, institutionId]
      );
    } else {
      const assigned = await assignManualBatchNumber(query, institutionId, {
        academicYear,
        term,
        examSession,
        grade: "Selected",
        gradeCode: "SEL"
      });
      if (assigned.error) return assigned;
      batchNumber = assigned.batch_number;
      batchJson.batch_serial_letter = assigned.batch_serial_letter;
      batchJson.compact_batch_number = assigned.compact_batch_number;
      batchJson.institution_prefix = assigned.institution_prefix;
      batchJson.mapping_id = null;

      const mappingResult = await query(
        `INSERT INTO exam_assessment_mappings
         (institution_id, academic_year, term, exam_session, grade, institution_level, status, mapping_json, exam_code_prefix, created_by, updated_by)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [
          institutionId,
          academicYear,
          term,
          examSession,
          "Selected",
          institutionLevel,
          "confirmed",
          jsonStr(mappingJson),
          `EX/${academicYear.replace(/\//g, "")}/${term.replace(/\s+/g, "")}/SEL`,
          userId,
          userId
        ]
      );
      mappingId = mappingResult.insertId;
      batchJson.mapping_id = mappingId;

      const existingBatchRows = await query(
        `SELECT * FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? AND status = 'active' LIMIT 1`,
        [institutionId, batchNumber]
      ).catch(() => []);

      if (existingBatchRows[0]) {
        batchId = existingBatchRows[0].id;
        updated = true;
        await query(
          `UPDATE exam_batch_numbers SET mapping_id=?, batch_json=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
          [mappingId, jsonStr(batchJson), batchId, institutionId]
        );
      } else {
        const result = await query(
          `INSERT INTO exam_batch_numbers
           (institution_id, mapping_id, batch_number, grade, academic_year, term, exam_session, batch_json, status, created_by)
           VALUES (?,?,?,?,?,?,?,?,?,?)`,
          [institutionId, mappingId, batchNumber, "Selected", academicYear, term, examSession, jsonStr(batchJson), "active", userId]
        );
        batchId = result.insertId;
      }
    }

    const laCountByGrade = gradesCatalog.map((r) => ({
      grade: r.grade,
      learning_area_count: r.learning_areas.length,
      streams: r.streams
    }));

    const scopeResult = await examBatchScope.insertBatchScope(query, batchId, gradesCatalog).catch((err) => {
      console.warn("[IMIS] exam_batch_scope insert failed:", err?.message || err);
      return { inserted: 0, error: err?.message };
    });

    return {
      id: batchId,
      batch_number: batchNumber,
      mapping_id: mappingId,
      grade: "Selected",
      grades: gradeLabels,
      grade_count: gradesCatalog.length,
      learning_area_count: unionLas.length,
      grades_learning_areas: laCountByGrade,
      scope_rows: scopeResult.inserted || 0,
      manual: true,
      selected_grades: true,
      single_batch: true,
      batch_mode: "selected_grades",
      batch_json: batchJson,
      updated: Boolean(updated),
      message: updated
        ? `Batch ${batchNumber} updated in place — same batch number retained for Marks Entry, Moderation and Merit List.`
        : `One batch ${batchNumber} for ${gradesCatalog.length} grade(s) and ${unionLas.length} learning area slot(s) — not split per grade or stream.`
    };
  }

  if (isAllGrades) {
    const allGrades = gradesForInstitution(institutionLevel);
    const gradesCatalog = [];
    let unionLas = [];

    for (const g of allGrades) {
      const ctx = await getCurriculumContext(query, institutionId, g, { auto_sync: false, userId });
      if (ctx.error) continue;
      const streams = await listStreamsForGrade(query, institutionId, g);
      const curriculumLas = (ctx.learning_areas || []).map((la) => ({
        learning_area: la.learning_area,
        grade: g,
        enabled: true,
        structure: "structured",
        sub_structure: "ab",
        total_marks: 100,
        duration_hours: 2,
        duration_minutes: 0,
        strands: (la.strands || []).map((s) => ({
          strand: s.strand,
          grade: s.grade || g,
          sub_strands: s.sub_strands || [],
          selected: true
        }))
      }));
      const las = curriculumLas.length
        ? curriculumLas
        : [{ learning_area: "Examination", grade: g, enabled: true, structure: "unified", total_marks: 100 }];
      gradesCatalog.push({ grade: g, streams, learning_areas: las });
      unionLas = unionLas.concat(las);
    }

    if (!gradesCatalog.length) {
      return { error: "No grades available for this institution.", status: 400 };
    }

    const mappingJson = {
      manual_batch: true,
      all_grades: true,
      grades_catalog: gradesCatalog,
      streams: [],
      learning_areas: unionLas
    };

    const assignedAll = await assignManualBatchNumber(query, institutionId, {
      academicYear,
      term,
      examSession,
      grade: "All",
      gradeCode: "ALL"
    });
    if (assignedAll.error) return assignedAll;
    const batchNumber = assignedAll.batch_number;

    const batchJson = {
      mapping_id: null,
      academic_year: academicYear,
      term,
      exam_session: examSession,
      grade: "All",
      institution_level: institutionLevel,
      batch_mode: "all_grades",
      all_grades: true,
      batch_serial_letter: assignedAll.batch_serial_letter,
      compact_batch_number: assignedAll.compact_batch_number,
      institution_prefix: assignedAll.institution_prefix,
      grades_catalog: gradesCatalog,
      learning_areas: unionLas,
      streams: [],
      grade_memory: {
        grade: "All",
        exam_session: examSession,
        all_grades: true,
        grades_catalog: gradesCatalog,
        learning_areas: unionLas.map((la) => ({
          learning_area: la.learning_area,
          grade: la.grade,
          enabled: true,
          total_marks: la.total_marks || 100,
          structure: la.structure || "structured",
          sub_structure: la.sub_structure || "ab"
        }))
      }
    };

    const mappingResult = await query(
      `INSERT INTO exam_assessment_mappings
       (institution_id, academic_year, term, exam_session, grade, institution_level, status, mapping_json, exam_code_prefix, created_by, updated_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        institutionId,
        academicYear,
        term,
        examSession,
        "All",
        institutionLevel,
        "confirmed",
        jsonStr(mappingJson),
        `EX/${academicYear.replace(/\//g, "")}/${term.replace(/\s+/g, "")}/ALL`,
        userId,
        userId
      ]
    );
    const mappingId = mappingResult.insertId;
    batchJson.mapping_id = mappingId;

    const existingBatchRows = await query(
      `SELECT * FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? AND status = 'active' LIMIT 1`,
      [institutionId, batchNumber]
    ).catch(() => []);

    let batchId;
    if (existingBatchRows[0]) {
      batchId = existingBatchRows[0].id;
      await query(
        `UPDATE exam_batch_numbers SET mapping_id=?, batch_json=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
        [mappingId, jsonStr(batchJson), batchId, institutionId]
      );
    } else {
      const result = await query(
        `INSERT INTO exam_batch_numbers
         (institution_id, mapping_id, batch_number, grade, academic_year, term, exam_session, batch_json, status, created_by)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [institutionId, mappingId, batchNumber, "All", academicYear, term, examSession, jsonStr(batchJson), "active", userId]
      );
      batchId = result.insertId;
    }

    const scopeResult = await examBatchScope.insertBatchScope(query, batchId, gradesCatalog).catch((err) => {
      console.warn("[IMIS] exam_batch_scope insert failed:", err?.message || err);
      return { inserted: 0, error: err?.message };
    });

    return {
      id: batchId,
      batch_number: batchNumber,
      mapping_id: mappingId,
      grade: "All",
      grades: allGrades,
      grade_count: gradesCatalog.length,
      learning_area_count: unionLas.length,
      scope_rows: scopeResult.inserted || 0,
      manual: true,
      all_grades: true,
      single_batch: true,
      batch_mode: "all_grades",
      updated: Boolean(existingBatchRows[0]),
      message: `One batch ${batchNumber} for all ${gradesCatalog.length} grade level(s) — not split per grade or stream.`
    };
  }

  const ctx = await getCurriculumContext(query, institutionId, grade, { auto_sync: false, userId });
  if (ctx.error) return ctx;

  const streams = await listStreamsForGrade(query, institutionId, grade);
  const curriculumLas = (ctx.learning_areas || []).map((la) => ({
    learning_area: la.learning_area,
    enabled: true,
    structure: "structured",
    sub_structure: "ab",
    total_marks: 80,
    duration_hours: 2,
    duration_minutes: 0,
    strands: (la.strands || []).map((s) => ({
      strand: s.strand,
      grade: s.grade || grade,
      sub_strands: s.sub_strands || [],
      selected: true
    }))
  }));

  const fallbackLas = [{
    learning_area: "Examination",
    enabled: true,
    structure: "unified",
    total_marks: 100,
    duration_hours: 2,
    duration_minutes: 0
  }];

  const existingRows = await query(
    `SELECT * FROM exam_assessment_mappings
     WHERE institution_id = ? AND academic_year = ? AND term = ? AND exam_session = ? AND grade = ? AND status != 'archived'
     ORDER BY updated_at DESC LIMIT 1`,
    [institutionId, academicYear, term, examSession, grade]
  ).catch(() => []);

  let mappingId;
  const singleInstLevel = ctx.institution_level || institutionLevel;
  const prefix = `EX/${academicYear.replace(/\//g, "")}/${term.replace(/\s+/g, "")}/${grade.replace(/\s+/g, "")}`;

  if (existingRows[0]) {
    const mapped = mapRow(existingRows[0]);
    mappingId = mapped.id;
    const existingEnabled = (mapped.mapping_json?.learning_areas || []).filter((la) => la.enabled !== false);
    const learningAreas = existingEnabled.length ? existingEnabled : (curriculumLas.length ? curriculumLas : fallbackLas);
    const mappingJson = {
      ...(mapped.mapping_json || {}),
      streams: streams.length ? streams : (mapped.mapping_json?.streams || []),
      manual_batch: true,
      learning_areas: learningAreas
    };
    await query(
      `UPDATE exam_assessment_mappings SET mapping_json=?, status='confirmed', updated_by=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
      [jsonStr(mappingJson), userId, mappingId, institutionId]
    );
  } else {
    const mappingJson = {
      streams,
      manual_batch: true,
      learning_areas: curriculumLas.length ? curriculumLas : fallbackLas
    };
    const result = await query(
      `INSERT INTO exam_assessment_mappings
       (institution_id, academic_year, term, exam_session, grade, institution_level, status, mapping_json, exam_code_prefix, created_by, updated_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        institutionId,
        academicYear,
        term,
        examSession,
        grade,
        singleInstLevel,
        "confirmed",
        jsonStr(mappingJson),
        prefix,
        userId,
        userId
      ]
    );
    mappingId = result.insertId;
  }

  const batchResult = await generateBatchNumber(query, institutionId, mappingId, userId, { mode: "grade" });
  if (batchResult.error) return batchResult;
  const singleCatalog = [{
    grade,
    streams,
    learning_areas: (curriculumLas.length ? curriculumLas : fallbackLas).map((la) => ({ ...la, grade }))
  }];
  const scopeResult = batchResult.id
    ? await examBatchScope.insertBatchScope(query, batchResult.id, singleCatalog).catch((err) => {
      console.warn("[IMIS] exam_batch_scope insert failed:", err?.message || err);
      return { inserted: 0, error: err?.message };
    })
    : { inserted: 0 };
  return {
    ...batchResult,
    mapping_id: mappingId,
    streams,
    scope_rows: scopeResult.inserted || 0,
    manual: true,
    message: batchResult.message || `Manual batch generated for ${grade}.`
  };
}

async function listBatches(query, institutionId, filters = {}) {
  const params = [institutionId];
  let where = `WHERE institution_id = ?`;
  if (filters.status) {
    where += ` AND status = ?`;
    params.push(clean(filters.status));
  } else if (String(filters.include_all_status || "").toLowerCase() === "1"
    || String(filters.include_all_status || "").toLowerCase() === "true") {
    where += ` AND status != 'archived'`;
  } else if (String(filters.include_inactive || "").toLowerCase() === "1"
    || String(filters.include_inactive || "").toLowerCase() === "true") {
    where += ` AND status IN ('active','inactive')`;
  } else if (!filters.include_archived) {
    where += ` AND status = 'active'`;
  }
  if (filters.grade) {
    where += ` AND grade = ?`;
    params.push(clean(filters.grade));
  }
  /* Avoid SELECT b.* ORDER BY created_at — large batch_json rows (e.g. ~480KB on MT-ALL-002)
     exhaust MySQL sort buffer (ERROR 1038) at Joel Omino scale. Sort ids first, then join. */
  const sql = `SELECT b.id, b.institution_id, b.batch_number, b.grade, b.term, b.exam_session,
                      b.academic_year, b.status, b.created_at, b.updated_at, b.created_by,
                      u.full_name AS created_by_name
               FROM exam_batch_numbers b
               INNER JOIN (
                 SELECT id FROM exam_batch_numbers
                 ${where}
                 ORDER BY id DESC
                 LIMIT 500
               ) pick ON pick.id = b.id
               LEFT JOIN users u ON u.id = b.created_by AND u.institution_id = b.institution_id`;
  const rows = await query(sql, params).catch((err) => {
    console.warn("[IMIS listBatches] query failed:", err?.message || err);
    return [];
  });
  rows.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
  const mappedRows = rows.map((row) => mapRow({ ...row, batch_json: null }));
  const includeWorkflow = !["0", "false", "no"].includes(String(filters.include_workflow || "").toLowerCase());
  if (!includeWorkflow) {
    return mappedRows.map((mapped) => ({
      ...mapped,
      workflow: mapped.workflow || {},
      has_records: Boolean(mapped.has_records),
      related_counts: mapped.related_counts || {}
    }));
  }
  const workflowByBatch = await loadBatchWorkflowStatusBulk(query, institutionId, mappedRows).catch(() => new Map());
  return mappedRows.map((mapped) => {
    const workflow = workflowByBatch.get(Number(mapped.id)) || {};
    mapped.workflow = workflow;
    mapped.has_records = Number(workflow.marks_count || 0) > 0
      || Boolean(workflow.moderation_processed || workflow.merit_generated);
    mapped.related_counts = { marks: Number(workflow.marks_count || 0) };
    return mapped;
  });
}

async function loadBatchWorkflowStatusBulk(query, institutionId, batches = []) {
  const map = new Map();
  const ids = [...new Set(batches.map((b) => Number(b.id)).filter(Boolean))];
  if (!ids.length) return map;

  const ph = ids.map(() => "?").join(",");
  const base = [institutionId, ...ids];
  const [marksRows, modRows, verRows, meritRows, rdbRows] = await Promise.all([
    query(
      `SELECT batch_id, COUNT(*) AS c FROM exam_marks_records
       WHERE institution_id=? AND batch_id IN (${ph})
         AND ${sqlMarkFilled()}
       GROUP BY batch_id`,
      base
    ).catch(() => []),
    query(
      `SELECT m.batch_id, m.status FROM exam_moderation_batches m
       INNER JOIN (
         SELECT batch_id, MAX(id) AS max_id FROM exam_moderation_batches
         WHERE institution_id=? AND batch_id IN (${ph}) GROUP BY batch_id
       ) x ON x.max_id = m.id`,
      base
    ).catch(() => []),
    query(
      `SELECT batch_id, status FROM exam_verification_records
       WHERE institution_id=? AND batch_id IN (${ph})`,
      base
    ).catch(() => []),
    query(
      `SELECT batch_id FROM exam_merit_lists WHERE institution_id=? AND batch_id IN (${ph})`,
      base
    ).catch(() => []),
    query(
      `SELECT batch_id FROM exam_result_database WHERE institution_id=? AND batch_id IN (${ph})`,
      base
    ).catch(() => [])
  ]);

  const marksByBatch = new Map(marksRows.map((r) => [Number(r.batch_id), Number(r.c || 0)]));
  const modByBatch = new Map(modRows.map((r) => [Number(r.batch_id), String(r.status || "")]));
  const verByBatch = new Map(verRows.map((r) => [Number(r.batch_id), String(r.status || "")]));
  const meritBatchIds = new Set(meritRows.map((r) => Number(r.batch_id)));
  const rdbBatchIds = new Set(rdbRows.map((r) => Number(r.batch_id)));

  for (const batch of batches) {
    const batchId = Number(batch.id || 0);
    if (!batchId) continue;
    const bj = batch.batch_json || {};
    const marksCount = marksByBatch.get(batchId) || 0;
    const marksSaved = marksCount > 0;
    const moderationProcessed = modByBatch.get(batchId) === "processed";
    const verificationDone = verByBatch.get(batchId) === "verified";
    const meritGenerated = meritBatchIds.has(batchId) || rdbBatchIds.has(batchId)
      || Boolean(bj.imported || bj.source === "joel_omino_manual_batch");
    map.set(batchId, {
      marks_saved: marksSaved,
      marks_count: marksCount,
      moderation_processed: moderationProcessed,
      verification_done: verificationDone,
      merit_generated: meritGenerated,
      imported_results: Boolean(bj.imported || bj.source === "joel_omino_manual_batch"),
      workflow_closed: meritGenerated || (marksSaved && moderationProcessed && verificationDone)
    });
  }
  return map;
}

async function getBatchWorkflowStatus(query, institutionId, batch) {
  const batchId = Number(batch?.id || 0);
  if (!batchId) return {};
  const bj = batch.batch_json || {};
  const marksRows = await query(
    `SELECT COUNT(*) AS c FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND ${sqlMarkFilled()}`,
    [institutionId, batchId]
  ).catch(() => [{ c: 0 }]);
  const modRows = await query(
    `SELECT status FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  const verRows = await query(
    `SELECT status FROM exam_verification_records WHERE institution_id=? AND batch_id=? LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  const meritRows = await query(
    `SELECT id FROM exam_merit_lists WHERE institution_id=? AND batch_id=? LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  const rdbRows = await query(
    `SELECT id FROM exam_result_database WHERE institution_id=? AND batch_id=? LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);

  const examType = bj.exam_type || batch.exam_session || null;
  const term = batch.term || bj.term || null;
  let importedLearners = 0;
  if (examType && term) {
    const amRows = await query(
      `SELECT COUNT(DISTINCT am.learner_id) AS c
       FROM academic_marks am
       JOIN learners l ON l.id = am.learner_id AND l.institution_id = am.institution_id
       WHERE l.institution_id = ? AND am.exam_type = ? AND am.term = ?`,
      [institutionId, examType, term]
    ).catch(() => [{ c: 0 }]);
    importedLearners = Number(amRows[0]?.c || 0);
  }

  const marksCount = Number(marksRows[0]?.c || 0);
  const marksSaved = marksCount > 0 || importedLearners > 0;
  const moderationProcessed = String(modRows[0]?.status || "") === "processed";
  const verificationDone = String(verRows[0]?.status || "") === "verified";
  const meritGenerated = meritRows.length > 0 || rdbRows.length > 0
    || (importedLearners > 0 && Boolean(bj.imported || bj.source === "joel_omino_manual_batch"));
  const workflowClosed = meritGenerated || (marksSaved && moderationProcessed && verificationDone);

  return {
    marks_saved: marksSaved,
    marks_count: marksCount || importedLearners,
    moderation_processed: moderationProcessed,
    verification_done: verificationDone,
    merit_generated: meritGenerated,
    imported_results: importedLearners > 0,
    workflow_closed: workflowClosed
  };
}

async function getBatch(query, institutionId, batchId) {
  const rows = await query(
    `SELECT * FROM exam_batch_numbers WHERE id = ? AND institution_id = ? LIMIT 1`,
    [batchId, institutionId]
  );
  return mapRow(rows[0]);
}

async function updateBatch(query, institutionId, batchId, body, userId) {
  const existing = await getBatch(query, institutionId, batchId);
  if (!existing) return { error: "Batch not found.", status: 404 };
  const batchJson = { ...existing.batch_json, ...(body.batch_json || body) };
  await query(
    `UPDATE exam_batch_numbers SET batch_json=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
    [jsonStr(batchJson), batchId, institutionId]
  );
  return { id: batchId, batch_json: batchJson };
}

async function archiveBatch(query, institutionId, batchId) {
  if (await batchHasRelatedRecords(query, institutionId, batchId)) {
    return { error: "Batch numbers with records cannot be deleted.", status: 403 };
  }
  await query(
    `UPDATE exam_batch_numbers SET status='archived', updated_at=NOW() WHERE id=? AND institution_id=?`,
    [batchId, institutionId]
  );
  return { id: batchId, status: "archived" };
}

async function restoreBatch(query, institutionId, batchId) {
  if (await isJoelInstitution(query, institutionId)) {
    await query(
      `UPDATE exam_batch_numbers SET status='inactive', updated_at=NOW()
       WHERE institution_id=? AND id!=? AND status='active'`,
      [institutionId, batchId]
    );
  }
  await query(
    `UPDATE exam_batch_numbers SET status='active', updated_at=NOW() WHERE id=? AND institution_id=?`,
    [batchId, institutionId]
  );
  return { id: batchId, status: "active" };
}

async function activateBatch(query, institutionId, batchId) {
  return restoreBatch(query, institutionId, batchId);
}

async function deactivateBatch(query, institutionId, batchId) {
  await query(
    `UPDATE exam_batch_numbers SET status='inactive', updated_at=NOW() WHERE id=? AND institution_id=?`,
    [batchId, institutionId]
  );
  return { id: batchId, status: "inactive" };
}

async function countBatchRelatedRecords(query, institutionId, batchId) {
  const tables = [
    { key: "sessions", sql: `SELECT COUNT(*) AS c FROM exam_registration_windows WHERE institution_id=? AND batch_id=?`, params: [institutionId, batchId] },
    { key: "nominal_roll", sql: `SELECT COUNT(*) AS c FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=?`, params: [institutionId, batchId] },
    { key: "marks", sql: `SELECT COUNT(*) AS c FROM exam_marks_records WHERE institution_id=? AND batch_id=?`, params: [institutionId, batchId] },
    { key: "entry_auth", sql: `SELECT COUNT(*) AS c FROM exam_entry_authorizations WHERE institution_id=? AND batch_id=?`, params: [institutionId, batchId] },
    { key: "marking_auth", sql: `SELECT COUNT(*) AS c FROM exam_marking_authorizations WHERE institution_id=? AND batch_id=?`, params: [institutionId, batchId] },
    { key: "timetables", sql: `SELECT COUNT(*) AS c FROM exam_timetable_schedules WHERE institution_id=? AND batch_id=? AND status != 'archived'`, params: [institutionId, batchId] }
  ];
  const counts = {};
  let total = 0;
  for (const t of tables) {
    const rows = await query(t.sql, t.params).catch(() => [{ c: 0 }]);
    const n = Number(rows[0]?.c || 0);
    counts[t.key] = n;
    total += n;
  }
  const batch = await getBatch(query, institutionId, batchId);
  if (batch?.mapping_id) {
    const mapRows = await query(
      `SELECT COUNT(*) AS c FROM exam_assessment_mappings WHERE institution_id=? AND id=? AND status != 'archived'`,
      [institutionId, batch.mapping_id]
    ).catch(() => [{ c: 0 }]);
    counts.mappings = Number(mapRows[0]?.c || 0);
    total += counts.mappings;
  } else {
    counts.mappings = 0;
  }
  return { total, counts };
}

async function batchHasRelatedRecords(query, institutionId, batchId) {
  const { total } = await countBatchRelatedRecords(query, institutionId, batchId);
  return total > 0;
}

async function cascadeDeleteBatchRecords(query, institutionId, batchId, opts = {}) {
  const marksRows = await query(
    `SELECT COUNT(*) AS c FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  ).catch(() => [{ c: 0 }]);
  const marksCount = Number(marksRows[0]?.c || 0);
  if (marksCount > 0 && !opts.force_marks_delete) {
    return {
      error: `Batch has ${marksCount} marks record(s). Detach preserves marks; hard delete requires force_marks_delete.`,
      status: 403,
      marks_count: marksCount
    };
  }

  const tables = [
    ...(marksCount > 0 && opts.force_marks_delete ? ["exam_marks_records"] : []),
    "exam_candidate_registrations",
    "exam_moderation_batches",
    "exam_entry_authorizations",
    "exam_marking_authorizations",
    "exam_timetable_schedules",
    "exam_room_seating_plans",
    "exam_registration_windows"
  ];
  if (!marksCount || opts.force_marks_delete) {
    if (!tables.includes("exam_marks_records")) tables.unshift("exam_marks_records");
  }
  for (const table of tables) {
    await query(`DELETE FROM ${table} WHERE institution_id=? AND batch_id=?`, [institutionId, batchId]).catch(() => {});
  }
  await query(
    `DELETE FROM exam_workflow_generated_papers WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  ).catch(() => {});
  return { deleted: true, marks_deleted: marksCount > 0 && Boolean(opts.force_marks_delete) };
}

async function detachBatchRecords(query, institutionId, batchId, batch) {
  const snapshot = {
    batch_number: batch.batch_number,
    academic_year: batch.academic_year,
    term: batch.term,
    grade: batch.grade,
    exam_session: batch.exam_session || batch.batch_json?.exam_session || null,
    detached_from_batch_id: batchId,
    detached_at: new Date().toISOString()
  };
  const metaPatch = JSON.stringify({ exam_batch_snapshot: snapshot });
  const params = [metaPatch, institutionId, batchId];
  await query(
    `UPDATE exam_candidate_registrations SET batch_id=0, metadata_json=JSON_MERGE_PATCH(COALESCE(metadata_json,'{}'), ?) WHERE institution_id=? AND batch_id=?`,
    params
  ).catch(() => {});
  await query(
    `UPDATE exam_marks_records SET batch_id=0, metadata_json=JSON_MERGE_PATCH(COALESCE(metadata_json,'{}'), ?) WHERE institution_id=? AND batch_id=?`,
    params
  ).catch(() => {});
  await query(
    `UPDATE exam_moderation_batches SET batch_id=0 WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  ).catch(() => {});
  await query(
    `UPDATE exam_timetable_schedules SET batch_id=0 WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  ).catch(() => {});
  await query(
    `UPDATE exam_room_seating_plans SET batch_id=0 WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  ).catch(() => {});
  await query(
    `UPDATE exam_entry_authorizations SET batch_id=NULL, metadata_json=JSON_MERGE_PATCH(COALESCE(metadata_json,'{}'), ?) WHERE institution_id=? AND batch_id=?`,
    params
  ).catch(() => {});
  await query(
    `UPDATE exam_marking_authorizations SET batch_id=NULL, metadata_json=JSON_MERGE_PATCH(COALESCE(metadata_json,'{}'), ?) WHERE institution_id=? AND batch_id=?`,
    params
  ).catch(() => {});
  await query(
    `DELETE FROM exam_registration_windows WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  ).catch(() => {});
  await query(
    `DELETE FROM exam_workflow_generated_papers WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  ).catch(() => {});
  invalidateEntryAuthListCache(institutionId, batchId);
}

async function deleteBatch(query, institutionId, batchId, archiveOpts = null) {
  const existing = await getBatch(query, institutionId, batchId);
  if (!existing) return { error: "Batch not found.", status: 404 };
  const hasRecords = await batchHasRelatedRecords(query, institutionId, batchId);
  if (hasRecords && archiveOpts?.force) {
    const cascade = await cascadeDeleteBatchRecords(query, institutionId, batchId, {
      force_marks_delete: Boolean(archiveOpts?.force_marks_delete)
    });
    if (cascade?.error) return cascade;
  } else if (hasRecords) {
    await detachBatchRecords(query, institutionId, batchId, existing);
  }
  if (archiveOpts?.archiveFn && archiveOpts.deletedByRole !== "SUPER_SYSTEM_DEVELOPER") {
    await archiveOpts.archiveFn({
      institutionId,
      entityName: "exam_batch_numbers",
      entityId: batchId,
      payload: existing,
      deletedByUserId: archiveOpts.deletedByUserId || null,
      deletedByRole: archiveOpts.deletedByRole || null,
      recycleContext: archiveOpts.recycleContext || null
    });
  }
  await query(`DELETE FROM exam_batch_numbers WHERE id=? AND institution_id=?`, [batchId, institutionId]);
  return {
    id: batchId,
    deleted: true,
    force: Boolean(archiveOpts?.force),
    records_preserved: hasRecords && !archiveOpts?.force
  };
}

async function deleteRegistrationWindow(query, institutionId, windowId) {
  const rows = await query(
    `SELECT id, batch_id FROM exam_registration_windows WHERE id=? AND institution_id=? LIMIT 1`,
    [windowId, institutionId]
  ).catch(() => []);
  if (!rows[0]) return { error: "Session record not found.", status: 404 };
  await query(`DELETE FROM exam_registration_windows WHERE id=? AND institution_id=?`, [windowId, institutionId]);
  return { id: windowId, batch_id: rows[0].batch_id, deleted: true };
}

function timetableMatchesStaff(scheduleJson, staffName) {
  const needle = clean(staffName).toLowerCase();
  if (!needle) return true;
  const header = scheduleJson || {};
  const gradeSup = clean(header.grade_supervisor_name).toLowerCase();
  if (gradeSup && gradeSup.includes(needle)) return true;
  const gradeSupMap = header.grade_supervisors || {};
  if (Object.values(gradeSupMap).some((g) => clean(g?.name).toLowerCase().includes(needle))) return true;
  const slots = header.slots || [];
  return slots.some((s) => {
    const inv = (s.invigilators || []).map((n) => clean(n).toLowerCase());
    const sup = (s.supervisors || []).map((n) => clean(n).toLowerCase());
    const byStream = Object.values(s.invigilators_by_stream || {}).map((n) => clean(n).toLowerCase());
    return inv.some((n) => n.includes(needle))
      || sup.some((n) => n.includes(needle))
      || byStream.some((n) => n.includes(needle));
  });
}

async function listTimetables(query, institutionId, batchId, filters = {}) {
  let resolvedBatchId = batchId ? Number(batchId) : null;
  const batchNumber = clean(filters.batch_number);
  if (!resolvedBatchId && batchNumber) {
    const batchRow = await query(
      `SELECT id FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
      [institutionId, batchNumber]
    ).catch(() => []);
    if (batchRow.length) resolvedBatchId = Number(batchRow[0].id);
  }
  const params = [institutionId];
  let sql = `SELECT * FROM exam_timetable_schedules WHERE institution_id = ? AND status != 'archived'`;
  if (resolvedBatchId) {
    sql += ` AND batch_id = ?`;
    params.push(resolvedBatchId);
  }
  sql += ` ORDER BY updated_at DESC LIMIT 200`;
  const rows = await query(sql, params).catch(() => []);
  let items = rows.map(mapRow);
  const staffName = clean(filters.staff_name);
  if (staffName) {
    items = items.filter((t) => timetableMatchesStaff(t.schedule_json, staffName));
  }
  return items;
}

function buildDemoSeatGrid(rows = 4, cols = 10) {
  const seats = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 1; c <= cols; c += 1) {
      seats.push(`${String.fromCharCode(65 + r)}${c}`);
    }
  }
  return seats;
}

function isTpVlCategory(category) {
  return /TP|PTC|VL|volunteer/i.test(clean(category));
}

function staffPhoneDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

async function loadInstitutionUsersLookup(query, institutionId) {
  const rows = await query(
    `SELECT id, full_name, email, phone
     FROM users
     WHERE institution_id = ? AND is_active = 1`,
    [institutionId]
  ).catch(() => []);
  const byId = new Map();
  const byEmail = new Map();
  const byPhone = new Map();
  const byName = new Map();
  for (const row of rows) {
    const id = Number(row.id || 0);
    if (id) byId.set(id, row);
    const email = clean(row.email).toLowerCase();
    if (email) byEmail.set(email, row);
    const phone = staffPhoneDigits(row.phone);
    if (phone.length >= 9) byPhone.set(phone.slice(-9), row);
    const name = clean(row.full_name).toLowerCase();
    if (name) byName.set(name, row);
  }
  return { byId, byEmail, byPhone, byName };
}

function resolveProfileCanonicalName(profile, usersLookup) {
  const uid = Number(profile.user_id || 0);
  if (uid && usersLookup.byId.has(uid)) {
    return clean(usersLookup.byId.get(uid).full_name) || clean(profile.full_name);
  }
  const email = clean(profile.email_address || profile.email).toLowerCase();
  if (email && usersLookup.byEmail.has(email)) {
    return clean(usersLookup.byEmail.get(email).full_name) || clean(profile.full_name);
  }
  const phone = staffPhoneDigits(profile.phone_number || profile.phone);
  if (phone.length >= 9 && usersLookup.byPhone.has(phone.slice(-9))) {
    return clean(usersLookup.byPhone.get(phone.slice(-9)).full_name) || clean(profile.full_name);
  }
  const name = clean(profile.full_name).toLowerCase();
  if (name && usersLookup.byName.has(name)) {
    return clean(usersLookup.byName.get(name).full_name) || clean(profile.full_name);
  }
  return clean(profile.full_name);
}

async function listWorkflowTeachersGrouped(query, institutionId) {
  const activeEmploymentSql = `(
         employment_status IS NULL
         OR TRIM(COALESCE(employment_status, '')) = ''
         OR LOWER(TRIM(employment_status)) NOT IN ('inactive', 'terminated', 'resigned', 'dismissed', 'deceased', 'left', 'suspended')
       )`;
  const teacherRows = await query(
    `SELECT id, user_id, full_name, category, employment_status, email_address, phone_number
     FROM teacher_profiles
     WHERE institution_id = ?
       AND TRIM(COALESCE(full_name, '')) <> ''
       AND ${activeEmploymentSql}
     ORDER BY full_name ASC`,
    [institutionId]
  ).catch(() => []);

  const usersLookup = await loadInstitutionUsersLookup(query, institutionId);

  const teachers = [];
  const tpVl = [];
  const seenNames = new Set();
  const pushTeacher = (item) => {
    const key = clean(item.full_name).toLowerCase();
    if (!key || seenNames.has(key)) return;
    seenNames.add(key);
    if (isTpVlCategory(item.category)) tpVl.push(item);
    else teachers.push(item);
  };
  for (const r of teacherRows) {
    let linkedUserId = Number(r.user_id || 0) || null;
    let canonicalName = normalizePersonNameUpper(r.full_name);
    if (linkedUserId && usersLookup.byId.has(linkedUserId)) {
      canonicalName = normalizePersonNameUpper(usersLookup.byId.get(linkedUserId).full_name) || canonicalName;
    } else {
      const linkedUser = await findUserForProfile(query, institutionId, r, "teacher_profiles");
      if (linkedUser?.id) {
        linkedUserId = Number(linkedUser.id);
        canonicalName = normalizePersonNameUpper(linkedUser.full_name) || canonicalName;
      } else {
        canonicalName = normalizePersonNameUpper(resolveProfileCanonicalName(r, usersLookup));
        linkedUserId = linkedUserId
          || Number(usersLookup.byEmail.get(clean(r.email_address).toLowerCase())?.id || 0)
          || Number(usersLookup.byName.get(clean(r.full_name).toLowerCase())?.id || 0)
          || null;
      }
    }
    pushTeacher({
      id: r.id,
      user_id: linkedUserId,
      full_name: canonicalName,
      category: clean(r.category) || "Teacher",
      role: isTpVlCategory(r.category) ? "TP_VL" : "TEACHER",
      source: "teacher_profiles"
    });
  }

  let supportStaff = [];
  try {
    const supportRows = await query(
      `SELECT id, user_id, full_name, staff_category, employment_status, email_address, phone_number
       FROM non_teaching_staff_profiles
       WHERE institution_id = ?
         AND TRIM(COALESCE(full_name, '')) <> ''
         AND ${activeEmploymentSql}
       ORDER BY full_name ASC`,
      [institutionId]
    );
    supportStaff = [];
    for (const r of supportRows) {
      let linkedUserId = Number(r.user_id || 0) || null;
      let canonicalName = normalizePersonNameUpper(r.full_name);
      if (linkedUserId && usersLookup.byId.has(linkedUserId)) {
        canonicalName = normalizePersonNameUpper(usersLookup.byId.get(linkedUserId).full_name) || canonicalName;
      } else {
        const linkedUser = await findUserForProfile(query, institutionId, r, "non_teaching_staff_profiles");
        if (linkedUser?.id) {
          linkedUserId = Number(linkedUser.id);
          canonicalName = normalizePersonNameUpper(linkedUser.full_name) || canonicalName;
        } else {
          canonicalName = normalizePersonNameUpper(resolveProfileCanonicalName(r, usersLookup));
          linkedUserId = linkedUserId
            || Number(usersLookup.byEmail.get(clean(r.email_address).toLowerCase())?.id || 0)
            || Number(usersLookup.byName.get(clean(r.full_name).toLowerCase())?.id || 0)
            || null;
        }
      }
      const item = {
        id: r.id,
        user_id: linkedUserId,
        full_name: canonicalName,
        category: clean(r.staff_category) || "Support Staff",
        role: "SUPPORT",
        source: "non_teaching_staff_profiles"
      };
      const key = clean(item.full_name).toLowerCase();
      if (!key || seenNames.has(key)) continue;
      seenNames.add(key);
      supportStaff.push(item);
    }
  } catch (_) {
    /* optional table */
  }

  const userTeacherRows = await query(
    `SELECT u.id, u.full_name, u.role
     FROM users u
     WHERE u.institution_id = ?
       AND u.is_active = 1
       AND u.role IN ('TEACHER','SENIOR_TEACHER','HEAD_OF_DEPARTMENT','HEAD_TEACHER','DEPUTY_HEAD_TEACHER','DEPUTY_PRINCIPAL','HEAD_OF_INSTITUTION','HEAD_OF_INSTITUTION_2','CLASS_TEACHER','NON_TEACHING_STAFF')
     ORDER BY u.full_name ASC`,
    [institutionId]
  ).catch(() => []);

  for (const r of userTeacherRows) {
    const name = clean(r.full_name);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    const role = clean(r.role) || "TEACHER";
    const item = {
    id: r.id,
      user_id: r.id,
      full_name: name,
      category: role,
      role,
    source: "users"
    };
    if (role === "NON_TEACHING_STAFF") supportStaff.push(item);
    else if (isTpVlCategory(role)) tpVl.push(item);
    else teachers.push(item);
  }

  const items = [...teachers, ...tpVl, ...supportStaff];
  return { teachers, tp_vl: tpVl, support_staff: supportStaff, items };
}

async function listWorkflowTeachers(query, institutionId) {
  const grouped = await listWorkflowTeachersGrouped(query, institutionId);
  return grouped.items;
}

async function saveTimetable(query, institutionId, body, userId) {
  const batchId = Number(body.batch_id || 0);
  if (!batchId) return { error: "batch_id required.", status: 400 };
  const scheduleJson = body.schedule_json || body;
  const id = Number(body.id || 0);
  if (id) {
    await query(
      `UPDATE exam_timetable_schedules SET schedule_json=?, status=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
      [jsonStr(scheduleJson), clean(body.status) || "draft", id, institutionId]
    );
    return { id, schedule_json: scheduleJson };
  }
  const result = await query(
    `INSERT INTO exam_timetable_schedules (institution_id, batch_id, schedule_json, status, created_by) VALUES (?,?,?,?,?)`,
    [institutionId, batchId, jsonStr(scheduleJson), clean(body.status) || "draft", userId]
  );
  return { id: result.insertId, schedule_json: scheduleJson };
}

async function deleteTimetable(query, institutionId, timetableId) {
  await query(
    `UPDATE exam_timetable_schedules SET status='archived', updated_at=NOW() WHERE id=? AND institution_id=?`,
    [timetableId, institutionId]
  );
  return { id: timetableId, status: "archived" };
}

const LOWER_PRIMARY_GRADE_RE = /^(pp\s*1|pp\s*2|pp1|pp2|play\s*group|playgroup|pre\s*-?\s*primary|grade\s*[1-3])$/i;

function isLowerPrimaryGrade(grade) {
  const g = clean(grade).toLowerCase().replace(/\s+/g, " ");
  if (!g) return false;
  return LOWER_PRIMARY_GRADE_RE.test(g);
}

function addMinutesToTime(timeStr, minutes) {
  const parts = String(timeStr || "08:00").split(":");
  const h = Number(parts[0]) || 8;
  const m = Number(parts[1]) || 0;
  const total = (h * 60 + m + Number(minutes || 0)) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

async function loadClassTeacherMap(query, institutionId) {
  const map = new Map();
  const rows = await query(
    `SELECT teacher_profile_id, teacher_name, grade, stream,
            COUNT(DISTINCT learning_area) AS la_count, COUNT(*) AS slot_count
     FROM teacher_timetable
     WHERE institution_id = ?
       AND grade IS NOT NULL AND TRIM(grade) <> ''
     GROUP BY teacher_profile_id, teacher_name, grade, stream
     ORDER BY la_count DESC, slot_count DESC`,
    [institutionId]
  ).catch(() => []);
  for (const r of rows) {
    const grade = clean(r.grade);
    const stream = clean(r.stream) || "All";
    const key = `${grade}|${stream}`;
    if (!map.has(key)) {
      map.set(key, {
        id: r.teacher_profile_id,
        name: clean(r.teacher_name) || `Teacher ${r.teacher_profile_id}`
      });
    }
  }
  try {
    const allocRows = await query(
      `SELECT teacher_profile_id, teacher_name, teacher_key, grade, stream,
              COUNT(DISTINCT learning_area) AS la_count
       FROM staff_lesson_allocations
       WHERE institution_id = ? AND grade IS NOT NULL AND TRIM(grade) <> ''
       GROUP BY teacher_profile_id, teacher_name, teacher_key, grade, stream
       ORDER BY la_count DESC`,
      [institutionId]
    );
    for (const r of allocRows) {
      const grade = clean(r.grade);
      const stream = clean(r.stream) || "All";
      const key = `${grade}|${stream}`;
      if (!map.has(key)) {
        map.set(key, {
          id: r.teacher_profile_id,
          name: clean(r.teacher_name) || clean(r.teacher_key)
        });
      }
    }
  } catch (_) {
    /* staff_lesson_allocations optional until migrated */
  }
  return map;
}

async function listWorkflowTeachersEnriched(query, institutionId) {
  const grouped = await listWorkflowTeachersGrouped(query, institutionId);
  const classMap = await loadClassTeacherMap(query, institutionId);
  const enrich = (t) => {
    const assignments = [];
    for (const [key, ct] of classMap.entries()) {
      if (
        Number(ct.id) === Number(t.id) ||
        clean(ct.name).toLowerCase() === clean(t.full_name).toLowerCase()
      ) {
        const [grade, stream] = key.split("|");
        assignments.push({ grade, stream, role: "class_teacher" });
      }
    }
    return { ...t, class_assignments: assignments };
  };
  return {
    teachers: grouped.teachers.map(enrich),
    tp_vl: grouped.tp_vl.map(enrich),
    support_staff: grouped.support_staff.map(enrich),
    items: grouped.items.map(enrich)
  };
}

async function autoGenerateExamTimetable(query, institutionId, body, userId) {
  const batchIds = (Array.isArray(body.batch_ids) ? body.batch_ids : [])
    .map((id) => Number(id))
    .filter((id) => id > 0);
  if (!batchIds.length) return { error: "Select at least one exam batch.", status: 400 };

  const allTeachers = await listWorkflowTeachers(query, institutionId);
  if (!allTeachers.length) {
    return { error: "No teachers found. Register teachers in the Teachers database first.", status: 400 };
  }

  const invIds = new Set(
    (Array.isArray(body.invigilator_ids) ? body.invigilator_ids : []).map(Number).filter(Boolean)
  );
  const supIds = new Set(
    (Array.isArray(body.supervisor_ids) ? body.supervisor_ids : []).map(Number).filter(Boolean)
  );

  let invPool = invIds.size
    ? allTeachers.filter((t) => invIds.has(Number(t.id)))
    : allTeachers.filter((t) => !/HEAD|DEPUTY|PRINCIPAL|HOI/i.test(clean(t.role)));
  let supPool = supIds.size
    ? allTeachers.filter((t) => supIds.has(Number(t.id)))
    : allTeachers.filter((t) => /HEAD|DEPUTY|PRINCIPAL|HOI|SENIOR|HOD/i.test(clean(t.role)));
  if (!invPool.length) invPool = [...allTeachers];
  if (!supPool.length) supPool = [...allTeachers];

  const classTeacherMap = await loadClassTeacherMap(query, institutionId);
  const baseDate = clean(body.start_date) || new Date().toISOString().slice(0, 10);
  const baseTime = clean(body.start_time) || "08:00";
  let invIdx = 0;
  let supIdx = 0;
  let dayOffset = 0;
  const results = [];

  for (const batchId of batchIds) {
    const batch = await getBatch(query, institutionId, batchId);
    if (!batch) continue;
    const grade = clean(batch.grade);
    const streams = batch.batch_json?.grade_memory?.streams || batch.batch_json?.streams || [];
    const las = batch.batch_json?.grade_memory?.learning_areas || batch.batch_json?.learning_areas || [];
    const streamList = streams.length ? streams : ["All"];
    const slots = [];
    let slotIndex = 0;

    for (const la of las) {
      const laName = clean(la.learning_area || la);
      if (!laName) continue;
      const durH = Number(la.duration_hours ?? 2);
      const durM = Number(la.duration_minutes ?? 0);
      const durationMin = durH * 60 + durM || 120;
      const timeStart = addMinutesToTime(baseTime, slotIndex * (durationMin + 30));
      const timeEnd = addMinutesToTime(timeStart, durationMin);
      const dateParts = baseDate.split("-");
      const examDate =
        dateParts.length === 3
          ? `${dateParts[0]}-${dateParts[1]}-${String(Math.min(28, Number(dateParts[2]) + dayOffset)).padStart(2, "0")}`
          : baseDate;

      const invCount = Math.max(1, Number(body.invigilators_per_slot || 1));
      const invigilators = [];
      for (let i = 0; i < invCount; i += 1) {
        invigilators.push(invPool[invIdx % invPool.length].full_name);
        invIdx += 1;
      }

      const supervisors = [];
      const isLower = isLowerPrimaryGrade(grade);
      if (isLower) {
        for (const stream of streamList) {
          const ct =
            classTeacherMap.get(`${grade}|${clean(stream)}`) || classTeacherMap.get(`${grade}|All`);
          if (ct?.name && !supervisors.includes(ct.name)) supervisors.push(ct.name);
        }
      }
      const supCount = Math.max(1, Number(body.supervisors_per_slot || 1));
      while (supervisors.length < supCount) {
        const name = supPool[supIdx % supPool.length].full_name;
        supIdx += 1;
        if (!supervisors.includes(name)) supervisors.push(name);
      }

      slots.push({
        learning_area: laName,
        grade,
        streams: streamList,
        date: examDate,
        time_start: timeStart,
        time_end: timeEnd,
        duration_hours: durH,
        duration_minutes: durM,
        invigilator_count: invCount,
        supervisor_count: supervisors.length,
        invigilators,
        supervisors,
        ai_generated: true,
        lower_primary_class_teacher_rule: isLower
      });
      slotIndex += 1;
      if (slotIndex >= 3) {
        dayOffset += 1;
        slotIndex = 0;
      }
    }

    if (!slots.length) continue;
    const saved = await saveTimetable(
      query,
      institutionId,
      {
        batch_id: batchId,
        schedule_json: {
          slots,
          ai_auto_generated: true,
          generated_at: new Date().toISOString()
        },
        status: "published"
      },
      userId
    );
    results.push({
      batch_id: batchId,
      batch_number: batch.batch_number,
      grade,
      timetable_id: saved.id,
      slots_count: slots.length,
      lower_primary: isLowerPrimaryGrade(grade)
    });
  }

  if (!results.length) {
    return { error: "No timetables generated. Ensure batches have learning areas.", status: 400 };
  }
  return {
    message: `AI Auto Timetable generated for ${results.length} batch(es) — ${results.reduce((s, r) => s + r.slots_count, 0)} slot(s).`,
    timetables: results,
    total_slots: results.reduce((s, r) => s + r.slots_count, 0)
  };
}

async function listRoomSeating(query, institutionId, batchId) {
  const params = [institutionId];
  let sql = `SELECT * FROM exam_room_seating_plans WHERE institution_id = ? AND status != 'archived'`;
  if (batchId) {
    sql += ` AND batch_id = ?`;
    params.push(batchId);
  }
  sql += ` ORDER BY updated_at DESC LIMIT 200`;
  const rows = await query(sql, params).catch(() => []);
  return rows.map(mapRow);
}

async function saveRoomSeating(query, institutionId, body, userId) {
  const batchId = Number(body.batch_id || 0);
  if (!batchId) return { error: "batch_id required.", status: 400 };
  const planJson = body.plan_json || body;
  const id = Number(body.id || 0);
  if (id) {
    await query(
      `UPDATE exam_room_seating_plans SET plan_json=?, timetable_id=?, status=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
      [jsonStr(planJson), body.timetable_id || null, clean(body.status) || "draft", id, institutionId]
    );
    return { id, plan_json: planJson };
  }
  const result = await query(
    `INSERT INTO exam_room_seating_plans (institution_id, batch_id, timetable_id, plan_json, status, created_by) VALUES (?,?,?,?,?,?)`,
    [institutionId, batchId, body.timetable_id || null, jsonStr(planJson), clean(body.status) || "draft", userId]
  );
  return { id: result.insertId, plan_json: planJson };
}

async function listMarkingAuth(query, institutionId, batchId) {
  const params = [institutionId];
  let sql = `SELECT * FROM exam_marking_authorizations WHERE institution_id = ?`;
  if (batchId) {
    sql += ` AND (batch_id = ? OR batch_id IS NULL)`;
    params.push(batchId);
  }
  sql += ` ORDER BY created_at DESC LIMIT 500`;
  const rows = await query(sql, params).catch(() => []);
  return rows.map(mapRow);
}

async function saveMarkingAuth(query, institutionId, body, userId) {
  let id = Number(body.id || 0);
  const canonical = await resolveCanonicalStaffName(query, institutionId, {
    userId: body.user_id,
    staffName: body.staff_name
  });
  const staffName = clean(canonical.staff_name || body.staff_name);
  const staffUserId = canonical.user_id || body.user_id || null;
  const batchId = body.batch_id || null;
  if (!id && (staffName || staffUserId) && batchId) {
    let existing = [];
    if (staffUserId) {
      existing = await query(
        `SELECT id FROM exam_marking_authorizations WHERE institution_id = ? AND batch_id = ? AND user_id = ? LIMIT 1`,
        [institutionId, batchId, staffUserId]
      ).catch(() => []);
    }
    if (!existing[0]?.id && staffName) {
      existing = await query(
      `SELECT id FROM exam_marking_authorizations WHERE institution_id = ? AND batch_id = ? AND staff_name = ? LIMIT 1`,
      [institutionId, batchId, staffName]
    ).catch(() => []);
    }
    if (existing[0]?.id) id = Number(existing[0].id);
  }
  const payload = {
    batch_id: body.batch_id || null,
    user_id: staffUserId,
    staff_name: staffName,
    role_type: clean(body.role_type) || "teacher",
    grades_json: jsonStr(body.grades || body.grades_json || []),
    streams_json: jsonStr(body.streams || body.streams_json || []),
    learning_areas_json: jsonStr(body.learning_areas || body.learning_areas_json || []),
    can_enter_marks: body.can_enter_marks ? 1 : 0,
    can_mark_papers: body.can_mark_papers ? 1 : 0,
    papers_json: jsonStr(body.papers || body.papers_json || [])
  };
  if (id) {
    await query(
      `UPDATE exam_marking_authorizations SET batch_id=?, user_id=?, staff_name=?, role_type=?,
       grades_json=?, streams_json=?, learning_areas_json=?, can_enter_marks=?, can_mark_papers=?, papers_json=?, updated_at=NOW()
       WHERE id=? AND institution_id=?`,
      [payload.batch_id, payload.user_id, payload.staff_name, payload.role_type,
        payload.grades_json, payload.streams_json, payload.learning_areas_json,
        payload.can_enter_marks, payload.can_mark_papers, payload.papers_json, id, institutionId]
    );
    return { id };
  }
  const result = await query(
    `INSERT INTO exam_marking_authorizations
     (institution_id, batch_id, user_id, staff_name, role_type, grades_json, streams_json, learning_areas_json, can_enter_marks, can_mark_papers, papers_json, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [institutionId, payload.batch_id, payload.user_id, payload.staff_name, payload.role_type,
      payload.grades_json, payload.streams_json, payload.learning_areas_json,
      payload.can_enter_marks, payload.can_mark_papers, payload.papers_json, userId]
  );
  return { id: result.insertId };
}

async function deleteMarkingAuth(query, institutionId, authId) {
  await query(
    `DELETE FROM exam_marking_authorizations WHERE id = ? AND institution_id = ?`,
    [authId, institutionId]
  );
  return { id: authId, deleted: true };
}

function mapEntryRow(row) {
  const out = mapRow(row);
  if (!out) return null;
  if (out.entry_start) out.entry_start = String(out.entry_start).slice(0, 16).replace(" ", "T");
  if (out.entry_end) out.entry_end = String(out.entry_end).slice(0, 16).replace(" ", "T");
  return out;
}

async function fetchEntryAuthRows(query, institutionId, batchId) {
  const params = [institutionId];
  let sql = `SELECT * FROM exam_entry_authorizations WHERE institution_id = ?`;
  if (batchId) {
    sql += ` AND (batch_id = ? OR batch_id IS NULL)`;
    params.push(batchId);
  }
  sql += ` ORDER BY created_at DESC LIMIT 500`;
  const rows = await query(sql, params).catch(() => []);
  return rows.map(mapEntryRow);
}

async function listEntryAuth(query, institutionId, batchId, opts = {}) {
  const parts = { institutionId, batchId: batchId || "all" };
  if (!opts.skipCache) {
    const cached = await cacheService.get("exam_entry_auth", parts);
    if (cached) return cached;
  }
  const data = await fetchEntryAuthRows(query, institutionId, batchId);
  if (!opts.skipCache) {
    await cacheService.set("exam_entry_auth", parts, data, Math.ceil(ENTRY_AUTH_LIST_CACHE_MS / 1000));
  }
  return data;
}

async function findEntryAuthIdForScope(query, institutionId, batchId, staffUserId, staffName, gradesRaw, streamsRaw) {
  const rows = await query(
    `SELECT id, user_id, staff_name, grades_json, streams_json FROM exam_entry_authorizations
     WHERE institution_id = ? AND batch_id = ?`,
    [institutionId, batchId]
  ).catch(() => []);
  const reqGrade = (gradesRaw || []).find((g) => g && !isAllGradeValue(g)) || clean(gradesRaw[0]) || "";
  const reqStream = (streamsRaw || []).find((s) => s && !/^all$/i.test(clean(s))) || "";
  let fallbackId = 0;
  for (const row of rows) {
    const rowUid = Number(row.user_id) || 0;
    if (rowUid > 0) {
      if (!staffUserId || rowUid !== Number(staffUserId)) continue;
    } else if (!(staffName && staffNameMatches(row.staff_name, staffName))) {
      continue;
    }
    const grades = parseJson(row.grades_json, []);
    const streams = parseJson(row.streams_json, []);
    const gradeOk = !reqGrade || gradeMatchesAuthScope(grades, reqGrade);
    const streamOk = !reqStream || streamMatchesAuthScope(streams, reqStream);
    if (!gradeOk || !streamOk) continue;
    const exactGrade = !reqGrade || grades.some((g) => clean(g).toLowerCase() === clean(reqGrade).toLowerCase());
    const exactStream = !reqStream || streams.some((s) => clean(s).toLowerCase() === clean(reqStream).toLowerCase());
    if (exactGrade && exactStream) return Number(row.id);
    if (!fallbackId) fallbackId = Number(row.id);
  }
  return fallbackId;
}

async function dedupeEntryAuthScopeRecords(query, institutionId, batchId, staffUserId, staffName, gradesRaw, streamsRaw, keepId) {
  if (!keepId || !batchId) return;
  const rows = await query(
    `SELECT id, user_id, staff_name, grades_json, streams_json FROM exam_entry_authorizations
     WHERE institution_id = ? AND batch_id = ? AND id <> ?`,
    [institutionId, batchId, keepId]
  ).catch(() => []);
  for (const row of rows) {
    const rowUid = Number(row.user_id) || 0;
    if (rowUid > 0) {
      if (!staffUserId || rowUid !== Number(staffUserId)) continue;
    } else if (!(staffName && staffNameMatches(row.staff_name, staffName))) {
      continue;
    }
    const grades = parseJson(row.grades_json, []);
    const streams = parseJson(row.streams_json, []);
    const reqGrade = (gradesRaw || []).find((g) => g && !isAllGradeValue(g)) || "";
    const reqStream = (streamsRaw || []).find((s) => s && !/^all$/i.test(clean(s))) || "";
    const gradeOk = !reqGrade || gradeMatchesAuthScope(grades, reqGrade);
    const streamOk = !reqStream || streamMatchesAuthScope(streams, reqStream);
    if (gradeOk && streamOk) {
      await query(
        `DELETE FROM exam_entry_authorizations WHERE id = ? AND institution_id = ?`,
        [row.id, institutionId]
      ).catch(() => null);
    }
  }
}

function learningAreaMatchesAllowed(name, allowedSet) {
  const key = clean(name).toLowerCase();
  if (!key) return false;
  if (!allowedSet || !allowedSet.size) return true;
  if (allowedSet.has(key)) return true;
  const stem = key.replace(/\s+activities$/i, "").replace(/\s+language activities$/i, "").trim();
  for (const candidate of allowedSet) {
    if (key.startsWith(candidate) || candidate.startsWith(key)) return true;
    const candStem = candidate.replace(/\s+activities$/i, "").replace(/\s+language activities$/i, "").trim();
    if (stem && candStem && (stem.startsWith(candStem) || candStem.startsWith(stem))) return true;
    const base = key.split("/")[0].trim();
    if (candidate === base || candidate.startsWith(base)) return true;
    if ((stem.includes("math") || key.includes("math")) && candidate.includes("math")) return true;
    if ((stem.includes("english") || key.includes("english")) && candidate.includes("english")) return true;
    if ((stem.includes("kiswahili") || key.includes("kiswahili")) && candidate.includes("kiswahili")) return true;
    if ((stem.includes("integrated learning") || key.includes("integrated learning")) && candidate.includes("integrated learning")) return true;
    if ((stem.includes("environmental") || key.includes("environmental")) && candidate.includes("environmental")) return true;
    if ((stem.includes("creative") || key.includes("creative")) && candidate.includes("creative")) return true;
    if ((stem.includes("religious") || key.includes("religious") || key.includes("cre")) && (candidate.includes("religious") || candidate.includes("cre"))) return true;
    const norm = (s) => clean(s).toLowerCase().replace(/\s+&\s+/g, " and ").replace(/\s+/g, " ").trim();
    const nKey = norm(name);
    const nCand = norm(candidate);
    if (nKey.includes("science") && nKey.includes("tech") && nCand.includes("science") && nCand.includes("tech")) return true;
    if (nKey.includes("agriculture") && nCand.includes("agriculture")) return true;
    if (nKey.includes("social") && nKey.includes("stud") && nCand.includes("social") && nCand.includes("stud")) return true;
    if (nKey.includes("creative") && nCand.includes("creative")) return true;
    if (nKey.includes("pre-technical") && nCand.includes("pre-technical")) return true;
  }
  return false;
}

async function saveEntryAuth(query, institutionId, body, userId) {
  let id = Number(body.id || 0);
  const canonical = await resolveCanonicalStaffName(query, institutionId, {
    userId: body.user_id,
    staffName: body.staff_name
  });
  const staffName = clean(canonical.staff_name || body.staff_name);
  const staffUserId = canonical.user_id || body.user_id || null;
  const batchId = body.batch_id || null;
  const gradesRawEarly = Array.isArray(body.grades) ? body.grades : (Array.isArray(body.grades_json) ? body.grades_json : []);
  const streamsRawEarly = Array.isArray(body.streams) ? body.streams : (Array.isArray(body.streams_json) ? body.streams_json : []);
  if (!id && (staffName || staffUserId) && batchId) {
    const scopedId = await findEntryAuthIdForScope(
      query, institutionId, batchId, staffUserId, staffName, gradesRawEarly, streamsRawEarly
    );
    if (scopedId) id = scopedId;
  }
  const entryStart = normalizeEntryDatetime(body.entry_start || body.entryStart || null);
  const entryEnd = normalizeEntryDatetime(body.entry_end || body.entryEnd || null);
  let gradesRaw = [...gradesRawEarly];
  let learningAreasRaw = Array.isArray(body.learning_areas)
    ? body.learning_areas
    : (Array.isArray(body.learning_areas_json) ? body.learning_areas_json : []);
  learningAreasRaw = [...new Set(learningAreasRaw.map((la) => clean(typeof la === "string" ? la : la?.learning_area || la?.name)).filter(Boolean))];
  const replaceLas = body.replace === true || body.replace_las === true;
  if (replaceLas && !learningAreasRaw.length && id) {
    const preserveRows = await query(
      `SELECT learning_areas_json FROM exam_entry_authorizations WHERE id = ? AND institution_id = ? LIMIT 1`,
      [id, institutionId]
    ).catch(() => []);
    learningAreasRaw = parseJson(preserveRows[0]?.learning_areas_json, []);
  }
  if (id && !replaceLas && learningAreasRaw.length) {
    const existingRows = await query(
      `SELECT learning_areas_json, grades_json FROM exam_entry_authorizations WHERE id = ? AND institution_id = ? LIMIT 1`,
      [id, institutionId]
    ).catch(() => []);
    const existingLas = parseJson(existingRows[0]?.learning_areas_json, []);
    learningAreasRaw = [...new Set([...existingLas, ...learningAreasRaw])];
    const existingGrades = parseJson(existingRows[0]?.grades_json, []);
    const mergedGrades = [...new Set([
      ...existingGrades.filter((g) => g && !isAllGradeValue(g)),
      ...gradesRaw.filter((g) => g && !isAllGradeValue(g))
    ])];
    if (mergedGrades.length) {
      gradesRaw = mergedGrades;
    }
  }
  const authGrade = gradesRaw.find((g) => g && !isAllGradeValue(g)) || clean(body.grade);
  if (authGrade && learningAreasRaw.length) {
    const allowed = new Set(
      (cbcLibrary.getLearningAreasForGrade(authGrade) || []).map((x) => clean(x).toLowerCase())
    );
    if (allowed.size) {
      const beforeFilter = [...learningAreasRaw];
      const filtered = learningAreasRaw.filter((la) => learningAreaMatchesAllowed(la, allowed));
      // Keep submitted LAs when curriculum alias matching would strip valid names (e.g. Science and Technology vs Science & Technology).
      learningAreasRaw = filtered.length ? filtered : beforeFilter;
    }
  }
  const payload = {
    batch_id: batchId,
    user_id: staffUserId,
    staff_name: staffName,
    role_type: clean(body.role_type) || "teacher",
    grades_json: jsonStr(gradesRaw),
    streams_json: jsonStr(body.streams || body.streams_json || []),
    learning_areas_json: jsonStr(learningAreasRaw),
    entry_start: entryStart || null,
    entry_end: entryEnd || null
  };
  if (id) {
    const prevRows = await query(
      `SELECT user_id, staff_name, grades_json, streams_json, learning_areas_json FROM exam_entry_authorizations WHERE id=? AND institution_id=? LIMIT 1`,
      [id, institutionId]
    ).catch(() => []);
    const prev = prevRows[0];
    await query(
      `UPDATE exam_entry_authorizations SET batch_id=?, user_id=?, staff_name=?, role_type=?,
       grades_json=?, streams_json=?, learning_areas_json=?, entry_start=?, entry_end=?, updated_at=NOW()
       WHERE id=? AND institution_id=?`,
      [
        payload.batch_id, payload.user_id, payload.staff_name, payload.role_type,
        payload.grades_json, payload.streams_json, payload.learning_areas_json,
        payload.entry_start, payload.entry_end, id, institutionId
      ]
    );
    if (prev && (Number(prev.user_id || 0) !== Number(staffUserId || 0) || clean(prev.staff_name) !== staffName)) {
      const prevGrades = parseJson(prev.grades_json, []);
      const prevStreams = parseJson(prev.streams_json, []);
      const prevLas = parseJson(prev.learning_areas_json, []);
      await query(
        `DELETE FROM exam_marking_authorizations
         WHERE institution_id=? AND batch_id=? AND (user_id=? OR staff_name=?)`,
        [institutionId, batchId, prev.user_id || 0, clean(prev.staff_name)]
      ).catch(() => null);
      if (prev.user_id || clean(prev.staff_name)) {
        await query(
          `UPDATE exam_entry_authorizations SET learning_areas_json='[]', updated_at=NOW()
           WHERE institution_id=? AND batch_id=? AND id<>? AND (user_id=? OR staff_name=?)`,
          [institutionId, batchId, id, prev.user_id || 0, clean(prev.staff_name)]
        ).catch(() => null);
      }
      void prevGrades;
      void prevStreams;
      void prevLas;
    }
    await dedupeEntryAuthScopeRecords(
      query, institutionId, batchId, staffUserId, staffName, gradesRaw,
      body.streams || body.streams_json || [], id
    );
    invalidateEntryAuthListCache(institutionId, batchId);
    return { id, learning_areas: learningAreasRaw };
  }
  const result = await query(
    `INSERT INTO exam_entry_authorizations
     (institution_id, batch_id, user_id, staff_name, role_type, grades_json, streams_json, learning_areas_json, entry_start, entry_end, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [
      institutionId, payload.batch_id, payload.user_id, payload.staff_name, payload.role_type,
      payload.grades_json, payload.streams_json, payload.learning_areas_json,
      payload.entry_start, payload.entry_end, userId
    ]
  );
  await dedupeEntryAuthScopeRecords(
    query, institutionId, batchId, staffUserId, staffName, gradesRaw,
    body.streams || body.streams_json || [], result.insertId
  );
  invalidateEntryAuthListCache(institutionId, batchId);
  return { id: result.insertId, learning_areas: learningAreasRaw };
}

async function saveEntryAuthBulk(query, institutionId, body, userId) {
  const items = Array.isArray(body?.items) ? body.items : [];
  if (!items.length) return { error: "items array is required.", status: 400 };
  const saved = [];
  const errors = [];
  for (const item of items) {
    const result = await saveEntryAuth(query, institutionId, item, userId).catch((err) => ({
      error: err?.message || "Save failed."
    }));
    if (result?.error) {
      errors.push({
        staff_name: item.staff_name,
        error: result.error
      });
    } else {
      saved.push(result);
    }
  }
  return {
    saved: saved.length,
    items: saved,
    errors,
    message: saved.length
      ? `${saved.length} authorization record(s) saved.`
      : "No authorizations saved."
  };
}

async function deleteEntryAuth(query, institutionId, authId) {
  const rows = await query(
    `SELECT batch_id FROM exam_entry_authorizations WHERE id = ? AND institution_id = ? LIMIT 1`,
    [authId, institutionId]
  ).catch(() => []);
  await query(
    `DELETE FROM exam_entry_authorizations WHERE id = ? AND institution_id = ?`,
    [authId, institutionId]
  );
  invalidateEntryAuthListCache(institutionId, rows[0]?.batch_id || null);
  return { id: authId, deleted: true };
}

const MARKS_ENTRY_ADMIN_ROLES = new Set([
  "PRINCIPAL", "HEAD_OF_INSTITUTION", "HEAD_OF_INSTITUTION_2", "ADMIN",
  "DEPUTY_HEAD_OF_INSTITUTION", "DEPUTY_PRINCIPAL", "DIRECTOR_OF_STUDIES",
  "SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "ICT_MANAGER", "SYSTEM_ADMINISTRATOR"
]);

const MARKS_DOUBLE_ENTRY_NON_ADMIN_MSG = "Marks already entered for this learner. Editing is restricted to Principal/HOI, Principal/HOI 2, Deputy Principal/HOI, or Director of Studies.";
const MARKS_DOUBLE_ENTRY_ADMIN_MSG = "Marks already entered — please use Edit.";

const MARKS_ENTRY_LEADERSHIP_BYPASS_ROLES = new Set([
  "PRINCIPAL", "HEAD_OF_INSTITUTION", "HEAD_OF_INSTITUTION_2", "ADMIN",
  "DEPUTY_HEAD_OF_INSTITUTION", "DEPUTY_PRINCIPAL", "DIRECTOR_OF_STUDIES",
  "SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "SYSTEM_ADMINISTRATOR"
]);

async function resolveBatchGlobalEntryWindow(query, institutionId, batchId) {
  const bid = Number(batchId || 0);
  if (!bid) return { entry_start: null, entry_end: null, active: null, explicitly_closed: false };
  const batch = await getBatch(query, institutionId, bid);
  const fromBatch = batch?.batch_json?.entry_window || {};
  const explicitlyClosed = entryWindowIsExplicitlyClosed(fromBatch);
  const active = explicitlyClosed ? false : true;
  if (fromBatch.start || fromBatch.end) {
    return {
      entry_start: fromBatch.start || null,
      entry_end: fromBatch.end || null,
      active,
      explicitly_closed: explicitlyClosed
    };
  }
  const rows = await query(
    `SELECT entry_start, entry_end FROM exam_entry_authorizations
     WHERE institution_id = ? AND batch_id = ? AND entry_start IS NOT NULL AND entry_end IS NOT NULL
     ORDER BY updated_at DESC LIMIT 1`,
    [institutionId, bid]
  ).catch(() => []);
  if (rows[0]) {
    return {
      entry_start: rows[0].entry_start || null,
      entry_end: rows[0].entry_end || null,
      active,
      explicitly_closed: explicitlyClosed
    };
  }
  return { entry_start: null, entry_end: null, active, explicitly_closed: explicitlyClosed };
}

function entryWindowIsExplicitlyClosed(win = {}) {
  if (!win || typeof win !== "object") return false;
  if (win.active === false || win.active === 0) return true;
  if (String(win.active).toLowerCase() === "false") return true;
  if (win.closed_at) return true;
  return false;
}

function assertGlobalEntryWindowForRole(globalWin, roleKey) {
  if (MARKS_ENTRY_LEADERSHIP_BYPASS_ROLES.has(roleKey)) return { ok: true };
  if (globalWin?.explicitly_closed || globalWin?.active === false) {
    return {
      ok: false,
      reason: "entry_not_open",
      message: "Marks entry window is closed. Contact the Principal/HOI or Deputy Principal/HOI to reopen."
    };
  }
  if (!globalWin?.entry_start && !globalWin?.entry_end) return { ok: true };
  const startMs = parseEatMs(globalWin.entry_start);
  const endMs = parseEatMs(globalWin.entry_end);
  const now = Date.now();
  if (startMs && now < startMs) {
    return { ok: false, reason: "entry_not_open", message: "Marks entry window has not opened yet." };
  }
  if (endMs && now > endMs) {
    return {
      ok: false,
      reason: "entry_window_closed",
      message: "Marks entry window has closed. Contact the Principal/HOI or Deputy Principal/HOI to reopen or extend the entry window."
    };
  }
  return { ok: true };
}

function staffNameMatches(storedName, userName) {
  const clean = (v) => String(v || "").trim().replace(/\s+/g, " ");
  const a = clean(storedName).toLowerCase();
  const b = clean(userName).toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  const tokens = (name) => clean(name).split(/[\s\-–—/]+/).filter((t) => t.length > 1);
  const tokensA = tokens(storedName);
  const tokensB = tokens(userName);
  if (!tokensA.length || !tokensB.length) return false;
  if (tokensA.length === 1 && tokensB.length === 1) return tokensA[0] === tokensB[0];
  if (tokensA.length >= 2 && tokensB.length >= 2) {
    return tokensA[0] === tokensB[0] && tokensA[tokensA.length - 1] === tokensB[tokensB.length - 1];
  }
  return false;
}

function gradeMatchesAuthScope(authGrades, grade) {
  const grades = authGrades || [];
  if (!grades.length || grades.includes("All")) return true;
  const g = clean(grade);
  if (!g || /^all$/i.test(g)) return true;
  const variants = new Set(gradeMatchVariants(g).map((item) => clean(item).toLowerCase()));
  return grades.some((item) => variants.has(clean(item).toLowerCase()));
}

function streamNameVariants(stream) {
  const s = clean(stream);
  if (!s || /^all$/i.test(s)) return ["All"];
  const out = new Set([s]);
  const codeToName = { B: "Blue", O: "Orange", V: "Violet", Y: "Yellow" };
  if (s.length === 1) {
    const name = codeToName[s.toUpperCase()];
    if (name) out.add(name);
  } else {
    out.add(s.charAt(0).toUpperCase());
    const fromCode = codeToName[s.charAt(0).toUpperCase()];
    if (fromCode) out.add(fromCode);
  }
  return [...out];
}

function streamsEquivalent(a, b) {
  const sa = clean(a);
  const sb = clean(b);
  if (!sa || !sb) return true;
  if (/^all$/i.test(sa) || /^all$/i.test(sb)) return true;
  const aVars = streamNameVariants(sa).map((v) => clean(v).toLowerCase());
  const bVars = streamNameVariants(sb).map((v) => clean(v).toLowerCase());
  return aVars.some((v) => bVars.includes(v));
}

function streamMatchesAuthScope(authStreams, stream) {
  const streams = authStreams || [];
  if (!streams.length || streams.some((item) => /^all$/i.test(clean(item)))) return true;
  const s = clean(stream);
  if (!s || /^all$/i.test(s)) return true;
  return streams.some((item) => streamsEquivalent(item, s));
}

function normalizeUserRoleKey(role) {
  let base = clean(role).toUpperCase().replace(/[\s/\-]+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  const aliases = {
    HOI2: "HEAD_OF_INSTITUTION_2",
    HOI_2: "HEAD_OF_INSTITUTION_2",
    PRINCIPAL_HOI2: "HEAD_OF_INSTITUTION_2",
    PRINCIPAL_HOI_2: "HEAD_OF_INSTITUTION_2",
    PRINCIPAL___HOI_2: "HEAD_OF_INSTITUTION_2",
    PRINCIPAL_HOI: "HEAD_OF_INSTITUTION",
    HOI: "HEAD_OF_INSTITUTION",
    PRINCIPAL: "HEAD_OF_INSTITUTION",
    DEPUTY_PRINCIPAL: "DEPUTY_HEAD_OF_INSTITUTION",
    D_PRINCIPAL: "DEPUTY_HEAD_OF_INSTITUTION",
    D_HOI: "DEPUTY_HEAD_OF_INSTITUTION",
    D_HOI_PRINCIPAL: "DEPUTY_HEAD_OF_INSTITUTION",
    DEPUTY_HOI: "DEPUTY_HEAD_OF_INSTITUTION",
    DEPUTY_PRINCIPAL_HOI: "DEPUTY_HEAD_OF_INSTITUTION"
  };
  if (aliases[base]) return aliases[base];
  if (base.includes("HEAD_OF_INSTITUTION_2") || base.includes("HOI_2") || base.includes("HOI2")) {
    return "HEAD_OF_INSTITUTION_2";
  }
  if (base.includes("DEPUTY") && (base.includes("PRINCIPAL") || base.includes("HOI"))) {
    return "DEPUTY_HEAD_OF_INSTITUTION";
  }
  if (base.includes("HEAD_OF_INSTITUTION") || (base.includes("PRINCIPAL") && base.includes("HOI"))) {
    return "HEAD_OF_INSTITUTION";
  }
  return base;
}

function normalizeLaCompareKey(name) {
  return String(name || "").toLowerCase().replace(/\s+&\s+/g, " and ").replace(/\s+/g, " ").trim();
}

function learningAreaMatchesEntryAuth(authLas, learningArea) {
  const las = authLas || [];
  if (!las.length || las.includes("All")) return true;
  const key = normalizeLaCompareKey(learningArea);
  if (!key) return false;
  const rowBase = String(learningArea).split(/\s[—\-]\s/)[0].trim();
  return las.some((item) => {
    const raw = clean(item);
    const n = normalizeLaCompareKey(raw);
    if (!n || n === "all") return false;
    if (n === key) return true;
    const authBase = raw.split(/\s[—\-]\s/)[0].trim();
    if (authBase && normalizeLaCompareKey(authBase) === key) return true;
    if (rowBase && normalizeLaCompareKey(rowBase) === n) return true;
    if (rowBase && authBase && normalizeLaCompareKey(rowBase) === normalizeLaCompareKey(authBase)) return true;
    if (/english\s*(grammar|composition|literature|reading|\/ksl)/i.test(learningArea) || /^english/i.test(key)) {
      return /^english(\s|$|\/)/i.test(raw) || /^english/i.test(authBase);
    }
    if (/kiswahili\s*(lugha|insha|jumla|kusoma)/i.test(learningArea) || /^kiswahili/i.test(key) || /^ksl$/i.test(key)) {
      return /^kiswahili(\s|$|\/)/i.test(raw) || /^ksl$/i.test(n) || /^kis/i.test(authBase);
    }
    if (/integrated\s*science\s*paper\s*[123]/i.test(learningArea) || /^integrated\s*science/i.test(key)) {
      return /^integrated\s*science/i.test(raw) || /^integrated\s*science/i.test(authBase);
    }
    if (/pre-technical/i.test(key) && /pre-technical/i.test(n)) return true;
    if (isReligiousEducationLaName(learningArea) && isReligiousEducationLaName(raw)) return true;
    if (isScienceTechnologyLaName(learningArea) && isScienceTechnologyLaName(raw)) {
      return n === key;
    }
    return false;
  });
}

function isReligiousEducationLaName(name) {
  return /religious|cre\b|ire\b|hre\b|pdae/i.test(String(name || ""));
}

function isScienceTechnologyLaName(name) {
  const n = normalizeLaCompareKey(name);
  return n.includes("science") && (n.includes("tech") || n.includes("technology"));
}

async function resolveUserRoleKey(query, userId, institutionId) {
  const iid = Number(institutionId || 0);
  const sql = iid
    ? `SELECT role FROM users WHERE id = ? AND institution_id = ? LIMIT 1`
    : `SELECT role FROM users WHERE id = ? LIMIT 1`;
  const params = iid ? [userId, iid] : [userId];
  const rows = await query(sql, params).catch(() => []);
  return normalizeUserRoleKey(rows[0]?.role);
}

async function filterBatchLearningAreasForInstitution(query, institutionId, batchLas) {
  const names = [...new Set((batchLas || []).map((x) => clean(x)).filter(Boolean))];
  if (!names.length || !institutionId) return names;
  const cacheKey = `la-filter:${institutionId}`;
  const now = Date.now();
  if (!filterBatchLearningAreasForInstitution._cache) {
    filterBatchLearningAreasForInstitution._cache = new Map();
  }
  let allowed;
  const hit = filterBatchLearningAreasForInstitution._cache.get(cacheKey);
  if (hit && now - hit.at < 120000) {
    allowed = hit.allowed;
  } else {
    const ctx = await getCurriculumContext(query, institutionId, "All", { all_grades: true, auto_sync: false }).catch(() => ({}));
    allowed = new Set(
      (ctx.learning_areas || []).map((la) => clean(la.learning_area || la.name).toLowerCase()).filter(Boolean)
    );
    filterBatchLearningAreasForInstitution._cache.set(cacheKey, { allowed, at: now });
  }
  if (!allowed.size) return names;
  return names.filter((name) => {
    const n = clean(name).toLowerCase();
    if (allowed.has(n)) return true;
    for (const a of allowed) {
      if (n.startsWith(`${a}/`) || a.startsWith(`${n}/`)) return true;
      const base = n.split("/")[0];
      if (a === base) return true;
    }
    return false;
  });
}

function resolveMarksEntryUserName(userRows, userId) {
  const row = (userRows || []).find((r) => Number(r.id) === Number(userId)) || userRows?.[0];
  return clean(row?.full_name).toLowerCase();
}

function filterAuthsForUser(rows, userId, userName) {
  return (rows || []).filter((r) => {
    const rowUid = r.user_id != null ? Number(r.user_id) : 0;
    if (userId && rowUid > 0 && rowUid === Number(userId)) return true;
    return Boolean(userName && r.staff_name && staffNameMatches(r.staff_name, userName));
  });
}

function checkMarksEntryAuthInMemory(entryRows, markingRows, userId, userName, grade, stream, learningArea, opts = {}) {
  const skipEntryWindow = Boolean(opts.skipEntryWindow);
  const parentLearningArea = clean(opts.parentLearningArea || opts.parent_learning_area || "");
  const authCandidates = [...new Set([learningArea, parentLearningArea].filter(Boolean))];
  const auths = filterAuthsForUser(entryRows, userId, userName);
  for (const auth of auths) {
    const grades = auth.grades_json || [];
    const streams = auth.streams_json || [];
    const las = auth.learning_areas_json || [];
    const gradeOk = gradeMatchesAuthScope(grades, grade);
    const streamOk = streamMatchesAuthScope(streams, stream);
    if (String(auth.role_type || "").toLowerCase() === "supervisor") {
      if (!gradeOk || !streamOk) continue;
      const startMsRaw = parseEatMs(auth.entry_start);
      const endMsRaw = parseEatMs(auth.entry_end);
      const startMs = Number.isFinite(startMsRaw) ? startMsRaw : 0;
      const endMs = Number.isFinite(endMsRaw) ? endMsRaw : Infinity;
      const now = Date.now();
      if (!skipEntryWindow) {
        if (startMs && now < startMs) {
          return { authorized: false, reason: "entry_not_open", message: "Entry window has not opened yet." };
        }
        if (endMs && now > endMs) {
          return {
            authorized: false,
            reason: "entry_window_closed",
            message: "Entry window has closed. Contact HOI to reopen or extend authorization."
          };
        }
      }
      return { authorized: true, auth_id: auth.id, reason: "supervisor" };
    }
    const laOk = authCandidates.some((candidate) => learningAreaMatchesEntryAuth(las, candidate));
    if (!gradeOk || !streamOk || !laOk) continue;
    const startMsRaw = parseEatMs(auth.entry_start);
    const endMsRaw = parseEatMs(auth.entry_end);
    const startMs = Number.isFinite(startMsRaw) ? startMsRaw : 0;
    const endMs = Number.isFinite(endMsRaw) ? endMsRaw : Infinity;
    const now = Date.now();
    if (!skipEntryWindow) {
      if (startMs && now < startMs) {
        return { authorized: false, reason: "entry_not_open", message: "Entry window has not opened yet." };
      }
      if (endMs && now > endMs) {
        return {
          authorized: false,
          reason: "entry_window_closed",
          message: "Entry window has closed. Contact HOI to reopen or extend authorization."
        };
      }
    }
    return { authorized: true, auth_id: auth.id, reason: "entry_auth" };
  }
  if (!auths.length) {
    return { authorized: false, reason: "no_authorization" };
  }
  return { authorized: false, reason: "scope_mismatch", message: "Not authorized for this grade, stream, or learning area." };
}

async function checkMarksEntryAuth(query, institutionId, userId, batchId, grade, stream, learningArea, userRoleFallback, opts = {}) {
  let roleKey = await resolveUserRoleKey(query, userId, institutionId);
  const fallbackKey = normalizeUserRoleKey(userRoleFallback);
  if (!MARKS_ENTRY_LEADERSHIP_BYPASS_ROLES.has(roleKey) && fallbackKey && MARKS_ENTRY_LEADERSHIP_BYPASS_ROLES.has(fallbackKey)) {
    roleKey = fallbackKey;
  }
  if (MARKS_ENTRY_LEADERSHIP_BYPASS_ROLES.has(roleKey)) {
    return { authorized: true, reason: "leadership_bypass" };
  }
  if (await isJoelInstitution(query, institutionId)) {
    return { authorized: true, reason: "joel_open_entry" };
  }
  if (!opts.skipEntryWindow) {
    const globalWin = await resolveBatchGlobalEntryWindow(query, institutionId, batchId);
    const globalTw = assertGlobalEntryWindowForRole(globalWin, roleKey);
    if (!globalTw.ok) {
      return { authorized: false, reason: globalTw.reason, message: globalTw.message };
    }
  }
  if (MARKS_ENTRY_ADMIN_ROLES.has(roleKey)) {
    return { authorized: true, reason: "admin_role" };
  }
  const [entryRows, markingRows, userRows] = await Promise.all([
    listEntryAuth(query, institutionId, batchId, { skipCache: true }),
    listMarkingAuth(query, institutionId, batchId, { skipCache: true }),
    query(`SELECT id, full_name, role FROM users WHERE id = ? AND institution_id = ? LIMIT 1`, [userId, institutionId]).catch(() => [])
  ]);
  const userName = resolveMarksEntryUserName(userRows, userId);
  return checkMarksEntryAuthInMemory(
    entryRows, markingRows, userId, userName, grade, stream, learningArea, opts
  );
}

async function checkModerationRowAccess(query, institutionId, userId, batchId, grade, stream, userRoleFallback) {
  let roleKey = await resolveUserRoleKey(query, userId, institutionId);
  const fallbackKey = normalizeUserRoleKey(userRoleFallback);
  if (!MARKS_ENTRY_ADMIN_ROLES.has(roleKey) && fallbackKey && MARKS_ENTRY_ADMIN_ROLES.has(fallbackKey)) {
    roleKey = fallbackKey;
  }
  if (MARKS_ENTRY_ADMIN_ROLES.has(roleKey)) {
    return { authorized: true, reason: "admin_role" };
  }
  const rows = await listEntryAuth(query, institutionId, batchId);
  const userRows = await query(`SELECT full_name, role FROM users WHERE id = ? AND institution_id = ? LIMIT 1`, [userId, institutionId]).catch(() => []);
  const userName = clean(userRows[0]?.full_name).toLowerCase();
  const auths = rows.filter((r) => {
    if (r.user_id && Number(r.user_id) > 0) return Number(r.user_id) === Number(userId);
    return userName && staffNameMatches(r.staff_name, userName);
  });
  for (const auth of auths) {
    const grades = auth.grades_json || [];
    const streams = auth.streams_json || [];
    const las = auth.learning_areas_json || [];
    if (!las.length) continue;
    if (gradeMatchesAuthScope(grades, grade) && streamMatchesAuthScope(streams, stream)) {
      return { authorized: true, auth_id: auth.id };
    }
  }
  return { authorized: false, reason: "scope_mismatch", message: "Not authorized for this learner grade or stream." };
}

async function userIsMarksEntryAdmin(query, userId, userRoleFallback, institutionId = 0) {
  let roleKey = await resolveUserRoleKey(query, userId, institutionId);
  const fallbackKey = normalizeUserRoleKey(userRoleFallback);
  if (!MARKS_ENTRY_ADMIN_ROLES.has(roleKey) && fallbackKey && MARKS_ENTRY_ADMIN_ROLES.has(fallbackKey)) {
    roleKey = fallbackKey;
  }
  return MARKS_ENTRY_ADMIN_ROLES.has(roleKey);
}

async function openWindow(query, institutionId, batchId, body, userId) {
  if (!institutionId) return { error: "Institution scope required.", status: 400 };
  if (!batchId) return { error: "batch_id required.", status: 400 };
  const batch = await getBatch(query, institutionId, batchId);
  if (!batch) return { error: "Batch not found.", status: 404 };
  const start = body.window_start || new Date().toISOString().slice(0, 19).replace("T", " ");
  const end = body.window_end || null;
  await query(
    `INSERT INTO exam_registration_windows
     (institution_id, batch_id, academic_year, grade, window_status, window_start, window_end, opened_by, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE window_status='Open', window_start=VALUES(window_start), window_end=VALUES(window_end),
       opened_by=VALUES(opened_by), updated_at=NOW()`,
    [institutionId, batchId, batch.academic_year, batch.grade, "Open", start, end, userId, jsonStr(body.metadata || {})]
  );
  const teachers = await query(
    `SELECT DISTINCT u.id, u.email, u.full_name, tp.class_assignments_json
     FROM teacher_profiles tp
     JOIN users u ON u.id = tp.user_id
     WHERE tp.institution_id = ? AND tp.deleted_at IS NULL`,
    [institutionId]
  ).catch(() => []);
  const gradeNeedle = clean(batch.grade).toLowerCase();
  const classTeachers = teachers.filter((t) => {
    const raw = t.class_assignments_json;
    let assignments = [];
    try {
      assignments = typeof raw === "string" ? JSON.parse(raw || "[]") : (raw || []);
    } catch (_) {
      assignments = [];
    }
    return assignments.some((a) => clean(a.grade || a.form || "").toLowerCase() === gradeNeedle);
  });
  const gradeLabel = /^all$/i.test(String(batch.grade || "")) ? "all grades" : batch.grade;
  const message = `The Exam Session Registration Window OPEN — respective class teachers to report learner progress for the session under batch ${batch.batch_number}. Register learners under Learner Reporting.`;
  return {
    batch_id: batchId,
    batch_number: batch.batch_number,
    grade: batch.grade,
    grades: /^all$/i.test(String(batch.grade || ""))
      ? (batch.batch_json?.grades_catalog || []).map((g) => g.grade).filter(Boolean)
      : [batch.grade].filter(Boolean),
    window_status: "Open",
    window_start: start,
    window_end: end,
    message,
    class_teachers_notified: classTeachers.length,
    emails_queued: classTeachers.filter((t) => clean(t.email)).length
  };
}

async function closeWindow(query, institutionId, batchId, userId) {
  await query(
    `UPDATE exam_registration_windows SET window_status='Closed', closed_by=?, updated_at=NOW()
     WHERE institution_id=? AND batch_id=?`,
    [userId, institutionId, batchId]
  );
  try {
    const { applyIncompleteForBatch } = require("../../scripts/apply-incomplete-on-window-close");
    await applyIncompleteForBatch(institutionId, batchId, userId);
  } catch (_) { /* optional Tier 1.10 hook */ }
  return { batch_id: batchId, window_status: "Closed" };
}

async function extendWindow(query, institutionId, batchId, body, userId) {
  const end = body.window_end;
  if (!end) return { error: "window_end required.", status: 400 };
  await query(
    `UPDATE exam_registration_windows SET window_end=?, window_status='Open', updated_at=NOW()
     WHERE institution_id=? AND batch_id=?`,
    [end, institutionId, batchId]
  );
  return { batch_id: batchId, window_end: end };
}

async function countLearnersForGrade(query, institutionId, grade, stream) {
  const params = [institutionId];
  const isAllGrades = !grade || /^all$/i.test(String(grade));
  let sql = `SELECT COUNT(*) AS total FROM learners WHERE institution_id = ? AND ${learnerActiveSql()}`;
  if (!isAllGrades) {
    const gradeWhere = buildGradeColumnWhere("", grade);
    sql += gradeWhere.sql;
    params.push(...gradeWhere.params);
  }
  if (stream && stream !== "All") {
    const streamWhere = buildStreamColumnWhere("", stream);
    sql += streamWhere.sql;
    params.push(...streamWhere.params);
  }
  const rows = await query(sql, params).catch(() => [{ total: 0 }]);
  return Number(rows[0]?.total || 0);
}

async function fetchLearnersForGrade(query, institutionId, grade, stream, opts = {}) {
  const params = [institutionId];
  const isAllGrades = !grade || /^all$/i.test(String(grade));
  let sql = `SELECT id, full_name, admission_number, grade, form_name, stream FROM learners
    WHERE institution_id = ? AND ${learnerActiveSql()}`;
  if (!isAllGrades) {
    const gradeWhere = buildGradeColumnWhere("", grade);
    sql += gradeWhere.sql;
    params.push(...gradeWhere.params);
  }
  if (stream && stream !== "All") {
    const streamWhere = buildStreamColumnWhere("", stream);
    sql += streamWhere.sql;
    params.push(...streamWhere.params);
  }
  const limit = Math.min(Math.max(Number(opts.limit) || 5000, 1), 5000);
  const offset = Math.max(Number(opts.offset) || 0, 0);
  sql += isAllGrades
    ? ` ORDER BY grade, stream, full_name LIMIT ${limit} OFFSET ${offset}`
    : ` ORDER BY stream, full_name LIMIT ${limit} OFFSET ${offset}`;
  return query(sql, params).catch(() => []);
}

async function fetchLearnersForGradeList(query, institutionId, grades = [], stream, opts = {}) {
  const scoped = [...new Set((grades || []).filter((g) => g && !/^all$/i.test(String(g))))];
  if (!scoped.length) {
    return fetchLearnersForGrade(query, institutionId, "All", stream, opts);
  }
  if (scoped.length === 1) {
    return fetchLearnersForGrade(query, institutionId, scoped[0], stream, opts);
  }
  const params = [institutionId];
  const allVariants = [...new Set(scoped.flatMap((g) => gradeMatchVariants(g)))];
  const placeholders = allVariants.map(() => "?").join(", ");
  let sql = `SELECT id, full_name, admission_number, grade, form_name, stream FROM learners
    WHERE institution_id = ? AND ${learnerActiveSql()}
      AND (grade IN (${placeholders}) OR form_name IN (${placeholders}))`;
  params.push(...allVariants, ...allVariants);
  if (stream && stream !== "All") {
    const streamWhere = buildStreamColumnWhere("", stream);
    sql += streamWhere.sql;
    params.push(...streamWhere.params);
  }
  const limit = Math.min(Math.max(Number(opts.limit) || 5000, 1), 5000);
  const offset = Math.max(Number(opts.offset) || 0, 0);
  sql += ` ORDER BY grade, stream, full_name LIMIT ${limit} OFFSET ${offset}`;
  return query(sql, params).catch(() => []);
}

function parseClassAssignments(raw) {
  try {
    const assignments = typeof raw === "string" ? JSON.parse(raw || "[]") : (raw || []);
    return Array.isArray(assignments) ? assignments : [];
  } catch (_) {
    return [];
  }
}

function collectGradesFromAssignments(assignments = []) {
  const grades = new Set();
  assignments.forEach((item) => {
    const g = clean(item?.grade || item?.form || item?.class || "");
    if (g && !/^all$/i.test(g)) grades.add(g);
  });
  return grades;
}

async function resolveLearnerScopeGrades(query, institutionId, userId, requestedGrade) {
  const cacheKey = `${institutionId}|${userId}|${clean(requestedGrade)}`;
  const cached = learnerScopeCache.get(cacheKey);
  if (cached && Date.now() - cached.at < LEARNER_SCOPE_CACHE_MS) {
    return cached.grades.slice();
  }

  const roleKey = await resolveUserRoleKey(query, userId, institutionId);
  let result;
  if (MARKS_ENTRY_ADMIN_ROLES.has(roleKey)) {
    result = requestedGrade && !/^all$/i.test(String(requestedGrade)) ? [requestedGrade] : ["All"];
  } else {
    const userRows = await query(
      `SELECT u.full_name, tp.class_assignments_json
       FROM users u
       LEFT JOIN teacher_profiles tp ON tp.user_id = u.id AND tp.institution_id = ? AND tp.deleted_at IS NULL
       WHERE u.id = ? LIMIT 1`,
      [institutionId, userId]
    ).catch(() => []);
    const userName = clean(userRows[0]?.full_name).toLowerCase();
    const teacherGrades = collectGradesFromAssignments(parseClassAssignments(userRows[0]?.class_assignments_json));

    const authRows = await listEntryAuth(query, institutionId, null);
    const auths = authRows.filter((row) => {
      if (row.user_id && Number(row.user_id) > 0) return Number(row.user_id) === Number(userId);
      return userName && staffNameMatches(row.staff_name, userName);
    });

    const authGrades = new Set();
    auths.forEach((auth) => {
      (auth.grades_json || []).forEach((g) => {
        const grade = clean(g);
        if (grade && !/^all$/i.test(grade)) authGrades.add(grade);
      });
    });
    teacherGrades.forEach((g) => authGrades.add(g));

    if (!authGrades.size) {
      result = requestedGrade && !/^all$/i.test(String(requestedGrade)) ? [requestedGrade] : ["All"];
    } else {
      const allowed = [...authGrades];
      const req = clean(requestedGrade);
      if (req && !/^all$/i.test(req)) {
        result = gradeMatchesAuthScope(allowed, req) ? [req] : allowed;
      } else {
        result = allowed;
      }
    }
  }

  learnerScopeCache.set(cacheKey, { at: Date.now(), grades: result.slice() });
  return result;
}

async function fetchLearnersForGradeVariants(query, institutionId, variants, stream) {
  if (!variants?.length) return fetchLearnersForGrade(query, institutionId, "All", stream);
  const params = [institutionId];
  const placeholders = variants.map(() => "?").join(", ");
  let sql = `SELECT id, full_name, admission_number, grade, form_name, stream FROM learners
    WHERE institution_id = ? AND ${learnerActiveSql()}
    AND (grade IN (${placeholders}) OR form_name IN (${placeholders}))`;
  params.push(...variants, ...variants);
  if (stream && stream !== "All") {
    sql += ` AND stream = ?`;
    params.push(stream);
  }
  sql += ` ORDER BY stream, full_name LIMIT 5000`;
  return query(sql, params).catch(() => []);
}

function meritStreamAbbrevServer(stream) {
  const s = String(stream || "").trim();
  if (!s) return "—";
  const map = {
    blue: "B", yellow: "Y", orange: "O", violet: "V",
    green: "G", red: "R", white: "W", pink: "P"
  };
  const key = s.toLowerCase();
  if (map[key]) return map[key];
  const word = key.replace(/stream\s*/i, "").trim();
  if (map[word]) return map[word];
  if (s.length <= 2) return s.toUpperCase();
  return s.charAt(0).toUpperCase();
}

function meritGradeLabelServer(grade, formName) {
  const raw = String(grade || formName || "").trim();
  const m = raw.match(/(\d+)/);
  if (m) return `Grade ${m[1]}`;
  return raw || "—";
}

function meritEnrollmentKeyServer(grade, stream) {
  return `${meritGradeLabelServer(grade)}|${meritStreamAbbrevServer(stream)}`;
}

async function fetchLearnersRegisterEnrollment(query, institutionId) {
  const instId = Number(institutionId || 0);
  if (!instId) {
    return { items: [], enrollment_by_grade: {}, enrollment_by_grade_stream: {}, total: 0 };
  }
  const rows = await query(
    `SELECT id, full_name, grade, form_name, stream
     FROM learners
     WHERE institution_id = ? AND ${learnerActiveSql()}
     ORDER BY grade, stream, full_name
     LIMIT 10000`,
    [instId]
  ).catch(() => []);
  const enrollmentByGrade = {};
  const enrollmentByGradeStream = {};
  const items = (rows || []).map((r) => {
    const grade = r.grade || r.form_name || "—";
    const stream = r.stream || "—";
    const key = meritEnrollmentKeyServer(grade, stream);
    const gradeLabel = meritGradeLabelServer(grade, r.form_name);
    enrollmentByGrade[gradeLabel] = (enrollmentByGrade[gradeLabel] || 0) + 1;
    enrollmentByGradeStream[key] = (enrollmentByGradeStream[key] || 0) + 1;
    return {
      id: r.id,
      learner_id: r.id,
      full_name: r.full_name,
      learner_name: r.full_name,
      grade,
      stream
    };
  });
  return {
    items,
    enrollment_by_grade: enrollmentByGrade,
    enrollment_by_grade_stream: enrollmentByGradeStream,
    total: items.length
  };
}

async function fetchLearnersForUserScope(query, institutionId, userId, grade, stream, opts = {}) {
  const scopedGrades = await resolveLearnerScopeGrades(query, institutionId, userId, grade);
  if (!scopedGrades.length) return { items: [], total: 0 };
  const reqGrade = clean(grade);
  const effectiveGrade = reqGrade && !/^all$/i.test(reqGrade) ? reqGrade : null;
  if (scopedGrades.includes("All") || /^all$/i.test(String(scopedGrades[0] || ""))) {
    const targetGrade = effectiveGrade || "All";
    const [items, total] = await Promise.all([
      fetchLearnersForGrade(query, institutionId, targetGrade, stream, opts),
      countLearnersForGrade(query, institutionId, targetGrade, stream)
    ]);
    return { items, total };
  }

  const [items, total] = await Promise.all([
    fetchLearnersForGradeList(query, institutionId, scopedGrades, stream, opts),
    countLearnersForGradeList(query, institutionId, scopedGrades, stream)
  ]);
  const sorted = items.slice().sort((a, b) => String(a.full_name || "").localeCompare(String(b.full_name || "")));
  return { items: sorted, total };
}

async function countLearnersForGradeList(query, institutionId, grades = [], stream) {
  const scoped = [...new Set((grades || []).filter((g) => g && !/^all$/i.test(String(g))))];
  if (!scoped.length) return countLearnersForGrade(query, institutionId, "All", stream);
  if (scoped.length === 1) return countLearnersForGrade(query, institutionId, scoped[0], stream);
  const params = [institutionId];
  const allVariants = [...new Set(scoped.flatMap((g) => gradeMatchVariants(g)))];
  const placeholders = allVariants.map(() => "?").join(", ");
  let sql = `SELECT COUNT(*) AS total FROM learners WHERE institution_id = ? AND ${learnerActiveSql()}
    AND (grade IN (${placeholders}) OR form_name IN (${placeholders}))`;
  params.push(...allVariants, ...allVariants);
  if (stream && stream !== "All") {
    const streamWhere = buildStreamColumnWhere("", stream);
    sql += streamWhere.sql;
    params.push(...streamWhere.params);
  }
  const rows = await query(sql, params).catch(() => [{ total: 0 }]);
  return Number(rows[0]?.total || 0);
}

async function listOpenEntryBanners(query, institutionId) {
  if (!institutionId) return [];
  const rows = await query(
    `SELECT ea.batch_id, ea.entry_start, ea.entry_end, ea.staff_name,
            b.batch_number, b.exam_session, b.academic_year, b.term, b.grade, b.batch_json
     FROM exam_entry_authorizations ea
     LEFT JOIN exam_batch_numbers b ON b.id = ea.batch_id AND b.institution_id = ea.institution_id
     WHERE ea.institution_id = ? AND ea.entry_start IS NOT NULL AND ea.entry_end IS NOT NULL
     ORDER BY ea.entry_start DESC LIMIT 50`,
    [institutionId]
  ).catch(() => []);
  const now = eatNowMs();
  const seen = new Set();
  return rows
    .map((row) => {
      let batchJson = {};
      try {
        batchJson = typeof row.batch_json === "object" ? row.batch_json : JSON.parse(row.batch_json || "{}");
      } catch (_) {
        batchJson = {};
      }
      const entryWindow = batchJson.entry_window || {};
      const windowActive = entryWindow.active === true;
      const startMs = parseEatMs(row.entry_start);
      const endMs = parseEatMs(row.entry_end);
      let status = "closed";
      let window_open = false;
      if (windowActive && Number.isFinite(startMs) && Number.isFinite(endMs)) {
        if (startMs <= now && endMs >= now) {
          status = "open";
          window_open = true;
        } else if (startMs > now && endMs >= now) {
          status = "scheduled";
        }
      } else if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= now && !windowActive) {
        status = "saved";
      }
      return {
        batch_id: row.batch_id,
        exam_session: row.exam_session || "Exam",
        entry_start: row.entry_start,
        entry_end: row.entry_end,
        batch_number: row.batch_number || "—",
        grade: row.grade || "",
        academic_year: row.academic_year || "",
        term: row.term || "",
        status,
        window_open,
        window_active: windowActive
      };
    })
    .filter((row) => {
      const key = `${row.batch_number}|${row.entry_start}|${row.entry_end}`;
      if (!row.batch_number || seen.has(key)) return false;
      seen.add(key);
      return row.status === "open" || row.status === "scheduled";
    });
}

async function listSavedEntryBanners(query, institutionId) {
  if (!institutionId) return [];
  const rows = await query(
    `SELECT ea.batch_id, ea.entry_start, ea.entry_end,
            b.batch_number, b.exam_session, b.academic_year, b.term, b.grade, b.batch_json
     FROM exam_entry_authorizations ea
     LEFT JOIN exam_batch_numbers b ON b.id = ea.batch_id AND b.institution_id = ea.institution_id
     WHERE ea.institution_id = ? AND ea.entry_start IS NOT NULL AND ea.entry_end IS NOT NULL
     ORDER BY ea.entry_start DESC LIMIT 50`,
    [institutionId]
  ).catch(() => []);
  const seen = new Set();
  return rows
    .map((row) => {
      let batchJson = {};
      try {
        batchJson = typeof row.batch_json === "object" ? row.batch_json : JSON.parse(row.batch_json || "{}");
      } catch (_) {
        batchJson = {};
      }
      const explicitlyClosed = entryWindowIsExplicitlyClosed(batchJson?.entry_window || {});
      const active = !explicitlyClosed;
      return {
        exam_session: row.exam_session || "Exam",
        entry_start: row.entry_start,
        entry_end: row.entry_end,
        batch_number: row.batch_number || "—",
        grade: row.grade || "",
        academic_year: row.academic_year || "",
        term: row.term || "",
        status: active ? "open" : "saved",
        window_active: active
      };
    })
    .filter((row) => {
      const key = `${row.batch_number}|${row.entry_start}|${row.entry_end}`;
      if (!row.batch_number || seen.has(key)) return false;
      seen.add(key);
      return row.status === "saved";
    });
}

async function saveEntryAuthBatchDates(query, institutionId, batchId, entryStart, entryEnd, options = {}) {
  const bid = Number(batchId || 0);
  if (!bid) return { error: "batch_id required.", status: 400 };
  const startNorm = normalizeEntryDatetime(entryStart);
  const endNorm = normalizeEntryDatetime(entryEnd);
  const result = await query(
    `UPDATE exam_entry_authorizations
     SET entry_start = ?, entry_end = ?, updated_at = NOW()
     WHERE institution_id = ? AND batch_id = ?`,
    [startNorm, endNorm, institutionId, bid]
  ).catch(() => ({ affectedRows: 0 }));
  if (!result?.affectedRows) {
    await query(
      `INSERT INTO exam_entry_authorizations
        (institution_id, batch_id, staff_name, role_type, grades_json, streams_json, learning_areas_json, entry_start, entry_end, created_by)
       VALUES (?, ?, 'Batch Window', 'system', '[]', '["All"]', '[]', ?, ?, 1)`,
      [institutionId, bid, startNorm, endNorm]
    ).catch(() => null);
  }
  const batchRow = await getBatch(query, institutionId, bid);
  if (batchRow) {
    const prevWin = batchRow.batch_json?.entry_window || {};
    const explicitlyClosed = options.close_window === true;
    const bj = {
      ...(batchRow.batch_json || {}),
      entry_window: {
        ...prevWin,
        start: startNorm,
        end: endNorm,
        active: explicitlyClosed ? false : true,
        opened_at: options.open_window === true || !explicitlyClosed
          ? (prevWin.opened_at || new Date().toISOString())
          : prevWin.opened_at || null,
        closed_at: explicitlyClosed ? new Date().toISOString() : null
      }
    };
    await query(
      `UPDATE exam_batch_numbers SET batch_json = ?, updated_at = NOW() WHERE id = ? AND institution_id = ?`,
      [jsonStr(bj), bid, institutionId]
    ).catch(() => null);
  }
  invalidateEntryAuthListCache(institutionId, bid);
  const saved = { batch_id: bid, entry_start: startNorm, entry_end: endNorm, saved: true };
  const shouldNotify = options.open_window === true || options.notify_window === true || options.notify === true;
  if (shouldNotify && startNorm && endNorm) {
    const now = eatNowMs();
    const startMs = parseEatMs(startNorm);
    const endMs = parseEatMs(endNorm);
    const windowActive = Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= now;
    if (windowActive) {
      try {
        saved.broadcast = await deliverEntryWindowOpenedBroadcast(query, institutionId, bid, {
          entry_start: startNorm,
          entry_end: endNorm,
          resend: Boolean(options.resend),
          include_auth_staff: true
        });
      } catch (err) {
        saved.broadcast = { sent: 0, skipped: 0, total: 0, error: err?.message || String(err) };
      }
    }
  }
  if (options.close_window === true) {
    try {
      saved.close_broadcast = await deliverEntryWindowClosedBroadcast(query, institutionId, bid, {
        entry_start: startNorm,
        entry_end: endNorm
      });
    } catch (err) {
      saved.close_broadcast = { sent: 0, skipped: 0, total: 0, error: err?.message || String(err) };
    }
  }
  return saved;
}

async function deliverEntryAuthEmails(query, institutionId, batchId, options = {}) {
  const bid = Number(batchId || 0);
  if (!bid) return { sent: 0, skipped: 0, total: 0, message: "batch_id required." };
  const { sendTransactionalEmail } = require("./otpService");
  const auths = await listEntryAuth(query, institutionId, bid);
  if (!auths.length) return { sent: 0, skipped: 0, total: 0, message: "No entry authorizations for this batch." };
  const staffFilter = Array.isArray(options.staff_names)
    ? new Set(options.staff_names.map((n) => clean(n).toLowerCase()).filter(Boolean))
    : null;
  const batch = await getBatch(query, institutionId, bid);
  const instRows = await query(
    `SELECT institution_name FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const institutionName = instRows[0]?.institution_name || "Institution";
  let sent = 0;
  let skipped = 0;
  const notified = new Set();
  for (const auth of auths) {
    const las = auth.learning_areas_json || [];
    if (!las.length) {
      skipped += 1;
      continue;
    }
    const staffKey = clean(auth.staff_name).toLowerCase();
    if (notified.has(staffKey)) continue;
    if (staffFilter && !staffFilter.has(staffKey)) continue;
    const contact = await resolveStaffContactEmail(query, institutionId, {
      userId: auth.user_id,
      staffName: auth.staff_name
    });
    let email = contact.email;
    let fullName = contact.full_name || auth.staff_name;
    if (!email) {
      skipped += 1;
      continue;
    }
    notified.add(staffKey);
    const staffAuths = auths.filter((a) => clean(a.staff_name).toLowerCase() === staffKey);
    const allLas = [...new Set(staffAuths.flatMap((a) => a.learning_areas_json || []))];
    const grades = [...new Set(staffAuths.flatMap((a) => a.grades_json || []))];
    const streams = [...new Set(staffAuths.flatMap((a) => a.streams_json || []))];
    const systemAuth = auths.find((a) => String(a.role_type || "").toLowerCase() === "system" && a.entry_start && a.entry_end);
    const batchWindow = batch?.batch_json?.entry_window;
    let entryStart = options.entry_start || options.entryStart || null;
    let entryEnd = options.entry_end || options.entryEnd || null;
    if (!entryStart || !entryEnd) {
      if (systemAuth?.entry_start && systemAuth?.entry_end) {
        entryStart = systemAuth.entry_start;
        entryEnd = systemAuth.entry_end;
      } else if (batchWindow?.start && batchWindow?.end) {
        entryStart = batchWindow.start;
        entryEnd = batchWindow.end;
      } else {
        entryStart = entryStart || staffAuths.find((a) => a.entry_start)?.entry_start;
        entryEnd = entryEnd || staffAuths.find((a) => a.entry_end)?.entry_end;
      }
    }
    if (!entryStart || !entryEnd) {
      const anyDated = auths.find((a) => a.entry_start && a.entry_end);
      entryStart = entryStart || anyDated?.entry_start;
      entryEnd = entryEnd || anyDated?.entry_end;
    }
    const opens = formatEntryDateTimeEAT(entryStart);
    const deadline = formatEntryDateTimeEAT(entryEnd);
    const resendNote = options.resend ? " (Reminder)" : "";
    const tpl = buildMarksEntryAuthorizationEmail({
      fullName,
      institutionName,
      batchNumber: batch?.batch_number || "—",
      examSession: batch?.exam_session || batch?.exam_type || "Exam",
      learningAreas: allLas,
      grades,
      streams,
      entryOpens: opens,
      entryDeadline: deadline,
      resend: Boolean(options.resend)
    });
    try {
      await sendTransactionalEmail({
        to: email,
        subject: tpl.subject,
        text: tpl.text,
        html: tpl.html,
        preheader: tpl.preheader
      });
      sent += 1;
    } catch (_) {
      skipped += 1;
    }
  }
  return {
    sent,
    skipped,
    total: auths.length,
    resend: Boolean(options.resend),
    message: sent ? `Email sent to ${sent} staff member(s).` : "No emails dispatched."
  };
}

async function listMarksEntryAdminEmails(query, institutionId) {
  const rows = await query(
    `SELECT id, email, full_name, role FROM users
     WHERE institution_id = ? AND email IS NOT NULL AND TRIM(email) != ''`,
    [institutionId]
  ).catch(() => []);
  const seen = new Set();
  const out = [];
  rows.forEach((row) => {
    const roleKey = normalizeUserRoleKey(row.role);
    if (!MARKS_ENTRY_ADMIN_ROLES.has(roleKey)) return;
    const email = clean(row.email).toLowerCase();
    if (!email || seen.has(email)) return;
    seen.add(email);
    out.push({ email: row.email, full_name: clean(row.full_name) || row.email });
  });
  return out;
}

function formatEntryScriptMarkDisplay(l) {
  if (!l || typeof l !== "object") return "—";
  const code = clean(l.special_code).toUpperCase();
  if (isFilledSpecialCode(code)) return code;
  const m = l.marks ?? l.mark;
  if (m != null && m !== "") return String(m);
  return "—";
}

function escMesHtml(t) {
  return String(t ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function maskEntryUsername(username) {
  const raw = clean(username);
  if (!raw) return "—";
  if (raw.length <= 4) return `${raw.charAt(0)}xx${raw.charAt(raw.length - 1)}`;
  return `${raw.slice(0, 2)}xx${raw.slice(-2)}`;
}

function formatEntryScriptTimestamp(value) {
  if (value == null || value === "") return "—";
  const ms = parseEatMs(value);
  if (!Number.isFinite(ms)) return String(value).replace("T", " ").slice(0, 19);
  return new Date(ms).toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
}

function gradeSortKeyForScript(grade) {
  const m = String(grade || "").match(/(\d+)/);
  return m ? -Number(m[1]) : 0;
}

function sortLearnersForMarksScript(learners) {
  return [...(learners || [])].sort((a, b) => {
    const gd = gradeSortKeyForScript(a.grade) - gradeSortKeyForScript(b.grade);
    if (gd) return gd;
    const st = String(a.stream || "").localeCompare(String(b.stream || ""));
    if (st) return st;
    return String(a.learner_name || a.full_name || "").localeCompare(String(b.learner_name || b.full_name || ""));
  });
}

function buildLearnerScriptNameLabel(learner, opts = {}) {
  const grade = clean(learner.grade);
  const stream = clean(learner.stream);
  const name = clean(learner.learner_name || learner.full_name || "—");
  const parts = [];
  if (grade) parts.push(grade);
  if (opts.showStream && stream && !/^all/i.test(stream)) parts.push(stream);
  return parts.length ? `${parts.join(" ")} — ${name}` : name;
}

function resolveLetterheadLogoUrl(letterheadPath) {
  const p = clean(letterheadPath);
  if (!p) return "";
  if (/^https?:\/\//i.test(p)) return p;
  if (p.startsWith("/")) return p;
  return `/uploads/${p.replace(/^[/\\]+/, "")}`;
}

async function loadMarksEntryScriptInstitutionMeta(query, institutionId) {
  const { getInstitutionProfile, buildLetterheadBootstrapMeta } = require("./institutionProfileService");
  const profileRow = await getInstitutionProfile(query, institutionId);
  if (!profileRow) return { institutionName: "Institution" };
  const meta = buildLetterheadBootstrapMeta(profileRow);
  const addressParts = [meta.po_box, meta.town].filter(Boolean);
  return {
    institutionName: meta.institution_name || "Institution",
    institutionCode: meta.institution_code || "",
    motto: meta.institution_motto || "",
    phone: meta.phone || "",
    email: meta.email || "",
    address: addressParts.join(", ") || clean(meta.postal_address) || "",
    logoUrl: resolveLetterheadLogoUrl(meta.letterhead_file_path)
  };
}

function resolveMarksScriptLearningAreas(learners, learningAreaFilter, grade = "") {
  const laFilter = clean(learningAreaFilter);
  if (laFilter && !/^all$/i.test(laFilter)) {
    const cfg = getCompositeEntryConfig(laFilter, grade || "Grade 7");
    if (cfg?.components?.length) {
      const cols = [];
      cfg.components.forEach((comp) => {
        const la = comp.entryLa || (comp.subjects || [])[0] || comp.label || comp.key;
        if (la) cols.push(la);
      });
      if (cols.length) return cols;
    }
    return [laFilter];
  }
  const seen = new Set();
  const out = [];
  (learners || []).forEach((l) => {
    (Array.isArray(l.all_marks) ? l.all_marks : []).forEach((m) => {
      const la = clean(m.learning_area);
      if (!la) return;
      const key = la.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(la);
    });
  });
  return out.sort((a, b) => a.localeCompare(b));
}

function pickLatestMarkMeta(learner, learningAreas) {
  const marks = Array.isArray(learner.all_marks) ? learner.all_marks : [];
  const laKeys = new Set((learningAreas || []).map((la) => clean(la).toLowerCase()));
  const scoped = laKeys.size
    ? marks.filter((m) => laKeys.has(clean(m.learning_area).toLowerCase()))
    : marks;
  const pool = scoped.length ? scoped : marks;
  const sorted = [...pool].sort((a, b) => (parseEatMs(b.updated_at) || 0) - (parseEatMs(a.updated_at) || 0));
  if (sorted[0]) return sorted[0];
  if (learner.updated_at || learner.entered_by_username || learner.entered_by_name) return learner;
  return null;
}

function synthesizeScriptAllMarks(learner, learningAreaFilter = "") {
  const marks = Array.isArray(learner.all_marks) ? learner.all_marks : [];
  if (marks.length) return marks;
  const la = clean(learner.matched_learning_area || learningAreaFilter);
  if ((learner.marks != null && learner.marks !== "") || clean(learner.special_code)) {
    return [{
      learning_area: la || "Mark",
      marks: learner.marks,
      special_code: learner.special_code,
      entered_by_name: learner.entered_by_name,
      entered_by_username: learner.entered_by_username,
      updated_at: learner.updated_at
    }];
  }
  return [];
}

function buildMarksEntryScriptRowsHtml(learners, learningAreas, opts = {}) {
  const las = (learningAreas || []).length ? learningAreas : ["—"];
  const singleLa = las.length === 1;
  const showStream = opts.showStream !== false;
  const laFilter = clean(opts.learningAreaFilter || "");
  const body = sortLearnersForMarksScript(learners).map((l, i) => {
    const marks = synthesizeScriptAllMarks(l, laFilter || las[0]);
    const markByLa = new Map(marks.map((m) => [clean(m.learning_area).toLowerCase(), m]));
    const laCells = las.map((la) => {
      const rec = markByLa.get(clean(la).toLowerCase())
        || marks.find((m) => laKeysMatch(m.learning_area, la))
        || (singleLa && !/^—$/.test(la) ? l : null);
      return `<td>${escMesHtml(formatEntryScriptMarkDisplay(rec || {}))}</td>`;
    });
    const latest = pickLatestMarkMeta(l, las);
    const enteredBy = maskEntryUsername(
      latest?.entered_by_username || latest?.entered_by_name || l.entered_by_username || l.entered_by_name || ""
    );
    const enteredAt = formatEntryScriptTimestamp(latest?.updated_at || l.updated_at);
    const grade = clean(l.grade);
    const stream = clean(l.stream);
    return `<tr>
      <td>${i + 1}</td>
      <td>${escMesHtml(clean(l.learner_name || l.full_name || "—"))}</td>
      <td>${escMesHtml(grade || "—")}</td>
      <td>${escMesHtml(stream || "—")}</td>
      ${laCells.join("")}
      <td>${escMesHtml(enteredBy)}</td>
      <td>${escMesHtml(enteredAt)}</td>
    </tr>`;
  }).join("");
  const thead = singleLa
    ? `<tr><th>No.</th><th>Learner</th><th>Grade</th><th>Stream</th><th>Mark</th><th>Entered By</th><th>Date &amp; Time</th></tr>`
    : `<tr><th rowspan="2">No.</th><th rowspan="2">Learner</th><th rowspan="2">Grade</th><th rowspan="2">Stream</th>${las.map((la) => `<th>${escMesHtml(la)}</th>`).join("")}<th rowspan="2">Entered By</th><th rowspan="2">Date &amp; Time</th></tr><tr>${las.map(() => `<th>Mark</th>`).join("")}</tr>`;
  return `<table class="mes-table"><thead>${thead}</thead><tbody>${body}</tbody></table>`;
}

function loadMarksEntryScriptCss() {
  const fs = require("fs");
  const path = require("path");
  const cssPath = path.join(__dirname, "../../public/css/imis-merit-list-report.css");
  try {
    return fs.readFileSync(cssPath, "utf8");
  } catch (_) {
    return "";
  }
}

function buildMarksEntrySessionScriptPrintHtml(opts = {}) {
  const {
    institutionName = "Institution",
    institutionCode = "",
    motto = "",
    address = "",
    phone = "",
    email = "",
    logoUrl = "",
    batchNumber = "—",
    examSession = "Exam",
    learningArea = "All",
    grade = "All",
    stream = "All",
    sessionNumber = "—",
    sessionChecksum = "—",
    learnerCount = 0,
    processedAt = "—",
    rowsHtml = "",
    qrDataUrl = null,
    deviceLabel = "—",
    ipAddress = "—",
    actorName = "—",
    printedBy = "—",
    printedRole = "—"
  } = opts;
  const streamLabel = stream && !/^all$/i.test(stream) && !/^all streams$/i.test(stream) ? stream : "";
  const gradeLabel = grade && !/^all$/i.test(grade) ? grade : "All Grades";
  const laLabel = learningArea && !/^all$/i.test(learningArea) ? learningArea : "All Learning Areas";
  const scopeParts = [gradeLabel];
  if (streamLabel) scopeParts.push(streamLabel);
  scopeParts.push(laLabel);
  const scopeLabel = scopeParts.join(" · ");
  const logoBlock = logoUrl
    ? `<div class="lh-logo"><img src="${escMesHtml(logoUrl)}" alt="School logo"></div>`
    : `<div class="lh-logo"><span style="font-size:9px;color:#666;text-align:center;padding:4px;">LOGO</span></div>`;
  const qrBlock = qrDataUrl
    ? `<div class="lh-qr"><div class="qr-box"><img src="${escMesHtml(qrDataUrl)}" alt="Official verification QR"></div><div class="lh-qr-label">Scan to Verify — Original</div></div>`
    : `<div class="lh-qr"></div>`;
  const css = loadMarksEntryScriptCss();
  const imisCode = institutionCode ? `IMIS: ${escMesHtml(institutionCode)}` : "";
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/>
<title>Marks Entry Script — ${escMesHtml(sessionNumber)}</title>
<style>${css}
  @page { size: A4 landscape; margin: 10mm; }
  .mes-scope-note { padding: 8px 16px; font-size: 11px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; }
  table.mes-table { width: calc(100% - 32px); margin: 12px 16px 16px; border-collapse: collapse; font-size: 10px; }
  table.mes-table th { background: #0f3860; color: #fff; text-align: center; padding: 5px 6px; border: 1px solid #334155; }
  table.mes-table td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: center; }
  table.mes-table td:nth-child(2) { text-align: left; font-weight: 600; }
  table.mes-table tr:nth-child(even) td { background: #fffbeb; }
  .mes-footer { padding: 10px 16px 16px; font-size: 10px; color: #475569; border-top: 2px solid #c9a227; line-height: 1.5; }
  .mes-checksum { font-family: monospace; color: #0f3860; font-weight: 700; font-size: 11px; }
  @media print { .no-print { display: none !important; } }
</style></head><body>
<div class="iml-page"><div class="page">
<div class="letterhead">
  ${logoBlock}
  <div class="lh-center">
    <div class="lh-school">${escMesHtml(institutionName)}</div>
    ${motto ? `<div class="lh-motto">"${escMesHtml(motto)}"</div>` : ""}
    <div class="lh-contacts">
      ${address ? `<span>📍 ${escMesHtml(address)}</span>` : ""}
      ${phone ? `<span>📞 ${escMesHtml(phone)}</span>` : ""}
      ${email ? `<span>✉ ${escMesHtml(email)}</span>` : ""}
      ${imisCode ? `<span>${imisCode}</span>` : ""}
    </div>
    <div class="lh-doc-title"><div class="title-main">MARKS ENTRY SCRIPT</div><div class="title-sub">${escMesHtml(examSession)} · Batch ${escMesHtml(batchNumber)}</div></div>
  </div>
  ${qrBlock}
</div>
<div class="meta-bar">
  <div class="meta-item"><div class="meta-label">Session No.</div><div class="meta-value">${escMesHtml(sessionNumber)}</div></div>
  <div class="meta-item"><div class="meta-label">Batch No.</div><div class="meta-value">${escMesHtml(batchNumber)}</div></div>
  <div class="meta-item"><div class="meta-label">Date Printed</div><div class="meta-value">${escMesHtml(processedAt.split(",")[0] || processedAt)}</div></div>
  <div class="meta-item"><div class="meta-label">Time</div><div class="meta-value">${escMesHtml(processedAt.split(",").slice(1).join(",") || "—")}</div></div>
  <div class="meta-item"><div class="meta-label">Printed By</div><div class="meta-value">${escMesHtml(printedBy || actorName)}</div></div>
  <div class="meta-item"><div class="meta-label">User Role</div><div class="meta-value">${escMesHtml(printedRole)}</div></div>
  <div class="meta-item"><div class="meta-label">IP Address</div><div class="meta-value meta-value--ip">${escMesHtml(ipAddress)}</div></div>
  <div class="meta-item"><div class="meta-label">Device</div><div class="meta-value">${escMesHtml(deviceLabel)}</div></div>
  <div class="meta-item"><div class="meta-label">Learners</div><div class="meta-value">${learnerCount}</div></div>
  <div class="meta-item"><div class="meta-label">Checksum</div><div class="meta-value mes-checksum">${escMesHtml(sessionChecksum)}</div></div>
</div>
<div class="mes-scope-note"><strong>Scope:</strong> ${escMesHtml(scopeLabel)}</div>
${rowsHtml || ""}
<div class="mes-footer">This is a system-generated marks entry script produced by THE-IMIS. It records marks as entered in the selected scope and is intended for official audit and archival. Verify the QR code and session checksum before filing. Unauthorized alteration of this document is prohibited.</div>
<button class="no-print" onclick="window.print()" style="margin:12px 16px;padding:8px 16px;background:#0f3860;color:#fff;border:none;border-radius:4px;cursor:pointer;">Print</button>
</div></div></body></html>`;
}

async function resolveEntryScriptTrailMeta(query, institutionId, batchId, learningArea, grade, stream, userId) {
  const params = [institutionId, batchId];
  let sql = `SELECT ip_address, device_label, actor_name, user_agent, created_at
    FROM exam_marks_entry_trail
    WHERE institution_id=? AND batch_id=?`;
  if (learningArea && !/^all$/i.test(learningArea)) {
    sql += ` AND learning_area=?`;
    params.push(learningArea);
  }
  if (grade && !/^all$/i.test(grade)) {
    sql += ` AND grade=?`;
    params.push(grade);
  }
  if (stream && !/^all$/i.test(stream) && !/^all streams$/i.test(stream)) {
    sql += ` AND stream=?`;
    params.push(stream);
  }
  if (userId) {
    sql += ` AND actor_user_id=?`;
    params.push(String(userId));
  }
  sql += ` ORDER BY created_at DESC, id DESC LIMIT 1`;
  const rows = await query(sql, params).catch(() => []);
  const row = rows[0] || {};
  return {
    ip_address: clean(row.ip_address) || "—",
    device_label: clean(row.device_label) || clean(row.user_agent)?.slice(0, 80) || "—",
    actor_name: clean(row.actor_name) || "—"
  };
}

async function getMarksEntrySessionScriptPrint(query, institutionId, sessionRef, userId, payload = {}) {
  const ref = clean(sessionRef);
  if (!ref) return { error: "sessionRef required.", status: 400 };
  const bid = Number(payload.batch_id || 0);
  if (!bid) return { error: "batch_id required.", status: 400 };
  const learningAreaRaw = clean(payload.learning_area);
  const learningArea = learningAreaRaw && !/^all$/i.test(learningAreaRaw) ? learningAreaRaw : "";
  const grade = clean(payload.grade) || "All";
  const stream = clean(payload.stream) || "All";
  const batch = await getBatch(query, institutionId, bid);
  const instMeta = await loadMarksEntryScriptInstitutionMeta(query, institutionId);
  const learnersFiltered = await listMarksForEntry(query, institutionId, bid, {
    learning_area: learningArea,
    grade: /^all$/i.test(grade) ? "" : grade,
    stream: /^all$/i.test(stream) || /^all streams$/i.test(stream) ? "" : stream
  });
  let learners = learnersFiltered;
  if (learningArea) {
    const gradeForLa = /^all$/i.test(grade) ? (batch?.grade || "") : grade;
    const laQuery = expandMarksEntryLaQuery(learningArea, gradeForLa || "Grade 7");
    const laKeys = new Set((laQuery.params || []).map((p) => clean(p).toLowerCase()));
    const allScoped = await listMarksForEntry(query, institutionId, bid, {
      grade: /^all$/i.test(grade) ? "" : grade,
      stream: /^all$/i.test(stream) || /^all streams$/i.test(stream) ? "" : stream
    });
    const allByLearner = new Map(allScoped.map((l) => [Number(l.learner_id || l.id), l]));
    learners = learnersFiltered.map((l) => {
      const lid = Number(l.learner_id || l.id);
      const full = allByLearner.get(lid);
      let allMarks = (full?.all_marks || []).filter((m) =>
        laKeys.has(clean(m.learning_area).toLowerCase())
        || laKeysMatch(m.learning_area, learningArea)
      );
      if (!allMarks.length) allMarks = synthesizeScriptAllMarks(l, learningArea);
      return { ...l, all_marks: allMarks };
    });
  }
  if (!learners?.length) {
    return { error: "No learners found for the selected scope.", status: 404 };
  }
  const trailLa = learningArea || resolveMarksScriptLearningAreas(learners, "")[0] || "All";
  const trailMeta = await resolveEntryScriptTrailMeta(query, institutionId, bid, trailLa, grade, stream, userId);
  const sessionChecksum = ref.startsWith("MES-") ? ref.split("|CS:")[1] || ref.slice(-16) : ref.slice(-16).toUpperCase();
  const sessionNumber = ref.startsWith("MES-") ? ref.split("|")[0] : ref;
  let qrDataUrl = null;
  try {
    const { buildQrDataUrlForVerifyUrl } = require("./meritDocumentSerialService");
    qrDataUrl = await buildQrDataUrlForVerifyUrl(`MES:${sessionNumber}|CS:${sessionChecksum}`);
  } catch (_) { /* optional */ }
  const learningAreas = resolveMarksScriptLearningAreas(learners, learningArea, grade || batch?.grade || "");
  const showStream = Boolean(stream && !/^all$/i.test(stream) && !/^all streams$/i.test(stream));
  const rowsHtml = buildMarksEntryScriptRowsHtml(learners, learningAreas, { showStream, learningAreaFilter: learningArea });
  const processedAt = formatEntryScriptTimestamp(new Date().toISOString());
  const actorRows = await query(
    `SELECT full_name, role FROM users WHERE id = ? LIMIT 1`,
    [userId]
  ).catch(() => []);
  const printHtml = buildMarksEntrySessionScriptPrintHtml({
    ...instMeta,
    batchNumber: batch?.batch_number || "—",
    examSession: batch?.exam_session || batch?.exam_type || "Exam",
    learningArea: learningArea || "All",
    grade,
    stream,
    sessionNumber,
    sessionChecksum,
    learnerCount: learners.length,
    processedAt,
    rowsHtml,
    qrDataUrl,
    deviceLabel: trailMeta.device_label,
    ipAddress: trailMeta.ip_address,
    actorName: trailMeta.actor_name,
    printedBy: clean(actorRows[0]?.full_name) || trailMeta.actor_name || "—",
    printedRole: clean(actorRows[0]?.role) || payload.role || "—"
  });
  return { print_html: printHtml, session_number: sessionNumber, session_checksum: sessionChecksum };
}

async function deliverMarksEntrySessionScript(query, institutionId, userId, payload = {}) {
  const bid = Number(payload.batch_id || 0);
  if (!bid) return { error: "batch_id required.", status: 400 };
  const learningArea = clean(payload.learning_area);
  if (!learningArea) return { error: "learning_area required.", status: 400 };
  const grade = clean(payload.grade) || "All";
  const stream = clean(payload.stream) || "All";
  const isAdmin = await userIsMarksEntryAdmin(query, userId, payload.role, institutionId);
  if (!isAdmin) {
    const auth = await checkMarksEntryAuth(query, institutionId, userId, bid, grade, stream, learningArea, payload.role);
    if (!auth.authorized) {
      return { error: auth.message || "Not authorized for this marks entry scope.", status: 403 };
    }
  }
  const batch = await getBatch(query, institutionId, bid);
  const instRows = await query(
    `SELECT institution_name FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const institutionName = instRows[0]?.institution_name || "Institution";
  const teacherContact = await resolveStaffContactEmail(query, institutionId, { userId });
  const teacherEmail = teacherContact.email;
  const teacherName = teacherContact.full_name || "Colleague";
  const learners = await listMarksForEntry(query, institutionId, bid, {
    learning_area: learningArea,
    grade: /^all$/i.test(grade) ? "" : grade,
    stream: /^all$/i.test(stream) || /^all streams$/i.test(stream) ? "" : stream
  });
  const filled = (learners || []).filter((l) => markRecordFilled(l));
  const expected = Number(payload.learner_count || 0) || filled.length;
  if (expected > 0 && filled.length < expected) {
    return {
      error: `Complete all learner marks first (${filled.length}/${expected} saved).`,
      status: 400
    };
  }
  const trailMeta = await resolveEntryScriptTrailMeta(query, institutionId, bid, learningArea, grade, stream, userId);
  const sessionNumber = `MES-${clean(batch?.batch_number || bid).replace(/\s+/g, "")}-${Date.now()}`;
  const processedAt = formatEntryDateTimeEAT(new Date().toISOString());
  const checksumPayload = JSON.stringify({
    sessionNumber,
    batchId: bid,
    institutionId,
    learningArea,
    grade,
    stream,
    learnerCount: filled.length,
    processedAt
  });
  const sessionChecksum = crypto.createHash("sha256").update(checksumPayload).digest("hex").slice(0, 16).toUpperCase();
  let qrDataUrl = null;
  try {
    const { buildQrDataUrlForVerifyUrl } = require("./meritDocumentSerialService");
    qrDataUrl = await buildQrDataUrlForVerifyUrl(`MES:${sessionNumber}|CS:${sessionChecksum}`);
  } catch (_) {
    qrDataUrl = null;
  }
  const { buildMarksEntrySessionScriptEmail } = require("./emailTemplateService");
  const { sendTransactionalEmail } = require("./otpService");
  const rowsHtml = `<table role="presentation" width="100%" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-size:12px;">
    <thead><tr style="background:#0f3860;color:#fff;">
      <th align="left">No.</th><th align="left">Name</th><th align="left">Adm.</th><th align="left">Grade</th><th align="left">Stream</th><th align="left">Mark</th>
    </tr></thead><tbody>
    ${filled.slice(0, 500).map((l, i) => {
      const mark = formatEntryScriptMarkDisplay(l);
      return `<tr style="border-bottom:1px solid #e2e8f0;">
        <td>${i + 1}</td><td>${String(l.learner_name || l.full_name || "—")}</td>
        <td>${String(l.admission_number || "—")}</td><td>${String(l.grade || "—")}</td>
        <td>${String(l.stream || "—")}</td><td>${String(mark)}</td></tr>`;
    }).join("")}
    </tbody></table>`;
  const printHtml = buildMarksEntrySessionScriptPrintHtml({
    institutionName,
    batchNumber: batch?.batch_number || "—",
    examSession: batch?.exam_session || batch?.exam_type || "Exam",
    learningArea,
    grade,
    stream,
    sessionNumber,
    sessionChecksum,
    learnerCount: filled.length,
    processedAt,
    rowsHtml: rowsHtml.replace(/role="presentation"/g, "").replace(/style="[^"]*"/g, "").replace(/align="left"/g, ""),
    qrDataUrl,
    deviceLabel: trailMeta.device_label,
    ipAddress: trailMeta.ip_address,
    actorName: trailMeta.actor_name || teacherName
  });
  const tpl = buildMarksEntrySessionScriptEmail({
    fullName: teacherName,
    institutionName,
    batchNumber: batch?.batch_number || "—",
    examSession: batch?.exam_session || batch?.exam_type || "Exam",
    learningArea,
    grade,
    stream,
    sessionNumber,
    learnerCount: filled.length,
    rowsHtml,
    processedAt,
    sessionChecksum,
    qrDataUrl
  });
  const recipients = [];
  const seen = new Set();
  if (teacherEmail) {
    seen.add(clean(teacherEmail).toLowerCase());
    recipients.push({ email: teacherEmail, full_name: teacherName });
  }
  const admins = await listMarksEntryAdminEmails(query, institutionId);
  admins.forEach((a) => {
    const key = clean(a.email).toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    recipients.push(a);
  });
  if (!recipients.length) {
    return { error: "No email addresses found for you or administrators.", status: 400 };
  }
  let sent = 0;
  let skipped = 0;
  for (const rec of recipients) {
    const personalTpl = buildMarksEntrySessionScriptEmail({
      fullName: rec.full_name || teacherName,
      institutionName,
      batchNumber: batch?.batch_number || "—",
      examSession: batch?.exam_session || batch?.exam_type || "Exam",
      learningArea,
      grade,
      stream,
      sessionNumber,
      learnerCount: filled.length,
      rowsHtml,
      processedAt,
      sessionChecksum,
      qrDataUrl
    });
    try {
      await sendTransactionalEmail({
        to: rec.email,
        subject: personalTpl.subject,
        text: personalTpl.text,
        html: personalTpl.html,
        preheader: personalTpl.preheader
      });
      sent += 1;
    } catch (_) {
      skipped += 1;
    }
  }
  return {
    session_number: sessionNumber,
    session_checksum: sessionChecksum,
    qr_data_url: qrDataUrl,
    print_html: printHtml,
    sent,
    skipped,
    recipients: recipients.length,
    learner_count: filled.length,
    device_label: trailMeta.device_label,
    ip_address: trailMeta.ip_address,
    message: sent ? `Entry script emailed to ${sent} recipient(s).` : "Could not send entry script emails."
  };
}

async function listAllInstitutionUserEmails(query, institutionId) {
  const rows = await query(
    `SELECT id, email, full_name, username, role FROM users
     WHERE institution_id = ? AND email IS NOT NULL AND TRIM(email) != ''`,
    [institutionId]
  ).catch(() => []);
  const seen = new Set();
  const out = [];
  rows.forEach((row) => {
    const email = clean(row.email).toLowerCase();
    if (!email || seen.has(email)) return;
    seen.add(email);
    out.push({
      email: row.email,
      full_name: clean(row.full_name) || clean(row.username) || row.email,
      username: clean(row.username) || row.email
    });
  });
  return out;
}

async function listInstitutionMarksEntryBroadcastEmails(query, institutionId) {
  return listAllInstitutionUserEmails(query, institutionId);
}

async function listInstitutionLeadershipEmails(query, institutionId) {
  return listMarksEntryWindowReminderRecipients(query, institutionId);
}

const MARKS_ENTRY_WINDOW_REMINDER_ROLES = new Set([
  ...MARKS_ENTRY_ADMIN_ROLES,
  "EXAMINATION_OFFICER",
  "HEAD_OF_DEPARTMENT",
  "MOD"
]);

function personalizeWindowReminderText(template, fullName) {
  const name = clean(fullName) || "Principal";
  const greeting = `Dear ${name},`;
  let text = String(template || "").trim();
  text = text.replace(/\{full_name\}/gi, name);
  text = text.replace(/\{name\}/gi, name);
  if (!/^dear\s/i.test(text)) {
    return `${greeting}\n\n${text}`;
  }
  return text.replace(/^Dear\s[^\n,]+,?/i, greeting);
}

async function listMarksEntryWindowReminderRecipients(query, institutionId) {
  const rows = await query(
    `SELECT email, full_name, username, role FROM users
     WHERE institution_id = ? AND email IS NOT NULL AND TRIM(email) != ''
       AND (is_active IS NULL OR is_active = 1)`,
    [institutionId]
  ).catch(() => []);
  const seen = new Set();
  return rows.filter((row) => {
    const roleKey = normalizeUserRoleKey(row.role);
    if (!MARKS_ENTRY_WINDOW_REMINDER_ROLES.has(roleKey)) return false;
    const key = clean(row.email).toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map((row) => ({
    email: row.email,
    full_name: clean(row.full_name) || clean(row.username) || row.email,
    username: clean(row.username) || row.email,
    role: normalizeUserRoleKey(row.role)
  }));
}

async function deliverMarksEntryWindowLeadershipReminder(query, institutionId, batchId, options = {}) {
  const bid = Number(batchId || 0);
  if (!bid) return { sent: 0, skipped: 0, total: 0, message: "batch_id required." };
  const { sendTransactionalEmail } = require("./otpService");
  const { buildMarksEntryWindowLeadershipReminderEmail } = require("./emailTemplateService");
  const batch = await getBatch(query, institutionId, bid);
  const instRows = await query(
    `SELECT institution_name FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const institutionName = instRows[0]?.institution_name || "Institution";
  const recipients = await listMarksEntryWindowReminderRecipients(query, institutionId);
  if (!recipients.length) {
    return {
      sent: 0,
      skipped: 0,
      total: 0,
      previews: [],
      message: "No leadership or admin email addresses found in the institution user registry. Register Principal/HOI, HOI 2, Deputy Principal/HOI, or other admin roles with email under Users Profile."
    };
  }
  const auths = await listEntryAuth(query, institutionId, bid);
  const systemAuth = auths.find((a) => String(a.role_type || "").toLowerCase() === "system" && a.entry_start && a.entry_end);
  const batchWindow = batch?.batch_json?.entry_window || {};
  const entryStart = formatEntryDateTimeEAT(options.entry_start || systemAuth?.entry_start || batchWindow.start);
  const entryEnd = formatEntryDateTimeEAT(options.entry_end || systemAuth?.entry_end || batchWindow.end);
  const action = String(options.action || "open").toLowerCase() === "close" ? "close" : "open";
  const customTextRaw = clean(options.custom_text || options.customText || "");
  const customSubject = clean(options.custom_subject || options.customSubject || "");
  const templateBase = buildMarksEntryWindowLeadershipReminderEmail({
    fullName: "{name}",
    institutionName,
    action,
    batchNumber: batch?.batch_number || "—",
    examSession: batch?.exam_session || batch?.exam_type || "Examination",
    academicYear: batch?.academic_year || "",
    term: batch?.term || "",
    entryStart,
    entryEnd
  });
  const editableTemplate = customTextRaw || templateBase.text || "";
  const editableSubject = customSubject || templateBase.subject || "";
  const recipientFilter = Array.isArray(options.recipient_emails || options.recipientEmails)
    ? new Set((options.recipient_emails || options.recipientEmails).map((e) => clean(e).toLowerCase()).filter(Boolean))
    : null;
  const targetRecipients = recipientFilter
    ? recipients.filter((user) => recipientFilter.has(clean(user.email).toLowerCase()))
    : recipients;
  if (!targetRecipients.length) {
    return {
      sent: 0,
      skipped: 0,
      total: 0,
      previews: [],
      recipients: recipients.map((r) => ({ email: r.email, full_name: r.full_name, role: r.role })),
      template_text: editableTemplate,
      template_subject: editableSubject,
      message: recipientFilter
        ? "No matching recipients selected."
        : "No leadership or admin email addresses found in the institution user registry."
    };
  }
  let sent = 0;
  let skipped = 0;
  const previews = [];
  const errors = [];
  for (const user of targetRecipients) {
    const personalizedText = personalizeWindowReminderText(editableTemplate, user.full_name);
    const tpl = buildMarksEntryWindowLeadershipReminderEmail({
      fullName: user.full_name,
      institutionName,
      action,
      batchNumber: batch?.batch_number || "—",
      examSession: batch?.exam_session || batch?.exam_type || "Examination",
      academicYear: batch?.academic_year || "",
      term: batch?.term || "",
      entryStart,
      entryEnd,
      customText: personalizedText,
      customSubject: editableSubject
    });
    previews.push({
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      subject: tpl.subject,
      text: tpl.text
    });
    if (options.preview_only) continue;
    try {
      await sendTransactionalEmail({
        to: user.email,
        subject: tpl.subject,
        text: tpl.text,
        html: tpl.html,
        preheader: tpl.preheader
      });
      sent += 1;
    } catch (err) {
      skipped += 1;
      errors.push({ email: user.email, error: err?.message || String(err) });
    }
  }
  return {
    sent,
    skipped,
    total: targetRecipients.length,
    previews,
    recipients: recipients.map((r) => ({ email: r.email, full_name: r.full_name, role: r.role })),
    template_text: editableTemplate,
    template_subject: editableSubject,
    preview_only: Boolean(options.preview_only),
    errors: errors.slice(0, 5),
    message: options.preview_only
      ? `Reminder preview ready for ${recipients.length} recipient(s). Review and edit below, then click Submit.`
      : (sent
        ? `Reminder emailed individually to ${sent} recipient(s).`
        : (errors[0]?.error
          ? `Could not send reminders: ${errors[0].error}`
          : "Could not send leadership reminders."))
  };
}

async function deliverEntryWindowOpenedBroadcast(query, institutionId, batchId, options = {}) {
  const bid = Number(batchId || 0);
  if (!bid) return { sent: 0, skipped: 0, total: 0, message: "batch_id required." };
  const { sendTransactionalEmail } = require("./otpService");
  const batch = await getBatch(query, institutionId, bid);
  const instRows = await query(
    `SELECT institution_name FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const institutionName = instRows[0]?.institution_name || "Institution";
  const recipients = await listInstitutionMarksEntryBroadcastEmails(query, institutionId, bid);
  if (!recipients.length) {
    return { sent: 0, skipped: 0, total: 0, message: "No institution users or staff with registered email." };
  }
  const auths = await listEntryAuth(query, institutionId, bid);
  const systemAuth = auths.find((a) => String(a.role_type || "").toLowerCase() === "system" && a.entry_start && a.entry_end);
  const batchWindow = batch?.batch_json?.entry_window;
  let entryStart = options.entry_start || options.entryStart || null;
  let entryEnd = options.entry_end || options.entryEnd || null;
  if (!entryStart || !entryEnd) {
    if (systemAuth?.entry_start && systemAuth?.entry_end) {
      entryStart = systemAuth.entry_start;
      entryEnd = systemAuth.entry_end;
    } else if (batchWindow?.start && batchWindow?.end) {
      entryStart = batchWindow.start;
      entryEnd = batchWindow.end;
    } else {
      const anyDated = auths.find((a) => a.entry_start && a.entry_end);
      entryStart = entryStart || anyDated?.entry_start;
      entryEnd = entryEnd || anyDated?.entry_end;
    }
  }
  const opens = formatEntryDateTimeEAT(entryStart);
  const deadline = formatEntryDateTimeEAT(entryEnd);
  const grades = [...new Set(auths.flatMap((a) => a.grades_json || []).filter(Boolean))];
  const gradeScope = grades.length ? grades.join(", ") : (batch?.grade || "All grades");
  let sent = 0;
  let skipped = 0;
  const errors = [];
  const sampleTemplate = buildExamEntryWindowOpenedBroadcastEmail({
    fullName: recipients[0]?.full_name || "Colleague",
    username: recipients[0]?.username || "",
    institutionName,
    batchNumber: batch?.batch_number || "—",
    examSession: batch?.exam_session || batch?.exam_type || "Examination",
    academicYear: batch?.academic_year || "",
    term: batch?.term || "",
    entryOpens: opens,
    entryDeadline: deadline,
    gradeScope,
    resend: Boolean(options.resend)
  });
  for (const user of recipients) {
    const tpl = buildExamEntryWindowOpenedBroadcastEmail({
      fullName: user.full_name,
      username: user.username,
      institutionName,
      batchNumber: batch?.batch_number || "—",
      examSession: batch?.exam_session || batch?.exam_type || "Examination",
      academicYear: batch?.academic_year || "",
      term: batch?.term || "",
      entryOpens: opens,
      entryDeadline: deadline,
      gradeScope,
      resend: Boolean(options.resend)
    });
    try {
      await sendTransactionalEmail({
        to: user.email,
        subject: tpl.subject,
        text: tpl.text,
        html: tpl.html,
        preheader: tpl.preheader
      });
      sent += 1;
    } catch (err) {
      skipped += 1;
      errors.push({ email: user.email, error: err?.message || String(err) });
    }
  }

  let authEmails = { sent: 0, skipped: 0, total: 0 };
  if (options.include_auth_staff !== false) {
    try {
      authEmails = await deliverEntryAuthEmails(query, institutionId, bid, {
        entry_start: entryStart,
        entry_end: entryEnd,
        resend: Boolean(options.resend)
      });
    } catch (err) {
      authEmails = { sent: 0, skipped: 0, total: 0, error: err?.message || String(err) };
    }
  }

  return {
    sent,
    skipped,
    total: recipients.length,
    resend: Boolean(options.resend),
    auth_emails: authEmails,
    errors: errors.slice(0, 5),
    sample: sampleTemplate,
    message: sent
      ? `Marks entry window notice emailed to ${sent} recipient(s)${authEmails.sent ? `; ${authEmails.sent} authorized staff notified.` : "."}`
      : (errors.length
        ? `Could not send marks entry window notices (${errors[0]?.error || "email provider error"}).`
        : "Could not send marks entry window notices.")
  };
}

async function deliverEntryWindowClosedBroadcast(query, institutionId, batchId, options = {}) {
  const bid = Number(batchId || 0);
  if (!bid) return { sent: 0, skipped: 0, total: 0, message: "batch_id required." };
  const { sendTransactionalEmail } = require("./otpService");
  const batch = await getBatch(query, institutionId, bid);
  const instRows = await query(
    `SELECT institution_name FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const institutionName = instRows[0]?.institution_name || "Institution";
  const recipients = await listInstitutionMarksEntryBroadcastEmails(query, institutionId, bid);
  if (!recipients.length) {
    return { sent: 0, skipped: 0, total: 0, message: "No institution users or staff with registered email." };
  }
  const auths = await listEntryAuth(query, institutionId, bid);
  const systemAuth = auths.find((a) => String(a.role_type || "").toLowerCase() === "system" && a.entry_start && a.entry_end);
  const batchWindow = batch?.batch_json?.entry_window;
  let entryStart = options.entry_start || options.entryStart || null;
  let entryEnd = options.entry_end || options.entryEnd || null;
  if (!entryStart || !entryEnd) {
    if (systemAuth?.entry_start && systemAuth?.entry_end) {
      entryStart = systemAuth.entry_start;
      entryEnd = systemAuth.entry_end;
    } else if (batchWindow?.start && batchWindow?.end) {
      entryStart = batchWindow.start;
      entryEnd = batchWindow.end;
    } else {
      const anyDated = auths.find((a) => a.entry_start && a.entry_end);
      entryStart = entryStart || anyDated?.entry_start;
      entryEnd = entryEnd || anyDated?.entry_end;
    }
  }
  const closedAt = formatEntryDateTimeEAT(options.closed_at || batchWindow?.closed_at || new Date().toISOString());
  const deadline = formatEntryDateTimeEAT(entryEnd);
  const grades = [...new Set(auths.flatMap((a) => a.grades_json || []).filter(Boolean))];
  const gradeScope = grades.length ? grades.join(", ") : (batch?.grade || "All grades");
  let sent = 0;
  let skipped = 0;
  const errors = [];
  for (const user of recipients) {
    const tpl = buildExamEntryWindowClosedBroadcastEmail({
      fullName: user.full_name,
      username: user.username,
      institutionName,
      batchNumber: batch?.batch_number || "—",
      examSession: batch?.exam_session || batch?.exam_type || "Examination",
      academicYear: batch?.academic_year || "",
      term: batch?.term || "",
      entryClosedAt: closedAt,
      entryDeadline: deadline,
      gradeScope
    });
    try {
      await sendTransactionalEmail({
        to: user.email,
        subject: tpl.subject,
        text: tpl.text,
        html: tpl.html,
        preheader: tpl.preheader
      });
      sent += 1;
    } catch (err) {
      skipped += 1;
      errors.push({ email: user.email, error: err?.message || String(err) });
    }
  }
  return {
    sent,
    skipped,
    total: recipients.length,
    errors: errors.slice(0, 5),
    message: sent
      ? `Marks entry window closed notice emailed to ${sent} recipient(s).`
      : (errors.length
        ? `Could not send closed-window notices (${errors[0]?.error || "email provider error"}).`
        : "Could not send closed-window notices.")
  };
}

async function deliverEntryWindowDeadlineReminder(query, institutionId, batchId, options = {}) {
  const bid = Number(batchId || 0);
  if (!bid) return { sent: 0, skipped: 0, total: 0, message: "batch_id required." };
  const { sendTransactionalEmail } = require("./otpService");
  const batch = await getBatch(query, institutionId, bid);
  const instRows = await query(
    `SELECT institution_name FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const institutionName = instRows[0]?.institution_name || "Institution";
  const auths = await listEntryAuth(query, institutionId, bid);
  const staffAuths = auths.filter((a) => {
    const roleType = String(a.role_type || "").toLowerCase();
    return roleType !== "system" && (a.learning_areas_json || []).length;
  });
  if (!staffAuths.length) {
    return { sent: 0, skipped: 0, total: 0, message: "No entry authorization staff for this batch." };
  }
  const systemAuth = auths.find((a) => String(a.role_type || "").toLowerCase() === "system" && a.entry_start && a.entry_end);
  const batchWindow = batch?.batch_json?.entry_window || {};
  let entryEnd = options.entry_end || options.entryEnd || systemAuth?.entry_end || batchWindow.end || null;
  entryEnd = normalizeEntryDatetime(entryEnd);
  const deadline = formatEntryDateTimeEAT(entryEnd);
  let sent = 0;
  let skipped = 0;
  const notified = new Set();
  for (const auth of staffAuths) {
    const staffKey = clean(auth.staff_name).toLowerCase();
    if (notified.has(staffKey)) continue;
    const contact = await resolveStaffContactEmail(query, institutionId, {
      userId: auth.user_id,
      staffName: auth.staff_name
    });
    const email = contact.email;
    const fullName = contact.full_name || auth.staff_name;
    if (!email) {
      skipped += 1;
      continue;
    }
    notified.add(staffKey);
    const staffRows = staffAuths.filter((a) => clean(a.staff_name).toLowerCase() === staffKey);
    const learningAreas = [...new Set(staffRows.flatMap((a) => a.learning_areas_json || []))];
    const grades = [...new Set(staffRows.flatMap((a) => a.grades_json || []))];
    const streams = [...new Set(staffRows.flatMap((a) => a.streams_json || []))];
    const tpl = buildExamEntryWindowDeadlineReminderEmail({
      fullName,
      institutionName,
      batchNumber: batch?.batch_number || "—",
      examSession: batch?.exam_session || batch?.exam_type || "Examination",
      academicYear: batch?.academic_year || "",
      term: batch?.term || "",
      entryDeadline: deadline,
      learningAreas,
      grades,
      streams
    });
    try {
      await sendTransactionalEmail({
        to: email,
        subject: tpl.subject,
        text: tpl.text,
        html: tpl.html,
        preheader: tpl.preheader
      });
      sent += 1;
    } catch (_) {
      skipped += 1;
    }
  }
  return {
    sent,
    skipped,
    total: notified.size,
    message: sent
      ? `Deadline reminder emailed to ${sent} authorized staff member(s).`
      : "Could not send deadline reminders."
  };
}

function parseBatchJson(raw) {
  if (raw == null || raw === "") return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch (_) {
    return {};
  }
}

async function markDeadlineReminderSent(query, institutionId, batchId, endNorm) {
  const batch = await getBatch(query, institutionId, batchId);
  if (!batch) return;
  const bj = { ...(batch.batch_json || {}) };
  bj.entry_window = {
    ...(bj.entry_window || {}),
    deadline_reminder_sent_at: new Date().toISOString(),
    deadline_reminder_for_end: endNorm
  };
  await query(
    `UPDATE exam_batch_numbers SET batch_json = ?, updated_at = NOW() WHERE id = ? AND institution_id = ?`,
    [jsonStr(bj), batchId, institutionId]
  ).catch(() => null);
}

async function processMarksEntryDeadlineReminders(query) {
  const rows = await query(
    `SELECT id, institution_id, batch_json, batch_number
     FROM exam_batch_numbers
     WHERE batch_json IS NOT NULL AND TRIM(batch_json) != '' AND TRIM(batch_json) != 'null'`
  ).catch(() => []);
  const now = eatNowMs();
  let processed = 0;
  for (const row of rows) {
    const bj = parseBatchJson(row.batch_json);
    const win = bj.entry_window || {};
    if (win.active !== true) continue;
    const endNorm = normalizeEntryDatetime(win.end);
    const endMs = parseEatMs(endNorm);
    if (!Number.isFinite(endMs) || endMs <= now) continue;
    const hoursLeft = (endMs - now) / (3600 * 1000);
    if (hoursLeft < 20 || hoursLeft > 28) continue;
    if (win.deadline_reminder_sent_at && win.deadline_reminder_for_end === endNorm) continue;
    const result = await deliverEntryWindowDeadlineReminder(query, row.institution_id, row.id, {
      entry_end: endNorm
    }).catch((err) => ({ sent: 0, error: err?.message || String(err) }));
    if (Number(result?.sent || 0) > 0) {
      await markDeadlineReminderSent(query, row.institution_id, row.id, endNorm);
      processed += 1;
    }
  }
  return { processed };
}

let marksEntryDeadlineSchedulerStarted = false;

function startMarksEntryDeadlineReminderScheduler(query) {
  if (marksEntryDeadlineSchedulerStarted || typeof query !== "function") return;
  marksEntryDeadlineSchedulerStarted = true;
  const intervalMs = Number(process.env.MARKS_ENTRY_DEADLINE_REMINDER_MS || 60 * 60 * 1000);
  const tick = () => {
    processMarksEntryDeadlineReminders(query).catch((err) => {
      // eslint-disable-next-line no-console
      console.warn("[marks-entry-deadline]", err?.message || err);
    });
  };
  setTimeout(tick, 45000).unref();
  setInterval(tick, intervalMs).unref();
}

async function notifyEntryAuthUsers(query, institutionId, batchId, options = {}) {
  const bid = Number(batchId || 0);
  if (!bid) return { error: "batch_id required.", status: 400 };
  const auths = await listEntryAuth(query, institutionId, bid);
  if (!auths.length) return { sent: 0, skipped: 0, total: 0, queued: false, message: "No entry authorizations for this batch." };
  const runOpts = { ...options };
  setImmediate(() => {
    deliverEntryAuthEmails(query, institutionId, bid, runOpts).catch((err) => {
      console.error("[entry-auth notify]", err?.message || err);
    });
  });
  return {
    queued: true,
    sent: 0,
    skipped: 0,
    total: auths.length,
    resend: Boolean(options.resend),
    message: "Email notifications queued — staff will receive them shortly."
  };
}

async function listOpenRegistrationBanners(query, institutionId) {
  if (!institutionId) return [];
  const rows = await query(
    `SELECT w.id, w.batch_id, w.window_status, w.window_start, w.window_end,
            b.batch_number, b.grade, b.academic_year, b.term
     FROM exam_registration_windows w
     LEFT JOIN exam_batch_numbers b ON b.id = w.batch_id AND b.institution_id = w.institution_id
     WHERE w.institution_id = ? AND w.window_status = 'Open'
     ORDER BY w.window_start DESC LIMIT 5`,
    [institutionId]
  ).catch(() => []);
  const now = Date.now();
  return rows
    .filter((row) => {
      const endMs = row.window_end ? new Date(row.window_end).getTime() : null;
      return !endMs || endMs >= now;
    })
    .map((row) => ({
      id: row.id,
      batch_id: row.batch_id,
      batch_number: row.batch_number || "—",
      grade: row.grade,
      window_status: row.window_status || "Open",
      window_start: row.window_start,
      window_end: row.window_end
    }));
}

async function ensureManualLearnerRecord(query, institutionId, row) {
  const name = clean(row.learner_name || row.full_name);
  const grade = clean(row.grade);
  if (!name) return 0;
  const existingId = Number(row.learner_id || row.id || 0);
  if (existingId > 0) return existingId;
  const match = await query(
    `SELECT id FROM learners WHERE institution_id=? AND UPPER(TRIM(full_name))=? AND grade=? LIMIT 1`,
    [institutionId, name.toUpperCase(), grade]
  ).catch(() => []);
  if (match[0]?.id) return Number(match[0].id);
  const { filterRowByTableColumns } = require("../utils/tableColumns");
  const countRows = await query(`SELECT COUNT(*) AS c FROM learners WHERE institution_id=?`, [institutionId]).catch(() => [{ c: 0 }]);
  const seq = Number(countRows[0]?.c || 0) + 1;
  const admission = clean(row.admission_number) || `WNY/${String(seq).padStart(5, "0")}`;
  const base = {
    institution_id: institutionId,
    full_name: name.toUpperCase(),
    admission_number: admission,
    grade: grade || "Grade 7",
    stream: clean(row.stream) || null,
    status: "active"
  };
  const insertRow = await filterRowByTableColumns("learners", base);
  const cols = Object.keys(insertRow);
  const result = await query(
    `INSERT INTO learners (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    Object.values(insertRow)
  );
  return Number(result.insertId || 0);
}

async function registerLearners(query, institutionId, body, userId) {
  const batchId = Number(body.batch_id || 0);
  if (!batchId) return { error: "batch_id required.", status: 400 };
  const batch = await getBatch(query, institutionId, batchId);
  if (!batch) return { error: "Batch not found.", status: 404 };

  const windowRows = await query(
    `SELECT window_status FROM exam_registration_windows WHERE institution_id=? AND batch_id=? LIMIT 1`,
    [institutionId, batchId]
  );
  if (windowRows[0] && windowRows[0].window_status === "Closed") {
    const roleKey = userId ? await resolveUserRoleKey(query, userId, institutionId) : "";
    if (!MARKS_ENTRY_ADMIN_ROLES.has(roleKey)) {
      return { error: "Registration window is closed.", status: 403 };
    }
  }

  let learners = body.learners || [];
  if (!learners.length && body.grade) {
    const rows = await fetchLearnersForGrade(query, institutionId, body.grade || batch.grade, body.stream);
    learners = rows.map((r) => ({
      learner_id: r.id,
      learner_name: r.full_name,
      admission_number: r.admission_number,
      grade: r.grade || r.form_name,
      stream: r.stream
    }));
  }

  const registered = [];
  let seq = 1;
  const existingCount = await query(
    `SELECT COUNT(*) AS c FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  ).catch(() => [{ c: 0 }]);
  seq = Number(existingCount[0]?.c || 0) + 1;

  let sessionId = Number(body.session_id || 0);
  if (!sessionId) {
    const batchSession = await query(
      `SELECT id FROM exam_planning_sessions
       WHERE institution_id = ? AND academic_year = ? AND term = ?
       ORDER BY id DESC LIMIT 1`,
      [institutionId, batch.academic_year, batch.term]
    ).catch(() => []);
    sessionId = Number(batchSession[0]?.id || 0);
  }
  if (!sessionId) sessionId = 1;

  const pending = [];
  for (const row of learners) {
    let learnerId = Number(row.learner_id || row.id || 0);
    const learnerName = clean(row.learner_name || row.full_name);
    const wasManual = !learnerId && Boolean(learnerName);
    if (wasManual) {
      learnerId = await ensureManualLearnerRecord(query, institutionId, row);
      if (learnerId) {
        row.learner_id = learnerId;
        row.metadata = { ...(row.metadata || {}), manual_entry: true, manual_registered_at: new Date().toISOString() };
      }
    }
    if (!learnerId) continue;
    const assessmentNumber = row.assessment_number || `AN/${batch.batch_number}/${String(seq).padStart(4, "0")}`;
    seq += 1;
    pending.push({
      learnerId,
      assessmentNumber,
      row
    });
  }

  const CHUNK = 80;
  for (let i = 0; i < pending.length; i += CHUNK) {
    const chunk = pending.slice(i, i + CHUNK);
    if (!chunk.length) continue;
    const placeholders = chunk.map(() => "(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").join(",");
    const params = [];
    chunk.forEach(({ learnerId, assessmentNumber, row }) => {
      params.push(
        institutionId, sessionId, batchId, learnerId,
        row.admission_number || null, assessmentNumber,
        row.upi_number || null, row.system_number || null, row.birth_certificate_number || null,
        row.learner_name || row.full_name, row.grade || batch.grade, row.stream || null,
        body.mode || "batch", "registered", userId, jsonStr(row.metadata || {})
      );
    });
    try {
      await query(
        `INSERT INTO exam_candidate_registrations
         (institution_id, session_id, batch_id, learner_id, admission_number, assessment_number, upi_number, system_number,
          birth_certificate_number, learner_name, grade, stream, registration_mode, status, registered_by, metadata_json)
         VALUES ${placeholders}
         ON DUPLICATE KEY UPDATE
           batch_id=VALUES(batch_id),
           session_id=VALUES(session_id),
           status='registered',
           registered_by=VALUES(registered_by),
           registration_mode=VALUES(registration_mode),
           assessment_number=COALESCE(VALUES(assessment_number), assessment_number),
           upi_number=COALESCE(VALUES(upi_number), upi_number),
           system_number=COALESCE(VALUES(system_number), system_number),
           birth_certificate_number=COALESCE(VALUES(birth_certificate_number), birth_certificate_number),
           learner_name=VALUES(learner_name), grade=VALUES(grade), stream=VALUES(stream), updated_at=NOW()`,
        params
      );
      chunk.forEach(({ learnerId, assessmentNumber }) => {
        registered.push({ learner_id: learnerId, assessment_number: assessmentNumber });
      });
    } catch (err) {
      for (const { learnerId, assessmentNumber, row } of chunk) {
        try {
          await query(
            `INSERT INTO exam_candidate_registrations
             (institution_id, session_id, batch_id, learner_id, admission_number, assessment_number, upi_number, system_number,
              birth_certificate_number, learner_name, grade, stream, registration_mode, status, registered_by, metadata_json)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
             ON DUPLICATE KEY UPDATE
               batch_id=VALUES(batch_id),
               session_id=VALUES(session_id),
               status='registered',
               registered_by=VALUES(registered_by),
               registration_mode=VALUES(registration_mode),
               assessment_number=COALESCE(VALUES(assessment_number), assessment_number),
               learner_name=VALUES(learner_name), grade=VALUES(grade), stream=VALUES(stream), updated_at=NOW()`,
            [
              institutionId, sessionId, batchId, learnerId,
              row.admission_number || null, assessmentNumber,
              row.upi_number || null, row.system_number || null, row.birth_certificate_number || null,
              row.learner_name || row.full_name, row.grade || batch.grade, row.stream || null,
              body.mode || "batch", "registered", userId, jsonStr(row.metadata || {})
            ]
          );
          registered.push({ learner_id: learnerId, assessment_number: assessmentNumber });
        } catch (_) { /* skip duplicate */ }
      }
    }
  }
  let verifiedOnRoll = [];
  if (registered.length) {
    const ids = [...new Set(registered.map((r) => Number(r.learner_id)).filter(Boolean))];
    if (ids.length) {
      verifiedOnRoll = await query(
        `SELECT learner_id, id, learner_name, grade, stream, status, batch_id
         FROM exam_candidate_registrations
         WHERE institution_id=? AND batch_id=? AND learner_id IN (${ids.map(() => "?").join(",")})
           AND LOWER(TRIM(COALESCE(status,''))) IN ('registered','active','confirmed')`,
        [institutionId, batchId, ...ids]
      ).catch(() => []);
    }
  }
  return {
    batch_id: batchId,
    registered_count: registered.length,
    verified_on_roll_count: verifiedOnRoll.length,
    registered,
    verified_on_roll: verifiedOnRoll.map((r) => ({
      learner_id: r.learner_id,
      registration_id: r.id,
      learner_name: r.learner_name,
      grade: r.grade,
      stream: r.stream
    }))
  };
}

async function listNominalRoll(query, institutionId, batchId, filters = {}) {
  const params = [institutionId];
  let sql = `SELECT * FROM exam_candidate_registrations WHERE institution_id = ?`;
  if (batchId) {
    sql += ` AND batch_id = ?`;
    params.push(batchId);
  }
  const skipGradeFilter = !filters.grade || /^all$/i.test(String(filters.grade || ""));
  if (!skipGradeFilter) {
    const gradeWhere = buildGradeColumnWhere("", filters.grade);
    sql += gradeWhere.sql;
    params.push(...gradeWhere.params);
  }
  if (filters.stream && !/^all$/i.test(String(filters.stream || ""))) {
    const streamWhere = buildStreamColumnWhere("", filters.stream);
    sql += streamWhere.sql;
    params.push(...streamWhere.params);
  }
  sql += ` AND LOWER(TRIM(COALESCE(status, ''))) IN ('registered', 'active', 'confirmed')
    AND batch_id IS NOT NULL
    ORDER BY grade, stream, learner_name, assessment_number LIMIT 5000`;
  const rows = await query(sql, params).catch(() => []);
  const mapped = rows.map((r) => ({ ...r, metadata_json: parseJson(r.metadata_json, {}) }));

  if (!batchId) return mapped;

  const seen = new Set(mapped.map((r) => Number(r.learner_id)));
  const markRows = await query(
    `SELECT DISTINCT m.learner_id, l.full_name AS learner_name, l.admission_number,
            COALESCE(NULLIF(TRIM(c.grade), ''), NULLIF(TRIM(l.grade), ''), l.form_name) AS grade,
            COALESCE(NULLIF(TRIM(c.stream), ''), l.stream) AS stream,
            'registered' AS status, c.id AS registration_id
     FROM exam_marks_records m
     INNER JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     LEFT JOIN exam_candidate_registrations c
       ON c.institution_id = m.institution_id AND c.batch_id = m.batch_id AND c.learner_id = m.learner_id
     WHERE m.institution_id = ? AND m.batch_id = ?
       AND ${sqlMarkFilled("m")}`,
    [institutionId, batchId]
  ).catch(() => []);

  markRows.forEach((r) => {
    const lid = Number(r.learner_id);
    if (!lid || seen.has(lid)) return;
    if (!skipGradeFilter && filters.grade) {
      const gradeWhere = buildGradeColumnWhere("", filters.grade);
      /* grade filter already applied via standardize in client; skip complex re-filter */
      const g = standardizeGradeLabel(r.grade) || r.grade;
      if (!gradesEquivalent(g, filters.grade)) return;
    }
    if (filters.stream && !/^all$/i.test(String(filters.stream || ""))) {
      const want = String(filters.stream || "").trim().toLowerCase();
      const got = String(r.stream || "").trim().toLowerCase();
      if (want && got !== want) return;
    }
    seen.add(lid);
    mapped.push({
      ...r,
      id: r.registration_id || lid,
      metadata_json: { source: "marks_records" }
    });
  });

  let out = mapped.slice(0, 5000).map(normalizeLearnerNameFields);
  if (batchId) {
    const excluded = await getExcludedLearnerIdSet(query, institutionId, batchId);
    if (excluded.size) {
      out = out.filter((r) => !excluded.has(Number(r.learner_id)));
    }
  }
  return out;
}

function formatNominalRollGroupLabel(gradeLabel = "", streamLabel = "") {
  const g = clean(gradeLabel);
  const gradeMatch = g.match(/(\d+|PP1|PP2|PG)/i);
  const gradePart = gradeMatch
    ? `GRADE ${gradeMatch[1].toUpperCase()}`
    : (g.toUpperCase() || "GRADE");
  const st = clean(streamLabel);
  if (!st || st === "—") return gradePart;
  return `${gradePart}-${st.toUpperCase()}`;
}

function mapNominalRollRegisterRow(row = {}, groupSeq = 1) {
  return {
    no: groupSeq,
    learner_name: normalizePersonNameUpper(row.learner_name) || "—",
    upi: clean(row.assessment_number) || clean(row.upi_number) || "—",
    birth_cert: clean(row.birth_certificate_number) || clean(row.upi_number) || "—",
    lin: clean(row.system_number) || clean(row.admission_number) || "—",
    adm_no: clean(row.admission_number) || clean(row.system_number) || "—",
    parent: clean(row.parent_full_name) || "—",
    mobile: clean(row.parent_phone) || "—",
    residence: clean(row.residence) || "—",
    status: clean(row.status) || "Active"
  };
}

function buildNominalRollGroupedSections(rows = []) {
  const sorted = [...rows].sort((a, b) => {
    const ga = clean(a.grade || "");
    const gb = clean(b.grade || "");
    if (ga !== gb) return ga.localeCompare(gb);
    const sa = clean(a.stream || "");
    const sb = clean(b.stream || "");
    if (sa !== sb) return sa.localeCompare(sb);
    return clean(a.learner_name).localeCompare(clean(b.learner_name));
  });
  const sections = [];
  let current = null;
  let groupSeq = 0;
  sorted.forEach((row) => {
    const gradeLabel = clean(row.grade) || "—";
    const streamLabel = clean(row.stream) || "—";
    const groupKey = `${gradeLabel}|||${streamLabel}`;
    if (!current || current.key !== groupKey) {
      current = {
        key: groupKey,
        label: formatNominalRollGroupLabel(gradeLabel, streamLabel),
        rows: [],
        total: 0
      };
      sections.push(current);
      groupSeq = 0;
    }
    groupSeq += 1;
    current.rows.push(mapNominalRollRegisterRow(row, groupSeq));
    current.total += 1;
  });
  return sections;
}

async function loadNominalRollRegisterHeaderMeta(query, institutionId, queryMeta = {}) {
  const rows = await query(
    `SELECT institution_name, postal_address, postal_code, town, county, letterhead_file_path
     FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const inst = rows[0] || {};
  if (!institutionId || !clean(inst.institution_name)) {
    return null;
  }
  const { formatInstitutionPoBox } = require("./exportService");
  const postalCode = clean(inst.postal_code || "");
  const postalAddress = clean(inst.postal_address || "");
  const poBox = formatInstitutionPoBox(postalAddress, postalCode);
  const month = new Date().getMonth() + 1;
  const defaultTerm = month >= 1 && month <= 4 ? "Term One" : month <= 8 ? "Term Two" : "Term Three";
  return {
    institution_id: Number(institutionId) || 0,
    institution_name: clean(inst.institution_name) || "Institution",
    po_box: poBox,
    town: (clean(inst.town) || clean(inst.county) || "KISUMU").toUpperCase(),
    document_title: clean(queryMeta.document_title) || "LEARNERS NOMINAL ROLL",
    academic_year:
      clean(queryMeta.academic_year || queryMeta.academicYear) ||
      `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`,
    term: clean(queryMeta.term) || defaultTerm,
    total_count: Math.max(Number(queryMeta.total_count) || 0, 0),
    letterhead_file_path: clean(inst.letterhead_file_path || "")
  };
}

async function buildNominalRollPdfExport(query, institutionId, opts = {}) {
  const batchId = Number(opts.batchId || 0);
  if (!institutionId) return { error: "Institution scope required.", status: 400 };
  const filters = {};
  if (opts.grade && !/^all$/i.test(String(opts.grade))) filters.grade = opts.grade;
  if (opts.stream) filters.stream = opts.stream;
  const rows = await listNominalRoll(query, institutionId, batchId || null, filters);
  const sections = buildNominalRollGroupedSections(rows);
  if (!sections.length) {
    return { error: "No learners on nominal roll for the selected filters.", status: 404 };
  }
  let batchLabel = "export";
  if (batchId) {
    const batchRows = await query(
      `SELECT batch_number FROM exam_batches WHERE id = ? AND institution_id = ? LIMIT 1`,
      [batchId, institutionId]
    ).catch(() => []);
    batchLabel = clean(batchRows[0]?.batch_number) || String(batchId);
  }
  const headerMeta = await loadNominalRollRegisterHeaderMeta(query, institutionId, {
    academic_year: opts.academicYear,
    term: opts.term,
    total_count: rows.length,
    document_title: "LEARNERS NOMINAL ROLL"
  });
  const instName = String(headerMeta?.institution_name || "Institution").trim().toUpperCase();
  const year = headerMeta?.academic_year || "";
  const fileBaseName = `learners-nominal-roll-${String(batchLabel).replace(/[^\w.-]+/g, "_")}`;
  return {
    sections,
    headerMeta,
    fileBaseName,
    documentTitle: `${instName} LEARNERS NOMINAL ROLL-${year}-total ${rows.length}`,
    totalCount: rows.length
  };
}

async function getActiveNominalRollIdSet(query, institutionId, batchId) {
  const ids = new Set();
  const nominalRows = await query(
    `SELECT learner_id FROM exam_nominal_roll
     WHERE institution_id=? AND batch_id=? AND COALESCE(included, 1)=1`,
    [institutionId, batchId]
  ).catch(() => []);
  nominalRows.forEach((r) => {
    const lid = Number(r.learner_id);
    if (lid) ids.add(lid);
  });
  const regRows = await query(
    `SELECT learner_id FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? AND status IN ('registered','confirmed')`,
    [institutionId, batchId]
  ).catch(() => []);
  regRows.forEach((r) => {
    const lid = Number(r.learner_id);
    if (lid) ids.add(lid);
  });
  return ids;
}

async function getExcludedLearnerIdSet(query, institutionId, batchId) {
  const batch = await getBatch(query, institutionId, batchId).catch(() => null);
  const excluded = batch?.batch_json?.excluded_learner_ids || [];
  return new Set(
    (Array.isArray(excluded) ? excluded : []).map(Number).filter((id) => id > 0)
  );
}

async function addExcludedLearnerId(query, institutionId, batchId, learnerId) {
  const lid = Number(learnerId);
  if (!batchId || !lid) return;
  const batch = await getBatch(query, institutionId, batchId);
  if (!batch) return;
  const bj = { ...(batch.batch_json || {}) };
  const prev = Array.isArray(bj.excluded_learner_ids)
    ? bj.excluded_learner_ids.map(Number).filter((id) => id > 0)
    : [];
  if (!prev.includes(lid)) prev.push(lid);
  bj.excluded_learner_ids = prev;
  await query(
    `UPDATE exam_batch_numbers SET batch_json=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
    [jsonStr(bj), batchId, institutionId]
  );
}

async function removeExcludedLearnerId(query, institutionId, batchId, learnerId) {
  const lid = Number(learnerId);
  if (!batchId || !lid) return false;
  const batch = await getBatch(query, institutionId, batchId);
  if (!batch) return false;
  const bj = { ...(batch.batch_json || {}) };
  const prev = Array.isArray(bj.excluded_learner_ids)
    ? bj.excluded_learner_ids.map(Number).filter((id) => id > 0)
    : [];
  const next = prev.filter((id) => id !== lid);
  if (next.length === prev.length) return false;
  bj.excluded_learner_ids = next;
  await query(
    `UPDATE exam_batch_numbers SET batch_json=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
    [jsonStr(bj), batchId, institutionId]
  );
  return true;
}

/** Hide learner from merit lists only — also removes from nominal roll immediately. */
async function excludeLearnerFromMeritList(query, institutionId, batchId, learnerId, userId) {
  const lid = Number(learnerId);
  if (!batchId || !lid) return { error: "batch_id and learner_id required.", status: 400 };
  await addExcludedLearnerId(query, institutionId, batchId, lid);
  await query(
    `UPDATE exam_nominal_roll SET included=0, updated_at=NOW()
     WHERE institution_id=? AND batch_id=? AND learner_id=?`,
    [institutionId, batchId, lid]
  ).catch(() => null);
  await query(
    `UPDATE exam_candidate_registrations SET status='removed', updated_at=NOW()
     WHERE institution_id=? AND batch_id=? AND learner_id=?`,
    [institutionId, batchId, lid]
  ).catch(() => null);
  if (userId) {
    await generateMeritList(query, institutionId, batchId, userId).catch(() => null);
  }
  invalidateMeritReportCache(institutionId, batchId);
  invalidateModerationListCache(institutionId, batchId);
  const batch = await getBatch(query, institutionId, batchId);
  return {
    learner_id: lid,
    excluded: true,
    removed_from_nominal_roll: true,
    excluded_learner_ids: batch?.batch_json?.excluded_learner_ids || []
  };
}

async function includeLearnerInMeritList(query, institutionId, batchId, learnerId, userId) {
  const lid = Number(learnerId);
  if (!batchId || !lid) return { error: "batch_id and learner_id required.", status: 400 };
  const removed = await removeExcludedLearnerId(query, institutionId, batchId, lid);
  if (!removed) return { error: "Learner is not excluded from this merit list.", status: 404 };
  if (userId) {
    await generateMeritList(query, institutionId, batchId, userId).catch(() => null);
  }
  invalidateMeritReportCache(institutionId, batchId);
  const batch = await getBatch(query, institutionId, batchId);
  return {
    learner_id: lid,
    included: true,
    excluded_learner_ids: batch?.batch_json?.excluded_learner_ids || []
  };
}

function dedupeModerationLearnerRows(rows) {
  const byId = new Map();
  (rows || []).forEach((r) => {
    const lid = Number(r.learner_id || r.id);
    if (!lid) return;
    const prev = byId.get(lid);
    if (!prev) {
      byId.set(lid, r);
      return;
    }
    const prevSubs = Object.keys(prev.subjects || {}).length;
    const nextSubs = Object.keys(r.subjects || {}).length;
    const prevTotal = Number(prev.total || 0);
    const nextTotal = Number(r.total || 0);
    if (nextSubs > prevSubs || (nextSubs === prevSubs && nextTotal >= prevTotal)) {
      byId.set(lid, r);
    }
  });
  return [...byId.values()];
}

function filterMarksRowsForActiveRoll(marksRows, activeIds, excludedIds) {
  return (marksRows || []).filter((m) => {
    const lid = Number(m.learner_id);
    if (!lid) return false;
    if (excludedIds.has(lid)) return false;
    if (activeIds.size && !activeIds.has(lid)) return false;
    return true;
  });
}

async function refreshModerationAndMeritAfterPurge(query, institutionId, batchId, userId) {
  await processModeration(query, institutionId, batchId, {}, userId).catch(() => null);
  if (userId) {
    await generateMeritList(query, institutionId, batchId, userId).catch(() => null);
  }
  invalidateMeritReportCache(institutionId, batchId);
}

async function removeLearnerFromModerationSnapshot(query, institutionId, batchId, learnerId) {
  const modRows = await query(
    `SELECT id, marks_json FROM exam_moderation_batches
     WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  if (!modRows[0]?.marks_json) return false;
  let json = parseJson(modRows[0].marks_json, {});
  const before = (json.learners || []).length;
  json.learners = (json.learners || []).filter((l) => Number(l.learner_id || l.id) !== Number(learnerId));
  if (json.learners.length === before) return false;
  await query(
    `UPDATE exam_moderation_batches SET marks_json=?, updated_at=NOW() WHERE id=?`,
    [jsonStr(json), modRows[0].id]
  );
  return true;
}

async function purgeLearnerFromBatchExam(query, institutionId, batchId, learnerId) {
  if (!batchId || !learnerId) return { marks_deleted: 0, moderation_updated: false };
  const { archiveExamMarks } = require("./examRecordProtection");
  const delRes = await archiveExamMarks(query, {
    institutionId,
    batchId,
    learnerId,
    reason: "Learner excluded from batch merit — marks archived"
  });
  await query(
    `DELETE FROM exam_malpractice_records WHERE institution_id=? AND batch_id=? AND learner_id=?`,
    [institutionId, batchId, learnerId]
  ).catch(() => null);
  await query(
    `UPDATE exam_nominal_roll SET included=0, updated_at=NOW()
     WHERE institution_id=? AND batch_id=? AND learner_id=?`,
    [institutionId, batchId, learnerId]
  ).catch(() => null);
  await addExcludedLearnerId(query, institutionId, batchId, learnerId);
  await query(
    `UPDATE exam_candidate_registrations SET status='removed', batch_id=NULL, updated_at=NOW()
     WHERE institution_id=? AND batch_id=? AND learner_id=?`,
    [institutionId, batchId, learnerId]
  ).catch(() => null);
  const moderationUpdated = await removeLearnerFromModerationSnapshot(query, institutionId, batchId, learnerId);
  invalidateModerationListCache(institutionId, batchId);
  invalidateMeritReportCache(institutionId, batchId);
  return {
    marks_deleted: Number(delRes?.affectedRows || 0),
    moderation_updated: moderationUpdated
  };
}

async function updateNominalRollLearner(query, institutionId, registrationId, body, userId) {
  const rows = await query(
    `SELECT id, batch_id, learner_id, learner_name, grade, stream, admission_number
     FROM exam_candidate_registrations
     WHERE id=? AND institution_id=? AND LOWER(TRIM(COALESCE(status,''))) IN ('registered','confirmed','active') LIMIT 1`,
    [registrationId, institutionId]
  );
  if (!rows.length) return { error: "Learner not on nominal roll.", status: 404 };

  const row = rows[0];
  const learnerName = normalizePersonNameUpper(body.learner_name || body.full_name) || row.learner_name;
  const grade = clean(body.grade) || row.grade;
  const stream = clean(body.stream) || row.stream;
  if (!learnerName) return { error: "Learner name is required.", status: 400 };
  if (!grade) return { error: "Grade is required.", status: 400 };

  await query(
    `UPDATE exam_candidate_registrations
     SET learner_name=?, grade=?, stream=?, updated_at=NOW()
     WHERE id=? AND institution_id=?`,
    [learnerName, grade, stream, registrationId, institutionId]
  );

  if (row.learner_id) {
    await query(
      `UPDATE learners SET full_name=?, grade=?, stream=?, updated_at=NOW()
       WHERE id=? AND institution_id=?`,
      [learnerName, grade, stream, row.learner_id, institutionId]
    ).catch(() => null);
    await query(
      `UPDATE exam_marks_records SET grade=?, stream=?, updated_at=NOW()
       WHERE institution_id=? AND batch_id=? AND learner_id=?`,
      [grade, stream, institutionId, row.batch_id, row.learner_id]
    ).catch(() => null);
  }

  const batchId = Number(row.batch_id || 0);
  if (batchId && row.learner_id) {
    await removeLearnerFromModerationSnapshot(query, institutionId, batchId, row.learner_id);
    const marksRows = await query(
      `SELECT learner_id, learning_area, marks, special_code,
              COALESCE(c.learner_name, l.full_name) AS learner_name,
              COALESCE(c.grade, l.grade, l.form_name) AS grade,
              COALESCE(c.stream, l.stream) AS stream,
       UPPER(LEFT(COALESCE(l.gender, ''), 1)) AS gender
       FROM exam_marks_records m
       LEFT JOIN exam_candidate_registrations c
         ON c.institution_id=m.institution_id AND c.batch_id=m.batch_id AND c.learner_id=m.learner_id
       LEFT JOIN learners l ON l.id=m.learner_id AND l.institution_id=m.institution_id
       WHERE m.institution_id=? AND m.batch_id=? AND m.learner_id=?`,
      [institutionId, batchId, row.learner_id]
    ).catch(() => []);
    if (marksRows.length) {
      const joel = await isJoelInstitution(query, institutionId);
      const batch = await getBatch(query, institutionId, batchId);
      const batchGrade = batch?.grade && !/^all$/i.test(String(batch.grade || "")) ? batch.grade : grade;
      const learnerRow = learnerRowFromMarksRows(row.learner_id, marksRows.map((m) => ({
        ...m,
        learner_name: learnerName,
        grade,
        stream
      })), { joel, batchGrade });
      const modRows = await query(
        `SELECT id, marks_json FROM exam_moderation_batches
         WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
        [institutionId, batchId]
      ).catch(() => []);
      let json = modRows[0]?.marks_json ? parseJson(modRows[0].marks_json, {}) : { learners: [], learning_areas: [] };
      const learners = Array.isArray(json.learners) ? json.learners.slice() : [];
      const idx = learners.findIndex((l) => Number(l.learner_id) === Number(row.learner_id));
      const posted = moderationStatsFromRow(learnerRow, grade, joel);
      const enriched = {
        ...learnerRow,
        learner_name: learnerName,
        grade,
        stream,
        total: posted.total,
        mean: posted.mean,
        percentage: posted.percentage,
        cbc_band: moderationAchievementFromPosted(posted),
        achievement_level: moderationAchievementFromPosted(posted)
      };
      if (idx >= 0) learners[idx] = { ...learners[idx], ...enriched };
      else learners.push(enriched);
      json.learners = learners;
      if (modRows[0]?.id) {
        await query(
          `UPDATE exam_moderation_batches SET marks_json=?, updated_at=NOW() WHERE id=?`,
          [jsonStr(json), modRows[0].id]
        );
      }
    }
  }

  invalidateMeritReportCache(institutionId, batchId);
  return {
    id: registrationId,
    learner_id: row.learner_id,
    learner_name: learnerName,
    grade,
    stream,
    batch_id: batchId
  };
}

async function patchModerationLearnerIdentity(query, institutionId, batchId, learnerId, { learnerName, grade, stream }) {
  if (!batchId || !learnerId || !learnerName) return false;
  const modRows = await query(
    `SELECT id, marks_json FROM exam_moderation_batches
     WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  if (!modRows.length) return false;
  let json = modRows[0]?.marks_json ? parseJson(modRows[0].marks_json, {}) : { learners: [], learning_areas: [] };
  const learners = Array.isArray(json.learners) ? json.learners.slice() : [];
  const idx = learners.findIndex((l) => Number(l.learner_id) === Number(learnerId));
  if (idx < 0) return false;
  learners[idx] = {
    ...learners[idx],
    learner_name: learnerName,
    ...(grade ? { grade } : {}),
    ...(stream ? { stream } : {})
  };
  json.learners = learners;
  await query(
    `UPDATE exam_moderation_batches SET marks_json=?, updated_at=NOW() WHERE id=?`,
    [jsonStr(json), modRows[0].id]
  );
  invalidateModerationListCache(institutionId, batchId);
  return true;
}

/** Sync learner display name from marks entry (registration, learners, moderation, merit cache). */
async function syncMarksEntryLearnerName(query, institutionId, batchId, learnerId, body, userId) {
  const learnerName = normalizePersonNameUpper(body.learner_name || body.full_name);
  if (!batchId || !learnerId) {
    return { error: "batch_id and learner_id required.", status: 400 };
  }
  if (!learnerName) {
    return { error: "Learner name is required.", status: 400 };
  }
  const grade = clean(body.grade) || null;
  const stream = clean(body.stream) || null;
  const regRows = await query(
    `SELECT id, learner_name, grade, stream FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? AND learner_id=?
       AND LOWER(TRIM(COALESCE(status,''))) NOT IN ('removed','') LIMIT 1`,
    [institutionId, batchId, learnerId]
  ).catch(() => []);
  if (regRows.length) {
    const row = regRows[0];
    const sameName = String(row.learner_name || "").trim() === learnerName;
    const sameGrade = !grade || String(row.grade || "").trim() === grade;
    const sameStream = !stream || String(row.stream || "").trim() === stream;
    if (sameName && sameGrade && sameStream) {
      await patchModerationLearnerIdentity(query, institutionId, batchId, learnerId, {
        learnerName,
        grade: grade || undefined,
        stream: stream || undefined
      });
      invalidateMeritReportCache(institutionId, batchId);
      return { skipped: true, unchanged: true, learner_id: learnerId, learner_name: learnerName };
    }
    return updateNominalRollLearner(query, institutionId, regRows[0].id, {
      learner_name: learnerName,
      grade: grade || row.grade,
      stream: stream || row.stream
    }, userId);
  }
  await query(
    `UPDATE exam_candidate_registrations SET learner_name=?, updated_at=NOW()
     WHERE institution_id=? AND batch_id=? AND learner_id=?
       AND LOWER(TRIM(COALESCE(status,''))) NOT IN ('removed')`,
    [learnerName, institutionId, batchId, learnerId]
  ).catch(() => null);
  await query(
    `UPDATE learners SET full_name=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
    [learnerName, learnerId, institutionId]
  ).catch(() => null);
  if (grade) {
    await query(
      `UPDATE learners SET grade=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
      [grade, learnerId, institutionId]
    ).catch(() => null);
  }
  if (stream) {
    await query(
      `UPDATE learners SET stream=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
      [stream, learnerId, institutionId]
    ).catch(() => null);
  }
  await patchModerationLearnerIdentity(query, institutionId, batchId, learnerId, {
    learnerName,
    grade: grade || undefined,
    stream: stream || undefined
  });
  invalidateMeritReportCache(institutionId, batchId);
  return { learner_id: learnerId, learner_name: learnerName, grade, stream, batch_id: batchId };
}

async function removeNominalRollLearner(query, institutionId, registrationId, userId) {
  const rows = await query(
    `SELECT id, batch_id, learner_id, learner_name FROM exam_candidate_registrations
     WHERE id=? AND institution_id=? AND status IN ('registered','confirmed') LIMIT 1`,
    [registrationId, institutionId]
  );
  if (!rows.length) return { error: "Learner not on nominal roll.", status: 404 };

  const row = rows[0];
  const batchId = Number(row.batch_id || 0);
  const learnerId = Number(row.learner_id || 0);

  if (batchId && learnerId) {
    await purgeLearnerFromBatchExam(query, institutionId, batchId, learnerId);
  }

  await query(
    `UPDATE exam_candidate_registrations SET status='removed', batch_id=NULL, updated_at=NOW() WHERE id=? AND institution_id=?`,
    [registrationId, institutionId]
  );

  if (batchId) {
    await refreshModerationAndMeritAfterPurge(query, institutionId, batchId, userId).catch(() => null);
  }

  return {
    id: registrationId,
    status: "removed",
    learner_id: row.learner_id,
    learner_name: row.learner_name,
    marks_preserved: false,
    purged_from_marks_moderation_merit: Boolean(batchId && learnerId)
  };
}

function parseDeviceLabel(userAgent) {
  const ua = String(userAgent || "");
  if (!ua) return "Unknown device";
  const oppo = ua.match(/OPPO[^;)]+/i);
  if (oppo) return oppo[0].trim();
  const samsung = ua.match(/SM-[A-Z0-9]+/i);
  if (samsung) return samsung[0];
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) {
    const model = ua.match(/;\s*([^;)]+)\s+Build\//);
    if (model) return model[1].trim().slice(0, 80);
    return "Android device";
  }
  if (/Windows/i.test(ua)) return "Windows PC";
  if (/Macintosh/i.test(ua)) return "Mac";
  return ua.slice(0, 80);
}

function buildMarksTrailSummary(entry) {
  const grade = clean(entry.grade) || "—";
  const stream = clean(entry.stream) || "—";
  const la = clean(entry.learning_area) || "—";
  const markPart = entry.special_code
    ? String(entry.special_code).toUpperCase()
    : (entry.marks != null && entry.marks !== "" ? String(entry.marks) : "—");
  const learner = clean(entry.learner_name);
  const learnerPart = learner ? ` for ${learner}` : "";
  if (entry._trail_summary) return String(entry._trail_summary);
  return `Marks for ${grade} ${stream} ${la}: ${markPart}${learnerPart}`;
}

function isAlreadyEnteredMarkRow(row) {
  if (!row) return false;
  const n = Number(row.marks);
  return row.marks != null && row.marks !== "" && Number.isFinite(n);
}

function markValuesEquivalent(existing, marks, specialCode) {
  if (!existing) return false;
  const exCode = clean(existing.special_code || "").toUpperCase();
  const newCode = clean(specialCode || "").toUpperCase();
  if (exCode === "X" || exCode === "Y") return exCode === newCode;
  if (newCode === "X" || newCode === "Y") return false;
  const exMarks = Number(existing.marks);
  const newMarks = marks != null && marks !== "" ? Number(marks) : null;
  if (exCode && !newCode) return false;
  if (!Number.isFinite(exMarks) || newMarks == null || Number.isNaN(newMarks)) {
    return existing.marks == null && newMarks == null && !exCode && !newCode;
  }
  return Math.abs(exMarks - newMarks) < 0.0001;
}

function resolveMarksEditContext(body = {}, item = {}) {
  const src = item?.edit_mode != null ? item : body;
  return {
    editMode: Boolean(src.edit_mode || src.editMode),
    editReason: clean(src.edit_reason || src.editReason || body.edit_reason || body.editReason),
    expectedUpdatedAt: src.expected_updated_at || src.expectedUpdatedAt || body.expected_updated_at || body.expectedUpdatedAt || null
  };
}

async function fetchExistingMarkRow(query, institutionId, batchId, learnerId, learningArea) {
  const rows = await query(
    `SELECT id, marks, special_code, updated_at, entered_by FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=? LIMIT 1`,
    [institutionId, batchId, learnerId, learningArea]
  ).catch(() => []);
  return rows[0] || null;
}

async function fetchExistingMarksMap(query, institutionId, batchId, learnerIds) {
  const ids = [...new Set((learnerIds || []).map(Number).filter(Boolean))];
  if (!ids.length) return new Map();
  const rows = await query(
    `SELECT learner_id, learning_area, marks, special_code, updated_at, entered_by
     FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND learner_id IN (${ids.map(() => "?").join(",")})`,
    [institutionId, batchId, ...ids]
  ).catch(() => []);
  const map = new Map();
  (rows || []).forEach((row) => {
    map.set(`${Number(row.learner_id)}::${clean(row.learning_area)}`, row);
  });
  return map;
}

async function isBatchMarksEntryLockedForCreate(query, institutionId, batchId, roleKey = "") {
  const globalWin = await resolveBatchGlobalEntryWindow(query, institutionId, batchId);
  if (assertGlobalEntryWindowForRole(globalWin, roleKey || "").ok) {
    return false;
  }
  const rows = await query(
    `SELECT status FROM exam_moderation_batches
     WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  return String(rows[0]?.status || "").toLowerCase() === "processed";
}

function assertOptimisticMarkLock(existing, expectedUpdatedAt) {
  if (!expectedUpdatedAt || !existing?.updated_at) return null;
  const expectedMs = new Date(expectedUpdatedAt).getTime();
  const actualMs = new Date(existing.updated_at).getTime();
  if (!Number.isFinite(expectedMs) || !Number.isFinite(actualMs)) return null;
  if (expectedMs !== actualMs) {
    return {
      error: "Record was modified by another user. Refresh and try again.",
      status: 409,
      conflict: true
    };
  }
  return null;
}

async function evaluateMarksCreateOrEditGate(query, institutionId, batchId, learnerId, learningArea, body, item, isAdmin, trailMeta) {
  const { editMode, editReason, expectedUpdatedAt } = resolveMarksEditContext(body, item);
  const existing = await fetchExistingMarkRow(query, institutionId, batchId, learnerId, learningArea);
  const marks = item?.marks ?? body.marks;
  const specialCode = clean(item?.special_code ?? body.special_code) || null;
  if (isAlreadyEnteredMarkRow(existing)) {
    if (markValuesEquivalent(existing, marks, specialCode)) {
      return {
        blocked: false,
        existing,
        editMode: false,
        editReason: null,
        expectedUpdatedAt,
        previous: null,
        unchanged: true
      };
    }
  }
  if (!isAlreadyEnteredMarkRow(existing)) {
    if (!editMode && !isAdmin && await isBatchMarksEntryLockedForCreate(query, institutionId, batchId, trailMeta?.userRole || "")) {
      return {
        blocked: true,
        result: {
          error: "Marks entry is locked — moderation has been approved for this session. Contact the Principal/HOI to amend.",
          status: 403,
          marks_entry_locked: true
        }
      };
    }
    return { blocked: false, existing, editMode, editReason, expectedUpdatedAt, previous: null };
  }
  if (!editMode) {
    const trailEntry = {
      batch_id: batchId,
      learner_id: learnerId,
      learner_name: item?.learner_name || body.learner_name || null,
      grade: item?.grade || body.grade,
      stream: item?.stream || body.stream,
      learning_area: learningArea,
      marks: item?.marks ?? body.marks,
      special_code: item?.special_code ?? body.special_code,
      metadata: { blocked_double_entry: true, existing_marks: existing.marks },
      _trail_summary: `Blocked duplicate entry: ${learningArea} for learner ${item?.learner_name || learnerId}`
    };
    await logMarksEntryTrail(query, institutionId, [trailEntry], trailMeta).catch(() => null);
    if (!isAdmin) {
      return {
        blocked: true,
        result: {
          error: MARKS_DOUBLE_ENTRY_NON_ADMIN_MSG,
          status: 409,
          blocked_double_entry: true,
          use_edit: false
        }
      };
    }
    return {
      blocked: true,
      result: {
        error: MARKS_DOUBLE_ENTRY_ADMIN_MSG,
        status: 409,
        blocked_double_entry: true,
        use_edit: true
      }
    };
  }
  if (!editReason) {
    return {
      blocked: true,
      result: {
        error: "Edit reason is required when changing an already-entered mark.",
        status: 400,
        edit_reason_required: true
      }
    };
  }
  const lockConflict = assertOptimisticMarkLock(existing, expectedUpdatedAt);
  if (lockConflict) return { blocked: true, result: lockConflict };
  return {
    blocked: false,
    existing,
    editMode,
    editReason,
    expectedUpdatedAt,
    previous: {
      marks: existing.marks,
      special_code: existing.special_code,
      updated_at: existing.updated_at
    }
  };
}

function computeModerationChecksum(marksJson) {
  const payload = typeof marksJson === "string" ? marksJson : JSON.stringify(marksJson || {});
  return crypto.createHash("sha256").update(payload).digest("hex");
}

function resolveMarksIdempotencyKey(body, trailMeta = {}) {
  return clean(body?.idempotency_key || body?.idempotencyKey || trailMeta.idempotencyKey || "");
}

async function findIdempotentMarksSaveResponse(query, institutionId, idempotencyKey) {
  const key = clean(idempotencyKey);
  if (!key) return null;
  const rows = await query(
    `SELECT metadata_json FROM exam_marks_entry_trail
     WHERE institution_id=? AND idempotency_key=?
     ORDER BY id DESC LIMIT 1`,
    [institutionId, key]
  ).catch(() => []);
  if (!rows.length) return null;
  const meta = parseJson(rows[0].metadata_json, {});
  return meta.idempotent_response || null;
}

async function logMarksEntryTrail(query, institutionId, entries, trailMeta = {}) {
  if (!entries?.length) return;
  const idempotencyKey = clean(trailMeta.idempotencyKey || trailMeta.idempotency_key || "");
  const actorId = trailMeta.userId || trailMeta.user?.id || null;
  const actorName = clean(trailMeta.userName || trailMeta.user?.full_name || trailMeta.user?.name);
  const actorRole = clean(trailMeta.userRole || trailMeta.user?.role);
  const ip = clean(trailMeta.ip || "").split(",")[0].trim();
  const ua = String(trailMeta.userAgent || "");
  const deviceLabel = parseDeviceLabel(ua);
  const rows = [];
  entries.forEach((entry) => {
    if (!entry?.batch_id || !entry?.learning_area) return;
    rows.push([
      institutionId,
      idempotencyKey || null,
      Number(entry.batch_id),
      entry.learner_id ? Number(entry.learner_id) : null,
      clean(entry.learner_name) || null,
      clean(entry.grade) || null,
      clean(entry.stream) || null,
      clean(entry.learning_area),
      entry.marks != null && entry.marks !== "" && !Number.isNaN(Number(entry.marks)) ? Number(entry.marks) : null,
      clean(entry.special_code) || null,
      actorId,
      actorName || null,
      actorRole || null,
      ip || null,
      ua.slice(0, 500) || null,
      deviceLabel,
      buildMarksTrailSummary(entry),
      jsonStr({
        ...(entry.metadata || {}),
        ...(trailMeta.idempotentResponse ? { idempotent_response: trailMeta.idempotentResponse } : {})
      })
    ]);
  });
  if (!rows.length) return;
  const chunkSize = 80;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => "(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").join(",");
    await query(
      `INSERT INTO exam_marks_entry_trail
       (institution_id, idempotency_key, batch_id, learner_id, learner_name, grade, stream, learning_area, marks, special_code,
        actor_user_id, actor_name, actor_role, ip_address, user_agent, device_label, summary_text, metadata_json)
       VALUES ${placeholders}`,
      chunk.flat()
    ).catch(async (err) => {
      if (!String(err?.message || "").includes("idempotency_key")) throw err;
      const legacyPlaceholders = chunk.map(() => "(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").join(",");
      await query(
        `INSERT INTO exam_marks_entry_trail
         (institution_id, batch_id, learner_id, learner_name, grade, stream, learning_area, marks, special_code,
          actor_user_id, actor_name, actor_role, ip_address, user_agent, device_label, summary_text, metadata_json)
         VALUES ${legacyPlaceholders}`,
        chunk.map((row) => [row[0], row[2], row[3], row[4], row[5], row[6], row[7], row[8], row[9], row[10], row[11], row[12], row[13], row[14], row[15], row[16], row[17]])
      );
    });
  }
}

async function listMarksEntryTrail(query, institutionId, filters = {}) {
  const batchId = Number(filters.batch_id || 0);
  const grade = clean(filters.grade);
  const stream = clean(filters.stream);
  const q = clean(filters.q);
  const limit = Math.min(2000, Math.max(1, Number(filters.limit || 1000)));
  const offset = Math.max(0, Number(filters.offset || 0));
  const params = [institutionId];
  let where = ` FROM exam_marks_entry_trail WHERE institution_id=?`;
  if (batchId) {
    where += ` AND batch_id=?`;
    params.push(batchId);
  }
  if (grade) {
    where += ` AND grade=?`;
    params.push(grade);
  }
  if (stream) {
    where += ` AND stream=?`;
    params.push(stream);
  }
  if (q) {
    where += ` AND (actor_name LIKE ? OR summary_text LIKE ? OR learning_area LIKE ? OR learner_name LIKE ? OR device_label LIKE ?)`;
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  const totalRows = await query(`SELECT COUNT(*) AS c ${where}`, params).catch(() => [{ c: 0 }]);
  const total = Number(totalRows[0]?.c || 0);
  const listParams = [...params];
  const sql = `SELECT id, batch_id, learner_id, learner_name, grade, stream, learning_area, marks, special_code,
    actor_user_id, actor_name, actor_role, ip_address, device_label, summary_text, created_at
    ${where} ORDER BY created_at DESC, id DESC LIMIT ${limit} OFFSET ${offset}`;
  const items = await query(sql, listParams).catch(() => []);
  return { items, total, limit, offset };
}

async function saveMarks(query, institutionId, body, userId, userRoleFallback, trailMeta = {}) {
  const idempotencyKey = resolveMarksIdempotencyKey(body, trailMeta);
  if (idempotencyKey) {
    const replay = await findIdempotentMarksSaveResponse(query, institutionId, idempotencyKey);
    if (replay) return { ...replay, idempotent_replay: true };
  }

  const batchId = Number(body.batch_id || 0);
  const learnerId = Number(body.learner_id || 0);
  const learningArea = clean(body.learning_area);
  if (!batchId || !learnerId || !learningArea) {
    return { error: "batch_id, learner_id, and learning_area required.", status: 400 };
  }

  const nominal = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [institutionId, batchId, learnerId]
  );
  if (!nominal.length) return { error: "Learner not on nominal roll for this batch.", status: 403 };

  const auth = await checkMarksEntryAuth(
    query, institutionId, userId, batchId,
    body.grade, body.stream, learningArea,
    userRoleFallback,
    { parent_learning_area: body.parent_learning_area || body.parentLearningArea || "" }
  );
  if (!auth.authorized) {
    return {
      error: auth.message || "Not authorized to enter marks for this grade, stream, or learning area.",
      status: 403,
      auth
    };
  }

  const marks = body.marks != null && body.marks !== "" ? Number(body.marks) : null;
  const specialCode = clean(body.special_code) || null;

  if (marks != null && !Number.isNaN(marks) && marks > 100) {
    return { error: "Marks cannot exceed 100%.", status: 400 };
  }
  if (marks != null && !Number.isNaN(marks) && marks < 0) {
    return { error: "Marks cannot be negative.", status: 400 };
  }

  const isAdmin = await userIsMarksEntryAdmin(query, userId, userRoleFallback, institutionId);
  const gate = await evaluateMarksCreateOrEditGate(
    query, institutionId, batchId, learnerId, learningArea, body, body, isAdmin,
    { ...trailMeta, userId, userRole: userRoleFallback }
  );
  if (gate.blocked) return gate.result;
  if (gate.unchanged) {
    return {
      batch_id: batchId,
      learner_id: learnerId,
      learning_area: learningArea,
      marks: body.marks != null && body.marks !== "" ? Number(body.marks) : null,
      special_code: clean(body.special_code) || null,
      unchanged: true,
      message: "Marks unchanged."
    };
  }

  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=VALUES(special_code), entered_by=VALUES(entered_by),
       status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [institutionId, batchId, learnerId, nominal[0].id, learningArea, marks, specialCode, userId, "entered", jsonStr({
      ...(body.metadata || {}),
      ...(gate.editMode ? { edit_mode: true, edit_reason: gate.editReason, previous: gate.previous } : {})
    })]
  );
  invalidateModerationListCache(institutionId, batchId);
  invalidateMeritReportCache(institutionId, batchId);
  try {
    const summativeAnalytics = require("./analytics/summativeAnalytics");
    await summativeAnalytics.invalidateSummativeCache(institutionId, batchId);
  } catch (_) { /* optional */ }
  await supersedeBatchSerials(query, institutionId, batchId, null).catch(() => null);
  const skipModeration = Boolean(body.skip_moderation_sync);
  if (!skipModeration && !SKIP_MODERATION_ON_MARKS_SAVE) {
    scheduleProcessModeration(query, institutionId, batchId, { incremental: true }, userId, { immediate: true });
  }
  const response = {
    batch_id: batchId,
    learner_id: learnerId,
    learning_area: learningArea,
    marks,
    special_code: specialCode,
    moderation_synced: false,
    moderation_pending: !skipModeration,
    message: "Marks saved successfully.",
    idempotency_key: idempotencyKey || null
  };
  await logMarksEntryTrail(query, institutionId, [{
    batch_id: batchId,
    learner_id: learnerId,
    learner_name: body.learner_name || null,
    grade: body.grade,
    stream: body.stream,
    learning_area: learningArea,
    marks,
    special_code: specialCode,
    metadata: gate.editMode ? { edit_mode: true, edit_reason: gate.editReason, previous: gate.previous } : undefined,
    _trail_summary: gate.editMode
      ? `Edit: ${learningArea} ${gate.previous?.marks ?? gate.previous?.special_code ?? "—"} → ${marks ?? specialCode ?? "—"} (${gate.editReason})`
      : undefined
  }], {
    ...trailMeta,
    userId,
    userRole: userRoleFallback,
    idempotencyKey,
    idempotentResponse: response
  }).catch((err) => {
    console.error("[exam_marks_entry_trail]", err?.message || err);
  });
  if (await marksEntrySuspension.isMarksEntrySuspended(query, userId, institutionId)) {
    return {
      ...response,
      ...marksEntrySuspension.buildMarksEntrySuspensionPayload({ savedCount: 1 })
    };
  }
  return response;
}

function bulkItemUserEdited(item) {
  const meta = item?.metadata || {};
  return meta.user_edited === true || meta.user_edited === 1 || meta.user_edited === "1";
}

function shouldSkipPhantomCompositeBulkItem(item, learnerMarkRows, pendingForLearner, grade) {
  const learningArea = clean(item.learning_area);
  if (!learningArea || !isCompositePartEntryLa(learningArea)) return false;
  if (bulkItemUserEdited(item)) return false;
  const learnerId = Number(item.learner_id || 0);
  const itemGrade = clean(item.grade) || grade || "Grade 7";
  const canonicalLa = canonicalCompositePartEntryLa(learningArea, itemGrade);
  const hypothetical = [];
  (learnerMarkRows || []).forEach((r) => {
    hypothetical.push({
      learner_id: learnerId,
      learning_area: r.learning_area,
      marks: r.marks,
      special_code: r.special_code
    });
  });
  (pendingForLearner || []).forEach((p) => {
    hypothetical.push({
      learner_id: learnerId,
      learning_area: p.learning_area,
      marks: p.marks,
      special_code: p.special_code
    });
  });
  hypothetical.push({
    learner_id: learnerId,
    learning_area: canonicalLa,
    marks: item.marks,
    special_code: item.special_code
  });
  return isPhantomCompositePartMark(hypothetical, learnerId, canonicalLa, itemGrade);
}

async function saveMarksBulk(query, institutionId, body, userId, userRoleFallback, trailMeta = {}) {
  const idempotencyKey = resolveMarksIdempotencyKey(body, trailMeta);
  if (idempotencyKey) {
    const replay = await findIdempotentMarksSaveResponse(query, institutionId, idempotencyKey);
    if (replay) return { ...replay, idempotent_replay: true };
  }

  const items = Array.isArray(body?.items) ? body.items : [];
  const batchId = Number(items[0]?.batch_id || body?.batch_id || 0);
  if (!batchId) return { error: "batch_id required.", status: 400 };

  if (!items.length) {
    const soloLearnerId = Number(body?.learner_id || 0);
    const soloName = clean(body?.learner_name || body?.full_name);
    if (soloLearnerId && soloName) {
      const nameResult = await syncMarksEntryLearnerName(query, institutionId, batchId, soloLearnerId, {
        learner_name: soloName,
        grade: clean(body?.grade),
        stream: clean(body?.stream)
      }, userId);
      if (nameResult?.error) return nameResult;
      invalidateMeritReportCache(institutionId, batchId);
      return {
        batch_id: batchId,
        saved: 0,
        name_updated: true,
        learner_id: soloLearnerId,
        learner_name: soloName,
        message: "Learner name saved successfully."
      };
    }
    return { error: "items array is required.", status: 400 };
  }

  let roleKey = await resolveUserRoleKey(query, userId, institutionId);
  const fallbackKey = normalizeUserRoleKey(userRoleFallback);
  if (!MARKS_ENTRY_LEADERSHIP_BYPASS_ROLES.has(roleKey) && fallbackKey && MARKS_ENTRY_LEADERSHIP_BYPASS_ROLES.has(fallbackKey)) {
    roleKey = fallbackKey;
  }
  const isLeadershipBypass = MARKS_ENTRY_LEADERSHIP_BYPASS_ROLES.has(roleKey);
  const joelOpenEntry = await isJoelInstitution(query, institutionId);
  const skipModeration = Boolean(body.skip_moderation_sync) || SKIP_MODERATION_ON_MARKS_SAVE;
  if (!isLeadershipBypass && !joelOpenEntry) {
    const globalWin = await resolveBatchGlobalEntryWindow(query, institutionId, batchId);
    const globalTw = assertGlobalEntryWindowForRole(globalWin, roleKey);
    if (!globalTw.ok) {
      return { error: globalTw.message, status: 403, auth: globalTw };
    }
  }

  const isAdmin = await userIsMarksEntryAdmin(query, userId, userRoleFallback, institutionId);
  const skipScopeAuth = isAdmin || isLeadershipBypass || joelOpenEntry;
  const learnerIds = [...new Set(items.map((item) => Number(item.learner_id)).filter(Boolean))];
  const [entryRows, markingRows, userRows, nominalRows] = await Promise.all([
    skipScopeAuth ? [] : listEntryAuth(query, institutionId, batchId),
    skipScopeAuth ? [] : listMarkingAuth(query, institutionId, batchId),
    skipScopeAuth ? [] : query(`SELECT id, full_name FROM users WHERE id = ? AND institution_id = ? LIMIT 1`, [userId, institutionId]).catch(() => []),
    learnerIds.length
      ? query(
        `SELECT learner_id, id FROM exam_candidate_registrations
         WHERE institution_id=? AND batch_id=? AND LOWER(TRIM(COALESCE(status,''))) IN ('registered','confirmed','active')
           AND learner_id IN (${learnerIds.map(() => "?").join(",")})`,
        [institutionId, batchId, ...learnerIds]
      ).catch(() => [])
      : []
  ]);
  const userName = resolveMarksEntryUserName(userRows, userId);
  const nominalByLearner = new Map(
    (nominalRows || []).map((row) => [Number(row.learner_id), Number(row.id)])
  );
  const learnerMarksCache = new Map();
  if (learnerIds.length) {
    const existingMarkRows = await query(
      `SELECT learner_id, learning_area, marks, special_code FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id IN (${learnerIds.map(() => "?").join(",")})`,
      [institutionId, batchId, ...learnerIds]
    ).catch(() => []);
    existingMarkRows.forEach((row) => {
      const lid = Number(row.learner_id);
      if (!learnerMarksCache.has(lid)) learnerMarksCache.set(lid, []);
      learnerMarksCache.get(lid).push(row);
    });
  }
  const pendingBulkItemsByLearner = new Map();

  const nameSyncByLearner = new Map();
  items.forEach((item) => {
    const lid = Number(item.learner_id || 0);
    const name = clean(item.learner_name);
    if (!lid || !name) return;
    if (!nameSyncByLearner.has(lid)) {
      nameSyncByLearner.set(lid, {
        learner_name: name,
        grade: clean(item.grade) || null,
        stream: clean(item.stream) || null
      });
    }
  });
  await Promise.all([...nameSyncByLearner].map(([lid, nameBody]) =>
    syncMarksEntryLearnerName(query, institutionId, batchId, lid, nameBody, userId).catch(() => null)
  ));

  let saved = 0;
  const errors = [];
  const pendingRows = [];

  for (const item of items) {
    const learnerId = Number(item.learner_id || 0);
    const itemGrade = clean(item.grade) || "";
    let learningArea = clean(item.learning_area);
    if (learningArea && isCompositePartEntryLa(learningArea)) {
      learningArea = canonicalCompositePartEntryLa(learningArea, itemGrade || "Grade 7");
    }
    const regId = nominalByLearner.get(learnerId);
    if (!learnerId || !learningArea || !regId) {
      errors.push({
        learner_id: learnerId,
        learning_area: learningArea,
        error: "Learner not on nominal roll for this batch."
      });
      continue;
    }
    if (!skipScopeAuth) {
      const auth = checkMarksEntryAuthInMemory(
        entryRows,
        markingRows,
        userId,
        userName,
        item.grade,
        item.stream,
        learningArea,
        { parent_learning_area: item.parent_learning_area || item.parentLearningArea || "" }
      );
      if (!auth.authorized) {
        errors.push({
          learner_id: learnerId,
          learning_area: learningArea,
          error: auth.message || "Not authorized for this grade, stream, or learning area."
        });
        continue;
      }
    }
    const marks = item.marks != null && item.marks !== "" ? Number(item.marks) : null;
    const specialCode = clean(item.special_code) || null;
    if (marks != null && !Number.isNaN(marks) && marks > 100) {
      errors.push({
        learner_id: learnerId,
        learning_area: learningArea,
        error: "Marks cannot exceed 100%."
      });
      continue;
    }
    if (marks != null && !Number.isNaN(marks) && marks < 0) {
      errors.push({
        learner_id: learnerId,
        learning_area: learningArea,
        error: "Marks cannot be negative."
      });
      continue;
    }
    const gate = await evaluateMarksCreateOrEditGate(
      query, institutionId, batchId, learnerId, learningArea, body, item, isAdmin,
      { ...trailMeta, userId, userRole: userRoleFallback }
    );
    if (gate.blocked) {
      errors.push({
        learner_id: learnerId,
        learning_area: learningArea,
        error: gate.result?.error || "Save blocked.",
        status: gate.result?.status,
        use_edit: gate.result?.use_edit,
        blocked_double_entry: gate.result?.blocked_double_entry
      });
      continue;
    }
    if (gate.unchanged) {
      saved += 1;
      continue;
    }
    const pendingForLearner = pendingBulkItemsByLearner.get(learnerId) || [];
    if (shouldSkipPhantomCompositeBulkItem(item, learnerMarksCache.get(learnerId) || [], pendingForLearner, itemGrade)) {
      continue;
    }
    pendingRows.push([
      institutionId,
      batchId,
      learnerId,
      regId,
      learningArea,
      marks,
      specialCode,
      userId,
      "entered",
      jsonStr({
        ...(item.metadata || {}),
        ...(bulkItemUserEdited(item) ? { user_edited: true } : {}),
        ...(gate.editMode ? { edit_mode: true, edit_reason: gate.editReason, previous: gate.previous } : {})
      })
    ]);
    if (!pendingBulkItemsByLearner.has(learnerId)) pendingBulkItemsByLearner.set(learnerId, []);
    pendingBulkItemsByLearner.get(learnerId).push({
      learning_area: learningArea,
      marks,
      special_code: specialCode
    });
  }

  const MARKS_CHUNK = 120;
  for (let i = 0; i < pendingRows.length; i += MARKS_CHUNK) {
    const chunk = pendingRows.slice(i, i + MARKS_CHUNK);
    if (!chunk.length) continue;
    const placeholders = chunk.map(() => "(?,?,?,?,?,?,?,?,?,?)").join(",");
    try {
      await query(
        `INSERT INTO exam_marks_records
         (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
         VALUES ${placeholders}
         ON DUPLICATE KEY UPDATE
           marks=CASE WHEN VALUES(special_code) IS NOT NULL AND VALUES(special_code) != '' THEN NULL ELSE VALUES(marks) END,
           special_code=VALUES(special_code),
           entered_by=VALUES(entered_by),
           status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
        chunk.flat()
      );
      saved += chunk.length;
    } catch (err) {
      for (const row of chunk) {
        try {
          await query(
            `INSERT INTO exam_marks_records
             (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
             VALUES (?,?,?,?,?,?,?,?,?,?)
             ON DUPLICATE KEY UPDATE
               marks=CASE WHEN VALUES(special_code) IS NOT NULL AND VALUES(special_code) != '' THEN NULL ELSE VALUES(marks) END,
               special_code=VALUES(special_code),
               entered_by=VALUES(entered_by),
               status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
            row
          );
          saved += 1;
        } catch (rowErr) {
          errors.push({
            learner_id: row[2],
            learning_area: row[4],
            error: rowErr?.message || "Save failed."
          });
        }
      }
    }
  }

  if (batchId && saved > 0) {
    invalidateMarksEntryCache();
    invalidateModerationListCache(institutionId, batchId);
    const batchGrade = clean(items[0]?.grade) || "";
    const learnerIds = [...new Set(items.map((i) => Number(i.learner_id)).filter(Boolean))];
    const runPostSaveWork = async () => {
      if (learnerIds.length) {
        const allRows = await query(
          `SELECT learner_id, learning_area, marks, special_code, updated_at, entered_by, metadata_json
           FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id IN (${learnerIds.map(() => "?").join(",")})`,
          [institutionId, batchId, ...learnerIds]
        ).catch(() => []);
        if (allRows.length) {
          const learnerGrades = new Map();
          items.forEach((item) => {
            const lid = Number(item.learner_id || 0);
            const g = clean(item.grade);
            if (lid && g) learnerGrades.set(lid, g);
          });
          await purgePhantomCompositeMarksFromDb(
            query, institutionId, batchId, allRows, batchGrade || "Grade 7", { learnerGrades }
          );
        }
      }
      if (!skipModeration) {
        invalidateMeritReportCache(institutionId, batchId);
        await supersedeBatchSerials(query, institutionId, batchId, null).catch(() => null);
      }
      if (process.env.IMIS_SKIP_COMPOSITE_ON_BULK === "1") {
        if (!skipModeration) {
          scheduleProcessModeration(query, institutionId, batchId, { incremental: true }, userId, { immediate: true });
        }
        return;
      }
      await persistJoelCompositeTotalsAfterBulk(query, institutionId, batchId, items, userId)
        .catch((err) => {
          void sendOpsAlert("marks_composite", "Composite totals sync failed after bulk save", {
            institutionId,
            batchId,
            userId,
            error: err?.message || String(err)
          });
        });
      if (!skipModeration) {
        scheduleProcessModeration(query, institutionId, batchId, { incremental: true }, userId, { immediate: true });
      }
    };
    // Return bulk save response immediately — composite/moderation work runs in background.
    setImmediate(() => { runPostSaveWork().catch(() => null); });
    const trailEntries = items.filter((item) => {
      const lid = Number(item.learner_id || 0);
      const la = clean(item.learning_area);
      return lid && la && nominalByLearner.has(lid);
    }).map((item) => ({
      batch_id: batchId,
      learner_id: item.learner_id,
      learner_name: item.learner_name || null,
      grade: item.grade,
      stream: item.stream,
      learning_area: item.learning_area,
      marks: item.marks,
      special_code: item.special_code
    }));
    if (process.env.IMIS_SKIP_TRAIL_ON_BULK !== "1" && trailEntries.length) {
      const bulkResponse = {
        batch_id: batchId,
        saved,
        learners_saved: new Set(pendingRows.map((row) => row[2])).size,
        errors,
        moderation_synced: false,
        moderation_pending: saved > 0 && !skipModeration,
        message: saved
          ? `${saved} mark(s) saved successfully.`
          : "No marks saved.",
        idempotency_key: idempotencyKey || null
      };
      setImmediate(() => {
        logMarksEntryTrail(query, institutionId, trailEntries, {
          ...trailMeta,
          userId,
          userRole: userRoleFallback,
          idempotencyKey,
          idempotentResponse: bulkResponse
        }).catch((err) => {
          console.error("[exam_marks_entry_trail bulk]", err?.message || err);
        });
      });
    }
  }
  const bulkResult = {
    batch_id: batchId,
    saved,
    learners_saved: new Set(pendingRows.map((row) => row[2])).size,
    errors,
    moderation_synced: false,
    moderation_pending: saved > 0 && !skipModeration,
    message: saved
      ? `${saved} mark(s) saved successfully.`
      : "No marks saved.",
    idempotency_key: idempotencyKey || null
  };
  if (await marksEntrySuspension.isMarksEntrySuspended(query, userId, institutionId)) {
    return {
      ...bulkResult,
      ...marksEntrySuspension.buildMarksEntrySuspensionPayload({ savedCount: saved })
    };
  }
  return bulkResult;
}

async function persistJoelCompositeTotalsAfterBulk(query, institutionId, batchId, items, userId) {
  const joel = await isJoelInstitution(query, institutionId);
  if (!joel || !items?.length) return;
  const hasOverrideCol = await examMarksHasManualOverride(query);
  const learnerKeys = new Map();
  items.forEach((item) => {
    const learnerId = Number(item.learner_id || 0);
    if (!learnerId) return;
    const grade = clean(item.grade) || "Grade 7";
    learnerKeys.set(`${learnerId}|${grade}`, { learnerId, grade });
  });
  for (const { learnerId, grade } of learnerKeys.values()) {
    const rows = await query(
      `SELECT learning_area, marks, special_code, metadata_json${hasOverrideCol ? ", manual_override" : ""} FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id=?`,
      [institutionId, batchId, learnerId]
    ).catch(() => []);
    if (!rows.length) continue;
    const { kept: sanitizedRows } = partitionPhantomCompositePartMarks(
      rows.map((r) => ({ ...r, learner_id: learnerId })),
      grade,
      { learnerGrades: new Map([[learnerId, grade]]) }
    );
    const marksMap = {};
    const manualLas = new Set();
    sanitizedRows.forEach((r) => {
      if (hasOverrideCol && Number(r.manual_override) === 1) manualLas.add(r.learning_area);
      const code = clean(r.special_code).toUpperCase();
      if (code === "X" || code === "Y") marksMap[r.learning_area] = code;
      else if (r.marks != null && r.marks !== "") marksMap[r.learning_area] = Number(r.marks);
    });
    const reconciled = reconcileJoelCompositeMarksInMap(marksMap, grade);
    for (const group of getColumnGroups(grade)) {
      if (group.single) continue;
      const groupHasSpecial = group.components.some((c) => {
        const v = marksMap[c.entryLa];
        return v === "X" || v === "Y";
      });
      if (groupHasSpecial) continue;
      const totalComp = group.components.find((c) => c.total);
      if (!totalComp?.entryLa) continue;
      if (manualLas.has(totalComp.entryLa)) continue;
      const sumKeys = totalComp.sumKeys || [];
      const partComps = group.components.filter((c) => !c.total && (!sumKeys.length || sumKeys.includes(c.key)));
      const partsWithMarks = partComps.filter((c) => {
        const v = marksMap[c.entryLa];
        return typeof v === "number" && !Number.isNaN(v);
      });
      const allPartsPresent = partComps.length > 0 && partsWithMarks.length === partComps.length;
      const existingRaw = marksMap[totalComp.entryLa];
      if (existingRaw === "X" || existingRaw === "Y") continue;
      const derived = reconciled[totalComp.entryLa];
      if (typeof derived !== "number" || Number.isNaN(derived)) continue;
      // Partial totals allowed — sum only entered parts (X/Y excluded in reconcile).
      if (partsWithMarks.length === 0) continue;
      const existing = marksMap[totalComp.entryLa];
      if (existing === "X" || existing === "Y") continue;
      if (typeof existing === "number" && Math.abs(existing - derived) < 0.05) continue;
      if (derived === 0) {
        const partsHaveMarks = group.components.some((c) => {
          if (c.total) return false;
          const partVal = marksMap[c.entryLa];
          return typeof partVal === "number" && !Number.isNaN(partVal);
        });
        if (!partsHaveMarks) continue;
      }
      const nominal = await query(
        `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
        [institutionId, batchId, learnerId]
      ).catch(() => []);
      if (!nominal.length) continue;
      await query(
        `INSERT INTO exam_marks_records
         (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
         VALUES (?,?,?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=VALUES(special_code), entered_by=VALUES(entered_by),
           status='entered', updated_at=NOW()`,
        [institutionId, batchId, learnerId, nominal[0].id, totalComp.entryLa, derived, null, userId, "entered", jsonStr({ composite_total: true })]
      );
    }
  }
}

function expandMarksEntryLaQuery(learningArea, grade) {
  const la = clean(learningArea);
  if (!la) return { sql: "", params: [] };

  // Composite parts (PP1/PP2, GRM/READ, LUG/KUS, etc.) — same-part aliases only, never siblings.
  if (isCompositePartEntryLa(la)) {
    const list = expandCompositePartQueryNames(la, grade || "Grade 1");
    if (list.length <= 1) return { sql: "AND m.learning_area=?", params: [la] };
    return { sql: `AND m.learning_area IN (${list.map(() => "?").join(",")})`, params: list };
  }

  const names = new Set([la]);
  (SUBJECT_ALIASES[la] || []).forEach((alias) => names.add(clean(alias)));
  const cfg = getCompositeEntryConfig(la, grade || "Grade 1");
  if (cfg?.components?.length) {
    cfg.components.forEach((comp) => {
      if (comp.entryLa) names.add(clean(comp.entryLa));
    });
  }
  if (/^kiswahili$/i.test(la) || /kiswahili\/ksl/i.test(la)) {
    names.add("Kiswahili Jumla");
    names.add("Kiswahili Lugha");
    names.add("Kiswahili Insha");
    names.add("LUG");
    names.add("INS");
    names.add("JUM");
  }
  if (/^english$/i.test(la) || /english\/ksl/i.test(la)) {
    names.add("English Literature");
    names.add("English Grammar");
    names.add("English Composition");
    names.add("GRM");
    names.add("COMP");
  }
  if (/^english$/i.test(la)) names.add("English Literature");
  if (/^kiswahili$/i.test(la)) names.add("Kiswahili Jumla");
  if (/english literature/i.test(la)) names.add("English");
  if (/kiswahili jumla/i.test(la)) names.add("Kiswahili");
  const list = [...names].filter(Boolean);
  if (list.length <= 1) return { sql: "AND m.learning_area=?", params: [la] };
  return { sql: `AND m.learning_area IN (${list.map(() => "?").join(",")})`, params: list };
}

async function purgePhantomCompositeMarksFromDb(query, institutionId, batchId, markRows, grade, opts = {}) {
  const { purge } = partitionPhantomCompositePartMarks(markRows || [], grade, opts);
  if (!purge.length) return 0;
  let deleted = 0;
  for (const row of purge) {
    const learnerId = Number(row.learner_id || 0);
    const la = clean(row.learning_area);
    if (!learnerId || !la) continue;
    try {
      const res = await query(
        `DELETE FROM exam_marks_records
         WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=?`,
        [institutionId, batchId, learnerId, la]
      );
      deleted += Number(res?.affectedRows ?? res?.changedRows ?? 1);
    } catch (_) { /* continue */ }
  }
  if (deleted > 0) {
    invalidateModerationListCache(institutionId, batchId);
    invalidateMeritReportCache(institutionId, batchId);
  }
  return deleted;
}

async function listMarksForEntry(query, institutionId, batchId, filters = {}) {
  const skipCache = filters.fresh === "1" || filters.fresh === true || filters.fresh === "true";
  const cacheParts = {
    batchId: Number(batchId),
    grade: clean(filters.grade),
    stream: clean(filters.stream),
    learning_area: clean(filters.learning_area)
  };
  if (!skipCache && batchId) {
    const cached = await cacheService.get("marks_entry", { institutionId, ...cacheParts });
    if (Array.isArray(cached)) return cached;
  }
  const batch = batchId ? await getBatch(query, institutionId, batchId).catch(() => null) : null;
  // Batch isolation: marks entry shows ONLY learners registered on THIS batch's nominal roll.
  // Never fall back to the institution-wide grade enrolment — an unregistered batch must show no learners.
  const nominal = await listNominalRoll(query, institutionId, batchId, filters);
  const learningArea = clean(filters.learning_area);
  const gradeForLa = filters.grade || batch?.grade || "";
  const laFilter = learningArea ? expandMarksEntryLaQuery(learningArea, gradeForLa) : { sql: "", params: [] };
  const laAliasList = learningArea ? expandMarksEntryLaQuery(learningArea, gradeForLa).params : [];
  const learnerGrades = new Map();
  nominal.forEach((n) => {
    const lid = Number(n.learner_id || n.id);
    if (lid && n.grade) learnerGrades.set(lid, n.grade);
  });
  const learnerIds = [...new Set(nominal.map((n) => Number(n.learner_id || n.id)).filter(Boolean))];
  const marksParams = [institutionId, batchId];
  let marksSql = `SELECT m.learner_id, m.learning_area, m.marks, m.special_code, m.status, m.entered_by, m.updated_at,
            m.metadata_json,
            COALESCE(u.full_name, u.username, '') AS entered_by_name,
            COALESCE(u.username, '') AS entered_by_username
     FROM exam_marks_records m
     LEFT JOIN users u ON u.id = m.entered_by
     WHERE m.institution_id=? AND m.batch_id=?`;
  if (laFilter.sql) {
    marksSql += ` ${laFilter.sql}`;
    marksParams.push(...laFilter.params);
  }
  let allMarksRows = [];
  if (!learnerIds.length) {
    allMarksRows = await query(marksSql, marksParams).catch(() => []);
  } else if (learnerIds.length <= 400) {
    marksSql += ` AND m.learner_id IN (${learnerIds.map(() => "?").join(",")})`;
    allMarksRows = await query(marksSql, [...marksParams, ...learnerIds]).catch(() => []);
  } else {
    const chunkSize = 400;
    for (let i = 0; i < learnerIds.length; i += chunkSize) {
      const chunk = learnerIds.slice(i, i + chunkSize);
      const chunkSql = `${marksSql} AND m.learner_id IN (${chunk.map(() => "?").join(",")})`;
      const rows = await query(chunkSql, [...marksParams, ...chunk]).catch(() => []);
      allMarksRows.push(...rows);
    }
  }
  const malRows = await query(
    `SELECT learner_id, learning_area, status FROM exam_malpractice_records
     WHERE institution_id=? AND batch_id=? AND status IN ('exam_cancelled','Exam Cancelled')`,
    [institutionId, batchId]
  ).catch(() => []);
  const cancelled = new Set(
    malRows.map((m) => `${m.learner_id}:${clean(m.learning_area).toLowerCase()}`)
  );
  const gradeForMirror = gradeForLa || batch?.grade || "Grade 7";
  const phantomOpts = { learnerGrades };
  // Filter phantoms from the response only — purging on every GET blocked marks entry (full batch scan + DELETE per request).
  const { kept: cleanedAll } = partitionPhantomCompositePartMarks(allMarksRows, gradeForMirror, phantomOpts);
  const cleanedMarksRows = learningArea
    ? cleanedAll.filter((m) => {
      const aliases = laAliasList.length ? laAliasList : [learningArea];
      return aliases.some((alias) =>
        laKeysMatch(m.learning_area, alias)
        || areSameCompositePartLa(m.learning_area, alias, gradeForLa || gradeForMirror)
      );
    })
    : cleanedAll;
  const marksMap = new Map();
  cleanedMarksRows.forEach((m) => {
    marksMap.set(`${m.learner_id}:${m.learning_area}`, m);
  });
  const pickLearnerMark = (learnerId) => {
    if (!learningArea) return null;
    const partQuery = isCompositePartEntryLa(learningArea);
    for (const alias of laAliasList.length ? laAliasList : [learningArea]) {
      const hit = marksMap.get(`${learnerId}:${alias}`);
      if (hit) return hit;
    }
    if (partQuery) return null;
    for (const [key, rec] of marksMap.entries()) {
      if (!key.startsWith(`${learnerId}:`)) continue;
      const laKey = key.slice(String(learnerId).length + 1);
      if (laKeysMatch(laKey, learningArea)) return rec;
    }
    return null;
  };
  const marksByLearner = new Map();
  cleanedMarksRows.forEach((m) => {
    const lid = Number(m.learner_id);
    if (!marksByLearner.has(lid)) marksByLearner.set(lid, []);
    marksByLearner.get(lid).push(m);
  });
  const items = nominal.map((n) => {
    if (!learningArea) {
      const learnerMarks = marksByLearner.get(Number(n.learner_id || n.id)) || [];
      const primary = learnerMarks[0];
      const isCancelled = learnerMarks.some((m) =>
        cancelled.has(`${n.learner_id || n.id}:${clean(m.learning_area).toLowerCase()}`)
      );
      return {
        ...n,
        marks: primary?.marks ?? null,
        special_code: isCancelled ? "Y" : (primary?.special_code ?? null),
        mark_status: isCancelled ? "exam_cancelled" : (primary?.status ?? "pending"),
        exam_cancelled: isCancelled,
        all_marks: learnerMarks.map((m) => ({
          learning_area: m.learning_area,
          marks: m.marks,
          special_code: m.special_code,
          mark_status: m.status,
          entered_by: m.entered_by,
          entered_by_name: m.entered_by_name || "",
          entered_by_username: m.entered_by_username || "",
          updated_at: m.updated_at || null
        }))
      };
    }
    const learnerId = Number(n.learner_id || n.id);
    const m = pickLearnerMark(learnerId);
    const learnerMarks = (marksByLearner.get(learnerId) || []).filter((row) =>
      laAliasList.some((alias) =>
        laKeysMatch(row.learning_area, alias)
        || areSameCompositePartLa(row.learning_area, alias, gradeForLa || gradeForMirror)
      )
    );
    const isCancelled = laAliasList.some((alias) =>
      cancelled.has(`${n.learner_id}:${String(alias).toLowerCase()}`)
    ) || cancelled.has(`${n.learner_id}:${learningArea.toLowerCase()}`);
    return {
      ...n,
      marks: isCancelled ? null : (m?.marks ?? null),
      special_code: isCancelled ? "Y" : (m?.special_code ?? null),
      mark_status: isCancelled ? "exam_cancelled" : (m?.status ?? "pending"),
      exam_cancelled: isCancelled,
      entered_by: m?.entered_by ?? null,
      entered_by_name: m?.entered_by_name || "",
      entered_by_username: m?.entered_by_username || "",
      matched_learning_area: m?.learning_area || null,
      updated_at: m?.updated_at || null,
      all_marks: learnerMarks.map((row) => ({
        learning_area: row.learning_area,
        marks: row.marks,
        special_code: row.special_code,
        mark_status: row.status,
        entered_by: row.entered_by,
        entered_by_name: row.entered_by_name || "",
        entered_by_username: row.entered_by_username || "",
        updated_at: row.updated_at || null
      }))
    };
  });
  if (!skipCache && batchId && items.length) {
    void cacheService.set("marks_entry", { institutionId, ...cacheParts }, items, MARKS_ENTRY_CACHE_TTL_SECONDS);
  }
  return items;
}

async function moderationNeedsRebuild(query, institutionId, batchId, mapped = []) {
  const cntRows = await query(
    `SELECT COUNT(*) AS c, MAX(updated_at) AS latest FROM exam_marks_records WHERE institution_id = ? AND batch_id = ?`,
    [institutionId, batchId]
  ).catch(() => [{ c: 0, latest: null }]);
  const marksCount = Number(cntRows[0]?.c || 0);
  if (!marksCount) return false;

  const hasLearners = mapped.some((r) => (r.marks_json?.learners || []).length > 0);
  if (!hasLearners) return true;

  const marksLatest = cntRows[0]?.latest ? new Date(cntRows[0].latest).getTime() : 0;
  const modRow = mapped[0];
  const modTime = modRow?.processed_at || modRow?.updated_at;
  const modMs = modTime ? new Date(modTime).getTime() : 0;
  return marksLatest > modMs + 1500;
}

async function fetchModerationRows(query, institutionId, batchId, limit = 100) {
  const params = [institutionId];
  if (batchId) {
    const idRows = await query(
      `SELECT id FROM exam_moderation_batches
       WHERE institution_id = ? AND batch_id = ?
       ORDER BY id DESC LIMIT 1`,
      [institutionId, batchId]
    ).catch((err) => {
      console.error("[listModeration] id query failed:", err?.message || err);
      return [];
    });
    if (!idRows.length) return [];
    return query(
      `SELECT * FROM exam_moderation_batches WHERE id = ?`,
      [idRows[0].id]
    ).catch((err) => {
      console.error("[listModeration] fetch failed:", err?.message || err);
      return [];
    });
  }
  const lim = Math.max(1, Number(limit) || 100);
  let idSql = `SELECT id FROM exam_moderation_batches WHERE institution_id = ?`;
  idSql += ` ORDER BY id DESC LIMIT ${lim}`;
  const idRows = await query(idSql, params).catch((err) => {
    console.error("[listModeration] id query failed:", err?.message || err);
    return [];
  });
  if (!idRows.length) return [];
  const ids = idRows.map((r) => r.id);
  const placeholders = ids.map(() => "?").join(",");
  return query(
    `SELECT * FROM exam_moderation_batches WHERE id IN (${placeholders}) ORDER BY id DESC`,
    ids
  ).catch((err) => {
    console.error("[listModeration] fetch failed:", err?.message || err);
    return [];
  });
}

async function listModeration(query, institutionId, batchId, opts = {}) {
  const parts = { institutionId, batchId: batchId || "all" };
  if (!opts.skipCache) {
    const cached = await cacheService.get("exam_moderation", parts);
    if (cached) {
      return cached;
    }
  }

  let rows = await fetchModerationRows(query, institutionId, batchId);
  let mapped = rows.map(mapRow);
  if (batchId) {
    mapped.sort((a, b) => {
      const ta = new Date(b.processed_at || b.updated_at || 0).getTime()
        - new Date(a.processed_at || a.updated_at || 0).getTime();
      if (ta !== 0) return ta;
      return (b.marks_json?.learners?.length || 0) - (a.marks_json?.learners?.length || 0);
    });
    /* Never run processModeration on GET — it blocked the single Node worker and hung the site. Use POST /moderation/:id/process. */
  }
  if (!opts.skipCache) {
    await cacheService.set("exam_moderation", parts, mapped, Math.ceil(MODERATION_LIST_CACHE_MS / 1000));
  }
  return mapped;
}

function formatMarkDisplay(val) {
  if (val == null || val === "") return "0";
  if (isSpecialMarkCode(val)) return String(val).toUpperCase();
  const n = Number(val);
  if (!Number.isFinite(n)) return String(val);
  const normalized = normalizeDisplayPct(n);
  if (normalized == null) return "0";
  if (isSpecialMarkCode(normalized)) return String(normalized).toUpperCase();
  return String(normalized);
}

function markValFromDbRow(m) {
  const code = clean(m.special_code).toUpperCase();
  if (code === "Y" || code === "X" || m.exam_cancelled) return code || "Y";
  if (m.marks == null || m.marks === "") return null;
  const n = Number(m.marks);
  return Number.isNaN(n) ? m.marks : n;
}

function subjectEntryFromMarkVal(val, specialCode) {
  const code = clean(specialCode).toUpperCase();
  if (isSpecialMarkCode(val)) {
    return {
      marks: null,
      special_code: String(val).toUpperCase(),
      display: String(val).toUpperCase()
    };
  }
  if (val == null || val === "") {
    return { marks: null, special_code: code || null, display: "0" };
  }
  const num = Number(val);
  const marks = Number.isFinite(num) ? num : null;
  return {
    marks,
    special_code: code || null,
    display: formatMarkDisplay(val)
  };
}

function learnerRowFromMarksRows(learnerId, markRows, opts = {}) {
  const row = {
    learner_id: learnerId,
    learner_name: "",
    grade: "",
    stream: "",
    gender: "",
    subjects: {},
    total: 0,
    count: 0
  };
  const rows = (markRows || []).filter((m) => Number(m.learner_id) === Number(learnerId));
  rows.forEach((m) => {
    row.learner_name = m.learner_name || row.learner_name;
    row.grade = m.grade || row.grade;
    row.stream = m.stream || row.stream;
    if (m.gender) row.gender = m.gender;
  });
  row.grade = standardizeGradeLabel(row.grade) || row.grade;
  const grade = row.grade || standardizeGradeLabel(opts.batchGrade) || opts.batchGrade || "Grade 7";
  const marksMap = {};
  rows.forEach((m) => {
    const val = markValFromDbRow(m);
    if (val != null) marksMap[m.learning_area] = val;
  });

  if (opts.joel && Object.keys(marksMap).length) {
    const reconciled = reconcileJoelCompositeMarksInMap(coalesceMarksMapAliases(marksMap, grade), grade);
    Object.entries(reconciled).forEach(([la, val]) => {
      row.subjects[la] = subjectEntryFromMarkVal(val, isSpecialMarkCode(val) ? val : null);
    });
    getColumnGroups(grade).forEach((group) => {
      const resolved = resolveJoelLaDisplayMark(reconciled, group.parentLa, grade);
      if (resolved == null || resolved === "") return;
      row.subjects[group.parentLa] = subjectEntryFromMarkVal(resolved, isSpecialMarkCode(resolved) ? resolved : null);
    });
    return row;
  }

  rows.forEach((m) => {
    const val = markValFromDbRow(m);
    row.subjects[m.learning_area] = subjectEntryFromMarkVal(
      val,
      m.special_code || (isSpecialMarkCode(val) ? val : null)
    );
    const num = Number(m.marks);
    const code = clean(m.special_code).toUpperCase();
    if (!Number.isNaN(num) && code !== "X" && code !== "Y" && !m.exam_cancelled) {
      row.total += num;
      row.count += 1;
    }
  });
  return row;
}

function finalizeModerationRanked(byLearnerValues, batchGrade, joel, uniqueLas, totalPossible) {
  const deduped = dedupeModerationLearnerRows(byLearnerValues);
  const learnerHasEnteredMark = (r) =>
    Object.values(r.subjects || {}).some((s) => {
      const code = clean(s?.special_code).toUpperCase();
      if (code === "X" || code === "Y") return true;
      return s?.marks != null && s.marks !== "" && !Number.isNaN(Number(s.marks));
    });

  const ranked = [...deduped]
    .filter(learnerHasEnteredMark)
    .map((r) => {
      const posted = moderationStatsFromRow(r, r.grade || batchGrade, joel);
      return {
        ...r,
        total: posted.total,
        mean: posted.mean,
        percentage: posted.percentage,
        entered_la_count: posted.enteredCount,
        cbc_band: moderationAchievementFromPosted(posted),
        achievement_level: moderationAchievementFromPosted(posted)
      };
    })
    .sort(compareModerationLearners);

  const byGrade = new Map();
  ranked.forEach((r) => {
    const g = standardizeGradeLabel(r.grade) || r.grade || standardizeGradeLabel(batchGrade) || batchGrade || "Unknown";
    if (!byGrade.has(g)) byGrade.set(g, []);
    byGrade.get(g).push({ ...r, grade: g });
  });
  const gradeKeys = [...byGrade.keys()].sort((a, b) => gradeNumFromLabel(b) - gradeNumFromLabel(a));
  const rankedWithPos = [];
  gradeKeys.forEach((gradeKey) => {
    const group = byGrade.get(gradeKey).slice().sort(compareModerationLearners);
    const modRanks = assignCompetitionRanks(group, (r) => moderationLearnerRankScore(r));
    group.forEach((r, i) => {
      rankedWithPos.push({
        ...r,
        position: modRanks.get(i) || 1,
        row_no: i + 1
      });
    });
  });

  return compactModerationMarksJson({
    learners: rankedWithPos,
    learning_areas: uniqueLas,
    total_possible: totalPossible,
    processed_at: new Date().toISOString()
  });
}

async function processModerationIncremental(query, institutionId, batchId, userId) {
  const batch = await getBatch(query, institutionId, batchId);
  if (!batch) return { error: "Batch not found.", status: 404 };

  const existingRows = await query(
    `SELECT marks_json, processed_at FROM exam_moderation_batches
     WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  const existingJson = parseJson(existingRows[0]?.marks_json, {});
  const existingLearners = Array.isArray(existingJson.learners) ? existingJson.learners : [];
  if (!existingLearners.length) {
    return processModeration(query, institutionId, batchId, {}, userId);
  }

  const processedAt = existingRows[0]?.processed_at || new Date(0);
  const existingIds = new Set(existingLearners.map((l) => Number(l.learner_id)).filter(Boolean));
  const [activeIds, excludedIds] = await Promise.all([
    getActiveNominalRollIdSet(query, institutionId, batchId),
    getExcludedLearnerIdSet(query, institutionId, batchId)
  ]);
  const hasStaleLearners = existingLearners.some((l) => {
    const lid = Number(l.learner_id || l.id);
    return excludedIds.has(lid) || (activeIds.size && !activeIds.has(lid));
  });

  const [allMarkIds, pendingEnteredRows, updatedSinceRows] = await Promise.all([
    query(
      `SELECT DISTINCT m.learner_id FROM exam_marks_records m
       WHERE m.institution_id=? AND m.batch_id=?
         AND ${sqlMarkFilled("m")}`,
      [institutionId, batchId]
    ).catch(() => []),
    query(
      `SELECT DISTINCT m.learner_id FROM exam_marks_records m
       WHERE m.institution_id=? AND m.batch_id=?
         AND m.status IN ('entered','pending','verified','saved')
         AND ${sqlMarkFilled("m")}`,
      [institutionId, batchId]
    ).catch(() => []),
    query(
      `SELECT DISTINCT m.learner_id FROM exam_marks_records m
       WHERE m.institution_id=? AND m.batch_id=?
         AND ${sqlMarkFilled("m")}
         AND m.updated_at > ?`,
      [institutionId, batchId, processedAt]
    ).catch(() => [])
  ]);

  const affectedIds = new Set();
  pendingEnteredRows.forEach((r) => {
    const lid = Number(r.learner_id);
    if (lid && !excludedIds.has(lid) && (!activeIds.size || activeIds.has(lid))) affectedIds.add(lid);
  });
  updatedSinceRows.forEach((r) => {
    const lid = Number(r.learner_id);
    if (lid && !excludedIds.has(lid) && (!activeIds.size || activeIds.has(lid))) affectedIds.add(lid);
  });
  allMarkIds.forEach((r) => {
    const lid = Number(r.learner_id);
    if (lid && !existingIds.has(lid) && !excludedIds.has(lid) && (!activeIds.size || activeIds.has(lid))) {
      affectedIds.add(lid);
    }
  });
  if (!affectedIds.size && !hasStaleLearners) {
    return {
      batch_id: batchId,
      status: "processed",
      incremental: true,
      learner_count: existingLearners.length,
      added_count: 0,
      updated_count: 0,
      message: "No marks added.",
      marks_json: existingJson
    };
  }

  const scopeToAffected = affectedIds.size > 0 && affectedIds.size <= Math.max(500, existingLearners.length * 0.85);
  const marksBaseSql = `SELECT m.*,
       COALESCE(c.learner_name, l.full_name) AS learner_name,
       COALESCE(c.grade, l.grade, l.form_name) AS grade,
       COALESCE(c.stream, l.stream) AS stream,
       UPPER(LEFT(COALESCE(l.gender, ''), 1)) AS gender
     FROM exam_marks_records m
     LEFT JOIN exam_candidate_registrations c
       ON c.institution_id = m.institution_id AND c.batch_id = m.batch_id AND c.learner_id = m.learner_id
     LEFT JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     WHERE m.institution_id=? AND m.batch_id=?`;
  let marksRows = [];
  if (scopeToAffected) {
    const idList = [...affectedIds];
    const chunkSize = 400;
    for (let i = 0; i < idList.length; i += chunkSize) {
      const chunk = idList.slice(i, i + chunkSize);
      const rows = await query(
        `${marksBaseSql} AND m.learner_id IN (${chunk.map(() => "?").join(",")})`,
        [institutionId, batchId, ...chunk]
      ).catch(() => []);
      marksRows.push(...rows);
    }
  } else {
    marksRows = await query(marksBaseSql, [institutionId, batchId]).catch(() => []);
  }
  const filteredMarksRows = filterMarksRowsForActiveRoll(marksRows, activeIds, excludedIds);

  const batchGrade = batch.grade && !/^all$/i.test(String(batch.grade || ""))
    ? batch.grade
    : (filteredMarksRows[0]?.grade || "Grade 7");
  const joel = await isJoelInstitution(query, institutionId);
  const uniqueLas = existingJson.learning_areas?.length
    ? existingJson.learning_areas
    : [...new Set(filteredMarksRows.map((m) => m.learning_area).filter(Boolean))];
  const totalPossible = existingJson.total_possible || Math.max(uniqueLas.length, 1) * 100;

  const byLearner = new Map();
  existingLearners.forEach((l) => {
    const lid = Number(l.learner_id);
    if (!lid || excludedIds.has(lid) || (activeIds.size && !activeIds.has(lid))) return;
    byLearner.set(lid, {
      learner_id: lid,
      learner_name: l.learner_name,
      grade: l.grade,
      stream: l.stream,
      subjects: { ...(l.subjects || {}) },
      total: l.total,
      count: l.count
    });
  });

  let addedCount = 0;
  let updatedCount = 0;
  const idsToProcess = affectedIds.size ? [...affectedIds] : [...byLearner.keys()];
  idsToProcess.forEach((lid) => {
    if (excludedIds.has(lid) || (activeIds.size && !activeIds.has(lid))) {
      if (byLearner.delete(lid)) updatedCount += 1;
      return;
    }
    const learnerMarks = filteredMarksRows.filter((m) => Number(m.learner_id) === lid);
    if (!learnerMarks.length) {
      if (byLearner.delete(lid)) updatedCount += 1;
      return;
    }
    const wasNew = !byLearner.has(lid);
    byLearner.set(lid, learnerRowFromMarksRows(lid, learnerMarks, { joel, batchGrade }));
    if (wasNew) addedCount += 1;
    else updatedCount += 1;
  });

  const marksJson = finalizeModerationRanked([...byLearner.values()], batchGrade, joel, uniqueLas, totalPossible);
  const totalMarks = safeSumLearnerTotals(marksJson.learners || []);

  invalidateModerationListCache(institutionId, batchId);
  if (process.env.IMIS_SKIP_MERIT_INVALIDATE_ON_PROCESS !== "1") {
    invalidateMeritReportCache(institutionId, batchId);
  }

  await saveModerationSnapshot(
    query, institutionId, batchId, batch.grade, marksJson, totalMarks, userId
  );

  if (idsToProcess.length) {
    await query(
      `UPDATE exam_marks_records SET status='moderated'
       WHERE institution_id=? AND batch_id=? AND status IN ('entered','pending') AND learner_id IN (${idsToProcess.map(() => "?").join(",")})`,
      [institutionId, batchId, ...idsToProcess]
    ).catch(() => null);
  }

  return {
    batch_id: batchId,
    status: "processed",
    incremental: true,
    learner_count: marksJson.learners?.length || 0,
    added_count: addedCount,
    updated_count: updatedCount,
    marks_json: marksJson
  };
}

async function processModeration(query, institutionId, batchId, body, userId) {
  if (body?.incremental) {
    const lockKey = moderationCacheKey(institutionId, batchId);
    const lockSt = moderationProcessState.get(lockKey) || {};
    if (lockSt.running) {
      return { skipped: true, message: "Moderation processing already in progress for this batch." };
    }
    lockSt.running = true;
    moderationProcessState.set(lockKey, lockSt);
    try {
      return await processModerationIncremental(query, institutionId, batchId, userId);
    } finally {
      const fin = moderationProcessState.get(lockKey) || {};
      fin.running = false;
      moderationProcessState.set(lockKey, fin);
    }
  }

  const lockKey = moderationCacheKey(institutionId, batchId);
  const lockSt = moderationProcessState.get(lockKey) || {};
  if (lockSt.running) {
    return { skipped: true, message: "Moderation processing already in progress for this batch." };
  }
  lockSt.running = true;
  moderationProcessState.set(lockKey, lockSt);
  try {
  const batch = await getBatch(query, institutionId, batchId);
  if (!batch) return { error: "Batch not found.", status: 404 };

  const marksRows = await query(
    `SELECT m.*,
       COALESCE(c.learner_name, l.full_name) AS learner_name,
       COALESCE(c.grade, l.grade, l.form_name) AS grade,
       COALESCE(c.stream, l.stream) AS stream,
       UPPER(LEFT(COALESCE(l.gender, ''), 1)) AS gender
     FROM exam_marks_records m
     LEFT JOIN exam_candidate_registrations c
       ON c.institution_id = m.institution_id AND c.batch_id = m.batch_id AND c.learner_id = m.learner_id
       AND c.status IN ('registered','confirmed')
     LEFT JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     WHERE m.institution_id=? AND m.batch_id=?
       AND EXISTS (
         SELECT 1 FROM exam_candidate_registrations cr
         WHERE cr.institution_id=m.institution_id AND cr.batch_id=m.batch_id
           AND cr.learner_id=m.learner_id AND cr.status IN ('registered','confirmed')
       )`,
    [institutionId, batchId]
  ).catch(() => []);

  const [activeIds, excludedIds] = await Promise.all([
    getActiveNominalRollIdSet(query, institutionId, batchId),
    getExcludedLearnerIdSet(query, institutionId, batchId)
  ]);
  const filteredMarksRows = filterMarksRowsForActiveRoll(marksRows, activeIds, excludedIds);

  const batchGrade = batch.grade && !/^all$/i.test(String(batch.grade || ""))
    ? batch.grade
    : (filteredMarksRows[0]?.grade || "Grade 7");
  const joel = await isJoelInstitution(query, institutionId);
  const batchGradeIsAll = !batch.grade || /^all$/i.test(String(batch.grade || ""));
  const gradesInMarks = [...new Set(filteredMarksRows.map((m) => clean(m.grade)).filter(Boolean))];
  const markLas = filteredMarksRows.map((m) => m.learning_area).filter(Boolean);
  let levelLas = [];
  if (batchGradeIsAll && gradesInMarks.length) {
    for (const g of gradesInMarks) {
      levelLas.push(...(joel ? joelParentLearningAreas(g) : learningAreasForGrade(g)));
    }
  } else {
    levelLas = joel ? joelParentLearningAreas(batchGrade) : learningAreasForGrade(batchGrade);
  }
  const batchLasRaw = (batch.batch_json?.grade_memory?.learning_areas || batch.batch_json?.learning_areas || [])
    .map((la) => la.learning_area || la.name)
    .filter(Boolean);
  const scopeLas = await examBatchScope.listBatchScopeLearningAreas(query, batchId, batchGrade).catch(() => []);
  const midTermLas = scopeLas.length
    ? [...new Set(scopeLas)]
    : [...new Set(levelLas)];
  const markLasInMidTerm = markLas.filter((la) =>
    midTermLas.some((parent) => laKeysMatch(parent, la))
    || midTermLas.some((parent) => (SUBJECT_ALIASES[parent] || []).some((a) => laKeysMatch(a, la)))
  );
  const batchLasFallback = [...new Set([...midTermLas, ...markLasInMidTerm])];
  const filteredLas = await filterBatchLearningAreasForInstitution(query, institutionId, batchLasFallback);
  let uniqueLas = [...new Set(filteredLas.filter((la) =>
    midTermLas.some((parent) => laKeysMatch(parent, la))
    || markLasInMidTerm.includes(la)
  ))];
  if (!uniqueLas.length) uniqueLas = midTermLas.length ? midTermLas : [...new Set(markLas)];
  const maxPerLa = 100;
  const totalPossible = Math.max(uniqueLas.length, 1) * maxPerLa;

  const byLearner = new Map();
  filteredMarksRows.forEach((m) => {
    const lid = m.learner_id;
    if (!byLearner.has(lid)) byLearner.set(lid, []);
    byLearner.get(lid).push(m);
  });
  const learnerRows = dedupeModerationLearnerRows(
    [...byLearner.entries()].map(([lid, rows]) =>
      learnerRowFromMarksRows(lid, rows, { joel, batchGrade })
    )
  );

  const rollDetail = await query(
    `SELECT c.learner_id, COALESCE(c.learner_name, l.full_name) AS learner_name,
       COALESCE(c.grade, l.grade, l.form_name) AS grade, COALESCE(c.stream, l.stream) AS stream,
       UPPER(LEFT(COALESCE(l.gender, ''), 1)) AS gender
     FROM exam_candidate_registrations c
     LEFT JOIN learners l ON l.id = c.learner_id AND l.institution_id = c.institution_id
     WHERE c.institution_id=? AND c.batch_id=? AND c.status IN ('registered','confirmed')`,
    [institutionId, batchId]
  ).catch(() => []);
  const existingLearnerIds = new Set(learnerRows.map((r) => Number(r.learner_id)));
  rollDetail.forEach((n) => {
    const lid = Number(n.learner_id);
    if (!lid || excludedIds.has(lid)) return;
    if (activeIds.size && !activeIds.has(lid)) return;
    if (existingLearnerIds.has(lid)) return;
    const g = standardizeGradeLabel(n.grade) || n.grade || batchGrade;
    learnerRows.push({
      learner_id: lid,
      learner_name: n.learner_name || "",
      grade: g,
      stream: n.stream || "",
      gender: n.gender || "",
      subjects: {},
      total: 0,
      count: 0
    });
    existingLearnerIds.add(lid);
  });

  const learnerHasEnteredMark = (r) =>
    Object.values(r.subjects || {}).some((s) => {
      const code = clean(s?.special_code).toUpperCase();
      if (code === "X" || code === "Y") return true;
      return s?.marks != null && s.marks !== "" && !Number.isNaN(Number(s.marks));
  });

  const ranked = learnerRows
    .filter(learnerHasEnteredMark)
    .map((r) => {
      const posted = moderationStatsFromRow(r, r.grade || batchGrade, joel);
      const total = posted.total;
      const mean = posted.mean;
      const pct = posted.percentage;
      return {
        ...r,
        total,
        mean,
        percentage: pct,
        entered_la_count: posted.enteredCount,
        cbc_band: moderationAchievementFromPosted(posted),
        achievement_level: moderationAchievementFromPosted(posted)
      };
    })
    .sort(compareModerationLearners);

  const unranked = learnerRows
    .filter((r) => !learnerHasEnteredMark(r))
    .map((r) => ({
      ...r,
      total: 0,
      mean: 0,
      percentage: 0,
      entered_la_count: 0,
      cbc_band: null,
      achievement_level: null
    }));

  const byGrade = new Map();
  ranked.forEach((r) => {
    const g = standardizeGradeLabel(r.grade) || r.grade || standardizeGradeLabel(batchGrade) || batchGrade || "Unknown";
    if (!byGrade.has(g)) byGrade.set(g, []);
    byGrade.get(g).push({ ...r, grade: g });
  });
  const gradeKeys = [...byGrade.keys()].sort((a, b) => gradeNumFromLabel(b) - gradeNumFromLabel(a));
  const rankedWithPos = [];
  gradeKeys.forEach((gradeKey) => {
    const group = byGrade.get(gradeKey).slice().sort(compareModerationLearners);
    const modRanks = assignCompetitionRanks(group, (r) => moderationLearnerRankScore(r));
    group.forEach((r, i) => {
      rankedWithPos.push({
        ...r,
        position: modRanks.get(i) || 1,
        row_no: i + 1
      });
    });
  });

  unranked.forEach((r) => {
    const g = standardizeGradeLabel(r.grade) || r.grade || standardizeGradeLabel(batchGrade) || batchGrade || "Unknown";
    rankedWithPos.push({
      ...r,
      grade: g,
      position: null,
      row_no: null
    });
  });

  const marksJson = compactModerationMarksJson({
    learners: rankedWithPos,
    learning_areas: uniqueLas,
    total_possible: totalPossible,
    processed_at: new Date().toISOString()
  });
  const totalMarks = safeSumLearnerTotals(rankedWithPos);

  invalidateModerationListCache(institutionId, batchId);
  if (process.env.IMIS_SKIP_MERIT_INVALIDATE_ON_PROCESS !== "1") {
    invalidateMeritReportCache(institutionId, batchId);
    void invalidateMeritSnapshotCache(institutionId, batchId);
  }

  await saveModerationSnapshot(
    query, institutionId, batchId, batch.grade, marksJson, totalMarks, userId
  );

  await query(
    `UPDATE exam_marks_records SET status='moderated' WHERE institution_id=? AND batch_id=? AND status IN ('entered','pending')`,
    [institutionId, batchId]
  );

  return { batch_id: batchId, status: "processed", learner_count: rankedWithPos.length, marks_json: marksJson };
  } finally {
    const fin = moderationProcessState.get(lockKey) || {};
    fin.running = false;
    moderationProcessState.set(lockKey, fin);
  }
}

async function amendModerationMark(query, institutionId, body, userId, userRoleFallback) {
  const batchId = Number(body.batch_id || 0);
  const learnerId = Number(body.learner_id || 0);
  if (!batchId || !learnerId) {
    return { error: "batch_id and learner_id required.", status: 400 };
  }

  if (body.exclude_from_merit === true) {
    return excludeLearnerFromMeritList(query, institutionId, batchId, learnerId, userId);
  }
  if (body.include_in_merit === true) {
    return includeLearnerInMeritList(query, institutionId, batchId, learnerId, userId);
  }

  const nominal = await query(
    `SELECT id, learner_name, grade, stream FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? AND learner_id=?
       AND LOWER(TRIM(COALESCE(status,''))) IN ('registered','confirmed','active') LIMIT 1`,
    [institutionId, batchId, learnerId]
  );
  if (!nominal.length) return { error: "Learner not on nominal roll for this batch.", status: 403 };

  const grade = clean(nominal[0].grade);
  const stream = clean(nominal[0].stream);
  const isAdmin = await userIsMarksEntryAdmin(query, userId, userRoleFallback, institutionId);

  const marksList = [];
  if (Array.isArray(body.marks)) {
    body.marks.forEach((item) => {
      const la = clean(item?.learning_area || item?.la);
      if (!la) return;
      const specialCode = clean(item?.special_code || item?.specialCode) || null;
      marksList.push({
        learning_area: la,
        marks: item.marks,
        special_code: specialCode
      });
    });
  }
  if (clean(body.learning_area)) {
    marksList.push({
      learning_area: clean(body.learning_area),
      marks: body.marks,
      special_code: clean(body.special_code) || null
    });
  }

  const newName = normalizePersonNameUpper(body.learner_name);
  if (!marksList.length && !newName) {
    return { error: "No marks or learner name to save.", status: 400 };
  }

  if (!isAdmin && (marksList.length || newName)) {
    const rowAuth = await checkModerationRowAccess(query, institutionId, userId, batchId, grade, stream, userRoleFallback);
    if (!rowAuth.authorized) {
      return { error: rowAuth.message || "Not authorized to amend this learner.", status: 403 };
    }
  }

  const meritOverride = Boolean(body.merit_list_amend);
  const hasOverrideCol = await examMarksHasManualOverride(query);
  const overrideCol = hasOverrideCol ? ", manual_override" : "";
  const overrideVal = hasOverrideCol ? ", ?" : "";
  const overrideUpdate = hasOverrideCol ? ", manual_override=VALUES(manual_override)" : "";

  for (const item of marksList) {
    const learningArea = clean(item.learning_area);
    if (!learningArea) continue;
    if (!isAdmin) {
      const laAuth = await checkMarksEntryAuth(
        query, institutionId, userId, batchId, grade, stream, learningArea, userRoleFallback, { skipEntryWindow: true }
      );
      if (!laAuth.authorized) {
        return {
          error: laAuth.message || `Not authorized to amend ${learningArea}.`,
          status: 403
        };
      }
    }
    const marks = item.marks != null && item.marks !== "" ? Number(item.marks) : null;
    const specialCode = clean(item.special_code) || null;
    if (specialCode) {
      const codeUp = specialCode.toUpperCase();
      if (codeUp !== "X" && codeUp !== "Y" && codeUp !== "I") {
        return { error: `Invalid special code for ${learningArea} (only X, Y, or I allowed).`, status: 400 };
      }
      await query(
        `INSERT INTO exam_marks_records
         (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json${overrideCol})
         VALUES (?,?,?,?,?,?,?,?,?,?${overrideVal})
         ON DUPLICATE KEY UPDATE marks=NULL, special_code=VALUES(special_code), entered_by=VALUES(entered_by), status='entered', updated_at=NOW()${overrideUpdate}`,
        [institutionId, batchId, learnerId, nominal[0].id, learningArea, null, codeUp, userId, "entered", jsonStr({ amended_in_moderation: true, merit_list_amend: meritOverride }), ...(hasOverrideCol ? [meritOverride ? 1 : 0] : [])]
      );
      continue;
    }
    if (marks != null && (Number.isNaN(marks) || marks < 0 || marks > 100)) {
      return { error: `Invalid marks value for ${learningArea} (must be 0–100).`, status: 400 };
    }
    await query(
      `INSERT INTO exam_marks_records
       (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json${overrideCol})
       VALUES (?,?,?,?,?,?,?,?,?,?${overrideVal})
       ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=NULL, entered_by=VALUES(entered_by), status='entered', updated_at=NOW()${overrideUpdate}`,
      [institutionId, batchId, learnerId, nominal[0].id, learningArea, marks, null, userId, "entered", jsonStr({ amended_in_moderation: true, merit_list_amend: meritOverride }), ...(hasOverrideCol ? [meritOverride ? 1 : 0] : [])]
    );
  }

  let nameUpdated = false;
  if (newName && newName !== clean(nominal[0].learner_name)) {
    const prevRows = await query(
      `SELECT id, full_name, grade, stream, admission_number FROM learners WHERE id=? AND institution_id=? LIMIT 1`,
      [learnerId, institutionId]
    ).catch(() => []);
    if (prevRows.length) {
      await query(
        `UPDATE learners SET full_name=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
        [newName, learnerId, institutionId]
      );
      await query(
        `UPDATE exam_candidate_registrations SET learner_name=?, updated_at=NOW()
         WHERE institution_id=? AND batch_id=? AND learner_id=?`,
        [newName, institutionId, batchId, learnerId]
      );
      await syncFromLearnerRegistry(query, institutionId, {
        learnerId,
        previous: prevRows[0],
        updates: { full_name: newName }
      }).catch(() => null);
      nameUpdated = true;
    } else {
      await query(
        `UPDATE exam_candidate_registrations SET learner_name=?, updated_at=NOW()
         WHERE institution_id=? AND batch_id=? AND learner_id=?`,
        [newName, institutionId, batchId, learnerId]
      );
      nameUpdated = true;
    }
  }

  let refreshed;
  if (body.defer_moderation) {
    invalidateMeritReportCache(institutionId, batchId);
    return {
      amended: true,
      learner_id: learnerId,
      marks_saved: marksList.length,
      saved_marks: marksList.map((item) => ({
        learning_area: item.learning_area,
        marks: item.marks,
        special_code: item.special_code || null
      })),
      learner_name_updated: nameUpdated,
      learner_name: newName || clean(nominal[0].learner_name),
      deferred: true
    };
  }
  if (meritOverride) {
    refreshed = await processModeration(query, institutionId, batchId, { incremental: true }, userId);
    if (refreshed?.skipped) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      refreshed = await processModeration(query, institutionId, batchId, { incremental: true }, userId);
    }
  } else {
    refreshed = await processModerationEnsured(query, institutionId, batchId, userId);
    await generateMeritList(query, institutionId, batchId, userId).catch(() => null);
  }
  invalidateMeritReportCache(institutionId, batchId);
  return {
    ...refreshed,
    amended: true,
    learner_id: learnerId,
    marks_saved: marksList.length,
    saved_marks: marksList.map((item) => ({
      learning_area: item.learning_area,
      marks: item.marks,
      special_code: item.special_code || null
    })),
    learner_name_updated: nameUpdated,
    learner_name: newName || clean(nominal[0].learner_name)
  };
}

async function bulkAmendModerationMarks(query, institutionId, body, userId, userRoleFallback) {
  const batchId = Number(body.batch_id || 0);
  const items = Array.isArray(body.items) ? body.items : [];
  if (!batchId || !items.length) {
    return { error: "batch_id and items[] required.", status: 400 };
  }
  const meritOverride = body.merit_list_amend !== false;
  const saved = [];
  const errors = [];
  for (const item of items) {
    const learnerId = Number(item?.learner_id || 0);
    if (!learnerId) continue;
    const result = await amendModerationMark(query, institutionId, {
      batch_id: batchId,
      learner_id: learnerId,
      marks: item.marks,
      learner_name: item.learner_name,
      merit_list_amend: meritOverride,
      defer_moderation: true
    }, userId, userRoleFallback);
    if (result?.error) {
      errors.push({ learner_id: learnerId, error: result.error, status: result.status || 400 });
    } else {
      saved.push(result);
    }
  }
  if (!saved.length) {
    return {
      error: errors[0]?.error || "No marks saved.",
      status: errors[0]?.status || 400,
      errors
    };
  }
  let refreshed;
  if (meritOverride && !body.defer_moderation) {
    refreshed = await processModeration(query, institutionId, batchId, { incremental: true }, userId);
    if (refreshed?.skipped) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      refreshed = await processModeration(query, institutionId, batchId, { incremental: true }, userId);
    }
  }
  invalidateMeritReportCache(institutionId, batchId);
  return {
    batch_id: batchId,
    amended: true,
    saved_learners: saved.length,
    marks_saved: saved.reduce((n, r) => n + Number(r.marks_saved || 0), 0),
    marks_json: refreshed?.marks_json,
    errors: errors.length ? errors : undefined
  };
}

async function revertModerationMark(query, institutionId, body, userId) {
  const batchId = Number(body.batch_id || 0);
  const learnerId = Number(body.learner_id || 0);
  const learningArea = clean(body.learning_area);
  if (!batchId || !learnerId) {
    return { error: "batch_id and learner_id required.", status: 400 };
  }

  const purged = await purgeLearnerFromBatchExam(query, institutionId, batchId, learnerId);
  await refreshModerationAndMeritAfterPurge(query, institutionId, batchId, userId).catch(() => null);

  return {
    batch_id: batchId,
    learner_id: learnerId,
    learning_area: learningArea || null,
    reverted: true,
    purged_from_marks_moderation_merit: true,
    ...purged
  };
}

async function syncAcademicMarksFromExamBatch(query, institutionId, batchId, userId) {
  const batch = await getBatch(query, institutionId, batchId);
  if (!batch) return { synced: 0 };
  const examType = batch.exam_session || batch.batch_json?.exam_type || "End Term";
  const term = batch.term || batch.batch_json?.term || "Term 1";
  const yearRaw = batch.academic_year || batch.batch_json?.academic_year || "";
  const yearMatch = String(yearRaw).match(/(\d{4})/);
  const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();

  const marksRows = await query(
    `SELECT m.learner_id, m.learning_area, m.marks, m.special_code,
            l.full_name, l.grade, l.stream
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     WHERE m.institution_id = ? AND m.batch_id = ?
       AND m.marks IS NOT NULL AND m.marks <> ''`,
    [institutionId, batchId]
  ).catch(() => []);

  let synced = 0;
  for (const row of marksRows) {
    const marks = Number(row.marks);
    if (Number.isNaN(marks)) continue;
    const band = cbcBandFromPercent(marks);
    await query(
      `DELETE FROM academic_marks
       WHERE institution_id = ? AND learner_id = ? AND subject = ? AND exam_type = ? AND term = ?`,
      [institutionId, row.learner_id, row.learning_area, examType, term]
    ).catch(() => null);
    await query(
      `INSERT INTO academic_marks
        (institution_id, learner_id, learner_name, grade, stream, exam_type, subject, marks, percentage, cbc_grade_band, term, year, created_by_user_id, workflow_status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        institutionId, row.learner_id, row.full_name, row.grade, row.stream,
        examType, row.learning_area, marks, marks, band, term, year,
        userId || null, "verified"
      ]
    ).catch(() => null);
    synced += 1;
  }
  return { synced, exam_type: examType, term };
}

async function verifyBatch(query, institutionId, batchId, userId) {
  await query(
    `INSERT INTO exam_verification_records (institution_id, batch_id, grade, verified_by, verified_at, status, metadata_json)
     SELECT ?, ?, grade, ?, NOW(), 'verified', '{}'
     FROM exam_batch_numbers WHERE id=? AND institution_id=?
     ON DUPLICATE KEY UPDATE verified_by=VALUES(verified_by), verified_at=NOW(), status='verified'`,
    [institutionId, batchId, userId, batchId, institutionId]
  ).catch(async () => {
    await query(
      `UPDATE exam_verification_records SET verified_by=?, verified_at=NOW(), status='verified'
       WHERE institution_id=? AND batch_id=?`,
      [userId, institutionId, batchId]
    );
  });

  await query(
    `UPDATE exam_marks_records SET status='verified' WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  );
  invalidateMeritReportCache(institutionId, batchId);
  await syncAcademicMarksFromExamBatch(query, institutionId, batchId, userId).catch(() => null);
  return { batch_id: batchId, status: "verified" };
}

function buildMeritSubjectScoresFromModerationRow(l, las, modGrade, joel) {
  const gradeKey = l.grade || modGrade || "Grade 7";
  if (!joel) {
    const acc = {};
    Object.entries(l.subjects || {}).forEach(([k, sub]) => {
      const code = clean(sub?.special_code).toUpperCase();
      if (code === "X" || code === "Y") acc[k] = code;
      else if (sub?.marks != null && sub.marks !== "") acc[k] = Number(sub.marks) || sub.marks;
      else if (sub?.display != null && sub.display !== "" && sub.display !== "0") acc[k] = sub.display;
    });
    las.forEach((la) => {
      if (acc[la] == null) {
        const score = resolveModerationLaScore(l, la, gradeKey, false);
        if (score != null) acc[la] = score;
      }
    });
    return acc;
  }
  const reconciled = learnerSubjectMarksFromModerationRow(l);
  const acc = { ...reconciled };
  getColumnGroups(gradeKey).forEach((group) => {
    if (group.single) {
      (group.subjects || []).forEach((sub) => {
        const val = pickSubjectMark(reconciled, [sub]);
        if (val != null && val !== "") acc[sub] = val;
      });
      const resolved = resolveJoelLaDisplayMark(reconciled, group.parentLa, gradeKey);
      if (resolved != null && resolved !== "") acc[group.parentLa] = resolved;
      return;
    }
    (group.components || []).forEach((comp) => {
      const entryLa = comp.entryLa || (comp.subjects || [])[0];
      const val = pickSubjectMark(reconciled, comp.subjects || [entryLa]);
      if (val == null || val === "") return;
      if (entryLa) acc[entryLa] = val;
      if (comp.label) acc[comp.label] = val;
    });
    const resolved = resolveJoelLaDisplayMark(reconciled, group.parentLa, gradeKey);
    if (resolved != null && resolved !== "") acc[group.parentLa] = resolved;
  });
  las.forEach((la) => {
    if (acc[la] == null) {
      const score = resolveModerationLaScore(l, la, gradeKey, joel);
      if (score != null) acc[la] = score;
    }
  });
  return acc;
}

async function generateMeritList(query, institutionId, batchId, userId) {
  const modRows = await listModeration(query, institutionId, batchId);
  let mod = modRows.find((m) => m.status === "processed" && m.marks_json?.learners?.length)
    || modRows.find((m) => m.marks_json?.learners?.length);
  if (!mod?.marks_json?.learners?.length) {
    await processModeration(query, institutionId, batchId, {}, userId);
    const refreshed = await listModeration(query, institutionId, batchId);
    const latest = refreshed.find((m) => m.marks_json?.learners?.length) || refreshed[0];
    if (!latest?.marks_json?.learners?.length) return { error: "No marks to generate merit list.", status: 400 };
    mod = latest;
  }

  const batch = await getBatch(query, institutionId, batchId);
  const joel = await isJoelInstitution(query, institutionId);
  let learners = mod.marks_json.learners || [];
  const nominalRows = await query(
    `SELECT learner_id FROM exam_nominal_roll
     WHERE institution_id = ? AND batch_id = ? AND COALESCE(included, 1) = 1`,
    [institutionId, batchId]
  ).catch(() => []);
  const regRows = await query(
    `SELECT learner_id FROM exam_candidate_registrations
     WHERE institution_id = ? AND batch_id = ? AND status IN ('registered','confirmed')`,
    [institutionId, batchId]
  ).catch(() => []);
  const rollLearnerIds = new Set(
    [...nominalRows, ...regRows].map((r) => Number(r.learner_id)).filter((id) => id > 0)
  );
  const moderationLearnerIds = new Set(
    learners.map((l) => Number(l.learner_id || l.id)).filter((id) => id > 0)
  );
  const rollLooksComplete = nominalRows.length > 0 && rollLearnerIds.size >= moderationLearnerIds.size * 0.85;
  let allowedLearnerIds = rollLearnerIds;
  if (moderationLearnerIds.size > 0 && !rollLooksComplete && moderationLearnerIds.size > rollLearnerIds.size) {
    allowedLearnerIds = moderationLearnerIds;
  }
  const excludedIds = await getExcludedLearnerIdSet(query, institutionId, batchId);
  if (allowedLearnerIds.size > 0) {
    learners = learners.filter((l) => allowedLearnerIds.has(Number(l.learner_id || l.id)));
  }
  if (excludedIds.size) {
    learners = learners.filter((l) => !excludedIds.has(Number(l.learner_id || l.id)));
  }
  learners = dedupeModerationLearnerRows(learners);
  const modLas = mod.marks_json?.learning_areas || [];
  const batchLasRaw = (batch?.batch_json?.grade_memory?.learning_areas || batch?.batch_json?.learning_areas || [])
    .map((l) => l.learning_area || l.name)
    .filter(Boolean);
  const scopeLas = await examBatchScope.listBatchScopeLearningAreas(query, batchId, mod.grade || batch?.grade || "").catch(() => []);
  const lasSource = scopeLas.length
    ? scopeLas
    : resolveMeritListLearningAreas(learners, mod.grade, batch, joel);
  const las = [...new Set(await filterBatchLearningAreasForInstitution(
    query,
    institutionId,
    lasSource.length ? lasSource : (batchLasRaw.length ? batchLasRaw : modLas)
  ))];
  const laCount = Math.max(las.length, 1);
  const totalPossible = laCount * 100;

  const byGradeMerit = new Map();
  learners.forEach((l) => {
    const g = l.grade || mod.grade || "Unknown";
    if (!byGradeMerit.has(g)) byGradeMerit.set(g, []);
    byGradeMerit.get(g).push(l);
  });
  const meritGradeKeys = [...byGradeMerit.keys()].sort((a, b) => gradeNumFromLabel(b) - gradeNumFromLabel(a));
  const sortedWithPos = [];
  meritGradeKeys.forEach((gradeKey) => {
    const group = byGradeMerit.get(gradeKey).slice().sort(compareModerationLearners);
    const meritRanks = assignCompetitionRanks(group, (l) => moderationLearnerRankScore(l));
    group.forEach((l, i) => {
      sortedWithPos.push({ ...l, position: meritRanks.get(i) || 1 });
    });
  });

  const laMeans = {};
  las.forEach((la) => {
    const records = learners.map((l) => {
      const sub = l.subjects?.[la];
      return {
        marks: sub?.marks,
        special_code: sub?.special_code || (typeof sub?.display === "string" ? sub.display : null)
      };
    });
    const { mean } = computeSubjectStreamMean(records);
    laMeans[la] = mean;
  });

  const streamMeans = {};
  const classMeans = {};
  learners.forEach((l) => {
    const meanNum = learnerNumericMeanForAggregate(l);
    if (meanNum == null) return;
    const sk = `${l.grade || mod.grade} · ${l.stream || "—"}`;
    if (!streamMeans[sk]) streamMeans[sk] = [];
    streamMeans[sk].push(meanNum);
    const ck = l.grade || mod.grade || "—";
    if (!classMeans[ck]) classMeans[ck] = [];
    classMeans[ck].push(meanNum);
  });
  const streamMeanOut = Object.fromEntries(Object.entries(streamMeans).map(([k, arr]) =>
    [k, arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null]
  ));
  const classMeanOut = Object.fromEntries(Object.entries(classMeans).map(([k, arr]) =>
    [k, arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null]
  ));

  function cbcBandFromMean(mean) {
    const m = Number(mean || 0);
    if (m >= 80) return "EE";
    if (m >= 60) return "ME";
    if (m >= 40) return "AE";
    return "BE";
  }

  function bandFromScore(score) {
    const s = Number(score);
    if (Number.isNaN(s)) return null;
    return cbcBandFromMean(s);
  }

  const learningAreaAnalysis = las.map((la) => {
    const scores = learners
      .map((l) => resolveModerationLaScore(l, la, mod.grade, joel))
      .filter((v) => v != null && !Number.isNaN(v));
    const bands = { ee: 0, me: 0, ae: 0, be: 0 };
    scores.forEach((s) => {
      const b = bandFromScore(s);
      if (b === "EE") bands.ee += 1;
      else if (b === "ME") bands.me += 1;
      else if (b === "AE") bands.ae += 1;
      else if (b === "BE") bands.be += 1;
    });
    return {
      learning_area: la,
      mean: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
      highest: scores.length ? Math.max(...scores) : null,
      lowest: scores.length ? Math.min(...scores) : null,
      ...bands
    };
  });

  const gradeStreamMap = new Map();
  sortedWithPos.forEach((l) => {
    const g = l.grade || mod.grade || "—";
    const st = l.stream || "All";
    const key = `${g}|${st}`;
    if (!gradeStreamMap.has(key)) {
      gradeStreamMap.set(key, { grade: g, stream: st, means: [], learners: 0, top: l });
    }
    const bucket = gradeStreamMap.get(key);
    bucket.learners += 1;
    const meanNum = learnerNumericMeanForAggregate(l);
    if (meanNum != null) {
      bucket.means.push(meanNum);
      if (meanNum > (typeof bucket.top?.mean === "number" ? bucket.top.mean : -1)) bucket.top = l;
    }
  });
  const gradeStreamAnalysis = [...gradeStreamMap.values()].map((row) => ({
    grade: row.grade,
    stream: row.stream,
    mean: row.means.length ? Math.round((row.means.reduce((a, b) => a + b, 0) / row.means.length) * 10) / 10 : null,
    learners: row.learners,
    top_learner: row.top?.learner_name || "—"
  }));

  const gradeStreamLaAnalysis = [];
  las.forEach((la) => {
    const buckets = new Map();
    learners.forEach((l) => {
      const score = resolveModerationLaScore(l, la, mod.grade, joel);
      if (score == null || Number.isNaN(score)) return;
      const g = l.grade || mod.grade || "—";
      const st = l.stream || "All";
      const key = `${g}|${st}`;
      if (!buckets.has(key)) buckets.set(key, { grade: g, stream: st, scores: [] });
      buckets.get(key).scores.push(score);
    });
    const byGrade = new Map();
    [...buckets.values()].forEach((b) => {
      const mean = b.scores.length
        ? Math.round((b.scores.reduce((a, c) => a + c, 0) / b.scores.length) * 10) / 10
        : null;
      const row = {
        learning_area: la,
        grade: b.grade,
        stream: b.stream,
        mean,
        total_marks: b.scores.reduce((a, c) => a + c, 0),
        learners: b.scores.length
      };
      if (!byGrade.has(b.grade)) byGrade.set(b.grade, []);
      byGrade.get(b.grade).push(row);
    });
    byGrade.forEach((rows) => {
      rows.sort((a, b) => (b.mean || 0) - (a.mean || 0));
      rows.forEach((r, idx) => { r.position = idx + 1; });
      gradeStreamLaAnalysis.push(...rows);
    });
  });

  const institutionMeans = learners.map((l) => learnerNumericMeanForAggregate(l)).filter((v) => v != null && v > 0);
  const institution_mean = institutionMeans.length
    ? Math.round((institutionMeans.reduce((a, b) => a + b, 0) / institutionMeans.length) * 10) / 10
    : null;

  const listJson = {
    batch_id: batchId,
    generated_at: new Date().toISOString(),
    learning_areas: las,
    la_means: laMeans,
    stream_means: streamMeanOut,
    class_means: classMeanOut,
    institution_mean,
    learning_area_analysis: learningAreaAnalysis,
    grade_stream_analysis: gradeStreamAnalysis,
    grade_stream_la_analysis: gradeStreamLaAnalysis,
    entries: sortedWithPos.map((l) => {
      const meanVal = Number(l.mean);
      const pct = Number.isFinite(meanVal)
        ? meanVal
        : (l.percentage != null
          ? l.percentage
          : (totalPossible ? Math.round((Number(l.total || 0) / totalPossible) * 100) : 0));
      return {
      position: l.position,
      learner_id: l.learner_id || l.id || null,
      learner_name: l.learner_name,
      grade: l.grade,
      stream: l.stream,
      mean: Number.isFinite(meanVal) ? Math.round(meanVal * 10) / 10 : Math.round(l.mean * 10) / 10,
      total: l.total,
        percentage: pct,
        cbc_band: l.cbc_band || cbcBandFromMean(l.mean),
        achievement: l.achievement_level || l.cbc_band || cbcBandFromMean(l.mean),
        subject_scores: buildMeritSubjectScoresFromModerationRow(l, las, mod.grade, joel)
      };
    })
  };

  const meritGrade = mod.grade || batch?.grade || "Unknown";
  await query(
    `INSERT INTO exam_merit_lists (institution_id, batch_id, grade, list_json, generated_by)
     VALUES (?,?,?,?,?)
     ON DUPLICATE KEY UPDATE list_json=VALUES(list_json), generated_by=VALUES(generated_by), generated_at=NOW()`,
    [institutionId, batchId, meritGrade, jsonStr(listJson), userId]
  );
  const meritInsert = await query(
    `SELECT id FROM exam_merit_lists WHERE institution_id=? AND batch_id=? AND grade <=> ? LIMIT 1`,
    [institutionId, batchId, meritGrade]
  ).catch(() => []);
  const meritListId = Number(meritInsert[0]?.id || 0);
  const deferredSync = () => {
    syncResultDatabase(query, institutionId, batchId, meritListId, listJson, batch, userId).catch(() => {});
    syncAcademicMarksFromExamBatch(query, institutionId, batchId, userId).catch(() => null);
  };
  if (typeof setImmediate === "function") setImmediate(deferredSync);
  else setTimeout(deferredSync, 0);
  invalidateMeritReportCache(institutionId, batchId);
  void invalidateMeritSnapshotCache(institutionId, batchId);
  return { batch_id: batchId, list_json: listJson, merit_list_id: meritListId };
}

async function syncResultDatabase(query, institutionId, batchId, meritListId, listJson, batch, userId) {
  const entries = Array.isArray(listJson.entries) ? listJson.entries : [];
  const means = entries.map((e) => Number(e.mean || 0)).filter((v) => Number.isFinite(v) && v > 0);
  const classMean = means.length
    ? Math.round((means.reduce((a, b) => a + b, 0) / means.length) * 10) / 10
    : null;
  const b = batch || {};
  let resolvedBatchId = Number(batchId || 0);
  if (b.batch_number) {
    const canon = await query(
      `SELECT id FROM exam_batch_numbers
       WHERE institution_id = ? AND batch_number = ?
       ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END, id DESC
       LIMIT 1`,
      [institutionId, b.batch_number]
    ).catch(() => []);
    if (canon[0]?.id) resolvedBatchId = Number(canon[0].id);
  }
  if (!resolvedBatchId) return;
  await query(
    `INSERT INTO exam_result_database
     (institution_id, batch_id, merit_list_id, batch_number, academic_year, term, exam_session, grade,
      learner_count, class_mean, list_json, synced_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE
       merit_list_id=VALUES(merit_list_id),
       batch_number=VALUES(batch_number),
       academic_year=VALUES(academic_year),
       term=VALUES(term),
       exam_session=VALUES(exam_session),
       grade=VALUES(grade),
       learner_count=VALUES(learner_count),
       class_mean=VALUES(class_mean),
       list_json=VALUES(list_json),
       synced_by=VALUES(synced_by),
       synced_at=NOW(),
       updated_at=NOW()`,
    [
      institutionId,
      resolvedBatchId,
      meritListId,
      b.batch_number || null,
      b.academic_year || null,
      b.term || null,
      b.exam_session || b.batch_json?.session || null,
      modGradeFromList(listJson, b),
      entries.length,
      classMean,
      jsonStr(listJson),
      userId
    ]
  );
}

function modGradeFromList(listJson, batch) {
  return batch?.grade || batch?.batch_json?.grade || listJson.entries?.[0]?.grade || null;
}

async function getMeritList(query, institutionId, batchId) {
  const rows = await query(
    `SELECT list_json, created_at FROM exam_merit_lists
     WHERE institution_id = ? AND batch_id = ? ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  if (!rows[0]) return null;
  return { list_json: parseJson(rows[0].list_json, {}), generated_at: rows[0].created_at };
}

async function listMalpractice(query, institutionId, filters = {}) {
  const params = [institutionId];
  let sql = `SELECT * FROM exam_malpractice_records WHERE institution_id = ?`;
  if (filters.batch_id) {
    sql += ` AND batch_id = ?`;
    params.push(filters.batch_id);
  }
  if (filters.status) {
    sql += ` AND status = ?`;
    params.push(clean(filters.status));
  }
  sql += ` ORDER BY created_at DESC LIMIT 500`;
  const rows = await query(sql, params).catch(() => []);
  return rows.map((r) => ({ ...r, metadata_json: parseJson(r.metadata_json, {}) }));
}

async function createMalpractice(query, institutionId, body, userId) {
  const status = clean(body.status) || "under_investigation";
  const result = await query(
    `INSERT INTO exam_malpractice_records
     (institution_id, batch_id, learner_id, learner_name, grade, learning_area, incident_type, description, outcome, status, reported_by, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      institutionId, body.batch_id || null, body.learner_id || null, clean(body.learner_name),
      clean(body.grade), clean(body.learning_area), clean(body.incident_type), clean(body.description),
      clean(body.outcome), status, userId, jsonStr(body.metadata || {})
    ]
  );
  if (body.batch_id && body.learner_id && body.learning_area
      && /exam_cancelled/i.test(status)) {
    await query(
      `INSERT INTO exam_marks_records
       (institution_id, batch_id, learner_id, learning_area, marks, special_code, entered_by, status, metadata_json)
       VALUES (?,?,?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE special_code='Y', marks=NULL, status='exam_cancelled', updated_at=NOW()`,
      [institutionId, body.batch_id, body.learner_id, clean(body.learning_area), null, "Y", userId, "exam_cancelled", jsonStr({ malpractice_id: result.insertId })]
    ).catch(() => {});
    invalidateModerationListCache(institutionId, body.batch_id);
    invalidateMeritReportCache(institutionId, body.batch_id);
    scheduleProcessModeration(query, institutionId, body.batch_id, { incremental: true }, userId, { immediate: true });
  }
  return { id: result.insertId };
}

async function deleteMalpractice(query, institutionId, id) {
  const rows = await query(
    `SELECT batch_id, learner_id, learning_area, status FROM exam_malpractice_records WHERE id=? AND institution_id=? LIMIT 1`,
    [id, institutionId]
  );
  const row = rows[0];
  if (row && /exam_cancelled/i.test(row.status)) {
    await query(
      `UPDATE exam_marks_records SET special_code=NULL, status='pending', updated_at=NOW()
       WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=? AND special_code='Y'`,
      [institutionId, row.batch_id, row.learner_id, row.learning_area]
    ).catch(() => {});
  }
  await query(`DELETE FROM exam_malpractice_records WHERE id=? AND institution_id=?`, [id, institutionId]);
  return { id, deleted: true };
}

async function updateMalpractice(query, institutionId, id, body) {
  const status = clean(body.status) || "under_investigation";
  await query(
    `UPDATE exam_malpractice_records SET incident_type=?, description=?, outcome=?, status=?, learning_area=?, grade=?, metadata_json=?, updated_at=NOW()
     WHERE id=? AND institution_id=?`,
    [
      clean(body.incident_type), clean(body.description), clean(body.outcome), status,
      clean(body.learning_area), clean(body.grade), jsonStr(body.metadata || {}), id, institutionId
    ]
  );
  if (body.batch_id && body.learner_id && body.learning_area) {
    if (/exam_cancelled/i.test(status)) {
      await query(
        `INSERT INTO exam_marks_records
         (institution_id, batch_id, learner_id, learning_area, marks, special_code, status, metadata_json)
         VALUES (?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE special_code='Y', marks=NULL, status='exam_cancelled', updated_at=NOW()`,
        [institutionId, body.batch_id, body.learner_id, clean(body.learning_area), null, "Y", "exam_cancelled", jsonStr({ malpractice_id: id })]
      ).catch(() => {});
    } else {
      await query(
        `UPDATE exam_marks_records SET special_code=NULL, status='pending', updated_at=NOW()
         WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=? AND special_code='Y'`,
        [institutionId, body.batch_id, body.learner_id, clean(body.learning_area)]
      ).catch(() => {});
    }
  }
  return { id };
}

async function getRegistrationWindow(query, institutionId, batchId) {
  const rows = await query(
    `SELECT * FROM exam_registration_windows WHERE institution_id=? AND batch_id=? LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  if (!rows[0]) return { batch_id: batchId, window_status: "Closed" };
  return { ...rows[0], batch_id: batchId };
}

async function listRegistrationWindows(query, institutionId) {
  if (!institutionId) return [];
  const rows = await query(
    `SELECT w.*, b.batch_number, b.grade, b.academic_year, b.term, u.full_name AS opened_by_name
     FROM exam_registration_windows w
     LEFT JOIN exam_batch_numbers b ON b.id = w.batch_id AND b.institution_id = w.institution_id
     LEFT JOIN users u ON u.id = w.opened_by
     WHERE w.institution_id = ?
     ORDER BY w.updated_at DESC, w.id DESC
     LIMIT 200`,
    [institutionId]
  ).catch(() => []);
  const now = Date.now();
  return rows.map((row) => {
    let windowStatus = row.window_status || row.status || "Closed";
    const endMs = row.window_end ? new Date(row.window_end).getTime() : null;
    if (endMs && endMs < now && windowStatus === "Open") windowStatus = "Expired";
    let batchNumber = row.batch_number;
    if (!batchNumber && row.metadata_json) {
      try {
        const meta = typeof row.metadata_json === "string" ? JSON.parse(row.metadata_json) : row.metadata_json;
        batchNumber = meta?.exam_batch_snapshot?.batch_number || meta?.batch_number || null;
      } catch (_) {
        /* ignore */
      }
    }
    return {
    ...row,
      batch_number: batchNumber || "—",
      window_status: windowStatus,
      display_status: windowStatus
    };
  });
}

async function listMappedExams(query, institutionId, batchId) {
  const batch = await getBatch(query, institutionId, batchId);
  if (!batch) return { items: [], batch: null, error: "Batch not found.", status: 404 };
  const items = (batch.batch_json?.grade_memory?.learning_areas || batch.batch_json?.learning_areas || [])
    .filter((la) => la.enabled !== false)
    .map((la) => ({
      learning_area: la.learning_area || la.name,
      exam_code: la.exam_code,
      structure: la.structure,
      sub_structure: la.sub_structure,
      section: la.section,
      section_marks: la.section_marks || {},
      total_marks: la.total_marks,
      time: la.time,
      strands: la.strands || [],
      status: "mapped"
    }));
  return { batch_id: batchId, batch_number: batch.batch_number, items };
}

async function queueExamGeneration(query, institutionId, body, userId) {
  return paperSvc.generateExamPaper(query, institutionId, body, userId);
}

async function queueExamGenerationAll(query, institutionId, body, userId) {
  return paperSvc.generateAllExamPapers(query, institutionId, body, userId);
}

function buildDemoLearningAreas(ctx, grade, maxCount = 8) {
  const structures = ["unified", "structured", "multi_section"];
  const subStructs = { structured: "ab", multi_section: "pp12" };
  const sectionMarksByStruct = {
    unified: { total: 100 },
    structured: { A: 30, B: 50 },
    multi_section: { PP1: 60, PP2: 30 }
  };
  const totals = { unified: 100, structured: 80, multi_section: 90 };

  return (ctx.learning_areas || []).slice(0, maxCount).map((la, i) => {
    const laName = String(la.learning_area || "");
    const isAgri = /agric/i.test(laName);
    const isSocialOrPreTech = /social|pre-technical|pre technical/i.test(laName);
    let structure = structures[i % structures.length];
    if (isAgri) structure = "multi_section";
    if (isSocialOrPreTech) structure = "structured";

    const sub_structure = subStructs[structure] || "";
    const section_marks = { ...(sectionMarksByStruct[structure] || { total: 100 }) };
    if (isAgri) {
      section_marks.PP1 = 60;
      section_marks.PP2 = 30;
    }

    const realStrands = (la.strands || []).filter((s) => clean(s.strand) && clean(s.strand) !== "—");
    const strandPick = isSocialOrPreTech ? realStrands.slice(0, 4) : realStrands.slice(0, 2);
    const picked = (strandPick.length ? strandPick : la.strands || []).slice(0, isSocialOrPreTech ? 4 : 2);

    return {
      learning_area: la.learning_area,
      enabled: true,
      time: `${String(8 + (i % 6)).padStart(2, "0")}:00`,
      structure,
      sub_structure,
      section_marks,
      total_marks: isAgri ? 90 : (totals[structure] || 100),
      strands: picked.map((s) => ({
        strand: s.strand,
        grade: s.grade || grade,
        selected: true,
        sub_strands: (s.sub_strands || []).slice(0, isSocialOrPreTech ? 4 : 2)
      })),
      streams: ["All", ...(ctx.streams || []).slice(0, 2)]
    };
  });
}

async function seedGradePipeline(query, institutionId, userId, { year, term, examSession, grade }) {
  const ctx = await getCurriculumContext(query, institutionId, grade, { userId, auto_sync: false });
  const las = buildDemoLearningAreas(ctx, grade, grade.includes("8") ? 10 : 8);
  if (!las.length) return null;

  const mapping = await saveMapping(query, institutionId, {
    academic_year: year,
    term,
    exam_session: examSession,
    grade,
    mapping_json: { learning_areas: las, streams: ["All", ...(ctx.streams || []).slice(0, 3)] }
  }, userId);

  await verifyMapping(query, institutionId, mapping.id, userId);
  await confirmMapping(query, institutionId, mapping.id, userId);
  const batch = await generateBatchNumber(query, institutionId, mapping.id, userId);

  const demoTeachers = ["Mr. Kamau", "Ms. Njeri", "Mr. Ochieng", "Mrs. Wanjiku"];
  await saveTimetable(query, institutionId, {
    batch_id: batch.id,
    schedule_json: {
      slots: las.map((la, i) => ({
        learning_area: la.learning_area,
        date: `2026-06-${String(18 + i).padStart(2, "0")}`,
        start_time: la.time,
        duration_minutes: 120,
        invigilators: [demoTeachers[i % demoTeachers.length], demoTeachers[(i + 1) % demoTeachers.length]],
        supervisors: ["Deputy Principal"]
      }))
    },
    status: "published"
  }, userId);

  await saveRoomSeating(query, institutionId, {
    batch_id: batch.id,
    plan_json: {
      rooms: [{ room: `H1-R01`, capacity: 40, seats: buildDemoSeatGrid(4, 10) }]
    },
    status: "confirmed"
  }, userId);

  for (let ti = 0; ti < demoTeachers.length; ti += 1) {
    const teacherName = demoTeachers[ti];
    const markingLas = las.filter((_, idx) => idx % demoTeachers.length === ti).map((l) => l.learning_area);
    const entryLas = las.filter((_, idx) => idx % 2 === ti % 2).map((l) => l.learning_area);
    await saveMarkingAuth(query, institutionId, {
      batch_id: batch.id,
      staff_name: teacherName,
      user_id: ti === 0 ? userId : null,
      role_type: "teacher",
      grades: [grade],
      streams: ["All"],
      learning_areas: entryLas.length ? entryLas : las.slice(0, 2).map((l) => l.learning_area),
      papers: markingLas.length ? markingLas : las.slice(0, 1).map((l) => l.learning_area),
      can_enter_marks: true,
      can_mark_papers: true
    }, userId);
  }

  await openWindow(query, institutionId, batch.id, {
    window_start: new Date().toISOString().slice(0, 19).replace("T", " "),
    window_end: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 19).replace("T", " ")
  }, userId);

  const learners = await fetchLearnersForGrade(query, institutionId, grade);
  const demoLearners = learners.slice(0, 10).map((l, i) => ({
    learner_id: l.id,
    learner_name: l.full_name,
    admission_number: l.admission_number,
    grade: l.grade || l.form_name || grade,
    stream: l.stream,
    upi_number: `UPI${1000 + i}`,
    system_number: `SYS${2000 + i}`
  }));
  if (!demoLearners.length) {
    for (let i = 0; i < 10; i++) {
      demoLearners.push({
        learner_id: 9000 + i + grade.replace(/\D/g, "") * 10,
        learner_name: `${grade} Demo Learner ${i + 1}`,
        admission_number: `LRN2026${grade.replace(/\D/g, "")}${String(i + 1).padStart(3, "0")}`,
        grade,
        stream: ctx.streams[i % Math.max(ctx.streams.length, 1)] || "North",
        upi_number: `UPI${1000 + i}`,
        system_number: `SYS${2000 + i}`
      });
    }
  }

  await registerLearners(query, institutionId, { batch_id: batch.id, learners: demoLearners, mode: "demo" }, userId);

  for (const la of las.slice(0, 3)) {
    for (const learner of demoLearners.slice(0, 5)) {
      await saveMarks(query, institutionId, {
        batch_id: batch.id,
        learner_id: learner.learner_id,
        learning_area: la.learning_area,
        grade,
        stream: learner.stream,
        marks: 50 + Math.floor(Math.random() * 45)
      }, userId);
    }
  }

  await processModeration(query, institutionId, batch.id, {}, userId);
  await verifyBatch(query, institutionId, batch.id, userId);
  const merit = await generateMeritList(query, institutionId, batch.id, userId);

  return { mapping_id: mapping.id, batch_id: batch.id, batch_number: batch.batch_number, grade, learning_area_count: las.length, nominal_roll_count: demoLearners.length, merit_list: merit.list_json };
}

async function seedGradeBatchOnly(query, institutionId, userId, { year, term, examSession, grade }) {
  const ctx = await getCurriculumContext(query, institutionId, grade, { userId, auto_sync: false });
  const las = buildDemoLearningAreas(ctx, grade, 5);
  if (!las.length) return null;

  const mapping = await saveMapping(query, institutionId, {
    academic_year: year,
    term,
    exam_session: examSession,
    grade,
    mapping_json: { learning_areas: las, streams: ["All", ...(ctx.streams || []).slice(0, 2)] }
  }, userId);

  await verifyMapping(query, institutionId, mapping.id, userId);
  await confirmMapping(query, institutionId, mapping.id, userId);
  const batch = await generateBatchNumber(query, institutionId, mapping.id, userId);
  return {
    mapping_id: mapping.id,
    batch_id: batch.id,
    batch_number: batch.batch_number,
    grade,
    year,
    term,
    exam_session: examSession
  };
}

async function seedDemoData(query, institutionId, userId, options = {}) {
  const force = options.force === true || options.force === "1" || options.force === 1;
  if (!force) {
    return {
      message: "Use Refresh in each module. Demo seed is manual only (Batch Database → Refresh).",
      already_seeded: true,
      skipped: true
    };
  }

  await curriculumSvc.syncSystemEntries(query, institutionId, userId).catch(() => {});
  const { seedJssCoreCurriculumForInstitution } = require("./jssCurriculumSeedService");
  await seedJssCoreCurriculumForInstitution(institutionId, { userId }).catch(() => {});
  await curriculumSvc.importCatalog(query, institutionId, userId, 500).catch(() => {});

  const allBatch = await generateManualBatch(query, institutionId, {
    academic_year: "2026/2027",
    term: "Term 2",
    exam_session: "Mid Term",
    grade: "All"
  }, userId);
  if (allBatch.error) {
  const institutionLevel = await getInstitutionLevel(query, institutionId);
  const grades = gradesForInstitution(institutionLevel);
  const primaryGrade = grades.find((g) => /grade\s*8/i.test(g)) || grades[0] || "Grade 8";
  const modest = await seedGradePipeline(query, institutionId, userId, {
      year: "2026/2027",
    term: "Term 2",
      examSession: "Mid Term",
    grade: primaryGrade
  });
    if (!modest) return { message: "No learning areas found — sync curriculum first.", error: true };
    return {
      ...modest,
      message: `Demo seeded for ${primaryGrade} (2026/2027 Term 2 Mid Term) through merit list.`
    };
  }

  const batchId = allBatch.id;
  await openWindow(query, institutionId, batchId, {
    window_start: new Date().toISOString().slice(0, 19).replace("T", " "),
    window_end: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 19).replace("T", " ")
  }, userId);

  const learners = await fetchLearnersForGrade(query, institutionId, "All");
  const demoLearners = learners.slice(0, 24).map((l, i) => ({
    learner_id: l.id,
    learner_name: l.full_name,
    admission_number: l.admission_number,
    grade: l.grade || l.form_name,
    stream: l.stream,
    upi_number: `UPI${1000 + i}`,
    system_number: `SYS${2000 + i}`
  }));
  if (!demoLearners.length) {
    for (let i = 0; i < 12; i++) {
      demoLearners.push({
        learner_id: 91000 + i,
        learner_name: `Demo Learner ${i + 1}`,
        admission_number: `LRN2026${String(i + 1).padStart(4, "0")}`,
        grade: "Grade 8",
        stream: i % 2 ? "North" : "South",
        upi_number: `UPI${1000 + i}`,
        system_number: `SYS${2000 + i}`
      });
    }
  }
  await registerLearners(query, institutionId, { batch_id: batchId, learners: demoLearners, mode: "demo" }, userId);

  const batch = await getBatch(query, institutionId, batchId);
  const las = (batch?.batch_json?.grade_memory?.learning_areas || []).slice(0, 4);
  for (const la of las) {
    const laName = la.learning_area || la.name;
    for (const learner of demoLearners.slice(0, 8)) {
      await saveMarks(query, institutionId, {
        batch_id: batchId,
        learner_id: learner.learner_id,
        learning_area: laName,
        grade: learner.grade,
        stream: learner.stream,
        marks: 40 + Math.floor(Math.random() * 55)
      }, userId);
    }
  }

  await processModeration(query, institutionId, batchId, {}, userId);
  await verifyBatch(query, institutionId, batchId, userId);
  const merit = await generateMeritList(query, institutionId, batchId, userId);

  return {
    batch_id: batchId,
    batch_number: allBatch.batch_number,
    mapping_id: allBatch.mapping_id,
    grade: "All",
    grade_count: allBatch.grade_count || 0,
    nominal_roll_count: demoLearners.length,
    merit_list: merit.list_json,
    message: `Full demo seeded: batch ${allBatch.batch_number}, ${demoLearners.length} learners, marks, moderation, verification, and merit list.`
  };
}

const GRADE1_RE = /^grade\s*1$/i;

function resolveAllBatchEntryGrade(batch = {}, preferred = "") {
  const pref = clean(preferred);
  if (pref && !/^all$/i.test(pref)) return pref;
  const bg = clean(batch?.grade || batch?.batch_json?.grade || "");
  if (bg && !/^all$/i.test(bg)) return bg;
  const bn = String(batch?.batch_number || "");
  if (/-HS-9-/i.test(bn)) return "Grade 9";
  if (/-G1-|\/G1\/|-LP-1-/i.test(bn)) return "Grade 1";
  const catalog = batch?.batch_json?.grades_catalog || [];
  const catalogGrades = catalog.map((g) => clean(g.grade)).filter(Boolean);
  if (catalogGrades.length === 1) return catalogGrades[0];
  const g1 = catalogGrades.find((g) => GRADE1_RE.test(g));
  if (g1) return g1;
  if (catalogGrades.length) return catalogGrades[0];
  return "Grade 1";
}

function learnerRowIsGrade1(row = {}) {
  const g = row.grade || row.form_name || "";
  return gradesEquivalent(g, "Grade 1");
}

function summarizeGrade1CompositeMarks(entryMarks, canonicalLa, streams = []) {
  const aliases = new Set([canonicalLa, ...(SUBJECT_ALIASES[canonicalLa] || [])]);
  if (/english literature/i.test(canonicalLa)) aliases.add("English");
  if (/kiswahili jumla/i.test(canonicalLa)) aliases.add("Kiswahili");
  const streamSet = new Set(streams.map((s) => String(s || "").trim().toLowerCase()).filter(Boolean));
  const rows = (entryMarks || []).filter((row) => {
    const la = clean(row.learning_area);
    const streamOk = !streamSet.size || streamSet.has(String(row.stream || "").trim().toLowerCase());
    if (!streamOk) return false;
    return [...aliases].some((alias) => laKeysMatch(la, alias));
  });
  const learners = new Set(rows.map((r) => Number(r.learner_id)).filter(Boolean));
  const wrongKeyRows = rows.filter((row) => !laKeysMatch(row.learning_area, canonicalLa));
  return {
    canonical_la: canonicalLa,
    streams: streams.length ? streams : ["All"],
    learners_with_marks: learners.size,
    mark_rows: rows.length,
    saved_under_alias_only: wrongKeyRows.length,
    alias_examples: [...new Set(wrongKeyRows.map((r) => r.learning_area))].slice(0, 6)
  };
}

async function auditGrade1MarksReconciliation(query, institutionId, batchId, opts = {}) {
  const targetGrade = clean(opts.grade || "Grade 1");
  if (!GRADE1_RE.test(targetGrade) && !gradesEquivalent(targetGrade, "Grade 1")) {
    return { error: "Audit supports Grade 1 reconciliation only.", status: 400 };
  }
  const bid = Number(batchId || 0);
  if (!bid) return { error: "batch_id required.", status: 400 };

  const batch = await getBatch(query, institutionId, bid);
  if (!batch) return { error: "Batch not found.", status: 404 };

  const gradeWhere = buildGradeJoinWhere("", "Grade 1");
  const gradeWhereNom = buildGradeColumnWhereGradeOnly("c", "Grade 1");
  const gradeWhereLearner = buildGradeColumnWhere("l", "Grade 1");

  const [entryMarks, orphanedMarks, nominalRows, modRows, meritRows] = await Promise.all([
    query(
      `SELECT m.id, m.learner_id, m.learning_area, m.marks, m.special_code, m.status, m.batch_id,
              COALESCE(c.grade, l.grade, l.form_name) AS grade, COALESCE(c.stream, l.stream) AS stream,
              COALESCE(c.learner_name, l.full_name) AS learner_name
       FROM exam_marks_records m
       LEFT JOIN exam_candidate_registrations c
         ON c.institution_id = m.institution_id AND c.batch_id = m.batch_id AND c.learner_id = m.learner_id
       LEFT JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
       WHERE m.institution_id=? AND m.batch_id=?
         ${gradeWhere.sql}`,
      [institutionId, bid, ...gradeWhere.params]
    ).catch(() => []),
    query(
      `SELECT m.id, m.learner_id, m.learning_area, m.marks, m.special_code, m.status, m.batch_id, m.metadata_json,
              COALESCE(l.grade, l.form_name) AS grade, l.stream, l.full_name AS learner_name
       FROM exam_marks_records m
       LEFT JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
       WHERE m.institution_id=? AND m.batch_id=0
         ${gradeWhereLearner.sql}`,
      [institutionId, ...gradeWhereLearner.params]
    ).catch(() => []),
    query(
      `SELECT c.* FROM exam_candidate_registrations c
       WHERE c.institution_id=? AND c.batch_id=?
         ${gradeWhereNom.sql}`,
      [institutionId, bid, ...gradeWhereNom.params]
    ).catch(() => []),
    listModeration(query, institutionId, bid).catch(() => []),
    query(
      `SELECT id, list_json FROM exam_merit_lists WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
      [institutionId, bid]
    ).catch(() => [])
  ]);

  const mod = modRows.find((r) => r.status === "processed" && r.marks_json?.learners?.length)
    || modRows.find((r) => r.marks_json?.learners?.length);
  const modLearners = (mod?.marks_json?.learners || []).filter(learnerRowIsGrade1);
  const meritJson = parseJson(meritRows[0]?.list_json, {});
  const meritLearners = (meritJson.entries || meritJson.learners || []).filter(learnerRowIsGrade1);

  const entryLearnerIds = new Set(entryMarks.map((r) => Number(r.learner_id)).filter(Boolean));
  const modLearnerIds = new Set(modLearners.map((r) => Number(r.learner_id)).filter(Boolean));
  const meritLearnerIds = new Set(meritLearners.map((r) => Number(r.learner_id || r.id)).filter(Boolean));
  const nominalLearnerIds = new Set(nominalRows.map((r) => Number(r.learner_id)).filter(Boolean));

  const missingFromModeration = [...entryLearnerIds].filter((id) => !modLearnerIds.has(id));
  const missingFromMerit = [...entryLearnerIds].filter((id) => !meritLearnerIds.has(id));
  const orphanedForBatch = orphanedMarks.filter((row) => {
    const meta = parseJson(row.metadata_json, {});
    const snap = meta.exam_batch_snapshot || {};
    return Number(snap.detached_from_batch_id || 0) === bid
      || String(snap.batch_number || "") === String(batch.batch_number || "");
  });

  return {
    batch_id: bid,
    batch_number: batch.batch_number,
    grade: "Grade 1",
    institution_id: institutionId,
    composite_totals: {
      English_Literature: summarizeGrade1CompositeMarks(entryMarks, "English Literature", ["Violet", "Orange"]),
      Kiswahili_Jumla: summarizeGrade1CompositeMarks(entryMarks, "Kiswahili Jumla", ["Violet", "Orange"])
    },
    counts: {
      nominal_roll: nominalRows.length,
      marks_entry_rows: entryMarks.length,
      marks_entry_learners: entryLearnerIds.size,
      moderation_learners: modLearnerIds.size,
      merit_learners: meritLearners.length,
      orphaned_marks: orphanedMarks.length,
      orphaned_relinkable: orphanedForBatch.length
    },
    missing_from_moderation: missingFromModeration,
    missing_from_merit: missingFromMerit,
    not_on_nominal_roll: [...entryLearnerIds].filter((id) => !nominalLearnerIds.has(id)),
    orphaned_marks: orphanedForBatch.map((r) => ({
      id: r.id,
      learner_id: r.learner_id,
      learner_name: r.learner_name,
      learning_area: r.learning_area,
      marks: r.marks,
      status: r.status
    })),
    recommendations: [
      missingFromModeration.length ? "Run moderation process (incremental) to rebuild Grade 1 moderation." : null,
      orphanedForBatch.length ? "Run grade1-reconcile/restore to relink detached Grade 1 marks." : null,
      missingFromMerit.length && modLearnerIds.size ? "Regenerate merit list after moderation is current." : null,
      modLearnerIds.size && (!nominalRows.length || !meritLearners.length)
        ? "Run: node scripts/regenerate-merit-from-moderation.js " + bid + " (rebuild nominal roll + merit from moderation JSON)."
        : null
    ].filter(Boolean)
  };
}

async function restoreGrade1MarksVisibility(query, institutionId, batchId, userId, opts = {}) {
  const audit = await auditGrade1MarksReconciliation(query, institutionId, batchId, opts);
  if (audit.error) return audit;

  const bid = Number(batchId || 0);
  const batch = await getBatch(query, institutionId, bid);
  let relinked = 0;
  for (const row of audit.orphaned_marks || []) {
    const markId = Number(row.id || 0);
    if (!markId) continue;
    await query(
      `UPDATE exam_marks_records SET batch_id=?, status=IF(status='archived','entered',status), updated_at=NOW(),
        metadata_json=JSON_REMOVE(COALESCE(metadata_json,'{}'), '$.exam_batch_snapshot')
       WHERE institution_id=? AND id=? AND batch_id=0`,
      [bid, institutionId, markId]
    ).catch(() => null);
    relinked += 1;
  }

  let moderation = null;
  if (opts.reprocess_moderation !== false) {
    const needsReprocess = relinked > 0
      || (audit.missing_from_moderation || []).length
      || (audit.missing_from_merit || []).length
      || (audit.counts?.marks_entry_learners || 0) > (audit.counts?.moderation_learners || 0)
      || opts.force_full;
    if (needsReprocess) {
      const useFull = Boolean(opts.force_full || (audit.missing_from_moderation || []).length);
      moderation = await processModeration(
        query,
        institutionId,
        bid,
        useFull ? {} : { incremental: true },
        userId
      );
    }
  }

  let nominalAdded = 0;
  for (const learnerId of audit.not_on_nominal_roll || []) {
    const learnerRows = await query(
      `SELECT id, full_name, admission_number, grade, form_name, stream FROM learners
       WHERE id=? AND institution_id=? LIMIT 1`,
      [learnerId, institutionId]
    ).catch(() => []);
    const learner = learnerRows[0];
    if (!learner || !learnerRowIsGrade1(learner)) continue;
    const existingNom = await query(
      `SELECT id FROM exam_candidate_registrations
       WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
      [institutionId, bid, learnerId]
    ).catch(() => []);
    if (existingNom[0]?.id) continue;
    await query(
      `INSERT INTO exam_candidate_registrations
       (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        institutionId,
        bid,
        learnerId,
        learner.full_name,
        learner.admission_number,
        learner.grade || learner.form_name,
        learner.stream,
        "registered",
        1
      ]
    ).catch(() => null);
    nominalAdded += 1;
  }

  let merit = null;
  if (opts.regenerate_merit !== false && (moderation || relinked > 0 || nominalAdded > 0)) {
    merit = await generateMeritList(query, institutionId, bid, userId).catch(() => null);
  }

  invalidateModerationListCache(institutionId, bid);
  invalidateMeritReportCache(institutionId, bid);

  return {
    ...audit,
    relinked_marks: relinked,
    nominal_roll_added: nominalAdded,
    moderation,
    merit_regenerated: Boolean(merit?.list_json || merit?.merit_list_id),
    message: [
      relinked ? `Restored ${relinked} detached Grade 1 mark row(s) to batch ${batch?.batch_number || bid}.` : null,
      nominalAdded ? `Added ${nominalAdded} Grade 1 learner(s) to nominal roll.` : null,
      merit ? "Merit list regenerated for Grade 1." : null
    ].filter(Boolean).join(" ") || "Grade 1 marks audit complete — no relinking required."
  };
}

/**
 * Rebuild nominal roll from moderation marks_json and regenerate merit list.
 * Safe for Joel Omino only; filters Grade 1 learners in moderation JSON by default.
 */
async function regenerateMeritFromModeration(query, institutionId, batchId, userId, opts = {}) {
  const bid = Number(batchId || 0);
  if (!bid) return { error: "batch_id required.", status: 400 };

  if (!(await isJoelInstitution(query, institutionId))) {
    return { error: "regenerateMeritFromModeration is limited to Joel Omino (institution 3).", status: 403 };
  }

  const batch = await getBatch(query, institutionId, bid);
  if (!batch) return { error: "Batch not found.", status: 404 };

  const targetGrade = clean(opts.grade || "Grade 1");
  const grade1Only = GRADE1_RE.test(targetGrade) || gradesEquivalent(targetGrade, "Grade 1");

  const modRows = await listModeration(query, institutionId, bid).catch(() => []);
  const mod = modRows.find((r) => r.status === "processed" && r.marks_json?.learners?.length)
    || modRows.find((r) => r.marks_json?.learners?.length);
  if (!mod?.marks_json?.learners?.length) {
    return { error: "No moderation marks_json for this batch.", status: 400 };
  }

  const modLearners = (mod.marks_json.learners || []).filter((row) => {
    if (grade1Only) return learnerRowIsGrade1(row);
    return gradesEquivalent(row.grade || mod.grade, targetGrade);
  });
  if (!modLearners.length) {
    return { error: `No ${targetGrade} learners in moderation JSON.`, status: 400 };
  }

  let sessionId = Number(opts.session_id || 0);
  if (!sessionId) {
    const batchSession = await query(
      `SELECT id FROM exam_planning_sessions
       WHERE institution_id = ? AND academic_year = ? AND term = ?
       ORDER BY id DESC LIMIT 1`,
      [institutionId, batch.academic_year, batch.term]
    ).catch(() => []);
    sessionId = Number(batchSession[0]?.id || 0);
  }
  if (!sessionId) sessionId = 1;

  const existingCount = await query(
    `SELECT COUNT(*) AS c FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=?`,
    [institutionId, bid]
  ).catch(() => [{ c: 0 }]);
  let seq = Number(existingCount[0]?.c || 0) + 1;

  let nominalAdded = 0;
  for (const modRow of modLearners) {
    const learnerId = Number(modRow.learner_id || 0);
    if (!learnerId) continue;

    const existingNom = await query(
      `SELECT id FROM exam_candidate_registrations
       WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
      [institutionId, bid, learnerId]
    ).catch(() => []);
    if (existingNom[0]?.id) continue;

    let learnerName = clean(modRow.learner_name);
    let admissionNumber = clean(modRow.admission_number);
    let grade = clean(modRow.grade || mod.grade || batch.grade);
    let stream = clean(modRow.stream);

    if (!learnerName || !admissionNumber) {
      const learnerRows = await query(
        `SELECT full_name, admission_number, grade, form_name, stream FROM learners
         WHERE id=? AND institution_id=? LIMIT 1`,
        [learnerId, institutionId]
      ).catch(() => []);
      const learner = learnerRows[0];
      if (learner) {
        learnerName = learnerName || clean(learner.full_name);
        admissionNumber = admissionNumber || clean(learner.admission_number);
        grade = grade || clean(learner.grade || learner.form_name);
        stream = stream || clean(learner.stream);
      }
    }

    if (grade1Only && !learnerRowIsGrade1({ grade })) continue;

    const assessmentNumber = modRow.assessment_number
      || `AN/${batch.batch_number}/${String(seq).padStart(4, "0")}`;
    seq += 1;

    await query(
      `INSERT INTO exam_candidate_registrations
       (institution_id, session_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, registered_by, metadata_json)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        institutionId,
        sessionId,
        bid,
        learnerId,
        learnerName || `Learner ${learnerId}`,
        admissionNumber || null,
        grade || targetGrade,
        stream || null,
        "registered",
        userId,
        jsonStr({ source: "regenerate_merit_from_moderation", moderation_id: mod.id || null })
      ]
    ).catch(() => null);
    nominalAdded += 1;
  }

  const merit = await generateMeritList(query, institutionId, bid, userId).catch((err) => ({
    error: err?.message || "Merit generation failed."
  }));
  if (merit?.error) {
    return {
      batch_id: bid,
      batch_number: batch.batch_number,
      nominal_roll_added: nominalAdded,
      moderation_learners: modLearners.length,
      error: merit.error,
      status: 500
    };
  }

  invalidateModerationListCache(institutionId, bid);
  invalidateMeritReportCache(institutionId, bid);

  const audit = await auditGrade1MarksReconciliation(query, institutionId, bid, opts);

  return {
    ...audit,
    nominal_roll_added: nominalAdded,
    moderation_learners: modLearners.length,
    merit_regenerated: Boolean(merit?.list_json || merit?.merit_list_id),
    message: [
      `Rebuilt nominal roll from moderation (+${nominalAdded} Grade 1 registration(s)).`,
      merit?.list_json ? `Merit list regenerated for batch ${batch.batch_number}.` : null
    ].filter(Boolean).join(" ")
  };
}

module.exports = {
  getCurriculumContext,
  listMappings,
  saveMapping,
  verifyMapping,
  confirmMapping,
  deleteMapping,
  generateBatchNumber,
  generateManualBatch,
  listStreamsForGrade,
  listBatches,
  getBatch,
  updateBatch,
  archiveBatch,
  restoreBatch,
  activateBatch,
  deactivateBatch,
  deleteBatch,
  batchHasRelatedRecords,
  countBatchRelatedRecords,
  listTimetables,
  saveTimetable,
  deleteTimetable,
  listWorkflowTeachers,
  listWorkflowTeachersGrouped,
  listWorkflowTeachersEnriched,
  loadClassTeacherMap,
  isLowerPrimaryGrade,
  autoGenerateExamTimetable,
  buildDemoSeatGrid,
  listRoomSeating,
  saveRoomSeating,
  listMarkingAuth,
  saveMarkingAuth,
  deleteMarkingAuth,
  listEntryAuth,
  filterAuthsForUser,
  userIsMarksEntryAdmin,
  saveEntryAuth,
  saveEntryAuthBulk,
  deleteEntryAuth,
  checkMarksEntryAuth,
  openWindow,
  closeWindow,
  extendWindow,
  registerLearners,
  listNominalRoll,
  buildNominalRollGroupedSections,
  buildNominalRollPdfExport,
  removeNominalRollLearner,
  updateNominalRollLearner,
  syncMarksEntryLearnerName,
  purgeLearnerFromBatchExam,
  excludeLearnerFromMeritList,
  includeLearnerInMeritList,
  saveMarks,
  saveMarksBulk,
  listMarksForEntry,
  listMarksEntryTrail,
  listModeration,
  processModeration,
  amendModerationMark,
  bulkAmendModerationMarks,
  revertModerationMark,
  getBatchWorkflowStatus,
  verifyBatch,
  generateMeritList,
  getMeritList,
  buildMeritSnapshot,
  invalidateMeritSnapshotCache,
  listMalpractice,
  createMalpractice,
  updateMalpractice,
  deleteMalpractice,
  getRegistrationWindow,
  listRegistrationWindows,
  listOpenRegistrationBanners,
  listOpenEntryBanners,
  listSavedEntryBanners,
  saveEntryAuthBatchDates,
  notifyEntryAuthUsers,
  deliverEntryWindowOpenedBroadcast,
  deliverEntryWindowClosedBroadcast,
  deliverEntryWindowDeadlineReminder,
  processMarksEntryDeadlineReminders,
  startMarksEntryDeadlineReminderScheduler,
  deliverMarksEntryWindowLeadershipReminder,
  listAllInstitutionUserEmails,
  listInstitutionLeadershipEmails,
  listMarksEntryWindowReminderRecipients,
  deliverMarksEntrySessionScript,
  getMarksEntrySessionScriptPrint,
  deleteRegistrationWindow,
  listMappedExams,
  queueExamGeneration,
  queueExamGenerationAll,
  fetchLearnersForGrade,
  fetchLearnersRegisterEnrollment,
  fetchLearnersForUserScope,
  resolveLearnerScopeGrades,
  resolveAllBatchEntryGrade,
  auditGrade1MarksReconciliation,
  restoreGrade1MarksVisibility,
  regenerateMeritFromModeration,
  seedDemoData
};
