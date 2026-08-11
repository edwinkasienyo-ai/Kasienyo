/**
 * IMIS Exam v2 — batch + nominal roll loader (no marks, no merit).
 */
(function (global) {
  "use strict";

  const V2S = () => global.IMIS_EXAM_V2_STATE;
  const WF = () => V2S()?.wf?.();

  async function ensureBatchesLoaded(ctx = {}) {
    const wf = WF();
    if (!wf) return;
    V2S()?.syncFromPipeline?.();
    const st = V2S()?.pipelineState?.() || {};
    if (!(st.batches || []).length) wf.hydrateBatchesFromCache?.();
    if (ctx.fast !== false) {
      await wf.runTabDataLoader?.("_batch_fast", { opts: ctx.opts || {} }).catch(() => {});
    }
  }

  async function loadNominalRoll(batchId, ctx = {}) {
    const wf = WF();
    const st = V2S()?.pipelineState?.() || {};
    const bid = Number(batchId || st.selectedBatch?.id || 0);
    if (!bid || !wf) return [];
    return wf.runTabDataLoader?.("_nominal_roll", { batchId: bid, opts: ctx.opts || {} }).catch(() => []);
  }

  global.IMIS_EXAM_V2_BATCH = {
    ensureBatchesLoaded,
    loadNominalRoll
  };
})(typeof window !== "undefined" ? window : globalThis);
