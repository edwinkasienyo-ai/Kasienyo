/**
 * KICD-aligned CBC curriculum catalog — strands, sub-strands, expected learning outcomes
 * across all learning areas and levels (Kenya CBC).
 */
const fs = require("fs");
const path = require("path");
const { CBC_LEVELS } = require("../config/constants");
const {
  buildCbcSuggestion,
  buildBulkCbcEntries,
  getAllCbcLearningAreas,
  getLearningAreasForGrade,
  getPreTechnicalSeedRows,
  getSocialStudiesSeedRows,
  getJuniorSecondaryCoreSeedRows
} = require("../config/cbcLibrary");

const CATALOG_PATH = path.join(__dirname, "../../data/kicd-cbc-curriculum-catalog.json");

function collectLevelLearningAreas(level = {}) {
  return [
    ...(Array.isArray(level.learningAreas) ? level.learningAreas : []),
    ...Object.values(level.pathways || {}).flatMap((areas) => (Array.isArray(areas) ? areas : []))
  ]
    .map((area) => String(area || "").trim())
    .filter(Boolean);
}

function buildCatalogEntry({ grade, formName, learningArea, strand, subStrand, levelKey, levelLabel, pathway }) {
  const outcomes = `By the end of ${subStrand}, learners demonstrate understanding and application of ${subStrand} concepts in ${learningArea} (${grade || formName || levelLabel}).`;
  return {
    grade: grade || null,
    form_name: formName || null,
    level_key: levelKey || null,
    level_label: levelLabel || null,
    pathway: pathway || null,
    learning_area: learningArea,
    strand,
    sub_strand: subStrand,
    specific_learning_outcomes: outcomes,
    learning_experiences: "Starter activity, guided exploration, group task, individual practice, reflection and competency check.",
    assessment_rubric: "Assess participation, concept mastery, task completion, and reflection quality using CBC achievement levels.",
    source_label: "IMIS_KICD_CATALOG"
  };
}

function buildFullCurriculumCatalog() {
  const learningAreas = [];
  const entries = [];
  const strandIndex = {};

  CBC_LEVELS.forEach((level) => {
    const grades = Array.isArray(level.grades) ? level.grades : [];
    const areas = collectLevelLearningAreas(level);
    areas.forEach((la) => {
      if (!learningAreas.find((item) => item.name === la)) {
        learningAreas.push({
          name: la,
          level_key: level.key,
          level_label: level.label,
          grades: [...grades]
        });
      }
    });

    grades.forEach((grade) => {
      const gradeAreas = getLearningAreasForGrade(grade).length
        ? getLearningAreasForGrade(grade)
        : areas;
      gradeAreas.forEach((learningArea) => {
        const suggestion = buildCbcSuggestion({ grade, formName: null, learningArea });
        (suggestion.strand_options || []).forEach((strand) => {
          const subStrands = suggestion.sub_strand_options_by_strand?.[strand] || [];
          subStrands.forEach((subStrand) => {
            const entry = buildCatalogEntry({
              grade,
              learningArea,
              strand,
              subStrand,
              levelKey: level.key,
              levelLabel: level.label
            });
            entries.push(entry);
            const key = `${learningArea}::${strand}`;
            if (!strandIndex[key]) {
              strandIndex[key] = { learning_area: learningArea, strand, sub_strand_count: 0, grades: [] };
            }
            strandIndex[key].sub_strand_count += 1;
            if (!strandIndex[key].grades.includes(grade)) strandIndex[key].grades.push(grade);
          });
        });
      });
    });

    if (level.pathways) {
      Object.entries(level.pathways).forEach(([pathway, pathwayAreas]) => {
        grades.forEach((grade) => {
          pathwayAreas.forEach((learningArea) => {
            const suggestion = buildCbcSuggestion({ grade, formName: null, learningArea });
            (suggestion.strand_options || []).forEach((strand) => {
              const subStrands = suggestion.sub_strand_options_by_strand?.[strand] || [];
              subStrands.forEach((subStrand) => {
                entries.push(
                  buildCatalogEntry({
                    grade,
                    learningArea,
                    strand,
                    subStrand,
                    levelKey: level.key,
                    levelLabel: level.label,
                    pathway
                  })
                );
              });
            });
          });
        });
      });
    }
  });

  const preTechRows = typeof getPreTechnicalSeedRows === "function" ? getPreTechnicalSeedRows() : [];
  const socialRows = typeof getSocialStudiesSeedRows === "function" ? getSocialStudiesSeedRows() : [];
  [...preTechRows, ...socialRows].forEach((row) => {
    entries.push({
      grade: row.grade,
      form_name: row.form_name || null,
      level_key: "junior-secondary",
      level_label: "Junior Secondary",
      pathway: null,
      learning_area: row.learning_area,
      strand: row.strand,
      sub_strand: row.sub_strand,
      specific_learning_outcomes: row.specific_learning_outcomes || row.sub_strand_description || "",
      learning_experiences: row.learning_experiences || "",
      assessment_rubric: "CBC competency-based rubric — EE/ME/AE/BE/EM.",
      source_label: row.learning_area === "Pre-Technical Studies" ? "QUESTION_BANK_PRETECH" : "KICD_JSS_SOCIAL_STUDIES"
    });
  });

  const uniqueAreas = Array.from(new Set(entries.map((e) => e.learning_area))).sort();
  const uniqueStrands = Array.from(new Set(entries.map((e) => `${e.learning_area}::${e.strand}`))).sort();

  return {
    version: "rev297",
    generated_at: new Date().toISOString(),
    source: "KICD-aligned IMIS catalog (CBC_LEVELS + cbcLibrary + QuestionBank Pre-Technical + Social Studies)",
    counts: {
      learning_areas: uniqueAreas.length,
      strands: uniqueStrands.length,
      sub_strands: entries.length,
      levels: CBC_LEVELS.length
    },
    learning_areas: uniqueAreas,
    levels: CBC_LEVELS.map((l) => ({
      key: l.key,
      label: l.label,
      grades: l.grades || [],
      learning_area_count: collectLevelLearningAreas(l).length
    })),
    strand_summary: Object.values(strandIndex),
    entries
  };
}

function loadOrBuildCatalog() {
  try {
    if (fs.existsSync(CATALOG_PATH)) {
      const raw = fs.readFileSync(CATALOG_PATH, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed?.entries?.length) return parsed;
    }
  } catch (_) {
    /* rebuild */
  }
  const catalog = buildFullCurriculumCatalog();
  try {
    const dir = path.dirname(CATALOG_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2), "utf8");
  } catch (_) {
    /* non-fatal */
  }
  return catalog;
}

function getCatalogSummary() {
  const catalog = loadOrBuildCatalog();
  return {
    version: catalog.version,
    generated_at: catalog.generated_at,
    counts: catalog.counts,
    learning_areas: catalog.learning_areas,
    levels: catalog.levels
  };
}

function filterCatalogEntries(filters = {}) {
  const catalog = loadOrBuildCatalog();
  let rows = catalog.entries || [];
  const grade = String(filters.grade || "").trim().toLowerCase();
  const learningArea = String(filters.learning_area || "").trim().toLowerCase();
  const strand = String(filters.strand || "").trim().toLowerCase();
  const levelKey = String(filters.level_key || "").trim().toLowerCase();
  if (grade) rows = rows.filter((r) => String(r.grade || "").toLowerCase() === grade);
  if (learningArea) rows = rows.filter((r) => String(r.learning_area || "").toLowerCase().includes(learningArea));
  if (strand) rows = rows.filter((r) => String(r.strand || "").toLowerCase().includes(strand));
  if (levelKey) rows = rows.filter((r) => String(r.level_key || "").toLowerCase() === levelKey);
  return { total: rows.length, entries: rows.slice(0, Number(filters.limit) || 500) };
}

const DEMO_EXAM_TYPES = [
  "CAT",
  "Weekly Test",
  "Monthly Test",
  "Mid-Term",
  "End-Term",
  "End-Year",
  "Mock",
  "KCSE Practice",
  "KPSEA Practice",
  "KJSEA Practice",
  "CBC Assessment",
  "Oral Assessment",
  "Practical Assessment",
  "Project Assessment"
];

const DEMO_SUBJECTS = [
  "English",
  "Kiswahili",
  "Mathematics",
  "Integrated Science",
  "Social Studies",
  "Pre-Technical Studies",
  "Agriculture",
  "CRE",
  "Business Studies",
  "Computer Science"
];

const DEMO_APPROVAL_STATUSES = ["Draft", "Submitted", "Returned", "Approved", "Published", "Archived"];

const DEMO_INSTITUTIONS = [
  { id: 1, code: "KJS-001", name: "Kamau Junior School", county: "Nairobi" },
  { id: 2, code: "HSA-002", name: "Hillview Secondary Academy", county: "Kiambu" },
  { id: 3, code: "MPS-003", name: "Mombasa Premier School", county: "Mombasa" },
  { id: 4, code: "ELC-004", name: "Eldoret Learning Centre", county: "Uasin Gishu" },
  { id: 5, code: "KSC-005", name: "Kisumu Science College", county: "Kisumu" }
];

function buildDemoScopeMetadata(institutionId = 1) {
  const activeInstitution =
    DEMO_INSTITUTIONS.find((row) => row.id === Number(institutionId)) || DEMO_INSTITUTIONS[0];
  return {
    institution_scope_count: DEMO_INSTITUTIONS.length,
    institutions: DEMO_INSTITUTIONS,
    active_institution: activeInstitution,
    metadata_counts: {
      learners: 500,
      teachers: 50,
      exams: 100,
      assessment_records: 10000
    }
  };
}

function buildDashboardWidgetsDemo(_institutionId = 1) {
  return {
    exams_generated: 100,
    exams_conducted: 94,
    assessments_conducted: 10000,
    marks_entered: 9850,
    results_published: 88,
    cbc_competencies_assessed: 1240,
    learners_at_risk: 47,
    average_score: 76.4,
    top_subject: "Mathematics",
    weakest_subject: "Kiswahili"
  };
}

function formatDashboardWidgetCards(widgets = {}) {
  const rows = [
    ["exams_generated", "Exams Generated"],
    ["exams_conducted", "Exams Conducted"],
    ["assessments_conducted", "Assessments Conducted"],
    ["marks_entered", "Marks Entered"],
    ["results_published", "Results Published"],
    ["cbc_competencies_assessed", "CBC Competencies Assessed"],
    ["learners_at_risk", "Learners at Risk"],
    ["average_score", "Average Score"],
    ["top_subject", "Top Subject"],
    ["weakest_subject", "Weakest Subject"]
  ];
  return rows.map(([key, label]) => ({
    key,
    label,
    value: widgets[key]
  }));
}

function buildDemoExamRecords({ institutionId, grade = "Grade 7", stream = "North", learningArea = "Mathematics" }) {
  const learners = [
    { id: 1001, name: "Amina Wanjiku", admission: "ADM/2024/001", serial: "LRN-2024-001", scores: { Mathematics: 78, English: 82, "Social Studies": 71 } },
    { id: 1002, name: "Brian Otieno", admission: "ADM/2024/002", serial: "LRN-2024-002", scores: { Mathematics: 65, English: 70, "Social Studies": 68 } },
    { id: 1003, name: "Cynthia Akinyi", admission: "ADM/2024/003", serial: "LRN-2024-003", scores: { Mathematics: 88, English: 91, "Social Studies": 85 } },
    { id: 1004, name: "David Mutua", admission: "ADM/2024/004", serial: "LRN-2024-004", scores: { Mathematics: 72, English: 69, "Social Studies": 74 } },
    { id: 1005, name: "Esther Njeri", admission: "ADM/2024/005", serial: "LRN-2024-005", scores: { Mathematics: 81, English: 77, "Social Studies": 79 } }
  ];
  return learners.map((l) => ({
    institution_id: institutionId,
    grade,
    stream,
    learner_id: l.id,
    learner_name: l.name,
    admission_number: l.admission,
    learner_serial_number: l.serial,
    learning_area: learningArea,
    examination_serial: `EX-${institutionId}-${grade.replace(/\s+/g, "")}-${stream}-2026-T2`,
    qr_payload: `IMIS_EXAM_QR_V1|{"institution_id":${institutionId},"learner_id":${l.id},"grade":"${grade}","stream":"${stream}","la":"${learningArea}"}`,
    marks: l.scores[learningArea] ?? 75,
    percentage: l.scores[learningArea] ?? 75,
    achievement_level: (l.scores[learningArea] ?? 75) >= 80 ? "EE" : (l.scores[learningArea] ?? 75) >= 60 ? "ME" : "AE",
    printed_header: `${l.name} | ${l.admission} | ${grade} ${stream} | Serial: ${l.serial}`
  }));
}

function buildSubmoduleDemoPayload(tab, engine = "exam", options = {}) {
  const institutionId = Number(options.institutionId || options.institution_id || 1) || 1;
  const grade = "Grade 7";
  const stream = "North";
  const la = "Mathematics";
  const scopeMeta = buildDemoScopeMetadata(institutionId);
  const dashboardWidgets = buildDashboardWidgetsDemo(institutionId);
  const base = {
    tab,
    engine,
    grade,
    stream,
    learning_area: la,
    demo: true,
    exam_types: DEMO_EXAM_TYPES,
    subjects: DEMO_SUBJECTS,
    workflow_statuses: DEMO_APPROVAL_STATUSES,
    ...scopeMeta,
    dashboard_widgets: dashboardWidgets,
    widget_cards: formatDashboardWidgetCards(dashboardWidgets),
    readable_summary: ""
  };
  const byTab = {
    "bulk-exam-generator": {
      title: "Bulk Exam Generator — Term 2 Batch",
      status: "Approved",
      description: "Generate examination papers for multiple grades, streams and learning areas in one batch run.",
      batch_jobs: [
        { label: "Grade 7 Mathematics — End Term", status: "Published", count: 120 },
        { label: "Grade 8 English — Mid-Term", status: "Approved", count: 118 },
        { label: "Grade 9 Integrated Science — CAT", status: "Submitted", count: 115 }
      ],
      subjects: DEMO_SUBJECTS,
      workflow_statuses: DEMO_APPROVAL_STATUSES
    },
    "blueprint-engine": {
      title: "Exam Blueprint Engine — Grade 7 Mathematics",
      status: "Approved",
      description: "CBC-aligned blueprint with strand weightings, item types and difficulty distribution.",
      blueprint_sections: [
        { section: "A", type: "Objective", items: 40, weight: "40%" },
        { section: "B", type: "Structured", items: 5, weight: "35%" },
        { section: "C", type: "Essay/Practical", items: 2, weight: "25%" }
      ],
      subjects: ["Mathematics"],
      workflow_statuses: DEMO_APPROVAL_STATUSES
    },
    "exam-malpractice": {
      title: "Exam Malpractice Register — Term 2 2026",
      status: "Published",
      description: "Track malpractice incidents, hearings and disciplinary outcomes across examination sessions.",
      incidents: [
        { learner: "Redacted — Case #MAL-2026-014", type: "Unauthorized material", status: "Submitted", outcome: "Pending hearing" },
        { learner: "Redacted — Case #MAL-2026-009", type: "Communication device", status: "Approved", outcome: "Zero mark — Section A" }
      ],
      workflow_statuses: DEMO_APPROVAL_STATUSES
    },
    "assessment-calendar": {
      title: "Assessment Calendar — Term 2 2026",
      status: "Published",
      description: "Unified calendar for CAT, weekly tests, mid-term, end-term and CBC continuous assessments.",
      calendar_events: [
        { date: "2026-06-02", type: "Weekly Test", subject: "Mathematics", grade: "Grade 7" },
        { date: "2026-06-09", type: "CAT", subject: "English", grade: "Grade 8" },
        { date: "2026-06-23", type: "Mid-Term", subject: "All JSS", grade: "Grade 7–9" },
        { date: "2026-07-14", type: "End-Term", subject: "All JSS", grade: "Grade 7–9" }
      ],
      exam_types: DEMO_EXAM_TYPES,
      workflow_statuses: DEMO_APPROVAL_STATUSES
    },
    "bulk-marks-upload": {
      title: "Bulk Marks Upload — Grade 7 End Term",
      status: "Submitted",
      description: "CSV/Excel bulk upload with validation, duplicate detection and moderation queue.",
      upload_batches: [
        { file: "G7_Math_North.csv", rows: 120, valid: 118, status: "Approved" },
        { file: "G7_Math_South.csv", rows: 115, valid: 115, status: "Published" }
      ],
      subjects: ["Mathematics"],
      workflow_statuses: DEMO_APPROVAL_STATUSES
    },
    "merit-list": {
      title: "Merit List — Grade 7 Term 2",
      status: "Published",
      description: "Ranked merit list with stream positions, subject awards and CBC achievement bands.",
      top_learners: [
        { rank: 1, name: "Cynthia Akinyi", mean: 88, stream: "North", band: "EE" },
        { rank: 2, name: "Esther Njeri", mean: 81, stream: "North", band: "EE" },
        { rank: 3, name: "Amina Wanjiku", mean: 78, stream: "North", band: "ME" }
      ],
      subjects: DEMO_SUBJECTS,
      workflow_statuses: DEMO_APPROVAL_STATUSES
    },
    "parent-results-portal": {
      title: "Parent Results Portal",
      status: "Published",
      description: "Secure parent/guardian portal for viewing learner results, report cards and SMS notifications.",
      channels: [
        { channel: "Portal logins", views: 1250, status: "Active" },
        { channel: "SMS alerts", sent: 420, status: "Published" },
        { channel: "Email digests", sent: 380, status: "Published" }
      ],
      workflow_statuses: DEMO_APPROVAL_STATUSES
    },
    "exam-command-center": {
      title: "Examination Command Center",
      status: "Active",
      description:
        "Real-time command view — active sessions, invigilation coverage, marks entry progress and publication pipeline.",
      active_sessions: 3,
      invigilators_on_duty: 12,
      marks_entry_pct: 98.5,
      pending_publications: 2,
      kpis: {
        exams: scopeMeta.metadata_counts.exams,
        learners: scopeMeta.metadata_counts.learners,
        teachers: scopeMeta.metadata_counts.teachers,
        assessment_records: scopeMeta.metadata_counts.assessment_records,
        pending_moderation: 6,
        entry_completeness: 98.5,
        ...dashboardWidgets
      },
      workflow_statuses: DEMO_APPROVAL_STATUSES
    },
    "exam-planning": {
      title: "End Term 2 2026 Examination Plan",
      status: "Published",
      description: "Plan covers Grade 7–9, all JSS learning areas, invigilation roster and room allocation for North/South streams.",
      sessions: ["CAT Week 1", "Midterm Week 5", "End Term Week 10"],
      streams: ["North", "South", "East"]
    },
    "exam-generation": {
      title: "Grade 7 Mathematics End Term — North Stream",
      status: "Generated",
      description: "Per-learner exam scripts with QR codes and serial numbers. Section A: 40 MCQ. Section B: 5 structured questions.",
      learners_processed: 5,
      entries: buildDemoExamRecords({ institutionId, grade, stream, learningArea: la }),
      learners: buildDemoExamRecords({ institutionId, grade, stream, learningArea: la }),
      qr_sample: "IMIS_EXAM_QR_V1|{\"learner_id\":1001,\"grade\":\"Grade 7\",\"stream\":\"North\"}",
      serial_sample: "EX-INST-G7-MATH-2026-T2-LRN2024001"
    },
    "exam-registration": {
      title: "Examination Registration — Term 2 2026",
      status: "Published",
      description: "Registered candidates across Grade 7–9 streams with admission numbers, serials and seating assignments.",
      entries: buildDemoExamRecords({ institutionId, grade, stream, learningArea: la }),
      learners: buildDemoExamRecords({ institutionId, grade, stream, learningArea: la }),
      registered_count: 500,
      streams: ["North", "South", "East"]
    },
    "exam-entry": {
      title: "Marks Upload — Grade 7 Mathematics End Term",
      status: "In Progress",
      description: "Upload or accept exam entry per learner. 5 of 5 learners entered. Double-entry verification pending.",
      entries: buildDemoExamRecords({ institutionId, grade, stream, learningArea: la })
    },
    "exam-scripts": {
      title: "Exam Scripts — Grade 7 North",
      status: "Printed",
      description: "Printed scripts include learner name, admission number, grade, stream, learning area, serial and QR watermark.",
      script_count: 5
    },
    "exam-database": {
      title: "Exam Database — Institution Archive",
      status: "Active",
      description: "Searchable archive of generated exams, marking schemes, and result batches per grade/stream/learning area.",
      exam_count: 12,
      result_batches: 4
    },
    "curriculum-mapping": {
      title: "CBC Curriculum Mapping — Grade 7 Mathematics",
      status: "Mapped",
      description: "Strands: Numbers, Measurement, Geometry, Data Handling. All sub-strands mapped with expected learning outcomes.",
      strand_count: 4,
      sub_strand_count: 12
    },
    "curriculum-management": {
      title: "Curriculum Management — JSS Core",
      status: "Published",
      description: "Manage learning areas, strands, sub-strands and outcomes for Junior Secondary. KICD-aligned structure.",
      learning_area_count: 15
    },
    "learning-areas": {
      title: "Learning Areas — Junior Secondary",
      status: "Active",
      description: "English, Kiswahili, Mathematics, Integrated Science, Social Studies, Pre-Technical Studies, Agriculture, CRE, and optional languages.",
      areas: getAllCbcLearningAreas().slice(0, 20)
    },
    strands: {
      title: "Strands — Pre-Technical Studies Grade 9",
      status: "Validated",
      description: "5 strands from QuestionBank: Foundations, Communication, Materials, Tools & Production, Entrepreneurship.",
      strand_list: [
        "1.0 Foundations of Pre-Technical Studies",
        "2.0 Communication in Pre-Technical Studies",
        "3.0 Materials for Production",
        "4.0 Tools and Production",
        "5.0 Entrepreneurship"
      ]
    },
    "sub-strands": {
      title: "Sub-Strands — Safety on Raised Platforms",
      status: "Approved",
      description: "1.1 Safety on Raised Platforms — learners identify hazards, use guard rails, and apply harness protocols.",
      outcomes: "By the end of the lesson, learners demonstrate safe practices on raised platforms in workshop settings."
    },
    gradebook: {
      title: "Gradebook — Grade 7 North Term 2",
      status: "Calculated",
      description: "Full institution list with learners and scores per learning area. Mean: 76.4%. Top: Cynthia Akinyi (88%).",
      learners: buildDemoExamRecords({ institutionId, grade, stream })
    },
    "results-processing": {
      title: "Results Processing — Grade 7 Streams",
      status: "Released",
      description: "Result scripts generated per grade/stream. CBC bands: EE 2, ME 2, AE 1. Export PDF and Excel available.",
      by_stream: [
        { stream: "North", mean: 76.8, learners: 5 },
        { stream: "South", mean: 72.1, learners: 5 }
      ]
    },
    dashboard: {
      title: "Examination Command Centre",
      status: "Active",
      description:
        "Multi-institution preview — 500 learners, 50 teachers, 100 exams, 10,000 assessment records across 5 institution scopes. Pipeline: Planning → Generation → Entry → Marking → Results with 98.5% marks entry completeness.",
      kpis: {
        exams: scopeMeta.metadata_counts.exams,
        learners: scopeMeta.metadata_counts.learners,
        teachers: scopeMeta.metadata_counts.teachers,
        assessment_records: scopeMeta.metadata_counts.assessment_records,
        pending_moderation: 6,
        entry_completeness: 98.5,
        ...dashboardWidgets
      },
      subjects: DEMO_SUBJECTS,
      workflow_statuses: DEMO_APPROVAL_STATUSES
    },
    "outcome-engine": {
      title: "Achievement Level Dashboard",
      status: "Published",
      description: "CBC achievement band distribution — EE, ME, AE, BE — across grades and learning areas.",
      achievement_bands: { EE: 142, ME: 218, AE: 96, BE: 44 },
      subjects: DEMO_SUBJECTS,
      workflow_statuses: DEMO_APPROVAL_STATUSES
    },
    "cbc-competency-dashboard": {
      title: "CBC Competency Dashboard",
      status: "Published",
      description: "Competency evidence coverage and mastery tracking aligned to KICD strands.",
      competencies_assessed: 1240,
      evidence_uploads: 856,
      subjects: DEMO_SUBJECTS,
      workflow_statuses: DEMO_APPROVAL_STATUSES
    },
    "examination-analytics-dashboard": {
      title: "Examination Analytics Dashboard",
      status: "Published",
      description: "Examination performance trends, subject comparisons and cohort analysis.",
      mean_score: 76.4,
      top_subject: "Mathematics",
      weakest_subject: "Kiswahili",
      subjects: DEMO_SUBJECTS,
      workflow_statuses: DEMO_APPROVAL_STATUSES
    },
    "assessment-analytics-dashboard": {
      title: "Assessment Analytics Dashboard",
      status: "Published",
      description: "Continuous assessment analytics — CAT, weekly tests and CBC formative records.",
      assessments_conducted: 10000,
      exam_types: DEMO_EXAM_TYPES,
      subjects: DEMO_SUBJECTS,
      workflow_statuses: DEMO_APPROVAL_STATUSES
    }
  };
  const payload = byTab[tab] || {
    title: `Demo — ${tab.replace(/-/g, " ")}`,
    status: "Published",
    description: `Readable demo record for ${tab} submodule. Load demo data to populate workspace with sample CBC examination content.`,
    grade,
    stream,
    learning_area: la
  };
  return { ...base, ...payload, readable_summary: payload.description || payload.title };
}

module.exports = {
  CATALOG_PATH,
  buildFullCurriculumCatalog,
  loadOrBuildCatalog,
  getCatalogSummary,
  filterCatalogEntries,
  buildBulkCbcEntries,
  buildDemoExamRecords,
  buildSubmoduleDemoPayload,
  buildDemoScopeMetadata,
  buildDashboardWidgetsDemo,
  formatDashboardWidgetCards,
  DEMO_EXAM_TYPES,
  DEMO_SUBJECTS,
  DEMO_APPROVAL_STATUSES,
  DEMO_INSTITUTIONS,
  getJuniorSecondaryCoreSeedRows
};
