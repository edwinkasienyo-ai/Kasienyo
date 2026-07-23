(function (global) {
  class ImisExam_print_managementWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Active","Monitoring","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["print-management"] = ImisExam_print_managementWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
