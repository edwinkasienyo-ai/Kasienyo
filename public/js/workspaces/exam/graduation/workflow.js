(function (global) {
  class ImisExam_graduationWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Calculated","Reviewed","Released","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["graduation"] = ImisExam_graduationWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
