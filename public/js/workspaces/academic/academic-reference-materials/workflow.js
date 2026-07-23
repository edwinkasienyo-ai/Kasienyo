(function (global) {
  class ImisAcad_academic_reference_materialsWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Scheduled","Delivered","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["academic-reference-materials"] = ImisAcad_academic_reference_materialsWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
