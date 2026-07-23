(function (global) {
  class ImisExam_positionWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Calculated","Reviewed","Released","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["position"] = ImisExam_positionWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
