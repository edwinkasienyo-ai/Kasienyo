"use strict";

/**
 * Spec v2 Section 9 — merit analysis enhancements (growth, strands, correlation, narratives).
 */

const {
  bandFromPct,
  learningAreasForGrade,
  band8FromPct
} = require("./institutionMeritReportService");
const { gradeMeanFromLearnerPcts, roundDisplayPct, meritRemarkFromPl } = require("./meritListCalculationService");

function clean(v) {
  return String(v ?? "").trim();
}

function gradeNum(grade) {
  const m = String(grade || "").match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

function isNumericMark(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0;
}

function parseJson(raw, fallback = {}) {
  if (!raw) return fallback;
  if (typeof raw === "object") return raw;
  try { return JSON.parse(raw); } catch (_) { return fallback; }
}

function bandLabelFromPct(pct) {
  const b = bandFromPct(Number(pct));
  return { EE: "Exceeding Expectation", ME: "Meeting Expectation", AE: "Approaching Expectation", BE: "Below Expectation" }[b] || b;
}

async function loadHistoricalBatchRows(query, institutionId, currentBatchId, limit = 5) {
  const rows = await query(
    `SELECT b.id, b.batch_number, b.exam_session, b.term, b.academic_year, b.created_at,
            m.marks_json
     FROM exam_batch_numbers b
     LEFT JOIN exam_moderation_batches m
       ON m.institution_id = b.institution_id AND m.batch_id = b.id
       AND m.id = (SELECT MAX(m2.id) FROM exam_moderation_batches m2
                   WHERE m2.institution_id = b.institution_id AND m2.batch_id = b.id)
     WHERE b.institution_id = ?
       AND b.id <= ?
       AND m.marks_json IS NOT NULL
     ORDER BY b.id DESC
     LIMIT ?`,
    [institutionId, currentBatchId || 999999999, limit]
  ).catch(() => []);
  return rows.reverse();
}

function meanPctForGradeFromModeration(marksJson, gradeFilter) {
  const json = parseJson(marksJson, {});
  const learners = Array.isArray(json.learners) ? json.learners : [];
  const pcts = learners
    .filter((l) => !gradeFilter || clean(l.grade) === clean(gradeFilter))
    .map((l) => Number(l.percentage ?? l.mean))
    .filter((n) => Number.isFinite(n) && n > 0);
  return gradeMeanFromLearnerPcts(pcts);
}

function buildGrowthTracking(historicalRows, gradeFilter) {
  return historicalRows.map((row) => {
    const mean = meanPctForGradeFromModeration(row.marks_json, gradeFilter);
    return {
      batch_number: row.batch_number,
      exam_type: row.exam_session || row.exam_type,
      term: row.term,
      academic_year: row.academic_year,
      mean_pct: mean,
      label: `${row.batch_number || ""} (${row.exam_session || "Exam"})`
    };
  }).filter((r) => r.mean_pct != null);
}

async function loadCurriculumStrands(query, institutionId, grade) {
  const rows = await query(
    `SELECT DISTINCT learning_area, strand
     FROM cbc_curriculum_entries
     WHERE institution_id = ? AND grade = ?
       AND strand IS NOT NULL AND TRIM(strand) <> '' AND TRIM(strand) <> '—'
     ORDER BY learning_area, strand`,
    [institutionId, grade]
  ).catch(() => []);
  const byLa = new Map();
  rows.forEach((r) => {
    const la = clean(r.learning_area);
    if (!la) return;
    if (!byLa.has(la)) byLa.set(la, []);
    const strand = clean(r.strand);
    if (strand && !byLa.get(la).includes(strand)) byLa.get(la).push(strand);
  });
  return byLa;
}

function laKeyMatch(a, b) {
  return clean(a).toLowerCase() === clean(b).toLowerCase()
    || clean(a).toLowerCase().includes(clean(b).toLowerCase())
    || clean(b).toLowerCase().includes(clean(a).toLowerCase());
}

function buildStrandCompetencySummary(grade, learnerRows, laMeans, strandMap) {
  const results = [];
  strandMap.forEach((strands, la) => {
    const laMeanRow = (laMeans || []).find((x) => laKeyMatch(x.name || x.learning_area, la));
    const mean = laMeanRow?.schoolMean != null ? Number(laMeanRow.schoolMean) : null;
    const band = mean != null ? bandFromPct(mean) : null;
    const pctBelow = mean != null && mean < 50 ? Math.round((50 - mean) * 2) : 0;
    strands.forEach((strand) => {
      results.push({
        grade,
        learning_area: la,
        strand,
        mean_pct: mean,
        band,
        band_label: mean != null ? bandLabelFromPct(mean) : "—",
        aggregate_note: mean != null
          ? `${pctBelow > 0 ? "Approximately " + Math.min(100, pctBelow + 20) + "% of " + grade + " learners may need support in" : "Majority of " + grade + " learners are on track in"} '${strand}' (${la}).`
          : "Insufficient marks data for strand analysis."
      });
    });
  });
  return results.slice(0, 40);
}

function pearsonCorrelation(xs, ys) {
  if (xs.length < 3 || ys.length < 3 || xs.length !== ys.length) return null;
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i += 1) {
    const x = xs[i] - mx;
    const y = ys[i] - my;
    num += x * y;
    dx += x * x;
    dy += y * y;
  }
  const den = Math.sqrt(dx * dy);
  if (!den) return null;
  return roundDisplayPct(num / den);
}

function buildSubjectPairCorrelation(grade, learnerRows, getLaMark) {
  const las = learningAreasForGrade(grade);
  const pairs = [];
  for (let i = 0; i < las.length; i += 1) {
    for (let j = i + 1; j < las.length; j += 1) {
      const la1 = las[i];
      const la2 = las[j];
      const xs = [];
      const ys = [];
      (learnerRows || []).forEach((row) => {
        const m1 = getLaMark(row, la1);
        const m2 = getLaMark(row, la2);
        if (isNumericMark(m1) && isNumericMark(m2)) {
          xs.push(Number(m1));
          ys.push(Number(m2));
        }
      });
      const r = pearsonCorrelation(xs, ys);
      if (r != null && Math.abs(r) >= 0.45) {
        pairs.push({
          grade,
          la1,
          la2,
          correlation: r,
          learners: xs.length,
          note: r >= 0.6
            ? `Weak performance in ${la1} often aligns with weak performance in ${la2}.`
            : `Moderate cross-subject pattern between ${la1} and ${la2}.`
        });
      }
    }
  }
  return pairs.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation)).slice(0, 12);
}

async function loadFormativePortfolioCount(query, institutionId, grade) {
  const rows = await query(
    `SELECT COUNT(*) AS c FROM learner_portfolios
     WHERE institution_id = ? AND (grade = ? OR form_name = ?)`,
    [institutionId, grade, grade]
  ).catch(() => [{ c: 0 }]);
  return Number(rows[0]?.c || 0);
}

function buildFormativeAssessmentNote(examType, portfolioCount) {
  const exam = clean(examType) || "Summative Assessment";
  const hasCa = portfolioCount > 0;
  return {
    summative_only: !hasCa,
    portfolio_records: portfolioCount,
    message: hasCa
      ? `This report reflects ${exam} results. Continuous Assessment records (${portfolioCount} portfolio entries) are tracked separately in the Learner Portfolio module and are not merged into this summative merit list.`
      : `This report reflects ${exam} only. Continuous Assessment records are tracked separately in the Learner Portfolio module when enabled.`
  };
}

function buildSubjectUptakeAlerts(grade, learnerMeans, subjectMarkMap, isJoel, getParentLas) {
  const alerts = [];
  const byGrade = (learnerMeans || []).filter((r) => clean(r.grade) === clean(grade));
  if (!byGrade.length) return alerts;
  const las = getParentLas(grade);
  las.forEach((la) => {
    let expected = 0;
    let missing = 0;
    byGrade.forEach((learner) => {
      expected += 1;
      const marks = subjectMarkMap.get(learner.id) || {};
      const v = marks[la];
      if (v == null || v === "" || v === "X" || v === "-") missing += 1;
    });
    if (!expected) return;
    const missingPct = roundDisplayPct((missing / expected) * 100);
    if (missingPct >= 25) {
      alerts.push({
        grade,
        learning_area: la,
        missing_pct: missingPct,
        missing_count: missing,
        expected,
        severity: missingPct >= 45 ? "critical" : "warning",
        message: `${la} in ${grade}: only ${100 - missingPct}% teacher submission — ${missing} of ${expected} marks missing (-).`
      });
    }
  });
  return alerts.sort((a, b) => b.missing_pct - a.missing_pct);
}

function buildNarrativeDrafts(report, enhancements = {}) {
  const gradeSummary = report?.gradeSummary || [];
  const sorted = gradeSummary.slice().sort((a, b) => b.mean - a.mean);
  const best = sorted[0];
  const weak = sorted.filter((g) => g.sat > 0).slice(-1)[0];
  const laMeans = report?.laMeans || [];
  const bestLa = laMeans.slice().sort((a, b) => Number(b.schoolMean || 0) - Number(a.schoolMean || 0))[0];
  const weakLa = laMeans.slice().sort((a, b) => Number(a.schoolMean || 0) - Number(b.schoolMean || 0))[0];
  const schoolMean = clean(report?.schoolKpi?.meanScore || "");
  const batch = report?.meta?.batch || report?.exam?.batch || "";

  const classTeacher = [
    best ? `${best.grade} leads with a mean of ${best.mean}%.` : null,
    weak && weak !== best ? `${weak.grade} requires targeted support (mean ${weak.mean}%).` : null,
    bestLa ? `Strength in ${bestLa.name} (${bestLa.schoolMean}%).` : null,
    weakLa ? `${weakLa.name} needs urgent remedial intervention (${weakLa.schoolMean}%).` : null
  ].filter(Boolean).join(" ");

  const hoi = [
    `Institution mean ${schoolMean} for batch ${batch}.`,
    enhancements.grade6Flag?.absent
      ? enhancements.grade6Flag.message
      : null,
    (enhancements.uptakeAlerts || []).slice(0, 2).map((a) => a.message).join(" ")
  ].filter(Boolean).join(" ");

  return {
    class_teacher: classTeacher || "Review grade and learning-area summaries to finalize narrative.",
    head_of_institution: hoi || "Review institution KPIs to finalize narrative.",
    editable: true
  };
}

function buildLearnerRemedialNeeds(row, subjectMarks, grade, parentLas) {
  const needs = [];
  (parentLas || learningAreasForGrade(grade)).forEach((la) => {
    const v = Number(subjectMarks?.[la]);
    if (!Number.isFinite(v)) return;
    const band = bandFromPct(v);
    if (band === "BE" || band === "AE") {
      needs.push({
        learning_area: la,
        mark: v,
        band,
        band_label: bandLabelFromPct(v),
        remark: meritRemarkFromPl(band8FromPct(v).code)
      });
    }
  });
  return {
    learner_name: row?.full_name || row?.name || row?.learner_name,
    admission_no: row?.admission_number || row?.adm,
    grade,
    stream: row?.stream,
    support_recommended: needs.length > 0,
    subjects: needs,
    message: needs.length
      ? `Additional Support Recommended in: ${needs.map((n) => n.learning_area).join(", ")}`
      : "No additional support flags at this time."
  };
}

function buildGrade6AbsenceFlag(gradeSummary) {
  const g6 = (gradeSummary || []).find((g) => g.grade === "Grade 6");
  const presentInBatch = Boolean(g6 && (g6.sat > 0 || g6.registeredForExam > 0 || g6.nominalRoll > 0));
  return {
    absent: !presentInBatch,
    intentional: null,
    message: presentInBatch
      ? null
      : "Grade 6 is absent from this batch — verify with SSD whether no Grade 6 cohort is currently enrolled or this is a data omission."
  };
}

async function enrichMeritReport(query, institutionId, report, options = {}) {
  const batchId = options.batch_id || report.batch_id || null;
  const gradeFilter = report._filteredGrade || options.grade || null;
  const isJoel = Boolean(report?.institution?.isJoel);
  const getParentLas = (g) => {
    if (isJoel) {
      try {
        const { joelParentLearningAreas } = require("./joelOminoLearningAreaGroups");
        return joelParentLearningAreas(g);
      } catch (_) { /* fall through */ }
    }
    return learningAreasForGrade(g);
  };

  const historical = batchId
    ? await loadHistoricalBatchRows(query, institutionId, batchId, 5)
    : [];

  const growthByGrade = {};
  const grades = [...new Set((report.gradeSummary || []).map((g) => g.grade))];
  grades.forEach((g) => {
    growthByGrade[g] = buildGrowthTracking(historical, g);
  });
  const institutionGrowth = buildGrowthTracking(historical, null);

  const strandCompetency = [];
  for (const g of grades.slice(0, 9)) {
    const strandMap = await loadCurriculumStrands(query, institutionId, g);
    if (!strandMap.size) continue;
    const section = (report.fullMeritByGrade || []).find((s) => clean(s.grade).includes(g.replace("Grade ", "")));
    strandCompetency.push(...buildStrandCompetencySummary(g, section?.rows || [], report.laMeans, strandMap));
  }

  const correlations = [];
  (report.fullMeritByGrade || []).forEach((section) => {
    const g = section.grade?.match(/Grade\s*(\d+)/i)?.[0] || section.grade;
    if (!g) return;
    const gradeLabel = g.match(/Grade/i) ? g : `Grade ${g}`;
    correlations.push(...buildSubjectPairCorrelation(gradeLabel, section.rows || [], (row, la) => {
      const scores = row.subjectScores || row.scores;
      if (scores && typeof scores === "object" && !Array.isArray(scores)) return scores[la];
      if (Array.isArray(row.scores)) return null;
      return null;
    }));
  });

  const portfolioCount = gradeFilter
    ? await loadFormativePortfolioCount(query, institutionId, gradeFilter)
    : await loadFormativePortfolioCount(query, institutionId, "Grade 7").catch(() => 0);

  const uptakeAlerts = [];
  grades.forEach((g) => {
    uptakeAlerts.push(...buildSubjectUptakeAlerts(
      g,
      options.learnerMeans || [],
      options.subjectMarkMap || new Map(),
      isJoel,
      getParentLas
    ));
  });

  const grade6Flag = buildGrade6AbsenceFlag(report.gradeSummary);
  const formativeNote = buildFormativeAssessmentNote(report?.exam?.examType, portfolioCount);

  const enhancements = {
    growth: {
      institution: institutionGrowth,
      byGrade: growthByGrade,
      grade: gradeFilter ? growthByGrade[gradeFilter] || [] : institutionGrowth
    },
    strandCompetency,
    subjectCorrelations: correlations,
    formativeAssessment: formativeNote,
    uptakeAlerts,
    grade6Flag,
    narratives: null
  };
  enhancements.narratives = buildNarrativeDrafts(report, enhancements);
  return enhancements;
}

module.exports = {
  enrichMeritReport,
  buildGrowthTracking,
  buildLearnerRemedialNeeds,
  buildNarrativeDrafts,
  buildSubjectUptakeAlerts,
  buildGrade6AbsenceFlag
};
