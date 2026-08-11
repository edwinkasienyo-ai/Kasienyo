#!/usr/bin/env node
"use strict";
/**
 * Smoke-test AA submodule mount functions after escapeHtml fix (no browser).
 * Loads aa-shared + deps in vm, invokes each mount with mock DOM/API.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const aaDir = path.join(process.cwd(), "public/js/modules/assessment-academic");

const SUB_TABS = [
  { file: "upcoming-assessments/performance-summary.js", key: "IMIS_AA_UPCOMING_ASSESSMENTS_PERFORMANCE_SUMMARY" },
  { file: "upcoming-assessments/exam-batch-generation.js", key: "IMIS_AA_UPCOMING_ASSESSMENTS_EXAM_BATCH_GENERATION" },
  { file: "upcoming-assessments/examination-planning.js", key: "IMIS_AA_UPCOMING_ASSESSMENTS_EXAMINATION_PLANNING" },
  { file: "upcoming-assessments/in-session-management.js", key: "IMIS_AA_UPCOMING_ASSESSMENTS_IN_SESSION_MANAGEMENT" },
  { file: "upcoming-assessments/exam-generation.js", key: "IMIS_AA_UPCOMING_ASSESSMENTS_EXAM_GENERATION" },
  { file: "marks-entry/summative.js", key: "IMIS_AA_MARKS_ENTRY_SUMMATIVE" },
  { file: "marks-entry/formative.js", key: "IMIS_AA_MARKS_ENTRY_FORMATIVE" },
  { file: "marks-entry/practical.js", key: "IMIS_AA_MARKS_ENTRY_PRACTICAL" },
  { file: "marks-entry/project.js", key: "IMIS_AA_MARKS_ENTRY_PROJECT" },
  { file: "marks-entry/bulk-upload.js", key: "IMIS_AA_MARKS_ENTRY_BULK_UPLOAD" },
  { file: "result-processing/automatic-grading.js", key: "IMIS_AA_RESULT_PROCESSING_AUTOMATIC_GRADING" },
  { file: "result-processing/ranking.js", key: "IMIS_AA_RESULT_PROCESSING_RANKING" },
  { file: "result-processing/subject-analysis.js", key: "IMIS_AA_RESULT_PROCESSING_SUBJECT_ANALYSIS" },
  { file: "result-processing/stream-analysis.js", key: "IMIS_AA_RESULT_PROCESSING_STREAM_ANALYSIS" },
  { file: "result-processing/grade-analysis.js", key: "IMIS_AA_RESULT_PROCESSING_GRADE_ANALYSIS" },
  { file: "result-processing/moderation.js", key: "IMIS_AA_RESULT_PROCESSING_MODERATION" },
  { file: "result-processing/approval-centre.js", key: "IMIS_AA_RESULT_PROCESSING_APPROVAL_CENTRE" },
  { file: "academic-analytics/learner-performance.js", key: "IMIS_AA_ACADEMIC_ANALYTICS_LEARNER_PERFORMANCE" },
  { file: "academic-analytics/teacher-performance.js", key: "IMIS_AA_ACADEMIC_ANALYTICS_TEACHER_PERFORMANCE" },
  { file: "academic-analytics/learning-area.js", key: "IMIS_AA_ACADEMIC_ANALYTICS_LEARNING_AREA" },
  { file: "academic-analytics/competency.js", key: "IMIS_AA_ACADEMIC_ANALYTICS_COMPETENCY" },
  { file: "academic-analytics/trend.js", key: "IMIS_AA_ACADEMIC_ANALYTICS_TREND" },
  { file: "academic-analytics/ai-insights.js", key: "IMIS_AA_ACADEMIC_ANALYTICS_AI_INSIGHTS" },
  { file: "reports-centre/learner-report-cards.js", key: "IMIS_AA_REPORTS_CENTRE_LEARNER_REPORT_CARDS" },
  { file: "academic-promotion/promotion-processing.js", key: "IMIS_AA_ACADEMIC_PROMOTION_PROMOTION_PROCESSING" }
];

function makeEl() {
  const store = new Map();
  const el = {
    classList: { add() {}, remove() {} },
    innerHTML: "",
    appendChild(c) {
      if (c?.dataset) store.set(c, c);
      return c;
    },
    querySelector(sel) {
      if (sel === "[data-aa-perf-out]") return { innerHTML: "" };
      if (sel === "[data-aa-bn-out]") return { innerHTML: "" };
      if (sel === "[data-aa-grade-results]") return { innerHTML: "" };
      if (sel?.startsWith("[data-aa-")) return { innerHTML: "", disabled: false, addEventListener() {} };
      return null;
    },
    querySelectorAll() {
      return [];
    }
  };
  return el;
}

function buildContext() {
  const loaded = new Set();
  const g = {
    portalContext: { institution_id: 3, institution_name: "Joel Omino" },
    localStorage: { getItem: () => "test-token" },
    location: { search: "" },
    openModule: () => {},
    IMIS_MODULE_LOADER: {
      loadScriptOnce(src) {
        loaded.add(src);
        return Promise.resolve();
      }
    },
    fetch(url, opts) {
      const u = String(url);
      const mock = {
        batches: { batches: [{ id: 56, batch_number: "26-27-02-ET-SEL-001", academic_year: "2026/2027" }] },
        grades: { grades: [{ grade: "Grade 9", count: 380 }] },
        streams: { streams: [{ stream: "Violet", count: 40 }] },
        meta: {
          academic_years: ["2026/2027"],
          terms: ["Term 2"],
          exam_sessions: ["End Term 2"],
          grades: ["Grade 9"],
          defaults: {}
        },
        summary: {
          registered_learners: 380,
          learners_with_marks: 289,
          marks_completion_pct: 76.1,
          mean_mark: 52.6,
          learning_area_count: 22,
          learning_areas: ["Mathematics"],
          elapsed_ms: 50
        },
        ranking: {
          learner_count: 289,
          elapsed_ms: 100,
          learners: [{ rank: 1, full_name: "Test Learner", stream: "Violet", mean: 90, overall: "EE1" }]
        },
        subjects: { learning_area_means: { Mathematics: { mean: 55, count: 289 } }, grade_mean: 52.6, elapsed_ms: 80 },
        marks: {
          count: 289,
          learning_areas: ["Mathematics"],
          learners: [{ learner_id: 1, full_name: "Test Learner", stream: "Violet", marks: { Mathematics: "49" } }],
          elapsed_ms: 120
        },
        status: {
          batch: { batch_number: "26-27-02-ET-SEL-001", status: "active", academic_year: "2026/2027", term: "Term 2", exam_session: "End Term 2" },
          registrations: 380,
          learners_with_marks: 289
        }
      };
      let body = {};
      if (u.includes("/batches?") && !u.includes("manual")) body = mock.batches;
      else if (u.includes("/scope/grades")) body = mock.grades;
      else if (u.includes("/scope/streams")) body = mock.streams;
      else if (u.includes("/catalog/meta")) body = mock.meta;
      else if (u.includes("/performance-summary")) body = mock.summary;
      else if (u.includes("/ranking")) body = mock.ranking;
      else if (u.includes("/subject-analysis")) body = mock.subjects;
      else if (u.includes("/stream-analysis")) body = { stream_means: { Violet: 52 }, elapsed_ms: 90, learner_count: 289 };
      else if (u.includes("/marks?")) body = mock.marks;
      else if (u.includes("/batch-status")) body = mock.status;
      else if (u.includes("/automatic-grading")) body = { ...mock.ranking, grade: "Grade 9", learner_count: 289, elapsed_ms: 150 };
      else body = { ok: true };
      return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
    },
    document: {
      head: { appendChild() {} },
      createElement(tag) {
        if (tag === "link") return { rel: "", href: "" };
        if (tag === "script") return { src: "", onload: null, onerror: null, dataset: {} };
        if (tag === "div") return makeEl();
        if (tag === "button") return { type: "button", disabled: false, addEventListener() {}, textContent: "" };
        if (tag === "tr") return { dataset: {}, innerHTML: "" };
        return makeEl();
      },
      createDocumentFragment() {
        return { appendChild() {} };
      }
    },
    requestAnimationFrame(fn) {
      fn();
    },
    console: { debug() {} }
  };
  g.window = g;
  g.globalThis = g;
  return g;
}

function loadFile(g, rel) {
  const src = fs.readFileSync(path.join(aaDir, rel), "utf8");
  vm.runInNewContext(src, g, { filename: rel });
}

async function main() {
  loadFile(buildContext(), "aa-shared.js");
  const g = buildContext();
  loadFile(g, "aa-shared.js");
  loadFile(g, "aa-scope-selector.js");
  loadFile(g, "aa-scoped-view.js");
  loadFile(g, "aa-tab-factory.js");
  loadFile(g, "aa-marks-entry-shared.js");

  if (typeof g.IMIS_AA_SHARED.escapeHtml !== "function") {
    throw new Error("escapeHtml not on IMIS_AA_SHARED");
  }

  const results = [];
  for (const tab of SUB_TABS) {
    const ctx = buildContext();
    loadFile(ctx, "aa-shared.js");
    loadFile(ctx, "aa-scope-selector.js");
    loadFile(ctx, "aa-scoped-view.js");
    loadFile(ctx, "aa-tab-factory.js");
    loadFile(ctx, "aa-marks-entry-shared.js");
    try {
      loadFile(ctx, tab.file);
      const mod = ctx[tab.key];
      if (!mod?.mount) throw new Error("no mount()");
      const container = makeEl();
      container.querySelector = (sel) => {
        if (sel === "[data-aa-perf-scope]" || sel === "[data-aa-grade-scope]" || sel === "[data-aa-scoped-scope]") {
          return makeEl();
        }
        return makeEl();
      };
      await mod.mount(container, { batch_id: 56, grade: "Grade 9" });
      results.push({ tab: tab.file, ok: true, error: null });
    } catch (err) {
      results.push({ tab: tab.file, ok: false, error: err.message });
    }
  }

  console.log("=== AA tab mount smoke test (post escapeHtml fix) ===");
  let fail = 0;
  for (const r of results) {
    const status = r.ok ? "OK" : "FAIL";
    if (!r.ok) fail++;
    console.log(`${status}  ${r.tab}${r.error ? " — " + r.error : ""}`);
  }
  console.log(`\n${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
