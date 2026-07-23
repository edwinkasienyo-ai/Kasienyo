(function (global) {
  class ImisExam_room_seatingWorkflow {
    constructor(ctx) { this.ctx = ctx; this.states = ["Draft","Scheduled","Confirmed","Published","Archived"]; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows["room-seating"] = ImisExam_room_seatingWorkflow;
})(typeof window !== "undefined" ? window : globalThis);
