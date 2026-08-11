/**
 * IMIS Exam v2 — tab router with AbortController (Phase 2).
 */
(function (global) {
  "use strict";

  const V2S = () => global.IMIS_EXAM_V2_STATE;
  const MARKS = () => global.IMIS_EXAM_V2_MARKS;
  const MERIT = () => global.IMIS_EXAM_V2_MERIT;

  const LOADERS = {
    "exam-entry": (ctx) => MARKS()?.loadExamEntryTab?.(ctx),
    "merit-list": (ctx) => MERIT()?.loadMeritTab?.(ctx),
    "final-merit-list": (ctx) => MERIT()?.loadMeritTab?.(ctx),
    "moderation": (ctx) => MERIT()?.loadModerationTab?.(ctx),
    "verification": (ctx) => MERIT()?.loadVerificationTab?.(ctx)
  };

  const HEAVY_TABS = new Set(Object.keys(LOADERS));

  function resolveTab(tab) {
    const wf = V2S()?.wf?.();
    return wf?.resolveTab?.(tab) || String(tab || "").trim();
  }

  function getSignal(tabId) {
    return V2S()?.examWorkflowState?.inFlightControllers?.get?.(tabId)?.signal || null;
  }

  function showTabError(tabId, message) {
    const host = document.querySelector(".imis-exam-phase-module");
    if (!host) return;
    const wf = V2S()?.wf?.();
    const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
    host.innerHTML = `<div class="ex-wf-section"><p class="small-note">${esc(message || "Server busy — retry")}</p>
      <button type="button" class="btn btn-sm btn-primary" data-v2-retry-tab="${esc(tabId)}">Retry</button></div>`;
    host.querySelector("[data-v2-retry-tab]")?.addEventListener("click", () => {
      void routeToTab(tabId, { fresh: true });
    });
    global.imisNotify?.(message || "Could not load tab.", "error");
  }

  async function routeToTab(tabId, ctx = {}) {
    const key = resolveTab(tabId);
    const st = V2S()?.examWorkflowState;
    if (!st) return false;

    const prev = st.inFlightControllers.get(st.activeTab);
    if (prev) prev.abort();

    const controller = new AbortController();
    st.inFlightControllers.set(key, controller);
    st.activeTab = key;
    V2S()?.syncFromPipeline?.();

    const loader = LOADERS[key];
    if (!loader) {
      if (typeof ctx.refreshLegacy === "function") {
        await ctx.refreshLegacy(key, ctx.opts || {});
        return true;
      }
      return false;
    }

    try {
      await loader({ ...ctx, signal: controller.signal, tabId: key });
      return true;
    } catch (err) {
      if (err?.name === "AbortError") return false;
      console.error("[IMIS exam v2] tab load failed:", key, err?.message || err);
      showTabError(key, err?.message || "Server busy — retry");
      return false;
    } finally {
      if (st.inFlightControllers.get(key) === controller) {
        st.inFlightControllers.delete(key);
      }
    }
  }

  async function loadTab(tabId, ctx = {}) {
    return routeToTab(tabId, ctx);
  }

  function isHeavyTab(tabId) {
    return HEAVY_TABS.has(resolveTab(tabId));
  }

  global.IMIS_EXAM_V2_ROUTER = {
    routeToTab,
    loadTab,
    getSignal,
    isHeavyTab,
    LOADERS
  };
})(typeof window !== "undefined" ? window : globalThis);
