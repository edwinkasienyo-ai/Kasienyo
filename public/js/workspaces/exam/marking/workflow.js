(function (global) {
  class ImisExam_markingWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Pending","In Progress","Validated","Moderated","Verified","Completed"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["marking"] = ImisExam_markingWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
