(function (global) {
  class ImisExam_ai_predictorWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Idle","Processing","Review","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["ai-predictor"] = ImisExam_ai_predictorWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
