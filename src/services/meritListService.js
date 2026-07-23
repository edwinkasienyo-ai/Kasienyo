"use strict";

/**
 * Spec v2 Section 5 — unified merit list generation for all surfaces.
 * Tier 1.2: read-only facade — does NOT write exam_merit_lists.
 * Canonical writer: examWorkflowPipelineService.generateMeritList
 */

const { buildInstitutionMeritReport } = require("./institutionMeritReportService");
const { buildMeritReportTitle } = require("./meritReportTitleService");
const { buildLearnerRemedialNeeds } = require("./meritAnalysisEnhancementsService");
const {
  schoolMeanFromLearnerPcts,
  gradeMeanFromLearnerPcts,
  streamMeanFromLearnerPcts
} = require("./meritListCalculationService");

function normalizeScope(scope = {}) {
  const level = String(scope.level || "institution").toLowerCase();
  return {
    level: ["institution", "grade", "stream", "learner"].includes(level) ? level : "institution",
    grade: scope.grade && !/^all$/i.test(String(scope.grade)) ? scope.grade : null,
    stream: scope.stream && !/^all$/i.test(String(scope.stream)) ? scope.stream : null,
    learnerId: scope.learnerId || scope.learner_id || null,
    section: scope.section || "general"
  };
}

async function generate(query, institutionId, scope, options = {}) {
  const normalized = normalizeScope(scope);
  const report = await buildInstitutionMeritReport(query, institutionId, {
    ...options,
    grade: normalized.grade || options.grade || "",
    stream: normalized.stream || options.stream || "",
    batch_number: options.batch_number || options.batchNumber || "",
    persist_serial: Boolean(options.persist_serial || options.export_action),
    scope: normalized
  });
  if (report?.error) return report;

  const title = buildMeritReportTitle({
    level: normalized.level,
    grade: normalized.grade,
    stream: normalized.stream,
    section: normalized.section,
    batchNumber: report?.meta?.batch,
    learnerName: options.learnerName
  });

  report.reportTitle = title;
  report._meritScope = normalized;
  report._filteredGrade = normalized.grade;
  report._filteredStream = normalized.stream;

  if (normalized.learnerId && Array.isArray(report.fullMeritByGrade)) {
    const lid = String(normalized.learnerId);
    const adm = String(options.admissionNo || "").trim();
    report.fullMeritByGrade = report.fullMeritByGrade.map((sec) => ({
      ...sec,
      rows: (sec.rows || []).filter((r) =>
        String(r.learner_id || r.id || "") === lid
        || (adm && String(r.adm || r.admission_number || "").trim() === adm))
    })).filter((sec) => sec.rows?.length);
    const learnerRow = report.fullMeritByGrade.flatMap((s) => s.rows || [])[0];
    if (learnerRow) {
      options.learnerName = options.learnerName || learnerRow.name;
      report.learnerRemedial = buildLearnerRemedialNeeds(
        learnerRow,
        learnerRow.subjectScores || {},
        normalized.grade || learnerRow.grade,
        null
      );
      report.isIndividualLearnerReport = true;
      report._meritScope = { ...normalized, section: "individual" };
      report.reportTitle = buildMeritReportTitle({
        level: "learner",
        grade: normalized.grade || learnerRow.grade,
        stream: normalized.stream || learnerRow.stream,
        section: "individual",
        batchNumber: report?.meta?.batch,
        learnerName: options.learnerName || learnerRow.name
      });
    }
  }

  if (report.enhancements?.growth && normalized.grade) {
    report.growthHistory = report.enhancements.growth.byGrade?.[normalized.grade]
      || report.enhancements.growth.grade
      || [];
  }

  reconcileReportMeans(report);
  return report;
}

function extractLearnerPcts(report) {
  const rows = (report?.fullMeritByGrade || []).flatMap((s) => s.rows || []);
  return rows.map((r) => Number(r.pct != null ? r.pct : r.mean)).filter((n) => Number.isFinite(n));
}

function reconcileReportMeans(report) {
  const rows = (report?.fullMeritByGrade || []).flatMap((s) => s.rows || []);
  const pcts = rows
    .map((r) => Number(r.pct != null ? r.pct : r.mean))
    .filter((n) => Number.isFinite(n) && n > 0);
  const schoolMean = schoolMeanFromLearnerPcts(pcts);
  if (schoolMean != null && report?.schoolKpi) {
    report.schoolKpi.meanScore = `${schoolMean}%`;
  }
  return report;
}

module.exports = {
  generate,
  normalizeScope,
  reconcileReportMeans,
  schoolMeanFromLearnerPcts,
  gradeMeanFromLearnerPcts,
  streamMeanFromLearnerPcts
};
