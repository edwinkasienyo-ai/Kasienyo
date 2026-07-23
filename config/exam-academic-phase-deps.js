/**
 * Sequential module dependencies per v2 directive phases 3–7.
 */
const PHASE_UPSTREAM = {
  "exam-planning": ["exam-registration"],
  "exam-timetabling": ["exam-planning"],
  "room-seating": ["exam-timetabling"],
  invigilation: ["room-seating"],
  "exam-administration": ["invigilation"],
  strands: ["learning-areas"],
  "sub-strands": ["strands"],
  competencies: ["sub-strands"],
  values: ["competencies"],
  pcis: ["values"],
  "curriculum-coverage": ["pcis"],
  "exam-script-security": ["exam-scripts"],
  "exam-marking": ["exam-entry"],
  "exam-moderation": ["exam-marking"],
  "exam-verification": ["exam-moderation"],
  "exam-results-processing": ["exam-verification"],
  "exam-ranking": ["gradebook"],
  "exam-position": ["exam-ranking"],
  transcripts: ["report-cards"],
  "exam-promotion": ["exam-results-processing"],
  "exam-graduation": ["exam-promotion"],
  "lesson-plans": ["schemes-of-work"],
  "academic-teacher-notes": ["lesson-plans"],
  "academic-learner-notes": ["lesson-plans"]
};

const PUBLISHED_STATES = new Set(["Published", "Approved", "Active", "Completed", "Confirmed"]);

function upstreamFor(examTab) {
  return PHASE_UPSTREAM[examTab] || [];
}

async function checkUpstreamPublished(examTab, readModuleStore, institutionId, normalizeModule) {
  const upstream = upstreamFor(examTab);
  const blockers = [];
  for (const dep of upstream) {
    const store = await readModuleStore(institutionId, normalizeModule(dep));
    const state = store.workflow_state || (store.items || [])[0]?.status;
    if (!PUBLISHED_STATES.has(state)) {
      blockers.push({ module: dep, state: state || "Draft" });
    }
  }
  return { ok: !blockers.length, blockers, upstream };
}

module.exports = { PHASE_UPSTREAM, upstreamFor, checkUpstreamPublished, PUBLISHED_STATES };
