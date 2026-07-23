(function (global) {
  class ImisExam_script_securityWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Pending","In Progress","Validated","Moderated","Verified","Completed"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["script-security"] = ImisExam_script_securityWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
