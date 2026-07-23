(function (global) {
  class ImisExam_results_processingWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Pending","In Progress","Validated","Moderated","Verified","Completed"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["results-processing"] = ImisExam_results_processingWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
