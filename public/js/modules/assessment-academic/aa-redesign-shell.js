/**
 * Empty redesign placeholder — keeps AA submodule shell, clears legacy copied content.
 */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;
  const VIEW = () => global.IMIS_AA_SCOPED_VIEW;

  async function mountRedesignShell(container, options = {}, meta = {}) {
    if (!container) return;
    if (meta.skipScopeBar === true) {
      container.innerHTML = `
        <div class="aa-panel aa-redesign-placeholder submodule-section-gold" style="padding:18px 16px">
          <h3 style="margin:0 0 8px">${AA().escapeHtml(meta.title || "Workspace")}</h3>
          ${meta.description ? `<p class="small-note" style="margin:0 0 8px">${AA().escapeHtml(meta.description)}</p>` : ""}
          <p style="margin:0 0 8px;font-weight:700;color:#7a5c0a">Redesign in progress</p>
          <p class="small-note" style="margin:0">${AA().escapeHtml(
            meta.note ||
              "This section is being rebuilt with a new layout and workflow. Submodule navigation is kept; content will be added in the next release."
          )}</p>
        </div>`;
      return;
    }
    if (!VIEW()?.mountScopedScreen) {
      await AA().loadScript("/js/modules/assessment-academic/aa-scoped-view.js?v=aa-v14");
    }
    return VIEW().mountScopedScreen(container, options, {
      title: meta.title || "Workspace",
      description: meta.description || "",
      loadContent: (_scope, el) => {
        el.innerHTML = `
          <div class="aa-panel aa-redesign-placeholder submodule-section-gold" style="padding:18px 16px">
            <p style="margin:0 0 8px;font-weight:700;color:#7a5c0a">Redesign in progress</p>
            <p class="small-note" style="margin:0">${AA().escapeHtml(
              meta.note ||
                "This section is being rebuilt with a new layout and workflow. Submodule navigation is kept; content will be added in the next release."
            )}</p>
          </div>`;
      }
    });
  }

  global.IMIS_AA_REDESIGN_SHELL = { mountRedesignShell };
})(typeof window !== "undefined" ? window : globalThis);
