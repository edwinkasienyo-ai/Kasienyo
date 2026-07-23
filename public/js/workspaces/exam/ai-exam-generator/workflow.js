(function (global) {
  class ImisExam_ai_exam_generatorWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Idle","Processing","Review","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["ai-exam-generator"] = ImisExam_ai_exam_generatorWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
