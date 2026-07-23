(function (global) {
  class ImisAcad_sub_strandsWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Mapped","Validated","Approved","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["sub-strands"] = ImisAcad_sub_strandsWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
