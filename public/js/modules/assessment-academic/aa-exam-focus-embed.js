/**
 * IMIS Assessment & Academic — embed legacy Examination & Assessment focus group(s)
 * without duplicating screens already mounted in other AA subtabs.
 */
(function (global) {
  "use strict";

  const REV = "589-exam-dedupe";
  const AA = () => global.IMIS_AA_SHARED;
  const BRIDGE = () => global.IMIS_AA_LEGACY_BRIDGE;

  /** Tabs owned by other Upcoming Assessments subtabs — never repeat here */
  const UPCOMING_OWNED_TABS = {
    "assessment-mapping": "exam-batch-generation",
    "exam-registration": "in-session-management",
    "session-setup-database": "in-session-management"
  };

  function normalizeFocusKeys(focusKey) {
    if (Array.isArray(focusKey)) return focusKey.filter(Boolean);
    return focusKey ? [focusKey] : [];
  }

  function modulesForFocus(focusKey, excludeExamTabs = []) {
    const reg = global.IMIS_EXAM_ENGINE_REGISTRY;
    if (!reg?.modules) return [];
    const visible = reg.VISIBLE_SIDEBAR_TABS || new Set();
    const focusKeys = new Set(normalizeFocusKeys(focusKey));
    const exclude = new Set(excludeExamTabs || []);
    Object.keys(UPCOMING_OWNED_TABS).forEach((tab) => exclude.add(tab));

    return reg.modules
      .filter((m) => {
        if (!m?.examTab || m.backendOnly) return false;
        const fk = reg.resolveFocusKey?.(m) || m.focusKey || "";
        if (!focusKeys.has(fk)) return false;
        if (exclude.has(m.examTab)) return false;
        if (visible.size && !visible.has(m.examTab)) return false;
        if (reg.isMenuVisible && !reg.isMenuVisible(m)) return false;
        if (reg.isModuleRoleAllowed && !reg.isModuleRoleAllowed(m)) return false;
        return true;
      })
      .sort((a, b) => (a.menuOrder ?? 999) - (b.menuOrder ?? 999));
  }

  async function mountSection(contentEl, mod, options, meta) {
    if (!BRIDGE()?.mountLegacyWorkflowTab) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-legacy-workflow-bridge.js?v=${REV}`);
    }
    const inner = document.createElement("div");
    inner.className = "aa-exam-focus-section-host";
    contentEl.innerHTML = "";
    contentEl.appendChild(inner);
    await BRIDGE().mountLegacyWorkflowTab(inner, mod.examTab, options, {
      title: "",
      description: "",
      embedMode: "section-only"
    });
  }

  async function mountExamFocusEmbed(container, focusKey, options = {}, meta = {}) {
    if (!container) return;

    if (!global.IMIS_AA_INST_SCOPE && AA()?.loadScript) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-institution-scope.js?v=${REV}`);
    }
    BRIDGE()?.syncInstitutionScope?.(options);

    AA().showLoadingSpinner(container);

    if (!BRIDGE()?.ensureLegacyExamDeps) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-legacy-workflow-bridge.js?v=${REV}`);
    }
    await BRIDGE().ensureLegacyExamDeps();

    if (!global.IMIS_EXAM_ENGINE_REGISTRY?.modules?.length) {
      await AA().loadScript("/js/imis-exam-engine-registry.js?v=752-ea-type-master-v152");
    }
    await BRIDGE().ensureLegacyExamDeps();

    const skipGlobalOwned = meta.skipUpcomingOwnedTabs !== false;
    const excludeExamTabs = meta.excludeExamTabs || [];
    const mods = modulesForFocus(
      focusKey,
      skipGlobalOwned ? excludeExamTabs : excludeExamTabs.filter((t) => !UPCOMING_OWNED_TABS[t])
    );

    const title = meta.title || (Array.isArray(focusKey) ? focusKey.join("+") : focusKey);
    const desc = meta.description || "";

    if (!mods.length) {
      container.innerHTML = `<div class="aa-error">No ${AA().escapeHtml(title)} sections available for your role.</div>`;
      return;
    }

    const sessionKey = meta.sessionKey || `imis_aa_exam_focus_${Array.isArray(focusKey) ? focusKey.join("_") : focusKey}`;
    let activeTab = options.examTab || options.sectionId || "";
    try {
      if (!activeTab) activeTab = sessionStorage.getItem(sessionKey) || mods[0].examTab;
    } catch (_) {
      activeTab = mods[0].examTab;
    }
    if (!mods.some((m) => m.examTab === activeTab)) activeTab = mods[0].examTab;

    container.innerHTML = `
      <div class="aa-exam-focus-embed submodule-section-gold">
        ${title ? `<div class="module-header-card"><h3>${AA().escapeHtml(title)}</h3>${desc ? `<p class="small-note">${AA().escapeHtml(desc)}</p>` : ""}</div>` : ""}
        <div class="aa-exam-focus-subbar" role="tablist"></div>
        <div class="aa-exam-focus-content"></div>
      </div>`;

    const subBar = container.querySelector(".aa-exam-focus-subbar");
    const content = container.querySelector(".aa-exam-focus-content");

    mods.forEach((mod) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "aa-subtab" + (mod.examTab === activeTab ? " active" : "");
      btn.textContent = mod.label;
      btn.dataset.examTab = mod.examTab;
      btn.setAttribute("role", "tab");
      btn.addEventListener("click", async () => {
        if (btn.classList.contains("active")) return;
        subBar.querySelectorAll(".aa-subtab").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        try {
          sessionStorage.setItem(sessionKey, mod.examTab);
        } catch (_) {
          /* ignore */
        }
        content.innerHTML = `<div class="aa-loading">Loading ${AA().escapeHtml(mod.label)}…</div>`;
        try {
          await mountSection(content, mod, options, meta);
        } catch (err) {
          AA().showTabError(content, mod.label, err?.message || String(err));
        }
      });
      subBar.appendChild(btn);
    });

    const initial = mods.find((m) => m.examTab === activeTab) || mods[0];
    content.innerHTML = `<div class="aa-loading">Loading ${AA().escapeHtml(initial.label)}…</div>`;
    try {
      await mountSection(content, initial, options, meta);
    } catch (err) {
      AA().showTabError(content, initial.label, err?.message || String(err));
    }
  }

  global.IMIS_AA_EXAM_FOCUS_EMBED = { mountExamFocusEmbed, modulesForFocus, UPCOMING_OWNED_TABS };
})(typeof window !== "undefined" ? window : globalThis);
