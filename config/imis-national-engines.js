/**
 * IMIS National Engine Registry — server-side catalog (rev250).
 */
const REV = "rev250";

const NATIONAL_ENGINES = [
  {
    id: "learner-lifecycle",
    label: "Learner Lifecycle",
    description: "Enrollment, admission, promotion, transition, graduation",
    modules: ["admission", "learners", "promotion", "transition"],
    workflows: ["enroll", "promote", "graduate", "transfer"],
    apiPrefix: "/api/learners"
  },
  {
    id: "academic",
    label: "Academic Engine",
    description: "Curriculum, CBC, assessments, academic calendar",
    modules: ["cbc", "assessments", "curriculum", "calendar"],
    workflows: ["plan-term", "publish-calendar", "assess"],
    apiPrefix: "/api/exam-engine"
  },
  {
    id: "examination",
    label: "Examination Engine",
    description: "Exam configuration, entry, moderation, results",
    modules: ["exam-config", "exam-entry", "moderation", "results"],
    workflows: ["configure", "enter-marks", "moderate", "release"],
    apiPrefix: "/api/exam-engine"
  },
  {
    id: "attendance-intelligence",
    label: "Attendance Intelligence",
    description: "Learner, teacher, staff attendance analytics and risk",
    modules: ["learner-register", "teacher-attendance", "staff-attendance"],
    workflows: ["capture", "analyse", "intervene"],
    apiPrefix: "/api/attendance-intelligence"
  },
  {
    id: "lesson-coverage",
    label: "Lesson Coverage",
    description: "Planned vs conducted lessons, makeup and coverage trends",
    modules: ["lesson-plans", "records-of-work", "timetable"],
    workflows: ["plan", "conduct", "makeup", "review"],
    apiPrefix: "/api/lesson-coverage"
  },
  {
    id: "teacher-performance",
    label: "Teacher Performance",
    description: "TSC deployment, CPD, lesson delivery, appraisal",
    modules: ["teacher-profiles", "cpd", "appraisal", "deployment"],
    workflows: ["deploy", "appraise", "intervene"],
    apiPrefix: "/api/governance/tsc"
  },
  {
    id: "finance",
    label: "Finance Engine",
    description: "Fees, receipts, payroll, procurement",
    modules: ["fee-status", "payments", "payroll", "procurement"],
    workflows: ["bill", "collect", "reconcile"],
    apiPrefix: "/api/finance"
  },
  {
    id: "capitation",
    label: "Capitation Engine",
    description: "Capitation allocation, receipt, and utilisation",
    modules: ["capitation-receipts", "capitation-allocations"],
    workflows: ["allocate", "receive", "report"],
    apiPrefix: "/api/finance"
  },
  {
    id: "governance",
    label: "Governance Engine",
    description: "BoM, policy, compliance, risk, audit, inspection",
    modules: ["bom", "policy", "compliance", "risk", "audit", "inspection"],
    workflows: ["meet", "comply", "mitigate", "audit"],
    apiPrefix: "/api/governance"
  },
  {
    id: "enterprise-platform",
    label: "Enterprise Platform",
    description: "Workflow registry, event bus, notifications orchestration",
    modules: ["workflows", "events", "notifications"],
    workflows: ["register", "publish", "notify"],
    apiPrefix: "/api/enterprise"
  }
];

function getEngineById(id) {
  return NATIONAL_ENGINES.find((e) => e.id === id) || null;
}

function listEngines() {
  return NATIONAL_ENGINES.map(({ id, label, description, apiPrefix }) => ({
    id,
    label,
    description,
    apiPrefix
  }));
}

module.exports = { REV, NATIONAL_ENGINES, getEngineById, listEngines };
