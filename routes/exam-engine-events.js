/**
 * Exam/Academic event bus — publish on every module transition (rev252).
 */
const REV = "rev252";

const PUBLISH_EVENT_MAP = {
  publish: "MODULE_PUBLISHED",
  approve: "MODULE_APPROVED",
  release: "RESULTS_RELEASED",
  deploy: "MODULE_DEPLOYED",
  calculate: "RESULTS_CALCULATED",
  moderate: "MARKS_MODERATED",
  verify: "MARKS_VERIFIED",
  process: "RESULTS_PROCESSED",
  distribute: "ASSESSMENT_DISTRIBUTED",
  close: "ASSESSMENT_CLOSED",
  certify: "COMPLIANCE_CERTIFIED",
  schedule: "EXAM_SCHEDULED",
  deliver: "LESSON_DELIVERED"
};

const MODULE_EVENT_TYPES = {
  configuration: "EXAM_CONFIG_PUBLISHED",
  "academic-calendar-mgmt": "ACADEMIC_CALENDAR_PUBLISHED",
  "curriculum-mapping": "CURRICULUM_MAP_ACTIVATED",
  "learning-areas": "CURRICULUM_MAP_ACTIVATED",
  "exam-generation": "EXAM_PAPER_GENERATED",
  "exam-entry": "MARKS_ENTERED",
  "exam-results-processing": "EXAM_RESULTS_RELEASED",
  "report-cards": "REPORT_CARDS_RELEASED",
  transcripts: "TRANSCRIPTS_RELEASED",
  "exam-promotion": "LEARNER_PROMOTED",
  "exam-graduation": "LEARNER_GRADUATED",
  "exam-registration": "EXAM_REGISTRATION_PUBLISHED",
  "exam-planning": "EXAM_PLANNING_PUBLISHED",
  gradebook: "GRADEBOOK_UPDATED"
};

function eventTypeFor(moduleKey, action, toStatus) {
  if (MODULE_EVENT_TYPES[moduleKey] && (action === "publish" || toStatus === "Published")) {
    return MODULE_EVENT_TYPES[moduleKey];
  }
  if (PUBLISH_EVENT_MAP[action]) return PUBLISH_EVENT_MAP[action];
  if (toStatus === "Published") return "MODULE_PUBLISHED";
  if (toStatus === "Approved") return "MODULE_APPROVED";
  return `MODULE_${String(toStatus || action || "UPDATED").toUpperCase().replace(/\s+/g, "_")}`;
}

function createEventPublisher(readFoundation, writeFoundation, nowIso) {
  async function publishToBus(institutionId, event, deps) {
    if (!institutionId) return null;
    const store = readFoundation(institutionId, "event-bus", { events: [] });
    const full = {
      id: `evt-${Date.now()}`,
      ...event,
      at: event.at || nowIso(),
      institution_id: institutionId
    };
    store.events = [full, ...(store.events || [])].slice(0, 500);
    writeFoundation(institutionId, "event-bus", store);
    if (deps?.query) {
      try {
        await deps.query(
          `INSERT INTO exam_dashboard_kpi (institution_id, kpi_key, kpi_value, snapshot_at)
           VALUES (?, ?, 1, NOW())`,
          [institutionId, `event:${full.type}`]
        );
      } catch (_) { /* optional */ }
    }
    return full;
  }

  async function publishModuleEvent(deps, institutionId, moduleKey, { action, toStatus, payload = {}, actor = null }) {
    const type = eventTypeFor(moduleKey, action, toStatus);
    const bus = moduleKey.startsWith("academic") || ["learning-areas", "strands", "lesson-plans", "schemes-of-work"].some((k) => moduleKey.includes(k))
      ? "academicEventBus"
      : "examEventBus";
    return publishToBus(
      institutionId,
      {
        type,
        bus,
        module: moduleKey,
        action: action || null,
        status: toStatus || null,
        payload,
        actor_user_id: actor
      },
      deps
    );
  }

  return { publishModuleEvent, publishToBus, eventTypeFor, REV };
}

module.exports = { createEventPublisher, eventTypeFor, PUBLISH_EVENT_MAP, MODULE_EVENT_TYPES, REV };
