(function (global) {
  class ImisExam_competency_evidenceWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Active","Monitoring","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["competency-evidence"] = ImisExam_competency_evidenceWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
