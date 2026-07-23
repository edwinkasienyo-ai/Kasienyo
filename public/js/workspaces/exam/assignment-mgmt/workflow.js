(function (global) {
  class ImisExam_assignment_mgmtWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Active","Closed","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["assignment-mgmt"] = ImisExam_assignment_mgmtWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
