/**
 * IMIS Exam Planning — delegates to workflow pipeline (Rev 324).
 * Curriculum Design + Curriculum Database remain standalone modules.
 */
(function (global) {
  const REV = "rev324";
  const WF_TABS = new Set([
    "assessment-mapping",
    "batch-number-database",
    "exam-timetabling",
    "exam-ai-auto-timetable",
    "timetabling-database",
    "room-seating",
    "room-seating-database",
    "exam-marking-authorization",
    "marking-auth-database",
    "exam-entry-authorization",
    "entry-auth-database"
  ]);

  function hasTab(tab) {
    if (WF_TABS.has(tab) && global.IMIS_EXAM_WORKFLOW?.hasTab?.(tab)) return true;
    return false;
  }

  function render(tab) {
    if (WF_TABS.has(tab) && global.IMIS_EXAM_WORKFLOW?.render) {
      return global.IMIS_EXAM_WORKFLOW.render(tab);
    }
    return `<p class="small-note">Planning submodule loading…</p>`;
  }

  async function wire(root, tab) {
    if (WF_TABS.has(tab) && global.IMIS_EXAM_WORKFLOW?.wire) {
      return global.IMIS_EXAM_WORKFLOW.wire(root, tab);
    }
    global.IMIS_EXAM_CHARTS?.progressiveLoad?.(root);
  }

  global.IMIS_EXAM_PLANNING = { REV, TABS: WF_TABS, render, wire, hasTab };
})(typeof window !== "undefined" ? window : globalThis);
