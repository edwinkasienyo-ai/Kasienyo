(function (global) {
  class ImisExam_exam_administrationWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Scheduled","Confirmed","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["exam-administration"] = ImisExam_exam_administrationWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
