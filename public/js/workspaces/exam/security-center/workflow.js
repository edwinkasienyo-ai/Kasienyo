(function (global) {
  class ImisExam_security_centerWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Compliant","Exception","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["security-center"] = ImisExam_security_centerWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
