(function (global) {
  class ImisExam_curriculum_mappingWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Active","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["curriculum-mapping"] = ImisExam_curriculum_mappingWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
