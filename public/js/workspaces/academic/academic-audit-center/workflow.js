(function (global) {
  class ImisAcad_academic_audit_centerWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Under Review","Approved","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["academic-audit-center"] = ImisAcad_academic_audit_centerWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
