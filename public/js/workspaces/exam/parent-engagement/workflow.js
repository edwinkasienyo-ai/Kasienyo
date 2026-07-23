(function (global) {
  class ImisExam_parent_engagementWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Active","Monitoring","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["parent-engagement"] = ImisExam_parent_engagementWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
