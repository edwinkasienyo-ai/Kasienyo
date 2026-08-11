"use strict";

const { query } = require("../../config/db");
const { buildGradeColumnWhereGradeOnly } = require("../../utils/gradeLabels");
const { fetchScopedMarks } = require("./scopedMarksService");
const { runAutomaticGrading } = require("./automaticGradingService");
const aaCatalog = require("./assessmentAcademicCatalogService");
const examWorkflow = require("../examWorkflowPipelineService");
const { band8FromPct } = require("./grading/cbcGradingEngine");
const batchFmt = require("../../utils/batchNumberFormat");
const { filterCanonicalBatches } = require("./canonicalBatchFilter");
const batchScopeSvc = require("./examBatchScopeService");

function gradeSortKey(label = "") {
  const g = String(label || "").trim();
  const m = g.match(/(\d+)/);
  if (m) return -Number(m[1]);
  if (/^pp\s*1$/i.test(g)) return -1;
  if (/^pp\s*2$/i.test(g)) return -2;
  return g.toLowerCase();
}

function sortGradesDesc(rows = []) {
  return [...rows].sort((a, b) => {
    const ka = gradeSortKey(a.grade);
    const kb = gradeSortKey(b.grade);
    if (ka !== kb) return ka - kb;
    return String(a.grade || "").localeCompare(String(b.grade || ""));
  });
}

function resolveLaLevelMap(institutionId, dbQuery) {
  const { CBC_LEVELS } = require("../../config/constants");
  const cbcLibrary = require("../../config/cbcLibrary");
  return aaCatalog.getInstitutionMeta(dbQuery, institutionId).then((inst) => {
    const levelKeys = cbcLibrary.getCbcLevelKeysForInstitutionLevelCode(inst.institution_level_code) || [];
    const levels = (CBC_LEVELS || []).filter((level) => !levelKeys.length || levelKeys.includes(level.key));
    const map = new Map();
    for (const level of levels) {
      for (const la of level.learningAreas || []) {
        map.set(String(la).trim().toLowerCase(), { level_key: level.key, level_label: level.label });
      }
    }
    return { map, levels: levels.map((l) => ({ key: l.key, label: l.label })) };
  });
}

async function enrichBatchCounts(q, institutionId, batches) {
  const ids = batches.map((b) => Number(b.id)).filter(Boolean);
  if (!ids.length) return batches;

  const placeholders = ids.map(() => "?").join(",");
  const [regRows, markRows] = await Promise.all([
    q(
      `SELECT batch_id, COUNT(*) AS c
       FROM exam_candidate_registrations
       WHERE institution_id = ? AND batch_id IN (${placeholders})
         AND LOWER(TRIM(COALESCE(status, ''))) IN ('registered', 'active', 'confirmed')
       GROUP BY batch_id`,
      [institutionId, ...ids]
    ).catch(() => []),
    q(
      `SELECT batch_id, COUNT(DISTINCT learner_id) AS c
       FROM exam_marks_records
       WHERE institution_id = ? AND batch_id IN (${placeholders})
       GROUP BY batch_id`,
      [institutionId, ...ids]
    ).catch(() => [])
  ]);

  const regMap = new Map(regRows.map((r) => [Number(r.batch_id), Number(r.c || 0)]));
  const markMap = new Map(markRows.map((r) => [Number(r.batch_id), Number(r.c || 0)]));

  return batches.map((b) => ({
    ...b,
    registrations: regMap.get(Number(b.id)) || 0,
    learners_with_marks: markMap.get(Number(b.id)) || 0
  }));
}

function scoreBatchForDefault(batch) {
  let score = 0;
  const num = String(batch.batch_number || "");
  if (/ET-SEL/i.test(num)) score += 100000;
  if (/ET-ALL/i.test(num)) score += 50000;
  if (String(batch.status || "").toLowerCase() === "active") score += 1000;
  score += Number(batch.learners_with_marks || 0) * 10;
  score += Number(batch.registrations || 0) * 5;
  score += Number(batch.id || 0);
  return score;
}

function sessionMatches(filterSession, batchSession) {
  const f = String(filterSession || "").trim().toLowerCase();
  const b = String(batchSession || "").trim().toLowerCase();
  if (!f || !b) return true;
  if (f === b) return true;
  if (f.includes("end") && f.includes("summative") && (b.includes("end term") || b === "end term 2")) return true;
  if (f === "end term 2" && b.includes("end term")) return true;
  if (f === "end term" && b.includes("end term")) return true;
  if (f.includes("head start") && b.includes("head start")) return true;
  if (f.includes("mid term") && b.includes("mid term")) return true;
  return false;
}

async function listBatches(dbQuery, institutionId, filters = {}) {
  const q = dbQuery || query;
  const skipEnrich = ["1", "true", "yes"].includes(String(filters.skip_enrich || filters.fast || "").toLowerCase());
  const includeInactive = String(filters.batch_status || "").toLowerCase() === "inactive";
  const activeOnly = String(filters.batch_status || "").toLowerCase() === "active";
  const rows = await examWorkflow
    .listBatches(q, institutionId, {
      include_inactive: includeInactive || !activeOnly ? "1" : "0",
      status: activeOnly ? "active" : includeInactive ? "inactive" : undefined,
      include_workflow: "0"
    })
    .catch(() => []);

  let mapped = rows.map((r) => ({
    id: r.id,
    batch_number: r.batch_number,
    academic_year: r.academic_year || "",
    term: r.term || "",
    exam_session: r.exam_session || "",
    grade: r.grade || "",
    status: r.status || "",
    batch_json: r.batch_json
  }));

  const acYear = String(filters.academic_year || "").trim();
  const term = String(filters.term || "").trim();
  const session = String(filters.exam_session || "").trim();
  if (acYear) mapped = mapped.filter((b) => String(b.academic_year || "") === acYear);
  if (term) mapped = mapped.filter((b) => String(b.term || "") === term);
  if (session) mapped = mapped.filter((b) => sessionMatches(session, b.exam_session));

  mapped.sort((a, b) => {
    const sa = String(a.status || "").toLowerCase() === "active" ? 0 : 1;
    const sb = String(b.status || "").toLowerCase() === "active" ? 0 : 1;
    if (sa !== sb) return sa - sb;
    const la = batchFmt.extractSerialLetter({ batch_number: a.batch_number }) || "ZZZ";
    const lb = batchFmt.extractSerialLetter({ batch_number: b.batch_number }) || "ZZZ";
    const byLetter = batchFmt.compareBatchLetters(la, lb);
    if (byLetter !== 0) return byLetter;
    return String(a.batch_number || "").localeCompare(String(b.batch_number || ""));
  });

  mapped = filterCanonicalBatches(institutionId, mapped);

  if (skipEnrich) {
    return mapped.map((b) => ({ ...b, registrations: 0, learners_with_marks: 0 }));
  }
  return enrichBatchCounts(q, institutionId, mapped);
}

function pickPreferredFromBatches(batches = []) {
  if (!batches.length) {
    return { batch_id: 0, grade: "", batch_number: "", batches: [] };
  }
  const ranked = [...batches].sort((a, b) => scoreBatchForDefault(b) - scoreBatchForDefault(a));
  const best = ranked[0];
  const gradeHint = String(best.grade || "").trim();
  return {
    batch_id: Number(best.id),
    batch_number: best.batch_number || "",
    grade: gradeHint && !/^selected$/i.test(gradeHint) && !/^all$/i.test(gradeHint) ? gradeHint : "",
    batches: ranked
  };
}

async function resolvePreferredScope(dbQuery, institutionId, preloadedBatches = null) {
  const batches = Array.isArray(preloadedBatches) ? preloadedBatches : await listBatches(dbQuery, institutionId);
  if (!batches.length) {
    return { batch_id: 0, grade: "", batch_number: "", batches: [] };
  }

  const ranked = [...batches].sort((a, b) => scoreBatchForDefault(b) - scoreBatchForDefault(a));
  const best = ranked[0];
  let grade = pickPreferredFromBatches(batches).grade;
  if (!grade) {
    const grades = await listGradesForBatch(dbQuery, institutionId, best.id);
    grade = grades[0]?.grade || "";
  }

  return {
    batch_id: Number(best.id),
    batch_number: best.batch_number || "",
    grade,
    batches: ranked
  };
}

async function listGradesForBatch(dbQuery, institutionId, batchId) {
  const q = dbQuery || query;
  const batchScopeSvc = require("./examBatchScopeService");
  const byGrade = new Map();

  function upsert(grade, patch = {}) {
    const label = String(grade || "").trim();
    if (!label || /^selected$/i.test(label)) return;
    const prev = byGrade.get(label) || { grade: label, count: 0, marks_learners: 0, source: "merged" };
    byGrade.set(label, { ...prev, ...patch, grade: label });
  }

  const scopeGrades = await batchScopeSvc.listBatchScopeGrades(q, batchId).catch(() => []);
  for (const grade of scopeGrades) upsert(grade, { source: "exam_batch_scope" });

  const fromReg = await q(
    `SELECT TRIM(grade) AS grade, COUNT(*) AS c
     FROM exam_candidate_registrations
     WHERE institution_id = ? AND batch_id = ?
       AND LOWER(TRIM(COALESCE(status, ''))) IN ('registered', 'active', 'confirmed')
       AND TRIM(COALESCE(grade, '')) != ''
     GROUP BY TRIM(grade)`,
    [institutionId, batchId]
  ).catch(() => []);
  for (const r of fromReg) upsert(r.grade, { count: Number(r.c || 0), source: "registrations" });

  const fromMarks = await q(
    `SELECT TRIM(COALESCE(NULLIF(TRIM(c.grade), ''), NULLIF(TRIM(l.grade), ''), l.form_name, '')) AS grade,
            COUNT(DISTINCT m.learner_id) AS marks_learners
     FROM exam_marks_records m
     INNER JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     LEFT JOIN exam_candidate_registrations c
       ON c.institution_id = m.institution_id AND c.batch_id = m.batch_id AND c.learner_id = m.learner_id
     WHERE m.institution_id = ? AND m.batch_id = ?
       AND TRIM(COALESCE(NULLIF(TRIM(c.grade), ''), NULLIF(TRIM(l.grade), ''), l.form_name, '')) != ''
     GROUP BY TRIM(COALESCE(NULLIF(TRIM(c.grade), ''), NULLIF(TRIM(l.grade), ''), l.form_name, ''))`,
    [institutionId, batchId]
  ).catch(() => []);
  for (const r of fromMarks) {
    upsert(r.grade, {
      marks_learners: Number(r.marks_learners || 0),
      count: Math.max(byGrade.get(r.grade)?.count || 0, Number(r.marks_learners || 0))
    });
  }

  if (!byGrade.size) {
    const [batchRow] = await q(
      `SELECT grade, batch_json FROM exam_batch_numbers WHERE institution_id = ? AND id = ? LIMIT 1`,
      [institutionId, batchId]
    ).catch(() => []);
    const bj = batchRow?.batch_json || {};
    const selected = bj.selected_grades || bj.grades || bj.grades_catalog || [];
    if (Array.isArray(selected)) {
      for (const g of selected) {
        const label = typeof g === "string" ? g : g.grade || g.label || "";
        upsert(label, { source: "batch_json" });
      }
    }
    const batchGrade = String(batchRow?.grade || "").trim();
    if (batchGrade && !/^selected$/i.test(batchGrade) && !/^all$/i.test(batchGrade)) {
      upsert(batchGrade, { source: "batch_record" });
    }
  }

  return sortGradesDesc([...byGrade.values()]);
}

async function listStreamsForBatchGrade(dbQuery, institutionId, batchId, grade) {
  const q = dbQuery || query;
  const params = [institutionId, batchId];
  let sql = `
    SELECT TRIM(COALESCE(stream, '')) AS stream, COUNT(*) AS c
    FROM exam_candidate_registrations
    WHERE institution_id = ? AND batch_id = ?
      AND LOWER(TRIM(COALESCE(status, ''))) IN ('registered', 'active', 'confirmed')`;
  const gradeLabel = String(grade || "").trim();
  if (gradeLabel && !/^all$/i.test(gradeLabel)) {
    const gw = buildGradeColumnWhereGradeOnly("", gradeLabel);
    sql += gw.sql;
    params.push(...gw.params);
  }
  sql += ` GROUP BY TRIM(COALESCE(stream, '')) HAVING TRIM(COALESCE(stream, '')) != '' ORDER BY c DESC, stream ASC`;
  const rows = await q(sql, params).catch(() => []);
  return rows.map((r) => ({ stream: r.stream, count: Number(r.c || 0) }));
}

async function getCatalogMeta(dbQuery, institutionId) {
  const catalog = await aaCatalog.getBatchGenerationCatalog(dbQuery || query, institutionId);
  return {
    academic_years: catalog.academic_years,
    terms: catalog.terms,
    exam_sessions: catalog.exam_sessions,
    grades: catalog.institution_grades,
    grade_options: catalog.grades,
    defaults: catalog.defaults,
    institution_level_code: catalog.institution_level_code,
    source: catalog.source
  };
}

async function buildMeanPerGradeBlocks(dbQuery, institutionId, batchId, stream = "") {
  const grades = await listGradesForBatch(dbQuery, institutionId, batchId);
  const blocks = [];
  for (const row of grades) {
    const scoped = await fetchScopedMarks(dbQuery, {
      institutionId,
      batchId,
      grade: row.grade,
      stream,
      onlyWithMarks: false
    });
    let entered = 0;
    let fullMarks = 0;
    let incompleteMarks = 0;
    let markSum = 0;
    let markCount = 0;
    const laCount = scoped.learningAreas.length || 1;
    for (const learner of scoped.learners) {
      const filled = Object.values(learner.marks || {}).filter((val) => {
        if (val == null || val === "" || val === "—" || val === "-") return false;
        const s = String(val).trim().toUpperCase();
        if (s === "X" || s === "Y" || s === "I") return true;
        return Number.isFinite(Number(val)) && Number(val) !== 0;
      }).length;
      if (filled > 0) entered += 1;
      if (filled >= laCount && laCount > 0) fullMarks += 1;
      else if (filled > 0) incompleteMarks += 1;
      for (const val of Object.values(learner.marks || {})) {
        const n = Number(val);
        if (Number.isFinite(n)) {
          markSum += n;
          markCount += 1;
        }
      }
    }
    blocks.push({
      grade: row.grade,
      mean: markCount ? Math.round((markSum / markCount) * 10) / 10 : null,
      registered: scoped.learners.length,
      full_marks: fullMarks,
      incomplete: incompleteMarks,
      marks_learners: row.marks_learners || entered
    });
  }
  return blocks;
}

async function resolveBatchScopeLearningAreas(dbQuery, institutionId, batchId, gradeFilter = "") {
  const scopeRows = await batchScopeSvc.listBatchScope(dbQuery, institutionId, batchId, gradeFilter);
  const las = new Set();
  for (const r of scopeRows) {
    const la = String(r.learning_area || "").trim();
    if (la) las.add(la);
  }
  if (las.size) return [...las];
  const grades = gradeFilter
    ? [{ grade: gradeFilter }]
    : await listGradesForBatch(dbQuery, institutionId, batchId);
  for (const g of grades) {
    for (const la of aaCatalog.comprehensiveGradeLearningAreas(g.grade)) {
      if (la) las.add(la);
    }
  }
  return [...las];
}

async function getPerformanceSummary(dbQuery, scope = {}) {
  const { institutionId, batchId, grade, stream = "" } = scope;
  const gradeLabel = String(grade || "").trim();
  const allGrades = !gradeLabel || /^all$/i.test(gradeLabel) || gradeLabel === "__ALL__";
  const allRegistered = await fetchScopedMarks(dbQuery, {
    institutionId,
    batchId,
    grade: allGrades ? "All" : gradeLabel,
    stream,
    onlyWithMarks: false
  });
  const learningAreas = allRegistered.learningAreas.length ? allRegistered.learningAreas : [];
  const scopeLearningAreas = await resolveBatchScopeLearningAreas(
    dbQuery,
    institutionId,
    batchId,
    allGrades ? "" : gradeLabel
  );
  const allScopeLas = [...new Set([...learningAreas, ...scopeLearningAreas])].filter(Boolean);
  const laCount = allScopeLas.length || learningAreas.length || 1;
  const { map: laLevelMap, levels: cbcLevels } = await resolveLaLevelMap(institutionId, dbQuery).catch(() => ({
    map: new Map(),
    levels: []
  }));

  function learnerFilledCount(learner) {
    return Object.values(learner.marks || {}).filter((val) => {
      if (val == null || val === "" || val === "—" || val === "-") return false;
      const s = String(val).trim().toUpperCase();
      if (s === "X" || s === "Y" || s === "I") return true;
      return Number.isFinite(Number(val)) && Number(val) !== 0;
    }).length;
  }

  const registered = allRegistered.learners.length;
  let fullMarks = 0;
  let incompleteMarks = 0;
  let entered = 0;
  let markSum = 0;
  let markCount = 0;
  const streamBuckets = new Map();
  const laBuckets = new Map();

  for (const learner of allRegistered.learners) {
    const filled = learnerFilledCount(learner);
    if (filled > 0) entered += 1;
    if (filled >= laCount && laCount > 0) fullMarks += 1;
    else if (filled > 0) incompleteMarks += 1;

    const streamKey = String(learner.stream || "—").trim() || "—";
    if (!streamBuckets.has(streamKey)) streamBuckets.set(streamKey, { sum: 0, count: 0, learners: 0 });
    const sb = streamBuckets.get(streamKey);
    sb.learners += 1;

    for (const [la, val] of Object.entries(learner.marks || {})) {
      const n = Number(val);
      if (Number.isFinite(n)) {
        markSum += n;
        markCount += 1;
        sb.sum += n;
        sb.count += 1;
        if (!laBuckets.has(la)) laBuckets.set(la, { sum: 0, count: 0 });
        const lb = laBuckets.get(la);
        lb.sum += n;
        lb.count += 1;
      }
    }
  }

  const completionPct = registered ? Math.round((entered / registered) * 1000) / 10 : 0;
  const meanMark = markCount ? Math.round((markSum / markCount) * 10) / 10 : null;
  const institutionMean = meanMark;

  const meanPerStream = [...streamBuckets.entries()]
    .map(([streamName, stats]) => ({
      stream: streamName,
      mean: stats.count ? Math.round((stats.sum / stats.count) * 10) / 10 : null,
      learners: stats.learners
    }))
    .sort((a, b) => a.stream.localeCompare(b.stream));

  const meanPerLearningArea = allScopeLas
    .map((la) => {
      const stats = laBuckets.get(la) || { sum: 0, count: 0 };
      const mean = stats.count ? Math.round((stats.sum / stats.count) * 10) / 10 : null;
      const band = mean != null ? band8FromPct(mean) : { code: "—", score: 0, label: "No score" };
      const levelMeta = laLevelMap.get(String(la).trim().toLowerCase()) || { level_key: "other", level_label: "Other" };
      return {
        learning_area: la,
        mean,
        entries: stats.count,
        ee_code: band.code,
        points: band.score,
        level_key: levelMeta.level_key,
        level_label: levelMeta.level_label
      };
    })
    .sort((a, b) => a.learning_area.localeCompare(b.learning_area));

  const meanPerLearningAreaByLevel = cbcLevels
    .slice()
    .sort((a, b) => {
      const order = ["junior-secondary", "upper-primary", "lower-primary", "pre-primary", "other"];
      return order.indexOf(a.key) - order.indexOf(b.key);
    })
    .map((level) => ({
      level_key: level.key,
      level_label: level.label,
      learning_areas: meanPerLearningArea.filter((row) => row.level_key === level.key)
    }))
    .filter((block) => block.learning_areas.length);

  const otherLa = meanPerLearningArea.filter((row) => row.level_key === "other");
  if (otherLa.length) {
    meanPerLearningAreaByLevel.push({ level_key: "other", level_label: "Other", learning_areas: otherLa });
  }

  let top_3_overall = [];
  let top_3_per_grade = {};
  let top_3_per_stream = {};
  let top_3_per_grade_stream = {};
  let performance_by_grade = [];
  let batch_meta = null;
  let institution_meta = null;

  try {
    const batchRows = await (dbQuery || query)(
      `SELECT id, batch_number, academic_year, term, exam_session, grade, status
       FROM exam_batch_numbers WHERE institution_id=? AND id=? LIMIT 1`,
      [institutionId, batchId]
    );
    batch_meta = batchRows[0] || null;
  } catch (_) { /* skip */ }

  try {
    const instRows = await (dbQuery || query)(
      `SELECT id, institution_name, institution_code, phone, email, address, logo_file_path
       FROM institutions WHERE id=? LIMIT 1`,
      [institutionId]
    );
    institution_meta = instRows[0] || null;
  } catch (_) { /* skip */ }

  if (entered > 0) {
    try {
      const grading = await runAutomaticGrading(dbQuery || query, {
        institutionId,
        batchId,
        grade: allGrades ? "" : gradeLabel,
        stream
      });
      const ranked = [...(grading.learners || [])].sort((a, b) => (a.rank || 999) - (b.rank || 999));
      const mapLearner = (l) => ({
        rank: l.rank,
        learner_id: l.learner_id,
        full_name: l.full_name,
        admission_number: l.admission_number,
        stream: l.stream || "—",
        mean: l.mean ?? l._gradeResult?.meanScore ?? l._gradeResult?.meanPct ?? null,
        total: l.total ?? l._gradeResult?.totalScore ?? l._gradeResult?.grandTotal ?? null,
        grade_label: l.overall ?? l._gradeResult?.overallGrade ?? l._gradeResult?.overallBand?.code ?? null
      });
      top_3_overall = ranked.slice(0, 3).map(mapLearner);
      const byGrade = new Map();
      const byStream = new Map();
      const byGradeStream = new Map();
      for (const row of ranked) {
        const gr = String(row.grade || row._gradeResult?.gradeLabel || "—").trim() || "—";
        if (!byGrade.has(gr)) byGrade.set(gr, []);
        byGrade.get(gr).push(row);
        const st = String(row.stream || "—").trim() || "—";
        if (!byStream.has(st)) byStream.set(st, []);
        byStream.get(st).push(row);
        const gsKey = `${gr}|${st}`;
        if (!byGradeStream.has(gsKey)) byGradeStream.set(gsKey, []);
        byGradeStream.get(gsKey).push(row);
      }
      for (const [gr, list] of byGrade) {
        top_3_per_grade[gr] = list.slice(0, 3).map(mapLearner);
      }
      for (const [st, list] of byStream) {
        top_3_per_stream[st] = list.slice(0, 3).map(mapLearner);
      }
      for (const [gsKey, list] of byGradeStream) {
        const [gr, st] = gsKey.split("|");
        if (!top_3_per_grade_stream[gr]) top_3_per_grade_stream[gr] = {};
        top_3_per_grade_stream[gr][st] = list.slice(0, 3).map(mapLearner);
      }
    } catch (_) { /* grading optional */ }
  }

  if (allGrades) {
    const gradeRows = await listGradesForBatch(dbQuery, institutionId, batchId);
    performance_by_grade = [];
    for (const gr of gradeRows) {
      const scoped = await fetchScopedMarks(dbQuery, {
        institutionId,
        batchId,
        grade: gr.grade,
        stream,
        onlyWithMarks: false
      });
      const laBucketsGrade = new Map();
      const streamBucketsGrade = new Map();
      let enteredG = 0;
      let markSumG = 0;
      let markCountG = 0;
      const laCountG = scoped.learningAreas.length || 1;
      for (const learner of scoped.learners) {
        const filled = learnerFilledCount(learner);
        if (filled > 0) enteredG += 1;
        const stKey = String(learner.stream || "—").trim() || "—";
        if (!streamBucketsGrade.has(stKey)) streamBucketsGrade.set(stKey, { sum: 0, count: 0, learners: 0 });
        const sbG = streamBucketsGrade.get(stKey);
        sbG.learners += 1;
        for (const [la, val] of Object.entries(learner.marks || {})) {
          const n = Number(val);
          if (Number.isFinite(n)) {
            markSumG += n;
            markCountG += 1;
            sbG.sum += n;
            sbG.count += 1;
            if (!laBucketsGrade.has(la)) laBucketsGrade.set(la, { sum: 0, count: 0 });
            const lbG = laBucketsGrade.get(la);
            lbG.sum += n;
            lbG.count += 1;
          }
        }
      }
      const gradeScopeLas = await resolveBatchScopeLearningAreas(dbQuery, institutionId, batchId, gr.grade);
      const meanPerLaGrade = gradeScopeLas
        .map((la) => {
          const stats = laBucketsGrade.get(la) || { sum: 0, count: 0 };
          return {
            learning_area: la,
            mean: stats.count ? Math.round((stats.sum / stats.count) * 10) / 10 : null,
            entries: stats.count
          };
        })
        .sort((a, b) => a.learning_area.localeCompare(b.learning_area));
      const meanPerStreamGrade = [...streamBucketsGrade.entries()]
        .map(([streamName, stats]) => ({
          stream: streamName,
          mean: stats.count ? Math.round((stats.sum / stats.count) * 10) / 10 : null,
          learners: stats.learners
        }))
        .sort((a, b) => a.stream.localeCompare(b.stream));
      performance_by_grade.push({
        grade: gr.grade,
        registered: scoped.learners.length,
        entered: enteredG,
        mean: markCountG ? Math.round((markSumG / markCountG) * 10) / 10 : null,
        mean_per_learning_area: meanPerLaGrade,
        mean_per_stream: meanPerStreamGrade,
        top_3: top_3_per_grade[gr.grade] || [],
        top_3_per_stream: top_3_per_grade_stream[gr.grade] || {}
      });
    }
    performance_by_grade = sortGradesDesc(performance_by_grade);
  }

  return {
    registered_learners: registered,
    learners_with_marks: entered,
    learners_with_full_marks: fullMarks,
    learners_with_incomplete_marks: incompleteMarks,
    marks_completion_pct: completionPct,
    mean_mark: meanMark,
    institution_mean: institutionMean,
    mean_per_grade: gradeLabel && !allGrades
      ? [{ grade: gradeLabel, mean: meanMark, registered, full_marks: fullMarks, incomplete: incompleteMarks }]
      : await buildMeanPerGradeBlocks(dbQuery, institutionId, batchId, stream),
    mean_per_stream: meanPerStream,
    mean_per_learning_area: meanPerLearningArea,
    mean_per_learning_area_by_level: meanPerLearningAreaByLevel,
    learning_area_count: learningAreas.length,
    learning_areas: learningAreas.slice(0, 24),
    top_3_overall,
    top_3_per_grade,
    top_3_per_stream,
    top_3_per_grade_stream,
    performance_by_grade,
    batch_meta,
    institution_meta,
    batch_id: batchId,
    grade: allGrades ? "All" : gradeLabel,
    stream: stream || "All"
  };
}

module.exports = {
  listBatches,
  listGradesForBatch,
  listStreamsForBatchGrade,
  getCatalogMeta,
  getPerformanceSummary,
  resolvePreferredScope,
  pickPreferredFromBatches,
  enrichBatchCounts
};
