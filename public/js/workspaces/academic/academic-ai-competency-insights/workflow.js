(function (global) {
  class ImisAcad_academic_ai_competency_insightsWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Idle","Processing","Review","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["academic-ai-competency-insights"] = ImisAcad_academic_ai_competency_insightsWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
