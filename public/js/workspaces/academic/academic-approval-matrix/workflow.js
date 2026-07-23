(function (global) {
  class ImisAcad_academic_approval_matrixWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Under Review","Approved","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["academic-approval-matrix"] = ImisAcad_academic_approval_matrixWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
