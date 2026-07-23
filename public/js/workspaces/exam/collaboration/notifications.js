(function (global) {
  class ImisExam_collaborationNotifications {
    constructor(ctx) { this.ctx = ctx; }
    renderAlerts(alerts) { return (alerts||[]).map((a) => `<p class="small-note">${a.message}</p>`).join("") || ""; }
    async onPublish(payload) { if (global.IMIS_EXAM_EVENT_BUS?.publishExam) await global.IMIS_EXAM_EVENT_BUS.publishExam("MODULE_PUBLISHED", { module: "collaboration", ...payload }); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { notifications: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.notifications["collaboration"] = ImisExam_collaborationNotifications;
})(typeof window !== "undefined" ? window : globalThis);
