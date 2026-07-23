(function (global) {
  class ImisExam_cbc_centerNotifications {
    constructor(ctx) { this.ctx = ctx; }
    renderAlerts(alerts) { return (alerts||[]).map((a) => `<p class="small-note">${a.message}</p>`).join("") || ""; }
    async onPublish(payload) { if (global.IMIS_EXAM_EVENT_BUS?.publishExam) await global.IMIS_EXAM_EVENT_BUS.publishExam("MODULE_PUBLISHED", { module: "cbc-center", ...payload }); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { notifications: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.notifications["cbc-center"] = ImisExam_cbc_centerNotifications;
})(typeof window !== "undefined" ? window : globalThis);
