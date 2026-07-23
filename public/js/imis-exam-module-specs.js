/**
 * IMIS Examination Engine — Per-module flow & role specifications (rev248).
 * Enterprise fields: lifecycle, dependencies, events, panels, dashboardHooks, 20+ flows.
 */
(function (global) {
  const FLOW_KEYS = [
    "ui", "functional", "workflow", "business", "operation", "dependency", "data",
    "governance", "audit", "analytics", "ai", "recovery", "security"
  ];

  const OPEN_LEGACY_PRIMARY_TABS = new Set([
    "curriculum-mapping", "question-bank", "competency-tracking", "exam-scripts",
    "exam-entry", "gradebook", "report-cards", "analytics", "ai-assistant",
    "compliance", "archives", "settings", "configuration",
    "exam-curriculum-mapping", "exam-question-bank", "exam-competency-tracking"
  ]);

  const GROUP_ARCHETYPE = {
    Core: "core-governance",
    Planning: "planning",
    Content: "content",
    "Assessment Types": "assessment-type",
    Processing: "processing",
    Results: "results",
    Analytics: "analytics",
    Operations: "operations",
    AI: "ai",
    Compliance: "compliance",
    Extended: "extended",
    "Enterprise+": "enterprise",
    Curriculum: "curriculum-editor",
    Teaching: "notes-editor",
    "Academic Operations": "operations-command",
    "Learner Academic Management": "learner-profile",
    "Academic Analytics": "institutional-analytics",
    "Academic AI": "ai-assistant",
    "Academic Governance": "governance-gates"
  };

  /** Authoritative per-module definitions — role, archetype, flows, sections, legacy only when correct. */
  const MODULE_DEFS = {
    dashboard: {
      archetype: "command-centre",
      purpose: "Operational command centre — monitor pipeline, KPIs, bottlenecks; not a static report.",
      sections: ["Pipeline Monitor", "Assessment Statistics", "Results Statistics", "Academic Statistics", "Workflow Alerts", "Calendar", "AI Insights", "Live Analytics"],
      flows: {
        ui: ["Context bar → KPI strip → Pipeline grid → Section workspace → Side workflow/audit"],
        functional: ["Filter by year/term/grade → Refresh KPIs → Drill workflow stage → Open target module"],
        workflow: ["Draft → Review → Approval → Generation → Admin → Marking → Moderation → Verification → Results → Release"],
        business: ["Institution monitors examination lifecycle health and escalates delays"],
        operation: ["Poll /api/exam-engine/dashboard/command-center every context change"],
        dependency: { upstream: ["configuration", "academic-calendar"], downstream: ["operations-center", "all modules via event bus"] },
        data: { inputs: ["exam_module_settings", "academic_exams", "academic_marks", "exam_results_batches"], outputs: ["dashboard KPIs", "EXAM_CONTEXT_CHANGED events"] },
        governance: { gates: ["SSD cross-institution scope"], roles: ["HOI", "ICT", "DoS", "HoD", "Teacher"] },
        audit: { events: ["DASHBOARD_REFRESH", "WORKFLOW_STAGE_OPEN"] },
        analytics: { metrics: ["assessment counts", "pending results", "mean %", "promotion ready"] }
      },
      productionTab: null
    },
    configuration: {
      archetype: "policy-config",
      openLegacyPrimary: true,
      purpose: "Master policy — sessions, types, grading, promotion, graduation, workflow, security rules.",
      sections: ["Assessment Sessions", "Assessment Types", "Academic Calendar Rules", "Grading Rules", "CBC Levels", "Promotion Rules", "Graduation Rules", "Workflow Rules", "Security Rules", "Print Rules"],
      flows: {
        ui: ["Policy category nav → Form grid → Validate → Save institution JSON"],
        functional: ["Define session catalog → Set term weights → Configure achievement bands → Publish policy"],
        workflow: ["Draft policy → Principal approval → Activate → Version lock"],
        business: ["Institution examination rules source of truth for all modules"],
        operation: ["GET/PUT /api/exam-engine/sessions, achievement-levels, dependencies"],
        dependency: { upstream: [], downstream: ["exam-generation", "results-processing", "promotion", "outcome-engine"] },
        data: { inputs: ["institution settings"], outputs: ["exam_module_settings", "session catalog"] },
        governance: { gates: ["HOI/ICT edit", "Teacher read-only"], roles: ["HEAD_OF_INSTITUTION", "ICT_MANAGER"] },
        audit: { events: ["POLICY_UPDATED", "SESSION_CATALOG_CHANGED"] },
        analytics: { metrics: ["policy completeness", "active sessions count"] }
      },
      productionTab: "settings",
      handler: "legacy"
    },
    "curriculum-mapping": {
      archetype: "curriculum-editor",
      purpose: "CBC curriculum intelligence — learning areas, strands, sub-strands, competencies, values, PCIs, coverage.",
      sections: ["Learning Areas", "Strands", "Sub-Strands", "Learning Outcomes", "Competencies", "Values", "PCIs", "Assessment Matrix", "Coverage", "Gap Analysis", "Completeness"],
      flows: {
        ui: ["Select grade → Learning area → Strand tree → Sub-strand checkboxes → Save mapping"],
        functional: ["Add LA → Map strands → Link competencies → Run coverage scan"],
        workflow: ["Map → Validate → Approve curriculum → Publish to content modules"],
        business: ["All exam content must trace to curriculum mapping"],
        operation: ["/api/meta/lesson-plan-cascade", "curriculum persistence APIs"],
        dependency: { upstream: ["configuration"], downstream: ["exam-generation", "assessment-factory", "question-bank"] },
        data: { inputs: ["CBC structure", "institution grades"], outputs: ["mapping records", "coverage %"] },
        governance: { gates: ["SSD/HOI curriculum edit"], roles: ["SUPER_SYSTEM_DEVELOPER", "HEAD_OF_INSTITUTION", "DoS"] },
        audit: { events: ["CURRICULUM_MAPPED", "COVERAGE_SCAN"] },
        analytics: { metrics: ["coverage by grade", "gap count", "completeness %"] }
      },
      productionTab: "curriculum",
      openLegacyPrimary: true,
      cbcCascade: true
    },
    "assessment-framework": {
      archetype: "framework-matrix",
      purpose: "Assessment weightings, blueprints, rubrics, templates — not curriculum content.",
      sections: ["Categories", "Weight Matrix", "Blueprint Templates", "Rubric Templates", "Time Templates", "Portfolio Rules", "Validation Rules"],
      flows: {
        ui: ["Category picker → Weight grid (CAT/project/end-term) → Template attach → Validate 100%"],
        functional: ["Set CAT % → Set project % → Link blueprint → Save framework"],
        workflow: ["Draft framework → HoD review → Principal approve"],
        business: ["Defines how marks combine into term results"],
        operation: ["/api/exam-engine/dependencies", "framework templates store"],
        dependency: { upstream: ["curriculum-mapping", "configuration"], downstream: ["exam-generation", "results-processing", "gradebook"] },
        data: { inputs: ["assessment types"], outputs: ["weight matrix", "blueprint IDs"] },
        governance: { gates: ["HoD/DoS edit weights"], roles: ["HEAD_OF_DEPARTMENT", "DIRECTOR_OF_STUDIES"] },
        audit: { events: ["FRAMEWORK_SAVED", "WEIGHTS_VALIDATED"] },
        analytics: { metrics: ["framework adoption", "weight balance"] }
      },
      productionTab: null
    },
    "outcome-engine": {
      archetype: "achievement-bands",
      purpose: "CBC achievement levels EE/ME/AE/BE/EM and special codes — bands, comments, interventions.",
      sections: ["EE Band", "ME Band", "AE Band", "BE Band", "EM Band", "Special Codes", "Teacher Comments", "Parent Guidance", "Interventions"],
      flows: {
        ui: ["Band min/max sliders → Descriptor text → Color → Save → Preview learner assignment"],
        functional: ["Configure ranges → Map competencies → Set comment templates"],
        workflow: ["Configure → Validate non-overlap → Activate for marking"],
        business: ["CBC reporting language for all results outputs"],
        operation: ["PUT /api/exam-engine/achievement-levels"],
        dependency: { upstream: ["configuration"], downstream: ["marking", "gradebook", "report-cards", "moderation"] },
        data: { inputs: ["institution policy"], outputs: ["achievement level config", "band assignment rules"] },
        governance: { gates: ["HOI approves band changes"], roles: ["HEAD_OF_INSTITUTION", "DoS"] },
        audit: { events: ["ACHIEVEMENT_LEVELS_UPDATED"] },
        analytics: { metrics: ["band distribution", "% EE per grade"] }
      },
      productionTab: null
    },
    "exam-generation": {
      archetype: "paper-generation",
      purpose: "Produce examination papers — session, blueprint, strands, structure, serial, print.",
      sections: ["Assessment Profile", "Curriculum Selection", "Blueprint", "Question Sources", "Structure", "Generate", "Preview", "Print", "Archive"],
      flows: {
        ui: ["Session/year/term/grade/stream/LA → Strands → Structure % → Generate → Preview → Print"],
        functional: ["Select profile → Map strands → Auto-generate → Watermark → Export PDF"],
        workflow: ["Draft → Moderation → Approval → Published → Printed"],
        business: ["Official exam paper production"],
        operation: ["POST /api/academic/exams/auto-generate"],
        dependency: { upstream: ["curriculum-mapping", "question-bank", "assessment-framework"], downstream: ["exam-administration", "exam-entry", "marking"] },
        data: { inputs: ["questions", "blueprint"], outputs: ["academic_exams", "exam text", "serials"] },
        governance: { gates: ["Teacher create", "HoD moderate", "HOI approve publish"], roles: ["TEACHER", "HoD", "DoS"] },
        audit: { events: ["EXAM_GENERATED", "EXAM_PUBLISHED", "PRINT_JOB"] },
        analytics: { metrics: ["papers per term", "generation time"] }
      },
      productionTab: "exam-generation",
      openLegacyPrimary: true
    },
    "exam-entry": {
      archetype: "mark-capture",
      purpose: "Capture learner marks per assessment — batch create, grid entry, validate.",
      sections: ["Batch Setup", "Learner Grid", "Score Entry", "Validation", "Submit to Moderation"],
      flows: {
        ui: ["Select exam/batch → Load learner grid → Enter scores → Validate → Submit"],
        functional: ["Create batch → Import marks → Validate range → Lock for moderation"],
        workflow: ["Entry → Validate → Moderate → Verify → Process"],
        business: ["Official mark capture before results"],
        operation: ["results batch APIs", "/api/examinations/marks"],
        dependency: { upstream: ["exam-generation", "exam-administration"], downstream: ["moderation", "verification", "gradebook"] },
        data: { inputs: ["learner roster", "max scores"], outputs: ["academic_marks", "exam_results_batches"] },
        governance: { gates: ["Teacher entry", "HoD lock batch"], roles: ["TEACHER", "CLASS_TEACHER"] },
        audit: { events: ["MARKS_ENTERED", "BATCH_SUBMITTED"] },
        analytics: { metrics: ["entry completion %", "mean per subject"] }
      },
      productionTab: "exam-entry",
      openLegacyPrimary: true,
      resultsWorkflow: "create"
    },
    "question-bank": {
      archetype: "item-repository",
      purpose: "Question repository — create, import, moderate, tag, exposure control.",
      sections: ["Item Creation", "Import", "Moderation Queue", "Approval", "Difficulty", "Tags", "Exposure", "Analytics", "Archive"],
      flows: {
        ui: ["Item form → Attach strand/competency → Submit → Reviewer queue → Approve → Publish"],
        functional: ["Create item → Tag difficulty → Submit moderation → Approve → Available for generation"],
        workflow: ["DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → PUBLISHED → RETIRED"],
        business: ["Controlled item bank for exams and CATs"],
        operation: ["/api/exam-engine/questions/moderation/*", "exam_question_bank"],
        dependency: { upstream: ["curriculum-mapping"], downstream: ["exam-generation", "assessment-factory", "exposure-control"] },
        data: { inputs: ["items JSON"], outputs: ["exam_question_bank rows", "moderation events"] },
        governance: { gates: ["HoD review", "Principal publish"], roles: ["TEACHER", "HoD"] },
        audit: { events: ["ITEM_SUBMITTED", "ITEM_APPROVED", "ITEM_RETIRED"] },
        analytics: { metrics: ["items by difficulty", "exposure count", "approval rate"] }
      },
      productionTab: "question-bank",
      openLegacyPrimary: true
    },
    "assessment-factory": {
      archetype: "artifact-factory",
      purpose: "Generate 16 CBC-aligned artifact types in one batch — homework, CAT, notes, schemes.",
      sections: ["Artifact Profile", "Curriculum Target", "Artifact Type", "Configuration", "Generate Package", "Preview", "Publish"],
      flows: {
        ui: ["Grade/LA/strand → Select artifact types → Generate batch → Review package → Publish"],
        functional: ["Pick 1–16 artifacts → Factory generate → Persist versions"],
        workflow: ["Configure → Generate → Review → Publish to library"],
        business: ["Bulk content creation for teachers"],
        operation: ["POST /api/exam-engine/factory/generate"],
        dependency: { upstream: ["curriculum-mapping"], downstream: ["digital-library", "teacher-notes", "exam-generation"] },
        data: { inputs: ["cascade selections"], outputs: ["academic_exams", "teacher_resources", "16 artifacts"] },
        governance: { gates: ["Teacher generate", "HoD review optional"], roles: ["TEACHER", "SENIOR_TEACHER"] },
        audit: { events: ["FACTORY_BATCH_CREATED", "ARTIFACT_PUBLISHED"] },
        analytics: { metrics: ["artifacts per LA", "factory success rate"] }
      },
      productionTab: null,
      handler: "factory"
    },
    marking: {
      archetype: "marking-queue",
      purpose: "Marking operations — queue scripts, apply rubrics, assign bands, forward to moderation.",
      sections: ["Marking Queue", "Script Assignment", "Rubric Scoring", "CBC Band Preview", "Quality Check", "Forward"],
      flows: {
        ui: ["Queue list → Open script → Rubric panel → Score → Band preview → Forward"],
        functional: ["Assign marker → Score criteria → Flag outliers → Submit queue"],
        workflow: ["Assigned → In progress → Completed → Moderation queue"],
        business: ["Structured marking before moderation"],
        operation: ["results workflow validate step"],
        dependency: { upstream: ["exam-entry", "outcome-engine"], downstream: ["moderation"] },
        data: { inputs: ["scripts", "rubrics"], outputs: ["marked scores", "band previews"] },
        governance: { gates: ["Marker role", "Dual mark optional"], roles: ["TEACHER", "HoD"] },
        audit: { events: ["SCRIPT_MARKED", "RUBRIC_APPLIED"] },
        analytics: { metrics: ["queue depth", "marker throughput"] }
      },
      productionTab: null,
      resultsWorkflow: "validate"
    },
    moderation: {
      archetype: "moderation-queue",
      purpose: "Moderate marks — reviewer assignment, corrections, recommendations.",
      sections: ["Moderation Queue", "Reviewer Assignment", "Corrections", "Recommendations", "Forward to Verification"],
      flows: {
        ui: ["Queue → Assign reviewer → Compare marks → Adjust → Sign off"],
        functional: ["Pull batch → Review outliers → Apply corrections → Approve forward"],
        workflow: ["Pending → Under review → Corrected → Approved"],
        business: ["Quality assurance on mark accuracy"],
        operation: ["results workflow moderate step"],
        dependency: { upstream: ["marking"], downstream: ["verification"] },
        data: { inputs: ["mark batches"], outputs: ["moderated marks", "moderation notes"] },
        governance: { gates: ["HoD/DoS moderator"], roles: ["HEAD_OF_DEPARTMENT", "DoS"] },
        audit: { events: ["MODERATION_STARTED", "MODERATION_APPROVED"] },
        analytics: { metrics: ["correction rate", "moderation SLA"] }
      },
      productionTab: null,
      resultsWorkflow: "moderate"
    },
    verification: {
      archetype: "verification-checklist",
      purpose: "Verify moderated marks — cross-check, CBC bands, principal review.",
      sections: ["Verification Queue", "Cross-check", "CBC Bands", "Principal Review", "Approve Processing"],
      flows: {
        ui: ["Select batch → Cross-check totals → Band distribution chart → Principal sign-off"],
        functional: ["Verify arithmetic → Confirm bands → Approve for processing"],
        workflow: ["Pending verify → Verified → Ready for process"],
        business: ["Final academic sign-off before results engine"],
        operation: ["results workflow verify step"],
        dependency: { upstream: ["moderation"], downstream: ["results-processing"] },
        data: { inputs: ["moderated batches"], outputs: ["verified status"] },
        governance: { gates: ["HOI/D/Principal approval"], roles: ["HEAD_OF_INSTITUTION", "DEPUTY_HEAD_OF_INSTITUTION"] },
        audit: { events: ["VERIFICATION_COMPLETE"] },
        analytics: { metrics: ["verification turnaround", "band shift %"] }
      },
      productionTab: null,
      resultsWorkflow: "verify"
    },
    "results-processing": {
      archetype: "results-engine",
      purpose: "Process verified results — means, CBC processing, release to portals.",
      sections: ["Select Batch", "Process Results", "Mean & Ranks", "CBC Processing", "Release", "Archive"],
      flows: {
        ui: ["Batch picker → Process → Mean table → CBC assign → Release toggle"],
        functional: ["Run process → Calculate means → Assign bands → Release to parent portal"],
        workflow: ["Process → Release → Archive"],
        business: ["Official results publication"],
        operation: ["results workflow process/release APIs"],
        dependency: { upstream: ["verification"], downstream: ["gradebook", "report-cards", "promotion", "dashboard"] },
        data: { inputs: ["verified batches"], outputs: ["processed results", "released flags"] },
        governance: { gates: ["HOI release only"], roles: ["HEAD_OF_INSTITUTION"] },
        audit: { events: ["RESULTS_PROCESSED", "RESULTS_RELEASED"] },
        analytics: { metrics: ["mean by grade", "release latency"] }
      },
      productionTab: null,
      resultsWorkflow: "process",
      alsoRelease: true,
      cbcBands: true
    },
    gradebook: {
      archetype: "gradebook-matrix",
      purpose: "Class gradebook — subjects, learners, term aggregates, CBC bands.",
      sections: ["Class Selection", "Subject Matrix", "Learner Rows", "Term Summary", "Export"],
      flows: {
        ui: ["Grade/stream → Load matrix → Filter subject → Export Excel/PDF"],
        functional: ["Load overview → Drill learner → Print class summary"],
        workflow: ["Read released results only"],
        business: ["Teacher/HoD class performance view"],
        operation: ["/api/examinations/gradebook/overview"],
        dependency: { upstream: ["results-processing"], downstream: ["report-cards", "analytics"] },
        data: { inputs: ["released marks"], outputs: ["gradebook export"] },
        governance: { gates: ["Teacher own class", "HoD department"], roles: ["TEACHER", "HoD"] },
        audit: { events: ["GRADEBOOK_EXPORTED"] },
        analytics: { metrics: ["class mean", "subject weak areas"] }
      },
      productionTab: "gradebook",
      openLegacyPrimary: true
    },
    "report-cards": {
      archetype: "report-builder",
      purpose: "CBC report cards — learner selection, bands, comments, parent release.",
      sections: ["Cohort Selection", "CBC Achievement", "Teacher Comments", "Parent Guidance", "Preview", "Print Release"],
      flows: {
        ui: ["Select cohort → Preview cards → Edit comments → Batch print → Release"],
        functional: ["Generate PDFs → Queue print → Parent portal push"],
        workflow: ["Draft comments → HoD review → HOI release"],
        business: ["Parent-facing CBC report output"],
        operation: ["print jobs API", "assessment-reports legacy"],
        dependency: { upstream: ["gradebook", "outcome-engine"], downstream: ["parent-engagement", "print-management"] },
        data: { inputs: ["learner results", "comments"], outputs: ["PDF report cards"] },
        governance: { gates: ["HOI release to parents"], roles: ["TEACHER", "HEAD_OF_INSTITUTION"] },
        audit: { events: ["REPORT_CARD_GENERATED", "PARENT_RELEASE"] },
        analytics: { metrics: ["% EE/ME per cohort", "print queue"] }
      },
      productionTab: "assessment-reports",
      openLegacyPrimary: true,
      cbcBands: true,
      downloadPrint: true
    },
    promotion: {
      archetype: "promotion-decisions",
      purpose: "Promotion decisions — eligibility, performance, principal approval.",
      sections: ["Eligibility Rules", "Learner List", "Decision", "Principal Approval", "Archive"],
      flows: {
        ui: ["Filter grade → List learners → Decision dropdown → Save → Report"],
        functional: ["Load eligibility → Record decision → Export list"],
        workflow: ["Requires released results batch"],
        business: ["End-year promotion governance"],
        operation: ["/api/exam-engine/promotion"],
        dependency: { upstream: ["results-processing"], downstream: ["graduation", "analytics"] },
        data: { inputs: ["results", "rules"], outputs: ["promotion_decisions"] },
        governance: { gates: ["HOI final approval"], roles: ["HEAD_OF_INSTITUTION"] },
        audit: { events: ["PROMOTION_DECISION"] },
        analytics: { metrics: ["promotion rate", "retention rate"] }
      },
      productionTab: null,
      workspaceType: "promotion"
    },
    graduation: {
      archetype: "graduation-decisions",
      purpose: "Graduation eligibility, certificates, transcript triggers.",
      sections: ["Requirements", "Competency Check", "Eligible List", "Certificate Queue", "Archive"],
      flows: {
        ui: ["Form 4 filter → Competency check → Mark eligible → Certificate queue"],
        functional: ["Verify requirements → Record eligibility → Trigger certificates"],
        workflow: ["Requires released results + promotion where applicable"],
        business: ["Graduation governance"],
        operation: ["/api/exam-engine/graduation"],
        dependency: { upstream: ["promotion", "results-processing"], downstream: ["certificates", "transcripts"] },
        data: { inputs: ["learner competency", "results"], outputs: ["graduation_decisions"] },
        governance: { gates: ["HOI certify"], roles: ["HEAD_OF_INSTITUTION"] },
        audit: { events: ["GRADUATION_DECISION"] },
        analytics: { metrics: ["graduation rate"] }
      },
      productionTab: null,
      workspaceType: "graduation"
    },
    workflow: {
      archetype: "governance-gates",
      purpose: "Workflow governance — status catalog, gates, transitions, ownership.",
      sections: ["Status Catalog", "Gate Rules", "Transitions", "Ownership Matrix", "Test Gate"],
      flows: {
        ui: ["Gate diagram → Transition form → Validate → Record transition"],
        functional: ["Define gates → Test assessment transition → Audit log"],
        workflow: ["Central gate engine for all modules"],
        business: ["Prevents invalid state changes"],
        operation: ["/api/exam-engine/workflow/*"],
        dependency: { upstream: ["configuration"], downstream: ["all processing modules"] },
        data: { inputs: ["assessment status"], outputs: ["transition events"] },
        governance: { gates: ["ICT/HOI configure"], roles: ["ICT_MANAGER", "HEAD_OF_INSTITUTION"] },
        audit: { events: ["WORKFLOW_TRANSITION", "GATE_BLOCKED"] },
        analytics: { metrics: ["blocked transitions", "SLA breaches"] }
      },
      productionTab: null,
      governance: true
    },
    "approval-matrix": {
      archetype: "approval-matrix",
      purpose: "Approval chains per assessment type — who approves what.",
      sections: ["Assessment Types", "Approval Chains", "Role Mapping", "Escalation", "Test Chain"],
      flows: {
        ui: ["Type selector → Chain builder → Save matrix"],
        functional: ["Map Teacher→HoD→HOI chains per assessment type"],
        workflow: ["Feeds moderation/approval in content modules"],
        business: ["Institutional approval policy"],
        operation: ["/api/exam-engine/approval-matrix"],
        dependency: { upstream: ["configuration"], downstream: ["exam-generation", "question-bank"] },
        data: { inputs: ["roles"], outputs: ["approval_matrix JSON"] },
        governance: { gates: ["HOI defines chains"], roles: ["HEAD_OF_INSTITUTION"] },
        audit: { events: ["APPROVAL_MATRIX_UPDATED"] },
        analytics: { metrics: ["pending approvals by chain"] }
      },
      productionTab: null,
      approvalMatrix: true
    },
    "operations-center": {
      archetype: "operations-command",
      purpose: "Operations command — pipeline SLA, bottlenecks, pending queues.",
      sections: ["Pipeline", "Pending Actions", "SLA Monitor", "Bottlenecks", "Escalations"],
      flows: {
        ui: ["Pipeline heatmap → Pending list → Assign owner → Resolve"],
        functional: ["Monitor SLA → Escalate overdue → Reassign"],
        workflow: ["Cross-module operations view"],
        business: ["Examination operations control tower"],
        operation: ["/api/exam-engine/operations/overview"],
        dependency: { upstream: ["all modules"], downstream: ["dashboard"] },
        data: { inputs: ["queue depths"], outputs: ["ops alerts"] },
        governance: { gates: ["HOI/DoS ops view"], roles: ["HEAD_OF_INSTITUTION", "DoS"] },
        audit: { events: ["OPS_ESCALATION"] },
        analytics: { metrics: ["bottleneck stages", "overdue count"] }
      },
      productionTab: null,
      operations: true
    },
    "audit-command-center": {
      archetype: "audit-trail",
      purpose: "Full examination audit — all mutations, actors, institutions.",
      sections: ["Event Stream", "Filter", "Export", "Compliance Report", "Archive"],
      flows: {
        ui: ["Filter actor/module/date → Stream → Export CSV"],
        functional: ["Search audit → Generate compliance report"],
        workflow: ["Read-only audit consumption"],
        business: ["Regulatory and internal audit"],
        operation: ["audit_logs", "/api/exam-engine/audit"],
        dependency: { upstream: ["all modules"], downstream: ["compliance"] },
        data: { inputs: ["audit_logs"], outputs: ["audit exports"] },
        governance: { gates: ["HOI/SSD view"], roles: ["HEAD_OF_INSTITUTION", "SUPER_SYSTEM_DEVELOPER"] },
        audit: { events: ["AUDIT_EXPORT"] },
        analytics: { metrics: ["events per module", "actor activity"] }
      },
      productionTab: null,
      auditCommand: true,
      embeddedAuditStream: true
    },
    analytics: {
      archetype: "analytics-dashboard",
      purpose: "Institution academic analytics — trends, weak areas, drill-down.",
      sections: ["Overview", "By Grade", "By Stream", "By Learning Area", "Trends", "Export"],
      flows: {
        ui: ["Context filters → Chart grid → Drill dimension → Export"],
        functional: ["Apply filters → Load trends → Identify weak LA"],
        workflow: ["Read-only analytics on released data"],
        business: ["Academic performance intelligence"],
        operation: ["exam analytics APIs", "legacy analytics tab"],
        dependency: { upstream: ["results-processing", "gradebook"], downstream: ["dashboard", "AI modules"] },
        data: { inputs: ["marks", "exams"], outputs: ["charts", "exports"] },
        governance: { gates: ["Role-based drill scope"], roles: ["HOI", "HoD", "DoS"] },
        audit: { events: ["ANALYTICS_EXPORT"] },
        analytics: { metrics: ["mean trends", "band distribution", "weak competencies"] }
      },
      productionTab: "analytics",
      openLegacyPrimary: true
    },
    "county-analytics": {
      archetype: "rollup-analytics",
      purpose: "County-level aggregation across institutions.",
      sections: ["County Select", "Institution Compare", "Grade Rollup", "LA Rollup", "Export"],
      flows: {
        ui: ["County → Institution list → Rollup charts"],
        functional: ["Aggregate institution KPIs to county"],
        workflow: ["MOD/TSC/SSD scope"],
        business: ["County education monitoring"],
        operation: ["/api/exam-engine/analytics/county-rollup"],
        dependency: { upstream: ["institutional-analytics"], downstream: ["national-analytics"] },
        data: { inputs: ["institution summaries"], outputs: ["county rollup JSON"] },
        governance: { gates: ["MOD/TSC/SSD"], roles: ["MOD", "TSC", "SUPER_SYSTEM_DEVELOPER"] },
        audit: { events: ["COUNTY_ROLLUP_VIEW"] },
        analytics: { metrics: ["county mean", "institution rank"] }
      },
      productionTab: null,
      countyRollup: true
    },
    "national-analytics": {
      archetype: "rollup-analytics",
      purpose: "National-level benchmarking and rollups.",
      sections: ["National Overview", "County Compare", "Benchmarks", "Export"],
      flows: {
        ui: ["National dashboard → County drill → Benchmark lines"],
        functional: ["Aggregate county to national"],
        workflow: ["MOD/SSD scope"],
        business: ["National education intelligence"],
        operation: ["/api/exam-engine/analytics/national-rollup"],
        dependency: { upstream: ["county-analytics"], downstream: ["dashboard-moe"] },
        data: { inputs: ["county rollups"], outputs: ["national rollup JSON"] },
        governance: { gates: ["MOD only"], roles: ["MOD", "SUPER_SYSTEM_DEVELOPER"] },
        audit: { events: ["NATIONAL_ROLLUP_VIEW"] },
        analytics: { metrics: ["national mean", "county variance"] }
      },
      productionTab: null,
      nationalRollup: true
    },
    "digital-exam": {
      archetype: "cbt-runtime",
      purpose: "Secure CBT — session start, lockdown, submit, marks integration.",
      sections: ["Session Setup", "Secure Browser Check", "Learner Session", "Submit", "Audit"],
      flows: {
        ui: ["Exam picker → Learner ID → Mode secure-browser → Start → Submit score"],
        functional: ["Validate lockdown → Run session → Push marks"],
        workflow: ["Session → Submit → Marks batch"],
        business: ["Digital examination delivery"],
        operation: ["CBT session APIs", "secure-browser validation"],
        dependency: { upstream: ["exam-generation"], downstream: ["exam-entry", "marking"] },
        data: { inputs: ["exam_id", "learner_id"], outputs: ["cbt_sessions", "marks"] },
        governance: { gates: ["ICT enable CBT"], roles: ["ICT_MANAGER", "TEACHER"] },
        audit: { events: ["CBT_SESSION_START", "CBT_SUBMIT"] },
        analytics: { metrics: ["session completion", "secure mode %"] }
      },
      productionTab: null,
      cbt: true
    },
    homework: {
      archetype: "assessment-type-homework",
      purpose: "Homework lifecycle — assign, submit, mark, aggregate to CAT weight.",
      sections: ["Assignment Setup", "Distribution", "Submission Tracker", "Marking", "Weight Contribution"],
      flows: {
        ui: ["Create HW → Assign class → Track submissions → Mark → CAT weight link"],
        functional: ["Define HW → Publish → Collect marks → Roll to continuous assessment"],
        workflow: ["Assign → Submit → Mark → Include in term weight"],
        business: ["Continuous assessment component"],
        operation: ["assessment type APIs", "dependency weights"],
        dependency: { upstream: ["assessment-framework"], downstream: ["gradebook", "results-processing"] },
        data: { inputs: ["assignment def"], outputs: ["HW marks"] },
        governance: { gates: ["Teacher assign"], roles: ["TEACHER"] },
        audit: { events: ["HW_ASSIGNED", "HW_MARKED"] },
        analytics: { metrics: ["submission rate", "HW mean"] }
      },
      productionTab: null
    }
  };

  /** Per-examTab archetype overrides (118 registry modules). */
  const EXPLICIT_ARCHETYPE = {
    "exam-registration": "registration-desk",
    "exam-planning": "planning-calendar",
    timetabling: "schedule-grid",
    "room-seating": "seating-map",
    invigilation: "invigilation-roster",
    "exam-administration": "administration-checklist",
    "assessment-bank": "assessment-repository",
    "marking-scheme": "scheme-builder",
    "teacher-notes": "notes-editor",
    "learner-notes": "notes-editor",
    "reference-materials": "resource-library",
    "digital-library": "resource-library",
    "holiday-work": "assessment-type-assignment",
    "assignment-mgmt": "assessment-type-assignment",
    "project-mgmt": "assessment-type-project",
    "practical-mgmt": "assessment-type-practical",
    "oral-mgmt": "assessment-type-oral",
    "observation-mgmt": "assessment-type-observation",
    "portfolio-mgmt": "assessment-type-portfolio",
    "continuous-assessment": "assessment-type-continuous",
    "cbc-center": "cbc-assessment-hub",
    "competency-tracking": "competency-tracker",
    "exam-attendance": "attendance-roster",
    "exam-scripts": "script-inventory",
    "script-security": "security-monitor",
    ranking: "ranking-engine",
    position: "position-engine",
    transcripts: "transcript-builder",
    certificates: "certificate-generator",
    awards: "awards-registry",
    appeals: "appeals-queue",
    "parent-comm": "comm-hub",
    "learner-comm": "comm-hub",
    "teacher-comm": "comm-hub",
    "cbc-analytics": "cbc-analytics",
    "competency-analytics": "competency-analytics",
    "institutional-analytics": "institutional-analytics",
    "workflow-orchestration": "orchestration-log",
    "assessment-lifecycle": "lifecycle-tracker",
    "competency-evidence": "evidence-portfolio",
    "intervention-management": "intervention-planner",
    "learner-growth": "growth-tracker",
    "report-templates": "template-editor",
    "document-generation": "document-generator",
    "print-management": "print-queue",
    "enterprise-search": "search-console",
    "data-quality": "data-quality-dashboard",
    "ai-assistant": "ai-assistant",
    "ai-exam-generator": "ai-paper-assist",
    "ai-marking": "ai-marking-assist",
    "ai-moderation": "ai-moderation-assist",
    "ai-predictor": "ai-predictor",
    "ai-risk": "ai-risk-detector",
    "ai-comments": "ai-comment-gen",
    "ai-report-writer": "ai-report-gen",
    compliance: "compliance-checklist",
    "audit-center": "audit-trail",
    archives: "archive-browser",
    recovery: "recovery-console",
    "backup-center": "backup-console",
    "api-center": "api-console",
    "mobile-assessment": "mobile-config",
    "offline-assessment": "offline-config",
    integration: "integration-console",
    "security-center": "security-console",
    "dashboard-integration": "integration-hub",
    settings: "policy-config",
    "academic-calendar": "calendar-sync",
    "learner-profile": "learner-profile",
    "teacher-workbench": "teacher-workbench",
    "hod-assessment": "hod-dashboard",
    "principal-oversight": "principal-dashboard",
    "learner-workspace": "learner-portal",
    "national-benchmarking": "benchmarking-engine",
    "risk-management": "risk-dashboard",
    "disaster-recovery": "disaster-recovery",
    marketplace: "marketplace-hub",
    "version-control": "version-control",
    "dependency-engine": "dependency-graph",
    "paper-balancing": "paper-balancer",
    "exposure-control": "exposure-monitor",
    "response-analytics": "response-analytics",
    "item-analysis": "item-analysis",
    "quality-assurance": "qa-checklist",
    "security-classification": "classification-matrix",
    collaboration: "collaboration-hub",
    randomization: "randomization-config",
    intervention: "intervention-engine",
    "comment-bank": "comment-bank",
    "event-bus": "event-bus-console"
  };

  const PRODUCTION_TAB_MAP = {
    "curriculum-mapping": "curriculum",
    "exam-generation": "exam-generation",
    "question-bank": "question-bank",
    "exam-entry": "exam-entry",
    "exam-scripts": "exam-scripts",
    gradebook: "gradebook",
    "report-cards": "assessment-reports",
    "competency-tracking": "assessment-tracking",
    analytics: "analytics",
    "ai-assistant": "ai-copilot",
    compliance: "compliance",
    archives: "archives",
    settings: "settings",
    "audit-command-center": null
  };

  const RESULTS_WORKFLOW_MAP = {
    "exam-entry": "create",
    marking: "validate",
    moderation: "moderate",
    verification: "verify",
    "results-processing": "process"
  };

  const defsPopulatedRegistries = new Set();

  function resolveArchetype(mod) {
    if (!mod) return "workspace";
    if (MODULE_DEFS[mod.examTab]?.archetype) return MODULE_DEFS[mod.examTab].archetype;
    if (EXPLICIT_ARCHETYPE[mod.examTab]) return EXPLICIT_ARCHETYPE[mod.examTab];
    return GROUP_ARCHETYPE[mod.group] || "workspace";
  }

  function buildGeneratedDef(mod) {
    const label = mod.label || mod.examTab;
    const archetype = resolveArchetype(mod);
    const tab = mod.examTab;
    const auditKey = tab.toUpperCase().replace(/-/g, "_");
    const def = {
      archetype,
      purpose: `${label} — ${mod.group} role workspace (${archetype}); not a generic exam-generation clone.`,
      sections: archetype.startsWith("assessment-type")
        ? ["Assignment Setup", "Distribution", "Submission Tracker", "Marking", "Weight Contribution"]
        : [`${label} Overview`, "Records", "Processing", "Validation", "Reports"],
      flows: {
        ui: [`${label}: context filters → ${archetype} workspace → role actions`],
        functional: [`Execute ${label} operations scoped to institution policy`],
        workflow: mod.group === "Processing"
          ? ["Entry → Validate → Moderate → Verify → Process → Release"]
          : ["Aligns to master examination pipeline stage"],
        business: [`${label} supports ${mod.group} examination governance`],
        operation: [`/api/exam-engine/${tab}`, "Institution-scoped APIs"],
        dependency: {
          upstream: mod.group === "Core" ? ["configuration"] : ["configuration", "dashboard"],
          downstream: mod.group === "Results" ? ["parent-comm", "analytics", "dashboard"] : ["dashboard"]
        },
        data: { inputs: ["institution context", `${tab} records`], outputs: [`${tab} audit events`] },
        governance: {
          gates: [`Role-based ${mod.group} access`],
          roles: mod.group === "Extended" ? ["HEAD_OF_INSTITUTION", "TEACHER", "PARENT"] : ["HEAD_OF_INSTITUTION", "TEACHER"]
        },
        audit: { events: [`${auditKey}_ACTION`] },
        analytics: { metrics: [`${label} activity`, `${mod.group} KPIs`] }
      },
      productionTab: PRODUCTION_TAB_MAP[tab] || null
    };
    if (OPEN_LEGACY_PRIMARY_TABS.has(tab)) def.openLegacySecondary = true;
    if (tab === "curriculum-mapping") def.cbcCascade = true;
    if (RESULTS_WORKFLOW_MAP[tab]) def.resultsWorkflow = RESULTS_WORKFLOW_MAP[tab];
    if (tab === "results-processing") { def.alsoRelease = true; def.cbcBands = true; }
    if (tab === "report-cards") { def.cbcBands = true; def.downloadPrint = true; }
    if (mod.handler === "factory") def.handler = "factory";
    return def;
  }

  function ensureAllModuleDefs(registry) {
    const key = registry?.engine || registry?.version || "exam";
    if (defsPopulatedRegistries.has(key)) return;
    (registry?.modules || []).forEach((m) => {
      if (!MODULE_DEFS[m.examTab]) MODULE_DEFS[m.examTab] = buildGeneratedDef(m);
    });
    defsPopulatedRegistries.add(key);
  }

  function ensureAllRegistries() {
    const g = typeof window !== "undefined" ? window : globalThis;
    if (g.IMIS_EXAM_ENGINE_REGISTRY) ensureAllModuleDefs(g.IMIS_EXAM_ENGINE_REGISTRY);
    if (g.IMIS_ACADEMIC_ENGINE_REGISTRY) ensureAllModuleDefs(g.IMIS_ACADEMIC_ENGINE_REGISTRY);
  }

  function enrichWithEnterprise(spec) {
    const ENT = global.IMIS_EXAM_ENTERPRISE_LAYER;
    if (!ENT?.enrichSpec) return spec;
    return ENT.enrichSpec(spec);
  }

  function getModuleSpec(examTab, registry) {
    ensureAllRegistries();
    if (registry) ensureAllModuleDefs(registry);
    const mod = registry?.byExamTab?.get(examTab);
    const generated = mod ? buildGeneratedDef(mod) : buildGeneratedDef({ examTab, label: examTab, group: "Core", handler: "workspace" });
    const base = MODULE_DEFS[examTab] || generated;
    const merged = {
      examTab,
      id: mod?.id,
      label: mod?.label || examTab,
      group: mod?.group || "Core",
      handler: mod?.handler || base.handler || "workspace",
      ...generated,
      ...base,
      flows: { ...generated.flows, ...(base.flows || {}) }
    };
    if (OPEN_LEGACY_PRIMARY_TABS.has(examTab)) merged.openLegacySecondary = true;
    return enrichWithEnterprise(merged);
  }

  function getAllModuleSpecs(registry) {
    const specs = {};
    (registry?.modules || []).forEach((m) => {
      specs[m.examTab] = getModuleSpec(m.examTab, registry);
    });
    return specs;
  }

  function shouldUseProductionTab(spec) {
    return Boolean(spec?.openLegacyPrimary || spec?.productionTab);
  }

  global.IMIS_EXAM_MODULE_SPECS = {
    version: "rev248",
    FLOW_KEYS,
    OPEN_LEGACY_PRIMARY_TABS,
    GROUP_ARCHETYPE,
    MODULE_DEFS,
    getModuleSpec,
    getAllModuleSpecs,
    ensureAllRegistries,
    shouldUseProductionTab,
    enrichWithEnterprise
  };
})(typeof window !== "undefined" ? window : globalThis);
