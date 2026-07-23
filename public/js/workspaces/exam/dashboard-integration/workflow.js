(function (global) {
  class ImisExam_dashboard_integrationWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Active","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["dashboard-integration"] = ImisExam_dashboard_integrationWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
