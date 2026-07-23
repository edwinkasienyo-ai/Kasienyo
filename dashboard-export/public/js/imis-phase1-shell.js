/**
 * IMIS Phase 1 — Global layout shell (header, accordion sidebar groups, right panel).
 * Spec: IMIS-MASTER-DASHBOARD-LAYOUT-SPEC.md
 */
(function (global) {
  const STORAGE_THEME = "imis_dashboard_theme";
  const RIGHT_PANEL_KEY = "imis_right_panel_tab";

  const RIGHT_TABS = [
    { id: "ai", label: "AI Copilot", icon: "fa-robot" },
    { id: "chat", label: "Chat", icon: "fa-comments" },
    { id: "help", label: "Help", icon: "fa-life-ring" },
    { id: "notifications", label: "Alerts", icon: "fa-bell" },
    { id: "tasks", label: "Tasks", icon: "fa-list-check" },
    { id: "approvals", label: "Approvals", icon: "fa-stamp" },
    { id: "calendar", label: "Calendar", icon: "fa-calendar" },
    { id: "activity", label: "Activity", icon: "fa-clock-rotate-left" },
    { id: "emergency", label: "Emergency", icon: "fa-triangle-exclamation" }
  ];

  function readAcademicContext() {
    const mod = global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE;
    if (mod?.getContext) return mod.getContext();
    return global.IMIS_EXAM_ACADEMIC_CONTEXT || {};
  }

  function syncHeaderContext() {
    const ac = readAcademicContext();
    const year =
      ac.academic_year ||
      (typeof global.getCurrentAcademicYear === "function"
        ? global.getCurrentAcademicYear()
        : `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`);
    const instEl = document.getElementById("imisHeaderInstitutionName");
    const yearEl = document.getElementById("imisHeaderAcademicYear");
    const termEl = document.getElementById("imisHeaderTerm");
    const weekEl = document.getElementById("imisHeaderWeek");
    const dayEl = document.getElementById("imisHeaderDay");
    const ctx = global.portalContext || {};
    const scopedInstId = Number(ctx.institution_id || ac.institution_id || 0);
    const isSsd =
      global.isSuperSystemDeveloperPortal && global.isSuperSystemDeveloperPortal();
    let instName = String(ac.institution || ctx.institution_name || ctx.institution_display_name || "").trim();
    if (/platform\s*\/\s*all\s+institutions/i.test(instName)) instName = "";
    if (!instName || instName === "Institution") {
      instName = scopedInstId > 0 ? String(ctx.institution_name || "Institution").trim() : "";
    }
    if (/platform\s*\/\s*all\s+institutions/i.test(instName)) instName = "";
    if (instEl) {
      instEl.textContent = "";
      instEl.setAttribute("hidden", "true");
    }
    if (global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE?.syncHeaderSelectsFromContext) {
      global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE.syncHeaderSelectsFromContext();
    } else {
      if (yearEl) yearEl.textContent = ac.academic_year || year || "—";
      if (termEl) termEl.textContent = ac.term || "—";
      if (weekEl) weekEl.textContent = ac.week || "—";
      if (dayEl) dayEl.textContent = ac.day || new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    }
    const welcome = document.getElementById("dashboardWelcomeLine");
    const compactWelcome = document.getElementById("imisHeaderWelcomeCompact");
    if (compactWelcome && welcome) compactWelcome.textContent = welcome.textContent || "Welcome";
  }

  function applyTheme(theme) {
    const t = theme === "dark" ? "dark" : "light";
    document.body.classList.toggle("imis-theme-dark", t === "dark");
    document.body.classList.toggle("imis-theme-light", t === "light");
    try {
      localStorage.setItem(STORAGE_THEME, t);
    } catch (_) {
      /* ignore */
    }
    const btn = document.getElementById("imisThemeToggle");
    if (btn) {
      btn.setAttribute("aria-pressed", t === "dark" ? "true" : "false");
      btn.title = t === "dark" ? "Switch to light theme" : "Switch to dark theme";
      const icon = btn.querySelector("i");
      if (icon) {
        icon.className = t === "dark" ? "fa-solid fa-moon" : "fa-solid fa-sun";
      }
    }
    if (global.IMIS_DASHBOARD_THEMES?.onThemeChanged) {
      global.IMIS_DASHBOARD_THEMES.onThemeChanged(t);
    }
    if (global.IMIS_DASHBOARD_THEMES?.updateThemeToggleButton) {
      global.IMIS_DASHBOARD_THEMES.updateThemeToggleButton();
    }
  }

  function loadTheme() {
    let saved = "light";
    try {
      saved = localStorage.getItem(STORAGE_THEME) || "light";
    } catch (_) {
      saved = "light";
    }
    applyTheme(saved);
  }

  function toggleTheme() {
    if (global.IMIS_DASHBOARD_THEMES?.cycleCombinedTheme) {
      global.IMIS_DASHBOARD_THEMES.cycleCombinedTheme();
      return;
    }
    const dark = document.body.classList.contains("imis-theme-dark");
    applyTheme(dark ? "light" : "dark");
  }

  function setRightPanelOpen(open) {
    const panel = document.getElementById("imisRightPanel");
    const toggle = document.getElementById("imisRightPanelToggle");
    if (!panel && !toggle) {
      document.body.classList.remove("imis-right-panel-open");
      return;
    }
    document.body.classList.toggle("imis-right-panel-open", open);
    if (panel) panel.setAttribute("aria-hidden", open ? "false" : "true");
    if (toggle) toggle.setAttribute("aria-expanded", open ? "true" : "false");
    try {
      localStorage.setItem("imis_right_panel_open", open ? "1" : "0");
    } catch (_) {
      /* ignore */
    }
  }

  function activateRightTab(tabId) {
    const id = String(tabId || "ai");
    document.querySelectorAll("[data-imis-right-tab]").forEach((btn) => {
      const active = btn.getAttribute("data-imis-right-tab") === id;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll("[data-imis-right-pane]").forEach((pane) => {
      const show = pane.getAttribute("data-imis-right-pane") === id;
      pane.hidden = !show;
    });
    try {
      localStorage.setItem(RIGHT_PANEL_KEY, id);
    } catch (_) {
      /* ignore */
    }
  }

  function renderRightPanelPlaceholders() {
    const mount = document.getElementById("imisRightPanelBody");
    if (!mount) return;
    const aiSlot = `<div id="imisRightPanelAiSlot" data-imis-right-pane="ai" class="imis-right-pane"></div>`;
    const placeholders = RIGHT_TABS.filter((t) => t.id !== "ai")
      .map(
        (t) => `<div class="imis-right-pane imis-right-pane--placeholder" data-imis-right-pane="${t.id}" hidden>
          <p class="imis-right-pane__title">${t.label}</p>
          <p class="imis-right-pane__hint">Phase 1 scaffold — connects in Phase 2+.</p>
        </div>`
      )
      .join("");
    mount.innerHTML = aiSlot + placeholders;
    const ai = document.getElementById("dashboardAiAssistant");
    const slot = document.getElementById("imisRightPanelAiSlot");
    if (ai && slot) {
      ai.hidden = false;
      ai.removeAttribute("hidden");
      ai.classList.add("dashboard-ai-assistant--embedded");
      slot.appendChild(ai);
    }
  }

  function bindRightPanel() {
    const panel = document.getElementById("imisRightPanel");
    const toggle = document.getElementById("imisRightPanelToggle");
    if (!panel && !toggle) {
      document.body.classList.remove("imis-right-panel-open");
      return;
    }
    renderRightPanelPlaceholders();
    const close = document.getElementById("imisRightPanelClose");
    const openFromHeader = document.getElementById("imisHeaderAiButton");
    const setOpen = (v) => setRightPanelOpen(v);
    toggle?.addEventListener("click", () => setOpen(!document.body.classList.contains("imis-right-panel-open")));
    close?.addEventListener("click", () => setOpen(false));
    openFromHeader?.addEventListener("click", () => {
      if (typeof global.openModule === "function") {
        global.openModule("ai-settings");
        return;
      }
      setOpen(true);
      activateRightTab("ai");
    });
    document.querySelectorAll("[data-imis-right-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setOpen(true);
        activateRightTab(btn.getAttribute("data-imis-right-tab"));
      });
    });
    let savedTab = "ai";
    try {
      savedTab = localStorage.getItem(RIGHT_PANEL_KEY) || "ai";
    } catch (_) {
      savedTab = "ai";
    }
    activateRightTab(savedTab);
    setRightPanelOpen(false);
  }

  function shouldExpandAllNavGroups() {
    return window.innerWidth >= 1024;
  }

  function syncNavGroups() {
    const nav = document.getElementById("enterpriseSidebarNav");
    if (!nav) return;
    const groups = nav.querySelectorAll(".imis-nav-group");
    const expandAll = shouldExpandAllNavGroups();
    groups.forEach((group, index) => {
      const toggle = group.querySelector(".imis-nav-group__toggle");
      const body = group.querySelector(".imis-nav-group__items");
      if (!toggle || !body) return;
      const setExpanded = (expanded) => {
        toggle.setAttribute("aria-expanded", expanded ? "true" : "false");
        body.hidden = !expanded;
        group.classList.toggle("imis-nav-group--open", expanded);
      };
      if (!toggle.dataset.imisNavWired) {
        toggle.dataset.imisNavWired = "1";
        toggle.addEventListener("click", () => {
          const willOpen = body.hidden;
          if (shouldExpandAllNavGroups()) {
            setExpanded(willOpen);
            return;
          }
          groups.forEach((g) => {
            const b = g.querySelector(".imis-nav-group__items");
            const t = g.querySelector(".imis-nav-group__toggle");
            if (!b || !t) return;
            const open = g === group ? willOpen : false;
            t.setAttribute("aria-expanded", open ? "true" : "false");
            b.hidden = !open;
            g.classList.toggle("imis-nav-group--open", open);
          });
        });
      }
      setExpanded(expandAll || index === 0);
    });
  }

  function bindHeaderActions() {
    document.getElementById("imisThemeToggle")?.addEventListener("click", toggleTheme);
    document.getElementById("imisHeaderSettings")?.addEventListener("click", () => {
      if (typeof global.openModule === "function") {
        global.openModule("system-config", { controlOrigin: true });
      }
    });
    document.getElementById("imisHeaderNotifications")?.addEventListener("click", () => {
      if (document.getElementById("imisRightPanel")) {
        setRightPanelOpen(true);
        activateRightTab("notifications");
      }
    });
    document.getElementById("imisHeaderMessages")?.addEventListener("click", () => {
      if (typeof global.openModule === "function") global.openModule("communication-messages");
    });
    document.getElementById("imisHeaderTasks")?.addEventListener("click", () => {
      if (document.getElementById("imisRightPanel")) {
        setRightPanelOpen(true);
        activateRightTab("tasks");
      }
    });
    document.getElementById("imisHeaderCalendar")?.addEventListener("click", () => {
      if (document.getElementById("imisRightPanel")) {
        setRightPanelOpen(true);
        activateRightTab("calendar");
      }
    });
    const searchScope = document.getElementById("imisSearchScope");
    const searchInput = document.getElementById("globalSearch");
    if (searchScope && searchInput) {
      const placeholders = {
        all: "Search learners, staff, institutions, parents…",
        learners: "Search learners…",
        staff: "Search teachers & staff…",
        institutions: "Search institutions…",
        parents: "Search parents…",
        exams: "Search exams…",
        finance: "Search finance records…",
        reports: "Search reports…"
      };
      searchScope.addEventListener("change", () => {
        const key = String(searchScope.value || "all");
        searchInput.placeholder = placeholders[key] || placeholders.all;
      });
    }
  }

  function init() {
    document.body.classList.add("imis-phase1", "imis-nav-compact");
    loadTheme();
    syncHeaderContext();
    bindHeaderActions();
    bindRightPanel();
    syncNavGroups();
    window.addEventListener(
      "resize",
      () => {
        if (typeof global.syncPhase1NavGroups === "function") global.syncPhase1NavGroups();
      },
      { passive: true }
    );
    global.syncPhase1HeaderContext = syncHeaderContext;
    if (global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE?.subscribeContextRefresh) {
      global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE.subscribeContextRefresh(() => syncHeaderContext());
    }
    global.syncPhase1NavGroups = syncNavGroups;
    global.IMIS_PHASE1 = {
      syncHeaderContext,
      syncNavGroups,
      setRightPanelOpen,
      activateRightTab,
      applyTheme
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})(typeof window !== "undefined" ? window : globalThis);
