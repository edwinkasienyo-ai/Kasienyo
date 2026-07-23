(function (global) {
  class ImisAcad_schemes_of_workWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Scheduled","Delivered","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["schemes-of-work"] = ImisAcad_schemes_of_workWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
