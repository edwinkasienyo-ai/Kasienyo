(function (global) {
  class ImisAcad_academic_progress_trackingWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Active","Reviewed","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["academic-progress-tracking"] = ImisAcad_academic_progress_trackingWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
