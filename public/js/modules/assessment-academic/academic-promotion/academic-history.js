/**
 * IMIS Assessment & Academic — Academic History
 * HARD CAP: 800 lines
 */
(function (global) {
  "use strict";
  function mount(container, options = {}) {
    if (!container) return;
    const batch = options.batch_id || options.batchId || "";
    const grade = options.grade || "";
    const stream = options.stream || "";
    container.innerHTML = `
      <div class="aa-panel module-header-card submodule-section-gold">
        <h3>Academic History</h3>
        <p class="small-note">Scoped workspace — batch, grade, and stream filters apply before data loads.</p>
        <div class="aa-scope-bar">
          <span>Batch: <strong data-aa-batch>${batch || "—"}</strong></span>
          <span>Grade: <strong data-aa-grade>${grade || "—"}</strong></span>
          <span>Stream: <strong data-aa-stream>${stream || "—"}</strong></span>
        </div>
      </div>`;
  }
  global.IMIS_AA_ACADEMIC_PROMOTION_ACADEMIC_HISTORY = { mount, sectionId: "academic-history" };
})(typeof window !== "undefined" ? window : globalThis);
