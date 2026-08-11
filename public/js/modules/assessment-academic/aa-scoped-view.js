/**
 * IMIS Assessment & Academic — reusable scoped screen shell (scope bar + async content)
 * HARD CAP: 800 lines
 */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;
  const SCOPE = () => global.IMIS_AA_SCOPE;

  async function ensureDeps() {
    if (!SCOPE()?.mountScopeBar) {
      await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-scope-selector.js"));
    }
  }

  /**
   * @param {HTMLElement} container
   * @param {object} options
   * @param {{ title, description, loadContent(scope, contentEl, rootEl) }} config
   */
  async function mountScopedScreen(container, options, config) {
    if (!container) return;
    await ensureDeps();
    container.innerHTML = `
      <div class="aa-panel module-header-card submodule-section-gold">
        <h3>${AA().escapeHtml(config.title || "Workspace")}</h3>
        ${config.description ? `<p class="small-note">${config.description}</p>` : ""}
        <div data-aa-scoped-scope></div>
        <div data-aa-scoped-content style="margin-top:14px">
          <p class="small-note">Select batch and grade, then click Apply.</p>
        </div>
      </div>`;
    const contentEl = container.querySelector("[data-aa-scoped-content]");
    await SCOPE().mountScopeBar(container.querySelector("[data-aa-scoped-scope]"), {
      ...options,
      autoApply: options.autoApply === true,
      onChange: async (scope) => {
        contentEl.innerHTML = `<div class="aa-loading">Loading…</div>`;
        const t0 = Date.now();
        try {
          await AA().withTimeout(
            Promise.resolve(config.loadContent(scope, contentEl, container)),
            AA().SCOPED_LOAD_TIMEOUT_MS || AA().DEFAULT_TIMEOUT_MS,
            config.title || "Load"
          );
          console.debug(`[assessment-academic] ${config.title} loaded in ${Date.now() - t0}ms`);
        } catch (err) {
          contentEl.innerHTML = `<div class="aa-error">${AA().escapeHtml(err.message || String(err))}</div>`;
        }
      }
    });
  }

  async function fetchScopedJson(path, scope, extra = "") {
    const instQ = SCOPE().instQ(scope.institution_id);
    const q = `batch_id=${scope.batch_id}&grade=${encodeURIComponent(scope.grade)}${scope.stream ? `&stream=${encodeURIComponent(scope.stream)}` : ""}${instQ}${extra}`;
    return AA().fetchJson(`${path}?${q}`);
  }

  function renderTable(headers, rows) {
    const th = headers.map((h) => `<th>${AA().escapeHtml(h)}</th>`).join("");
    const body = rows
      .map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`)
      .join("");
    return `<div class="table-wrap"><table class="data-table"><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  global.IMIS_AA_SCOPED_VIEW = { mountScopedScreen, fetchScopedJson, renderTable };
})(typeof window !== "undefined" ? window : globalThis);
