(function (global) {
  class ImisAcad_academic_progress_trackingAnalytics {
    constructor(ctx) { this.ctx = ctx; }
    async refresh() { const d = await fetch(`${this.ctx.apiBase}/workspace${global.IMIS_EXAM_MODULE_FOUNDATION?.instQuery?.()||""}`, { headers: { Authorization: "Bearer " + (localStorage.getItem("token")||"") } }); return d.json(); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { analytics: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.analytics["academic-progress-tracking"] = ImisAcad_academic_progress_trackingAnalytics;
})(typeof window !== "undefined" ? window : globalThis);
