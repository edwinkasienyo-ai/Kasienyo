(function (global) {
  class ImisExam_parent_commWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Calculated","Reviewed","Released","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["parent-comm"] = ImisExam_parent_commWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
