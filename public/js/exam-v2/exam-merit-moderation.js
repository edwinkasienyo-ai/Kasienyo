/**
 * IMIS Exam v2 — merit + moderation loaders (server snapshot, deferred sync).
 */
(function (global) {
  "use strict";

  const API = "/api/exam-engine/workflow";
  const V2S = () => global.IMIS_EXAM_V2_STATE;
  const BATCH = () => global.IMIS_EXAM_V2_BATCH;

  function wfApi(path, opts = {}) {
    const wf = V2S()?.wf?.();
    if (!wf?.api) throw new Error("Exam workflow API unavailable.");
    return wf.api(path, opts);
  }

  function instQ(qs, opts) {
    const wf = V2S()?.wf?.();
    return wf?.instQ?.(qs, opts) || (qs ? `?${qs}` : "");
  }

  async function fetchMeritSnapshot(batchId, ctx = {}) {
    const bid = Number(batchId || 0);
    if (!bid) return null;
    const fresh = Boolean(ctx.opts?.fresh);
    const signal = ctx.signal;
    const data = await wfApi(
      `${API}/merit/${bid}/snapshot${instQ(`${fresh ? "fresh=1&" : ""}report=1`)}`,
      { signal, timeoutMs: ctx.timeoutMs || 120000 }
    );
    return data;
  }

  function applySnapshotToState(snapshot) {
    const st = V2S()?.pipelineState?.();
    if (!st || !snapshot?.list_json) return;
    st.meritList = snapshot.list_json;
    st._meritBatchId = Number(snapshot.batch_id || snapshot.list_json.batch_id || 0);
    if (snapshot.report && !snapshot.report.error) {
      st.meritReportData = snapshot.report;
      st.meritReportData.source = snapshot.source || "snapshot";
    }
    st._meritListLoadComplete = true;
    st.meritLastRefreshAt = snapshot.generated_at || new Date().toISOString();
    if (global.IMIS_EXAM_WORKFLOW?.applyMeritListPreview) {
      try {
        global.IMIS_EXAM_WORKFLOW.applyMeritListPreview(snapshot.list_json, {
          force: true,
          source: st.meritReportData?.source || "snapshot"
        });
      } catch (_) { /* optional */ }
    }
  }

  async function flushDirtyIfNeeded(batchId, ctx = {}) {
    const bid = Number(batchId || 0);
    if (!bid) return;
    const wf = V2S()?.wf?.();
    if (!V2S()?.isDirty?.(bid)) return;
    if (ctx.skipProcess) {
      V2S()?.clearDirty?.(bid);
      return;
    }
    await wf?.flushDirtyModerationBatch?.(bid, { forceUi: true, incremental: true }).catch(() => false);
    V2S()?.clearDirty?.(bid);
  }

  async function loadMeritTab(ctx = {}) {
    const wf = V2S()?.wf?.();
    if (!wf) return false;
    V2S()?.syncFromPipeline?.();
    const signal = ctx.signal;
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    await BATCH()?.ensureBatchesLoaded?.({ opts: ctx.opts, fast: true });
    await wf.runTabDataLoader?.("_merit_preamble", { opts: ctx.opts, hubPanel: ctx.hubPanel });
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    const st = V2S()?.pipelineState?.() || {};
    const bid = Number(st.selectedBatch?.id || 0);
    if (!bid) return false;

    await flushDirtyIfNeeded(bid, ctx);
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    const snapshot = await fetchMeritSnapshot(bid, ctx);
    if (snapshot?.list_json?.entries?.length) {
      applySnapshotToState(snapshot);
      return true;
    }

    return wf.runTabDataLoader?.("merit-list", {
      opts: { ...(ctx.opts || {}), light: true, v2: true },
      signal,
      hubPanel: ctx.hubPanel,
      fallback: true
    });
  }

  async function loadModerationTab(ctx = {}) {
    const wf = V2S()?.wf?.();
    if (!wf) return false;
    V2S()?.syncFromPipeline?.();
    const signal = ctx.signal;
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    await BATCH()?.ensureBatchesLoaded?.({ opts: ctx.opts, fast: true, allStatus: true });
    await wf.runTabDataLoader?.("_moderation_preamble", { opts: ctx.opts, hubPanel: ctx.hubPanel || "moderation" });
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    const st = V2S()?.pipelineState?.() || {};
    const bid = Number(st.selectedBatch?.id || 0);
    if (bid) await flushDirtyIfNeeded(bid, { ...ctx, skipProcess: true });

    return wf.runTabDataLoader?.("moderation", {
      opts: { ...(ctx.opts || {}), light: true, v2: true },
      signal,
      hubPanel: ctx.hubPanel || "moderation"
    });
  }

  async function loadVerificationTab(ctx = {}) {
    const wf = V2S()?.wf?.();
    if (!wf) return false;
    return wf.runTabDataLoader?.("verification", {
      opts: ctx.opts || {},
      signal: ctx.signal
    });
  }

  global.IMIS_EXAM_V2_MERIT = {
    loadMeritTab,
    loadModerationTab,
    loadVerificationTab,
    fetchMeritSnapshot,
    applySnapshotToState
  };
})(typeof window !== "undefined" ? window : globalThis);
