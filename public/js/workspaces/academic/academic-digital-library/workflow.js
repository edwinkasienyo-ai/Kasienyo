(function (global) {
  class ImisAcad_academic_digital_libraryWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Scheduled","Delivered","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["academic-digital-library"] = ImisAcad_academic_digital_libraryWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
