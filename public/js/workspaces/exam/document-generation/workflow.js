(function (global) {
  class ImisExam_document_generationWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Active","Monitoring","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["document-generation"] = ImisExam_document_generationWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
