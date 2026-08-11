/**
 * IMIS Assessment & Academic — empty section shell (no legacy embeds, no API loads)
 */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;

  function mountEmpty(container, options = {}, meta = {}) {
    if (!container) return;
    const title = meta.title || "Workspace";
    const desc = meta.description || "";
    const hint =
      meta.hint ||
      "This section is reserved. Submodule navigation is kept; content will be added only when specified.";
    container.innerHTML = `
      <div class="aa-panel module-header-card submodule-section-gold aa-empty-section">
        <h3>${AA()?.escapeHtml ? AA().escapeHtml(title) : title}</h3>
        ${desc ? `<p class="small-note">${AA()?.escapeHtml ? AA().escapeHtml(desc) : desc}</p>` : ""}
        <p class="small-note aa-empty-hint">${AA()?.escapeHtml ? AA().escapeHtml(hint) : hint}</p>
      </div>`;
  }

  function createEmptyMount(meta = {}) {
    return async function mount(container, options = {}) {
      if (!global.IMIS_AA_EMPTY_SECTION) {
        await AA().loadScript("/js/modules/assessment-academic/aa-empty-section.js?v=587-empty-clear");
      }
      return mountEmpty(container, options, meta);
    };
  }

  global.IMIS_AA_EMPTY_SECTION = { mountEmpty, createEmptyMount };
})(typeof window !== "undefined" ? window : globalThis);
