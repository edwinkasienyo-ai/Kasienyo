(function (global) {
  class ImisExam_exam_attendanceNotifications {
    constructor(ctx) { this.ctx = ctx; }
    renderAlerts(alerts) { return (alerts||[]).map((a) => `<p class="small-note">${a.message}</p>`).join("") || ""; }
    async onPublish(payload) { if (global.IMIS_EXAM_EVENT_BUS?.publishExam) await global.IMIS_EXAM_EVENT_BUS.publishExam("MODULE_PUBLISHED", { module: "exam-attendance", ...payload }); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { notifications: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.notifications["exam-attendance"] = ImisExam_exam_attendanceNotifications;
})(typeof window !== "undefined" ? window : globalThis);
