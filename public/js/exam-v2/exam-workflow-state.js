/**
 * IMIS Exam v2 — shared workflow state (Phase 2).
 * Bridges to imis-exam-workflow-pipeline state; enables surgical cache invalidation.
 */
(function (global) {
  "use strict";

  const MARKS_CACHE_MS = 12000;

  const examWorkflowState = {
    selectedBatchId: null,
    selectedGrade: null,
    selectedStream: null,
    selectedLearningArea: null,
    marksCache: new Map(),
    dirtyBatches: new Set(),
    activeTab: null,
    inFlightControllers: new Map()
  };

  function wf() {
    return global.IMIS_EXAM_WORKFLOW || global.IMIS_EXAM_WF || null;
  }

  function pipelineState() {
    return wf()?.getState?.() || null;
  }

  function syncFromPipeline() {
    const st = pipelineState();
    if (!st) return;
    examWorkflowState.selectedBatchId = Number(st.selectedBatch?.id || 0) || null;
    examWorkflowState.selectedGrade = st.meGradeFilter || st.nomGradeFilter || st.selectedBatch?.grade || null;
    examWorkflowState.selectedStream = st.meStreamFilter || st.nomStreamFilter || "All";
    examWorkflowState.selectedLearningArea = st.entryLA || null;
    if (st._dirtyModerationBatches instanceof Set) {
      st._dirtyModerationBatches.forEach((id) => examWorkflowState.dirtyBatches.add(id));
    }
  }

  function syncToPipeline() {
    const st = pipelineState();
    if (!st) return;
    if (!st._dirtyModerationBatches) st._dirtyModerationBatches = new Set();
    examWorkflowState.dirtyBatches.forEach((id) => st._dirtyModerationBatches.add(id));
  }

  function marksCacheKey(batchId, grade, stream, la) {
    return `${Number(batchId)}:${grade || "*"}:${stream || "*"}:${la || "*"}`;
  }

  function invalidateMarksCache(batchId, learningArea = null) {
    const prefix = `${Number(batchId)}:`;
    for (const key of [...examWorkflowState.marksCache.keys()]) {
      if (!key.startsWith(prefix)) continue;
      if (!learningArea || key.endsWith(`:${learningArea}`)) {
        examWorkflowState.marksCache.delete(key);
      }
    }
    wf()?.invalidateExamMarksScopeCache?.(batchId, learningArea);
  }

  function getCachedMarks(batchId, grade, stream, la) {
    const key = marksCacheKey(batchId, grade, stream, la);
    const hit = examWorkflowState.marksCache.get(key);
    if (hit && (Date.now() - hit.ts) < MARKS_CACHE_MS) return hit.data;
    return null;
  }

  function setCachedMarks(batchId, grade, stream, la, data) {
    examWorkflowState.marksCache.set(marksCacheKey(batchId, grade, stream, la), { data, ts: Date.now() });
  }

  function markDirty(batchId) {
    const bid = Number(batchId || 0);
    if (!bid) return;
    examWorkflowState.dirtyBatches.add(bid);
    wf()?.markModerationDirty?.(bid);
    syncToPipeline();
  }

  function clearDirty(batchId) {
    const bid = Number(batchId || 0);
    if (!bid) return;
    examWorkflowState.dirtyBatches.delete(bid);
    const st = pipelineState();
    st?._dirtyModerationBatches?.delete?.(bid);
  }

  function isDirty(batchId) {
    const bid = Number(batchId || 0);
    return examWorkflowState.dirtyBatches.has(bid)
      || Boolean(pipelineState()?._dirtyModerationBatches?.has?.(bid));
  }

  global.IMIS_EXAM_V2_STATE = {
    examWorkflowState,
    MARKS_CACHE_MS,
    syncFromPipeline,
    syncToPipeline,
    marksCacheKey,
    invalidateMarksCache,
    getCachedMarks,
    setCachedMarks,
    markDirty,
    clearDirty,
    isDirty,
    pipelineState,
    wf
  };
})(typeof window !== "undefined" ? window : globalThis);
