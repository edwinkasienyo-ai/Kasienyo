(function (global) {
  class ImisAcad_academic_learner_notesWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Scheduled","Delivered","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["academic-learner-notes"] = ImisAcad_academic_learner_notesWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
