/**
 * IMIS Exam v2 — scoped marks entry loader (no merit/moderation sync on open).
 */
(function (global) {
  "use strict";

  const V2S = () => global.IMIS_EXAM_V2_STATE;
  const BATCH = () => global.IMIS_EXAM_V2_BATCH;

  async function loadExamEntryTab(ctx = {}) {
    const wf = V2S()?.wf?.();
    if (!wf) return false;
    V2S()?.syncFromPipeline?.();
    const signal = ctx.signal;
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    await BATCH()?.ensureBatchesLoaded?.({ opts: ctx.opts, fast: true });
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    const ok = await wf.runTabDataLoader?.("exam-entry", {
      opts: { ...(ctx.opts || {}), light: true, v2: true },
      signal,
      hubPanel: ctx.hubPanel
    });
    return ok !== false;
  }

  global.IMIS_EXAM_V2_MARKS = {
    loadExamEntryTab
  };
})(typeof window !== "undefined" ? window : globalThis);
