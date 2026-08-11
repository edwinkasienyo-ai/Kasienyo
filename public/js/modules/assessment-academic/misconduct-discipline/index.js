/** Misconduct & Indiscipline — AA horizontal sub-tab shell */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;
  const REV = "596-aa-integrate";

  const SECTIONS = [
    { id: "register", label: "Register Incident", icon: "fa-pen-to-square" },
    { id: "incidents", label: "Database", icon: "fa-database" },
    { id: "catalogue", label: "Offence Catalogue", icon: "fa-book" },
    { id: "stats", label: "Statistics", icon: "fa-chart-column" }
  ];

  function esc(s) {
    return AA().escapeHtml(String(s ?? ""));
  }

  async function mountSection(content, tabId) {
    if (typeof global.renderMisconductTrackHub !== "function") {
      await AA().loadScript(`/modules/misconduct/hub.js?v=${REV}`);
    }
    if (typeof global.renderMisconductTrackHub !== "function") {
      throw new Error("Misconduct hub not loaded");
    }
    const inner = document.createElement("div");
    inner.className = "aa-misconduct-embed-host";
    content.innerHTML = "";
    content.appendChild(inner);
    await global.renderMisconductTrackHub(inner, { tab: tabId, aaEmbed: true, aaSingleTab: true });
  }

  async function mount(container, options = {}) {
    if (!container) return;
    AA().showLoadingSpinner(container);

    const sessionKey = "imis_aa_misconduct_tab";
    let activeId = options.misconductTab || options.tab || "";
    if (activeId === "database") activeId = "incidents";
    try {
      if (!activeId) activeId = sessionStorage.getItem(sessionKey) || SECTIONS[0].id;
    } catch (_) {
      activeId = SECTIONS[0].id;
    }
    if (!SECTIONS.some((s) => s.id === activeId)) activeId = SECTIONS[0].id;

    container.innerHTML = `
      <div class="aa-exam-gen-embed submodule-section-gold">
        <div class="module-header-card">
          <h3>Misconduct &amp; Indiscipline</h3>
          <p class="small-note">Record incidents, browse the discipline database, manage offences, and view statistics.</p>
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
      btn.dataset.aaMisconductTab = sec.id;
      btn.addEventListener("click", async () => {
        if (btn.classList.contains("active")) return;
        subBar.querySelectorAll(".aa-horiz-tab").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        try {
          sessionStorage.setItem(sessionKey, sec.id);
        } catch (_) { /* ignore */ }
        content.innerHTML = `<div class="aa-loading">Loading ${esc(sec.label)}…</div>`;
        try {
          await mountSection(content, sec.id);
        } catch (err) {
          AA().showTabError(content, sec.label, err?.message || String(err));
        }
      });
      subBar.appendChild(btn);
    });

    const initial = SECTIONS.find((s) => s.id === activeId) || SECTIONS[0];
    content.innerHTML = `<div class="aa-loading">Loading ${esc(initial.label)}…</div>`;
    try {
      await mountSection(content, initial.id);
    } catch (err) {
      AA().showTabError(content, initial.label, err?.message || String(err));
    }
  }

  global.IMIS_AA_MISCONDUCT_DISCIPLINE = { mount, sectionId: "misconduct-discipline", REV };
})(typeof window !== "undefined" ? window : globalThis);
