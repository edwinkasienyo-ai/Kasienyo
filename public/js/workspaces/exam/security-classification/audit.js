(function (global) {
  class ImisExam_security_classificationAudit {
    constructor(ctx) { this.ctx = ctx; }
    async log(action, detail) {
      return fetch(`${this.ctx.apiBase}/audit-log${global.IMIS_EXAM_MODULE_FOUNDATION?.instQuery?.()||""}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + (localStorage.getItem("token")||"") }, body: JSON.stringify({ action, detail }) });
    }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { audits: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.audits["security-classification"] = ImisExam_security_classificationAudit;
})(typeof window !== "undefined" ? window : globalThis);
