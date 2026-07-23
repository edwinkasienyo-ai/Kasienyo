(function (global) {
  class ImisExam_approval_matrixWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Active","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["approval-matrix"] = ImisExam_approval_matrixWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
