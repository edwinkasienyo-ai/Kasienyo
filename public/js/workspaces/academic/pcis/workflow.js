(function (global) {
  class ImisAcad_pcisWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Mapped","Validated","Approved","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["pcis"] = ImisAcad_pcisWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
