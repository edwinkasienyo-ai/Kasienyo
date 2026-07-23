(function (global) {
  class ImisExam_recoveryWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Compliant","Exception","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["recovery"] = ImisExam_recoveryWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
