(function (global) {
  class ImisExam_marking_schemeWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","In Review","Approved","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["marking-scheme"] = ImisExam_marking_schemeWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
