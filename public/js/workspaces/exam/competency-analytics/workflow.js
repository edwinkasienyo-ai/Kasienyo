(function (global) {
  class ImisExam_competency_analyticsWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Collecting","Analyzing","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["competency-analytics"] = ImisExam_competency_analyticsWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
