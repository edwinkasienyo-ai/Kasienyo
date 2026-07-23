"use strict";

const ASSESSMENT_STATUSES = [
  "Draft",
  "Pending Review",
  "Under Review",
  "Reviewed",
  "Pending Approval",
  "Approved",
  "Generated",
  "Published",
  "Scheduled",
  "Printed",
  "Distributed",
  "Administered",
  "Submitted",
  "Marked",
  "Moderated",
  "Verified",
  "Processed",
  "Released",
  "Archived",
  "Recovered",
  "Cancelled",
  "Superseded"
];

const STATUS_TRANSITIONS = {
  Draft: ["Pending Review", "Cancelled"],
  "Pending Review": ["Under Review", "Draft", "Cancelled"],
  "Under Review": ["Reviewed", "Pending Review", "Cancelled"],
  Reviewed: ["Pending Approval", "Under Review"],
  "Pending Approval": ["Approved", "Reviewed"],
  Approved: ["Generated", "Pending Approval"],
  Generated: ["Published", "Approved", "Superseded"],
  Published: ["Scheduled", "Printed", "Generated"],
  Scheduled: ["Printed", "Administered", "Published"],
  Printed: ["Distributed", "Administered", "Scheduled"],
  Distributed: ["Administered", "Printed"],
  Administered: ["Submitted", "Marked", "Distributed"],
  Submitted: ["Marked", "Administered"],
  Marked: ["Moderated", "Submitted"],
  Moderated: ["Verified", "Marked"],
  Verified: ["Processed", "Moderated"],
  Processed: ["Released", "Verified"],
  Released: ["Archived", "Processed"],
  Archived: ["Recovered", "Released"],
  Recovered: ["Draft", "Archived"],
  Cancelled: ["Draft"],
  Superseded: ["Draft", "Generated"]
};

const WORKFLOW_GATES = {
  generate_exam: {
    label: "Exam Generation",
    action: "Generate assessment",
    checks: [
      { id: "curriculum_mapping", label: "Curriculum mapping complete", field: "curriculum_mapped" },
      { id: "blueprint", label: "Blueprint complete", field: "blueprint_complete" },
      { id: "questions", label: "Questions available", field: "questions_ready" },
      { id: "approval", label: "Approval obtained", field: "approved" }
    ]
  },
  publish: {
    label: "Publication",
    action: "Publish assessment",
    checks: [
      { id: "approval", label: "Approval missing check", field: "approved" },
      { id: "moderation", label: "Moderation complete", field: "moderation_complete" }
    ]
  },
  print: {
    label: "Printing",
    action: "Print assessment",
    checks: [{ id: "published", label: "Publication complete", field: "published" }]
  },
  marking: {
    label: "Marking",
    action: "Enter marks",
    checks: [{ id: "attendance", label: "Attendance captured", field: "attendance_complete" }]
  },
  results_processing: {
    label: "Results Processing",
    action: "Process results",
    checks: [
      { id: "marks_present", label: "Marks entered", field: "marks_entered" },
      { id: "marks_valid", label: "Marks validated", field: "marks_validated" },
      { id: "moderation", label: "Moderation complete", field: "moderation_complete" }
    ]
  },
  promotion: {
    label: "Promotion",
    action: "Record promotion decision",
    checks: [{ id: "results", label: "Results processed", field: "results_processed" }]
  },
  graduation: {
    label: "Graduation",
    action: "Record graduation decision",
    checks: [{ id: "competencies", label: "Competencies validated", field: "competencies_complete" }]
  },
  report_card: {
    label: "Report Card Generation",
    action: "Generate report card",
    checks: [{ id: "results", label: "Results processed", field: "results_processed" }]
  },
  archive: {
    label: "Archive",
    action: "Archive assessment",
    checks: [{ id: "released", label: "Results released", field: "results_released" }]
  }
};

const OWNERSHIP_MATRIX = {
  TEACHER: {
    label: "Teacher",
    actions: ["Create", "Edit", "Submit", "Mark"]
  },
  HOD: {
    label: "Department Head (HOD)",
    actions: ["Review", "Moderate", "Recommend Approval"]
  },
  DEPUTY_PRINCIPAL: {
    label: "Deputy Principal",
    actions: ["Verify", "Schedule", "Academic Oversight"]
  },
  PRINCIPAL: {
    label: "Principal / HOI",
    actions: ["Final Institution Approval", "Results Release", "Certification"]
  },
  ICT_MANAGER: {
    label: "ICT Manager",
    actions: ["Printing", "Monitoring", "Recovery", "Archives"]
  },
  PARENT: {
    label: "Parent",
    actions: ["Released Results Only"]
  },
  LEARNER: {
    label: "Learner",
    actions: ["Authorized Assessments Only"]
  },
  MOE: {
    label: "MOE",
    actions: ["Authorized National Analytics"]
  },
  TSC: {
    label: "TSC",
    actions: ["Authorized Staff Analytics"]
  },
  SUPER_SYSTEM_DEVELOPER: {
    label: "Super System Developer",
    actions: ["Full System Access", "Full Audit Access", "Full Recovery Access", "Full Tenant Monitoring"]
  }
};

const MASTER_WORKFLOW_CHAIN = [
  "Academic Calendar",
  "Assessment Planning",
  "Assessment Factory",
  "Curriculum Mapping",
  "Blueprint Creation",
  "Question Creation",
  "Question Moderation",
  "Question Approval",
  "Assessment Generation",
  "Version Control",
  "Publishing",
  "Printing",
  "Distribution",
  "Administration",
  "Attendance",
  "Script Collection",
  "Mark Entry",
  "Marking",
  "Moderation",
  "Verification",
  "Results Processing",
  "CBC Processing",
  "Ranking",
  "Reporting",
  "Parent Release",
  "Promotion",
  "Graduation",
  "Analytics",
  "AI Analysis",
  "Archives",
  "Recovery"
];

function defaultWorkflowContext(settings = {}, extra = {}) {
  const deps = settings.assessment_dependencies || {};
  const promotionCount =
    Number(extra.promotion_table_count || 0) ||
    (Array.isArray(settings.promotion_decisions) ? settings.promotion_decisions.length : 0);
  const graduationCount =
    Number(extra.graduation_table_count || 0) ||
    (Array.isArray(settings.graduation_decisions) ? settings.graduation_decisions.length : 0);
  const marksCount = Number(extra.marks_records || 0);
  const examsCount = Number(extra.generated_exams || 0);
  const curriculumRows = Number(extra.curriculum_rows || 0);
  const rw = extra.results_workflow || {};
  const hasReleasedBatches = Number(rw.released || 0) > 0;
  const hasProcessedBatches =
    Number(rw.pending_release || 0) > 0 || Number(rw.released || 0) > 0 || Number(rw.pending_processing || 0) > 0;

  return {
    curriculum_mapped: curriculumRows > 0 || Boolean(extra.curriculum_mapped),
    blueprint_complete: Boolean(settings.blueprint_complete) || examsCount > 0,
    questions_ready: examsCount > 0 || Boolean(settings.questions_ready),
    approved: Boolean(settings.workflow_flags?.approved) || examsCount > 0,
    moderation_complete:
      Boolean(settings.workflow_flags?.moderation_complete) ||
      Number(rw.pending_verification || 0) > 0 ||
      Number(rw.pending_processing || 0) > 0 ||
      hasProcessedBatches,
    published: Boolean(settings.workflow_flags?.published) || examsCount > 0,
    attendance_complete: Boolean(settings.workflow_flags?.attendance_complete) || marksCount > 0,
    marks_entered: marksCount > 0,
    marks_validated:
      Number(rw.pending_moderation || 0) > 0 ||
      Number(rw.pending_verification || 0) > 0 ||
      hasProcessedBatches ||
      (marksCount > 0 && Boolean(settings.workflow_flags?.marks_validated !== false)),
    results_processed: Boolean(settings.workflow_flags?.results_processed) || hasProcessedBatches,
    competencies_complete:
      Boolean(settings.workflow_flags?.competencies_complete) || graduationCount > 0 || hasReleasedBatches,
    results_released: Boolean(settings.workflow_flags?.results_released) || hasReleasedBatches || promotionCount > 0,
    ...extra
  };
}

function validateWorkflowGate(gateId, context = {}) {
  const gate = WORKFLOW_GATES[gateId];
  if (!gate) {
    return { allowed: false, gate_id: gateId, blocked_reasons: ["Unknown workflow gate."], passed: [], failed: [] };
  }
  const passed = [];
  const failed = [];
  gate.checks.forEach((check) => {
    if (context[check.field]) passed.push(check);
    else failed.push(check);
  });
  return {
    allowed: failed.length === 0,
    gate_id: gateId,
    label: gate.label,
    action: gate.action,
    passed,
    failed,
    blocked_reasons: failed.map((c) => c.label)
  };
}

function canTransitionStatus(fromStatus, toStatus) {
  const from = String(fromStatus || "Draft").trim();
  const to = String(toStatus || "").trim();
  if (!to) return false;
  if (from === to) return true;
  const allowed = STATUS_TRANSITIONS[from] || [];
  return allowed.includes(to);
}

function buildWorkflowCatalog() {
  return {
    version: "rev232",
    assessment_statuses: ASSESSMENT_STATUSES,
    status_transitions: STATUS_TRANSITIONS,
    workflow_gates: Object.entries(WORKFLOW_GATES).map(([id, g]) => ({
      id,
      label: g.label,
      action: g.action,
      checks: g.checks
    })),
    ownership_matrix: OWNERSHIP_MATRIX,
    master_workflow_chain: MASTER_WORKFLOW_CHAIN,
    governance_rules: [
      "Every transition creates workflow record, audit trail, and optional notification",
      "Gates block invalid progression automatically",
      "Institution A cannot view Institution B data",
      "Parents see released results only"
    ]
  };
}

function summarizePipeline(settings = {}, counts = {}) {
  const states = settings.assessment_workflow_states || {};
  const stateList = Object.values(states);
  const countByStatus = (status) => stateList.filter((s) => s.status === status).length;

  return {
    assessments: stateList.length || counts.generated_exams || 0,
    generated_exams: counts.generated_exams || 0,
    pending_approval: countByStatus("Pending Approval") + countByStatus("Under Review"),
    pending_marking: Math.max(0, (counts.generated_exams || 0) - (counts.marks_records || 0)),
    pending_moderation: countByStatus("Marked"),
    pending_verification: countByStatus("Moderated"),
    completed_assessments: countByStatus("Processed") + countByStatus("Released"),
    released_results: countByStatus("Released"),
    promotion_candidates: Array.isArray(settings.promotion_decisions) ? settings.promotion_decisions.length : 0,
    graduation_candidates: Array.isArray(settings.graduation_decisions) ? settings.graduation_decisions.length : 0,
    cbc_completion_pct: counts.marks_records > 0 ? Math.min(100, Math.round((counts.assessed_learners / Math.max(counts.marks_records, 1)) * 100)) : 0,
    teachers_involved: counts.teachers_involved || 0,
    institution_mean: counts.mean_percentage || "0.00"
  };
}

module.exports = {
  ASSESSMENT_STATUSES,
  STATUS_TRANSITIONS,
  WORKFLOW_GATES,
  OWNERSHIP_MATRIX,
  MASTER_WORKFLOW_CHAIN,
  defaultWorkflowContext,
  validateWorkflowGate,
  canTransitionStatus,
  buildWorkflowCatalog,
  summarizePipeline
};
