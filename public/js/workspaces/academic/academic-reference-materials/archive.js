(function (global) {
  class ImisAcad_academic_reference_materialsArchive {
    constructor(ctx) { this.ctx = ctx; }
    async list() { const r = await fetch(`${this.ctx.apiBase.replace(/\/workspace$/,"")}/archive${global.IMIS_EXAM_MODULE_FOUNDATION?.instQuery?.()||""}`).catch(() => null); return r?.ok ? r.json() : { items: [] }; }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { archives: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.archives["academic-reference-materials"] = ImisAcad_academic_reference_materialsArchive;
})(typeof window !== "undefined" ? window : globalThis);
