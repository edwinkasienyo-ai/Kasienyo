(function (global) {
  class ImisAcad_academic_complianceWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Under Review","Approved","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["academic-compliance"] = ImisAcad_academic_complianceWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
