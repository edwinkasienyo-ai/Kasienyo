/**
 * IMIS Examination Engine — Enterprise workspace catalog (rev240).
 * Every submodule: role, vertical sections, KPIs, filters, workflow, toolbar, outputs.
 */
(function (global) {
  const MASTER_PIPELINE = [
    "Academic Calendar", "Assessment Planning", "Assessment Factory", "Curriculum Mapping",
    "Blueprint Design", "Question Selection", "Moderation", "Approval", "Generation",
    "Version Control", "Publishing", "Printing", "Administration", "Attendance",
    "Script Collection", "Mark Entry", "Marking", "Moderation", "Verification",
    "Results Processing", "CBC Processing", "Ranking", "Report Cards", "Promotion",
    "Graduation", "Analytics", "AI Analysis", "Archive", "Recovery"
  ];

  function contextAwareFilters() {
    const ctx = global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE?.getContext?.() || {};
    return [
      { id: "institution", label: "Institution", type: "text", placeholder: ctx.institution || "Institution" },
      { id: "academic_year", label: "Academic Year", type: "text", placeholder: ctx.academic_year || "2026/2027" },
      { id: "term", label: "Term", type: "text", placeholder: ctx.term || "Term" },
      { id: "week", label: "Week", type: "text", placeholder: ctx.week || "Week" },
      { id: "grade", label: "Grade", type: "text", placeholder: ctx.grade || "Grade" },
      { id: "stream", label: "Stream", type: "text", placeholder: ctx.stream || "Stream" },
      { id: "learning_area", label: "Learning Area", type: "text", placeholder: ctx.learning_area || "LA" },
      { id: "department", label: "Department", type: "text", placeholder: ctx.department || "Department" },
      { id: "assessment_session", label: "Session", type: "text", placeholder: ctx.assessment_session || "Session" },
      { id: "assessment_type", label: "Type", type: "text", placeholder: ctx.assessment_type || "Type" },
      { id: "date_from", label: "Date From", type: "text", placeholder: "YYYY-MM-DD" },
      { id: "date_to", label: "Date To", type: "text", placeholder: "YYYY-MM-DD" }
    ];
  }

  const STANDARD_TOOLBAR = [
    { id: "view", label: "View", icon: "fa-eye", tone: "view" },
    { id: "edit", label: "Edit", icon: "fa-pen", tone: "edit" },
    { id: "save", label: "Save", icon: "fa-floppy-disk", tone: "save" },
    { id: "delete", label: "Delete", icon: "fa-trash", tone: "delete" },
    { id: "download", label: "Download", icon: "fa-download", tone: "download" },
    { id: "print", label: "Print", icon: "fa-print", tone: "print" },
    { id: "process", label: "Process", icon: "fa-gears", tone: "process" }
  ];

  const CBC_BAND_OUTPUTS = ["EE Exceeding Expectations", "ME Meeting Expectations", "AE Approaching Expectations", "BE Below Expectations", "EM Emerging"];

  const DEFAULT_ACTIONS = [
    { id: "refresh", label: "Refresh workspace", icon: "fa-rotate", tone: "view" },
    { id: "export", label: "Export view", icon: "fa-file-export", tone: "generate" },
    { id: "audit-trail", label: "Examination audit", icon: "fa-shield-halved", tone: "view", module: "audit-center" },
    { id: "academic-audit-trail", label: "Academic audit", icon: "fa-shield-halved", tone: "view", module: "academic-audit-center", targetModule: "system-academic-engine" }
  ];

  const MODULE_OUTPUT_EXTRAS = {
    "outcome-engine": ["CBC bands EE/ME/AE/BE/EM", "Special codes NA/ABS/INC/EX/TR/DC"],
    "results-processing": ["CBC band distribution", "PDF results summary", "Excel marks export"],
    "report-cards": ["PDF report cards", "Excel learner export", "CBC achievement bands"],
    "exam-generation": ["PDF exam paper", "Marking scheme PDF", "Serial/QR watermark"],
    "assessment-factory": ["16 artifact types", "Factory batch JSON", "Teacher/learner notes"],
    "question-bank": ["Item stats Excel", "Moderation audit PDF"],
    verification: ["CBC band preview", "Verification certificate PDF"],
    "gradebook": ["Excel gradebook", "PDF class summary"]
  };

  const MODULE_TEMPLATES = {
    "exam-generation": ["Exam paper template", "Marking scheme template", "Cover page template"],
    "report-cards": ["CBC report card template", "End-term report template", "Parent guidance template"],
    "report-templates": ["Institution report templates", "MOE compliance template"],
    "assessment-factory": ["Homework template", "CAT template", "End-term template"],
    "document-generation": ["Letterhead template", "Certificate template", "Transcript template"]
  };

  const SECTION_ICONS = {
    default: "fa-circle-dot",
    "Curriculum Selection": "fa-book",
    "Learning Areas": "fa-layer-group",
    "Strands": "fa-sitemap",
    "Sub-Strands": "fa-diagram-project",
    "Competencies": "fa-bullseye",
    "Values": "fa-heart",
    "Assessment Profile": "fa-id-card",
    "Question Creation": "fa-pen",
    "Moderation": "fa-scale-balanced",
    "Approval": "fa-check-double",
    "Analytics": "fa-chart-line",
    "Archive": "fa-box-archive",
    "EE Band": "fa-star",
    "ME Band": "fa-check",
    "AE Band": "fa-arrow-trend-up",
    "BE Band": "fa-arrow-trend-down",
    "EM Band": "fa-seedling",
    "Special Codes": "fa-tags",
    "Teacher Comments": "fa-comment",
    "Parent Guidance": "fa-people-roof",
    "Interventions": "fa-hand-holding-heart",
    "Achievement Levels (EE–EM)": "fa-star",
    "Special Codes (NA/ABS/INC/EX/TR/DC)": "fa-tags"
  };

  const CBC_GRADES = [
    "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5",
    "Grade 6", "Grade 7", "Grade 8", "Grade 9"
  ];

  const MODULE_ROLE_MAP = {
    dashboard: {
      role: "Academic Command Centre — real-time visibility across the entire Examination & Assessment Engine.",
      sections: [
        "Academic Summary Cards", "Assessment Pipeline", "Live Academic Calendar", "Assessment Status Monitor",
        "AI Insights", "Notifications", "Academic Heat Maps", "Performance Trends", "Recent Activities"
      ],
      outputs: ["Live KPIs", "Pipeline status", "Dashboard event refresh", "AI recommendations"]
    },
    configuration: {
      role: "Master configuration center controlling all examination rules and institution policies.",
      sections: [
        "Assessment Sessions", "Assessment Types", "Academic Years", "Terms", "Weeks & Calendar",
        "Grading Configuration", "Stream Configuration", "Department Structure", "CBC Achievement Levels",
        "Promotion Rules", "Graduation Rules", "Workflow Rules", "Moderation Rules", "Security Rules",
        "Print & Export", "Archive Policy"
      ],
      outputs: ["Institution policy JSON", "Session catalog", "Achievement level config"]
    },
    "curriculum-mapping": {
      role: "Curriculum intelligence engine — all generated content originates from curriculum mapping.",
      sections: [
        "Curriculum Selection", "Learning Areas", "Strands", "Sub-Strands", "Competencies", "Values", "PCIs",
        "Assessment Indicators", "Competency Matrix", "Coverage Analysis", "Validation", "Analytics"
      ],
      outputs: ["CBC mapping records", "Coverage report", "Validation status"],
      legacyTab: "curriculum",
      cbcCascade: true
    },
    "assessment-framework": {
      role: "Defines assessment structures, weightings, and institutional frameworks.",
      sections: [
        "Assessment Categories", "Weightings", "Framework Templates", "Schedules", "CBC Frameworks",
        "Dependencies", "Validation Rules"
      ],
      outputs: ["Framework config", "Weight matrix", "Dependency graph"]
    },
    "outcome-engine": {
      role: "Achievement Level Engine — EE, ME, AE, BE, EM plus NA, ABS, INC, EX, TR, DC with full metadata.",
      sections: [
        "Achievement Levels (EE–EM)", "Special Codes (NA/ABS/INC/EX/TR/DC)", "Competency Mapping",
        "Teacher Comments", "Parent Guidance", "Intervention Plans", "Performance Bands", "Analytics"
      ],
      outputs: ["EE/ME/AE/BE/EM ranges", "Special codes", "Band distribution"],
      handler: "outcome"
    },
    "dashboard-integration": {
      role: "Synchronizes examination data to all nine primary dashboards automatically.",
      sections: [
        "Enterprise Updates", "Institution Updates", "Teacher", "Parent", "MOE", "TSC", "Finance", "BOM",
        "Synchronization Logs"
      ],
      outputs: ["Event bus payloads", "Silent dashboard refresh", "Hub KPI merge"]
    },
    settings: {
      role: "Controls all module behaviour, APIs, archives, and notifications.",
      sections: [
        "General", "Examination", "CBC", "Analytics", "AI", "Archive", "Notification", "API", "Security"
      ],
      outputs: ["exam_module_settings", "Template paths", "Feature flags"],
      legacyTab: "settings"
    },
    "assessment-factory": {
      role: "Academic content generator — primary entry point for CBC-aligned artifacts.",
      sections: [
        "Assessment Profile", "Curriculum Selection", "Competency Selection", "Assessment Type",
        "Question Configuration", "Marking Scheme", "Teacher/Learner Notes", "AI Recommendations", "Preview", "Publish"
      ],
      outputs: ["16 artifact types", "academic_exams rows", "teacher_resources rows", "Version 1.0 snapshot"],
      handler: "factory",
      cbcCascade: true,
      paperEngineLink: "exam-generation"
    },
    "exam-generation": {
      role: "Paper production engine with blueprint, security, and export.",
      sections: [
        "Assessment Profile", "Blueprint Builder", "Question Sources", "Moderation", "Approval",
        "Watermarking", "QR Generation", "Printing", "Export", "Archive"
      ],
      outputs: ["Generated exam text", "Serial/QR", "Print audit", "exam_database_archive", "PDF exam paper"],
      legacyTab: "exam-generation",
      downloadPrint: true,
      openLegacyPrimary: true
    },
    "question-bank": {
      role: "Question repository with moderation, exposure, and analytics.",
      sections: [
        "Question Creation", "Import", "Approval", "Moderation", "Difficulty", "Tags", "Version Control",
        "Exposure Monitoring", "Analytics", "Archive"
      ],
      outputs: ["exam_question_bank rows", "Item stats", "Approval history"],
      legacyTab: "question-bank"
    },
    workflow: {
      role: "Workflow Governance Center — master pipeline visualization and gate control.",
      sections: ["Master Workflow Diagram", "Gate Validation", "Status Transitions", "Ownership Matrix"],
      outputs: ["Workflow records", "Gate snapshot", "Transition audit"],
      governance: true
    },
    "workflow-governance": {
      role: "Workflow Governance Center — master pipeline visualization and gate control.",
      sections: ["Master Workflow Diagram", "Gate Validation", "Status Transitions", "Ownership Matrix"],
      outputs: ["Workflow records", "Gate snapshot", "Transition audit"],
      governance: true
    },
    "workflow-orchestration": {
      role: "Registers every workflow event — no stage may be skipped.",
      sections: ["Event Log", "Workflow Rules", "Skip Prevention", "Role Actions", "Institution Scope"],
      outputs: ["Orchestration log entries", "Compliance violations"]
    },
    "approval-matrix": {
      role: "Approval Matrix Center — configurable approval chains by assessment type.",
      sections: ["Homework Chain", "CAT Chain", "End Term Chain", "County Exam Chain", "Custom Chains"],
      outputs: ["Approval matrix rules", "Pending approvers", "Chain audit"],
      approvalMatrix: true
    },
    "operations-center": {
      role: "Examination Operations Center — pipeline, SLA, bottlenecks, pending actions.",
      sections: [
        "Assessment Pipeline", "Pending Actions", "SLA Monitoring", "Workflow Bottlenecks", "Operations Dashboard"
      ],
      outputs: ["Pending queues", "Overdue alerts", "Bottleneck report"],
      operations: true
    },
    "audit-center": {
      role: "Examination Audit Center — examination mutation trail and compliance command.",
      sections: ["Audit Stream", "Compliance Checks", "Mutation Log", "Recovery Actions"],
      outputs: ["Audit trail", "Compliance report"],
      auditCommand: true
    },
    "academic-audit-center": {
      role: "Academic Audit Center — academic operations audit trail and governance.",
      sections: ["Audit Stream", "Compliance Checks", "Mutation Log", "Recovery Actions"],
      outputs: ["Audit trail", "Compliance report"],
      auditCommand: true
    },
    marking: {
      role: "Marking workflow — validate marks batches before moderation.",
      sections: ["Batch Selection", "Mark Validation", "Integrity Checks", "Outlier Detection", "Submit to Moderation"],
      outputs: ["validated batch", "Integrity report"],
      resultsWorkflow: "validate"
    },
    moderation: {
      role: "Moderation workflow — second-level review of validated marks.",
      sections: ["Moderation Queue", "Reviewer Assignment", "Corrections", "Recommendations", "Forward to Verification"],
      outputs: ["moderated batch", "Moderation notes"],
      resultsWorkflow: "moderate"
    },
    verification: {
      role: "Verification workflow — institutional sign-off before results processing.",
      sections: ["Verification Queue", "Cross-check Marks", "CBC Bands", "Principal Review", "Approve Processing"],
      outputs: ["verified batch", "Verification certificate"],
      resultsWorkflow: "verify"
    },
    "results-processing": {
      role: "Results processing — grades, points, means, CBC outputs, release.",
      sections: ["Process Results", "Mean Scores", "CBC Bands", "Release to Parents", "Archive Batch"],
      outputs: ["processed batch", "released results", "Parent portal sync", "CBC bands EE/ME/AE/BE"],
      resultsWorkflow: "process",
      alsoRelease: true,
      downloadPrint: true,
      cbcOutputs: true
    },
    promotion: {
      role: "Promotion decisions with performance, competency, and approval inputs.",
      sections: ["Eligibility", "Performance Analysis", "Recommendations", "Principal Approval", "Decision Archive"],
      outputs: ["promotion_decisions rows", "Promotion report"],
      workspaceType: "promotion"
    },
    graduation: {
      role: "Graduation eligibility, certificates, and transcript triggers.",
      sections: ["Requirement Check", "Competency Check", "Approval", "Certificate Generation", "Archive"],
      outputs: ["graduation_decisions rows", "Certificate queue"],
      workspaceType: "graduation"
    },
    "event-bus": {
      role: "Academic event bus — every module communicates through orchestrated events.",
      sections: ["Event Stream", "Subscribers", "Dashboard Triggers", "Test Publish", "Event Archive"],
      outputs: ["imis-exam-event", "Multi-portal refresh"],
      workspaceType: "event-bus"
    },
    "digital-exam": {
      role: "Digital examination — CBT session runtime and secure delivery.",
      sections: ["Start Session", "Exam Preview", "Submit Score", "Session Audit", "Marks Integration"],
      outputs: ["cbt_sessions", "academic_marks on submit"],
      workspaceType: "cbt"
    },
    "version-control": {
      role: "Assessment lifecycle versioning — nothing overwritten.",
      sections: ["Version History", "Snapshot", "Restore", "Compare", "Archive Versions"],
      outputs: ["exam_versions", "Restored exam content"],
      workspaceType: "version-control"
    }
  };

  function defaultKpis(mod, overview) {
    const k = overview?.kpis || {};
    const p = overview?.workflow?.pipeline || {};
    const base = [
      { tone: "cyan", label: "Assessments", valueKey: "generated_exams", sub: "Exam library" },
      { tone: "green", label: "Marks", valueKey: "marks_records", sub: "Captured" },
      { tone: "indigo", label: "Mean %", valueKey: "mean_percentage", sub: "Institution", suffix: "%" },
      { tone: "amber", label: "Pending", valueKey: "pending_marking", sub: "Marking queue" }
    ];
    if (mod.examTab === "dashboard" || mod.examTab === "operations-center") {
      return [
        { tone: "cyan", label: "Total Assessments", value: k.generated_exams, sub: "Generated" },
        { tone: "amber", label: "Active Pipeline", value: p.batches_total || k.generated_exams, sub: "In workflow" },
        { tone: "rose", label: "Pending Marking", value: p.pending_validation || k.pending_marking, sub: "Queue" },
        { tone: "green", label: "CBC Completion", value: k.cbc_completion_pct, sub: "Coverage", suffix: "%" },
        { tone: "violet", label: "Promotions", value: k.promotion_candidates || p.promotion_candidates, sub: "Decisions" },
        { tone: "teal", label: "Graduations", value: k.graduation_candidates || p.graduation_candidates, sub: "Decisions" }
      ];
    }
    return base.map((row) => ({
      ...row,
      value: k[row.valueKey] ?? "—",
      label: row.label
    }));
  }

  function inferRole(mod) {
    const key = mod.examTab;
    if (MODULE_ROLE_MAP[key]) return MODULE_ROLE_MAP[key];
    const label = mod.label || key;
    return {
      role: `${label} — operational workspace for ${mod.group || "Examination"} functions with full audit and workflow controls.`,
      sections: [
        `${label} Overview`,
        "Record Management",
        "Processing Queue",
        "Validation & Compliance",
        "Workflow Status",
        "Analytics & Reports",
        "Archive & Recovery"
      ],
      outputs: [`${label} records`, "Audit trail", "Dashboard events"]
    };
  }

  function buildModuleToolbar(mod, override, modSpec) {
    const toolbar = STANDARD_TOOLBAR.map((a) => ({ ...a }));
    const productionTab = modSpec?.productionTab || override.productionTab;
    if (override.openLegacyPrimary || productionTab) {
      toolbar.push({ id: "open-legacy", label: "Production workspace", icon: "fa-arrow-up-right-from-square", tone: "process" });
    }
    if (override.paperEngineLink) {
      toolbar.push({ id: "open-paper-engine", label: "Open Paper Engine", icon: "fa-wand-magic-sparkles", tone: "generate", module: override.paperEngineLink });
    }
    return toolbar;
  }

  function buildModuleActions(mod, override, modSpec) {
    const actions = [...DEFAULT_ACTIONS];
    if (mod.group === "Core") {
      actions.unshift({ id: "demo-data", label: "Load demo data", icon: "fa-flask", tone: "generate" });
    }
    const productionTab = modSpec?.productionTab || override.productionTab;
    if (override.openLegacyPrimary || productionTab) {
      actions.push({ id: "open-legacy", label: "Open production workspace", icon: "fa-arrow-up-right-from-square", tone: "process" });
    }
    if (override.resultsWorkflow) {
      actions.push({ id: "run-workflow", label: "Run workflow step", icon: "fa-play", tone: "process" });
    }
    if (override.downloadPrint) {
      actions.push(
        { id: "download-pdf", label: "Download PDF", icon: "fa-file-pdf", tone: "download" },
        { id: "download-excel", label: "Export Excel", icon: "fa-file-excel", tone: "download" }
      );
    }
    return actions;
  }

  function buildWorkspaceSpec(mod, registry) {
    const meta = inferRole(mod);
    const key = mod.examTab;
    const override = MODULE_ROLE_MAP[key] || {};
    const modSpec = global.IMIS_EXAM_MODULE_SPECS?.getModuleSpec
      ? global.IMIS_EXAM_MODULE_SPECS.getModuleSpec(key, registry || global.IMIS_EXAM_ENGINE_REGISTRY)
      : null;
    const outputs = [
      ...(meta.outputs || []),
      ...(override.cbcOutputs ? CBC_BAND_OUTPUTS.slice(0, 4) : []),
      ...(MODULE_OUTPUT_EXTRAS[key] || [])
    ];
    const uniqueOutputs = [...new Set(outputs)];
    const mergedOverride = {
      ...override,
      openLegacyPrimary: Boolean(modSpec?.openLegacyPrimary || override.openLegacyPrimary),
      productionTab: modSpec?.productionTab || override.productionTab || null,
      resultsWorkflow: modSpec?.resultsWorkflow || override.resultsWorkflow || null,
      alsoRelease: Boolean(modSpec?.alsoRelease || override.alsoRelease),
      downloadPrint: Boolean(modSpec?.downloadPrint || override.downloadPrint),
      cbcCascade: Boolean(modSpec?.cbcCascade || override.cbcCascade),
      workspaceType: modSpec?.workspaceType || override.workspaceType || null
    };
    return {
      id: mod.id,
      examTab: key,
      title: mod.label,
      group: mod.group,
      handler: modSpec?.handler || override.handler || mod.handler,
      legacyTab: mod.legacyTab || override.legacyTab,
      role: modSpec?.purpose || meta.role,
      sections: modSpec?.sections || meta.sections,
      archetype: modSpec?.archetype || null,
      flows: modSpec?.flows || null,
      moduleSpec: modSpec,
      outputs: uniqueOutputs,
      templates: MODULE_TEMPLATES[key] || null,
      kpis: defaultKpis(mod),
      filters: mod.group === "Core" ? contextAwareFilters() : contextAwareFilters().slice(0, mod.group === "Analytics" ? 6 : 8),
      workflow: {
        pipeline: MASTER_PIPELINE,
        currentStage: key.includes("mark") ? "Marking" : mod.group === "Results" ? "Results Processing" : mod.group
      },
      toolbar: buildModuleToolbar(mod, mergedOverride, modSpec),
      actions: buildModuleActions(mod, mergedOverride, modSpec),
      archive: {
        retention: "Permanent (institution policy)",
        softDelete: true,
        recovery: true
      },
      cbcCascade: mergedOverride.cbcCascade,
      cbcGrades: mergedOverride.cbcCascade ? CBC_GRADES : null,
      sectionIcons: SECTION_ICONS,
      resultsWorkflow: mergedOverride.resultsWorkflow,
      alsoRelease: mergedOverride.alsoRelease,
      workspaceType: mergedOverride.workspaceType,
      downloadPrint: mergedOverride.downloadPrint,
      productionTab: mergedOverride.productionTab,
      openLegacyPrimary: mergedOverride.openLegacyPrimary
    };
  }

  function getAllSpecs(registry) {
    const mods = registry?.modules || [];
    const specs = {};
    mods.forEach((m) => {
      specs[m.examTab] = buildWorkspaceSpec(m);
    });
    return specs;
  }

  function getSpec(examTab, registry) {
    const mod = registry?.byExamTab?.get(examTab);
    if (!mod) return buildWorkspaceSpec({ examTab, label: examTab, group: "Core", handler: "workspace" });
    return buildWorkspaceSpec(mod);
  }

  global.IMIS_EXAM_WORKSPACE_CATALOG = {
    version: "rev240",
    contextAwareFilters,
    masterPipeline: MASTER_PIPELINE,
    MODULE_ROLE_MAP,
    SECTION_ICONS,
    CBC_GRADES,
    CBC_BAND_OUTPUTS,
    STANDARD_TOOLBAR,
    MODULE_OUTPUT_EXTRAS,
    MODULE_TEMPLATES,
    buildModuleToolbar,
    buildModuleActions,
    buildWorkspaceSpec,
    getSpec,
    getAllSpecs,
    defaultKpis
  };
})(typeof window !== "undefined" ? window : globalThis);
