(function (global) {
  class ImisExam_security_classificationArchive {
    constructor(ctx) { this.ctx = ctx; }
    async list() { const r = await fetch(`${this.ctx.apiBase.replace(/\/workspace$/,"")}/archive${global.IMIS_EXAM_MODULE_FOUNDATION?.instQuery?.()||""}`).catch(() => null); return r?.ok ? r.json() : { items: [] }; }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { archives: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.archives["security-classification"] = ImisExam_security_classificationArchive;
})(typeof window !== "undefined" ? window : globalThis);
