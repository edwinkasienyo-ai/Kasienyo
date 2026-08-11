/** Assignments & Learning Resources — AA horizontal sub-tab shell */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;
  const REV = "596-aa-integrate";

  const SECTIONS = [
    { id: "weekend", label: "Weekend Assignments", focus: "weekend", icon: "fa-calendar-week" },
    { id: "mid-term", label: "Mid-Term Break", focus: "mid-term", icon: "fa-mug-hot" },
    { id: "holiday", label: "Holiday Assignments", focus: "holiday", icon: "fa-umbrella-beach" },
    { id: "remedial", label: "Remedial", focus: "remedial", icon: "fa-hand-holding-heart" },
    { id: "projects", label: "Projects & Research", focus: "projects", icon: "fa-diagram-project" },
    { id: "notes", label: "Learning Notes", focus: "notes", icon: "fa-book-open" },
    { id: "templates", label: "Templates", focus: "templates", icon: "fa-file-lines" },
    { id: "audit", label: "Audit Trail", focus: "audit", icon: "fa-clipboard-list" }
  ];

  function esc(s) {
    return AA().escapeHtml(String(s ?? ""));
  }

  async function ensureHub() {
    if (global.IMIS_ASSIGNMENTS_HUB?.renderAssignmentsSection) return;
    await AA().loadScript(`/js/imis-assignments-hub.js?v=${REV}`);
  }

  async function mountSection(content, section) {
    await ensureHub();
    const hub = global.IMIS_ASSIGNMENTS_HUB;
    if (!hub?.renderAssignmentsSection) {
      throw new Error("Assignments hub not loaded");
    }
    await hub.renderAssignmentsSection(content, section.focus);
  }

  async function mount(container, options = {}) {
    if (!container) return;
    AA().showLoadingSpinner(container);

    const sessionKey = "imis_aa_assignments_tab";
    let activeId = options.assignmentsFocus || options.sectionId || "";
    try {
      if (!activeId) activeId = sessionStorage.getItem(sessionKey) || SECTIONS[0].id;
    } catch (_) {
      activeId = SECTIONS[0].id;
    }
    if (!SECTIONS.some((s) => s.id === activeId)) activeId = SECTIONS[0].id;

    container.innerHTML = `
      <div class="aa-exam-gen-embed submodule-section-gold">
        <div class="module-header-card">
          <h3>Assignments &amp; Learning Resources</h3>
          <p class="small-note">Weekend, holiday, remedial and project assignments — learning notes and templates in one workspace.</p>
        </div>
        <div class="aa-horiz-subbar" role="tablist"></div>
        <div class="aa-horiz-content"></div>
      </div>`;

    const subBar = container.querySelector(".aa-horiz-subbar");
    const content = container.querySelector(".aa-horiz-content");

    SECTIONS.forEach((sec) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "aa-horiz-tab" + (sec.id === activeId ? " active" : "");
      btn.innerHTML = `<i class="fa ${sec.icon}"></i> ${esc(sec.label)}`;
      btn.dataset.aaAssignTab = sec.id;
      btn.addEventListener("click", async () => {
        if (btn.classList.contains("active")) return;
        subBar.querySelectorAll(".aa-horiz-tab").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        try {
          sessionStorage.setItem(sessionKey, sec.id);
        } catch (_) { /* ignore */ }
        content.innerHTML = `<div class="aa-loading">Loading ${esc(sec.label)}…</div>`;
        try {
          await mountSection(content, sec);
        } catch (err) {
          AA().showTabError(content, sec.label, err?.message || String(err));
        }
      });
      subBar.appendChild(btn);
    });

    const initial = SECTIONS.find((s) => s.id === activeId) || SECTIONS[0];
    content.innerHTML = `<div class="aa-loading">Loading ${esc(initial.label)}…</div>`;
    try {
      await mountSection(content, initial);
    } catch (err) {
      AA().showTabError(content, initial.label, err?.message || String(err));
    }
  }

  global.IMIS_AA_ASSIGNMENTS_LEARNING = { mount, sectionId: "assignments-learning", REV };
})(typeof window !== "undefined" ? window : globalThis);
