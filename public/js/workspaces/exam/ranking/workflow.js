(function (global) {
  class ImisExam_rankingWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Calculated","Reviewed","Released","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["ranking"] = ImisExam_rankingWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
