(function (global) {
  class ImisExam_quality_assuranceWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Testing","Production","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["quality-assurance"] = ImisExam_quality_assuranceWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
