/**
 * IMIS Phase 1 — Global layout shell (header, accordion sidebar groups, right panel).
 * Spec: IMIS-MASTER-DASHBOARD-LAYOUT-SPEC.md
 */
(function (global) {
  const STORAGE_THEME = "imis_dashboard_theme";
  const RIGHT_PANEL_KEY = "imis_right_panel_tab";

  const RIGHT_TABS = [
    { id: "ai", label: "AI Copilot", icon: "fa-robot" },
    { id: "chat", label: "Messages", icon: "fa-envelope" },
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
    if (global.IMIS_DASHBOARD_THEMES?.apply) {
      const moduleId = global.currentModule || "dashboard-institution";
      const scope = global.currentDashboardScope || global.portalContext?.scope || "institution";
      global.IMIS_DASHBOARD_THEMES.apply(moduleId, scope);
    }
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
    if (id === "ai") {
      const aiPanel = document.getElementById("dashboardAiAssistant");
      if (aiPanel) {
        aiPanel.hidden = false;
        aiPanel.removeAttribute("hidden");
        aiPanel.setAttribute("data-collapsed", "0");
        const toggleBtn = document.getElementById("assistantToggleButton");
        if (toggleBtn) toggleBtn.textContent = "Hide";
      }
    }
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
          <p class="imis-right-pane__hint">Loading live data…</p>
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
    if (typeof global.__imisInitDashboardAssistant === "function") {
      void global.__imisInitDashboardAssistant();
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
      showAiAssistantPanel();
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

  function setNotificationsFlyoutOpen(open) {
    const flyout = document.getElementById("imisNotificationsFlyout");
    if (!flyout) return false;
    flyout.hidden = !open;
    if (open) setUtilityFlyoutOpen(false);
    return true;
  }

  function setUtilityFlyoutOpen(open) {
    const flyout = document.getElementById("imisHeaderUtilityFlyout");
    if (!flyout) return false;
    flyout.hidden = !open;
    if (open) setNotificationsFlyoutOpen(false);
    return true;
  }

  function openHeaderInfoPanel(title, bodyHtml = "") {
    const flyout = document.getElementById("imisHeaderUtilityFlyout");
    const titleEl = document.getElementById("imisHeaderUtilityFlyoutTitle");
    const bodyEl = document.getElementById("imisHeaderUtilityFlyoutBody");
    if (!flyout || !titleEl || !bodyEl) {
      global.imisNotify?.(String(title || "IMIS"), "info");
      return false;
    }
    titleEl.textContent = String(title || "IMIS");
    bodyEl.innerHTML =
      bodyHtml ||
      `<div class="imis-header-utility-card"><p class="imis-right-pane__empty">No details available.</p></div>`;
    setUtilityFlyoutOpen(true);
    return true;
  }

  function applyHeaderRoleVisibility() {
    const isSsd =
      typeof global.isSuperSystemDeveloperPortal === "function" && global.isSuperSystemDeveloperPortal();
    const settingsBtn = document.getElementById("imisHeaderSettings");
    if (settingsBtn) {
      settingsBtn.hidden = !isSsd;
      settingsBtn.style.display = isSsd ? "" : "none";
    }
  }

  function currentThemeSummary() {
    const dark = document.body.classList.contains("imis-theme-dark");
    const palettes = global.IMIS_DASHBOARD_THEMES?.SECTION_PALETTES || [];
    const paletteId = document.documentElement.dataset.imisPalette || "";
    const palette = palettes.find((item) => item.id === paletteId) || palettes[0];
    return {
      mode: dark ? "Dark" : "Light",
      paletteLabel: palette?.label || "Default"
    };
  }

  function showThemeInfoPanel() {
    const summary = currentThemeSummary();
    openHeaderInfoPanel(
      "Theme",
      `<div class="imis-header-utility-card">
        <p class="imis-header-utility-card__meta">Current: ${summary.mode} theme · ${summary.paletteLabel} accents</p>
        <p>Click <strong>Theme</strong> again to switch between light and dark mode and cycle dashboard accent colours.</p>
        <p>Your preference is saved on this device for the next visit.</p>
      </div>`
    );
  }

  function openDashboardAiAssistant() {
    if (typeof global.IMIS_HEADER_UTILS?.openAiFlyout === "function") {
      global.IMIS_HEADER_UTILS.openAiFlyout();
      return true;
    }
    const panel = document.getElementById("dashboardAiAssistant");
    if (!panel) return false;
    panel.hidden = false;
    panel.removeAttribute("hidden");
    panel.setAttribute("data-collapsed", "0");
    const toggleBtn = document.getElementById("assistantToggleButton");
    if (toggleBtn) toggleBtn.textContent = "Hide";
    if (document.getElementById("imisRightPanel")) {
      setRightPanelOpen(true);
      activateRightTab("ai");
    }
    setUtilityFlyoutOpen(false);
    setNotificationsFlyoutOpen(false);
    if (typeof global.__imisInitDashboardAssistant === "function") {
      void global.__imisInitDashboardAssistant();
    }
    const input = document.getElementById("assistantInput");
    window.setTimeout(() => input?.focus(), 120);
    return true;
  }

  function showAiAssistantPanel() {
    if (openDashboardAiAssistant()) return;
    if (document.getElementById("imisRightPanel")) {
      setRightPanelOpen(true);
      activateRightTab("ai");
      setUtilityFlyoutOpen(false);
      setNotificationsFlyoutOpen(false);
      const input = document.getElementById("assistantInput");
      window.setTimeout(() => input?.focus(), 120);
      return;
    }
    const hasAiModule =
      typeof global.isModuleAllowed === "function" && global.isModuleAllowed("ai-settings");
    openHeaderInfoPanel(
      "AI Assistant",
      `<div class="imis-header-utility-card">
        <p>IMIS AI Assistant helps with compliance summaries, operational guidance, and quick answers about your institution data.</p>
        <ul>
          <li>Ask about attendance, finance, and learner trends</li>
          <li>Get guided steps for common IMIS workflows</li>
          <li>Review alerts and recommended actions</li>
        </ul>
        ${
          hasAiModule
            ? `<p><button type="button" class="ax-btn ax-btn--view ax-btn--sm" id="imisFlyoutOpenAiModule">Open AI settings module</button></p>`
            : `<p class="small-note">Request AI module rights from your institution administrator for full copilot access.</p>`
        }
      </div>`
    );
    document.getElementById("imisFlyoutOpenAiModule")?.addEventListener("click", () => {
      setUtilityFlyoutOpen(false);
      if (typeof global.openModule === "function") global.openModule("ai-settings");
    });
  }

  function syncHeaderProfileAvatar(identity = {}) {
    const host = document.getElementById("imisHeaderProfileAvatar");
    if (!host) return;
    const photoSrc = String(
      identity.photo_url || identity.profile_photo_url || identity.avatar_url || identity.photo || ""
    ).trim();
    const initial = String(identity.full_name || identity.username || "U").trim().charAt(0).toUpperCase() || "U";
    if (photoSrc) {
      host.innerHTML = `<img src="${photoSrc.replace(/"/g, "&quot;")}" alt="" />`;
    } else {
      host.innerHTML = `<i class="fa fa-user imis-header__profile-icon" aria-hidden="true"></i>`;
    }
  }

  function bindHeaderActions() {
    document.getElementById("imisThemeToggle")?.addEventListener("click", () => {
      toggleTheme();
      const summary = currentThemeSummary();
      global.imisNotify?.(`Theme: ${summary.mode} · ${summary.paletteLabel}`, "info");
    });
    document.getElementById("imisHeaderSettings")?.addEventListener("click", () => {
      if (typeof global.isSuperSystemDeveloperPortal === "function" && !global.isSuperSystemDeveloperPortal()) {
        global.imisNotify?.("Settings are reserved for the Super System Developer.", "info");
        return;
      }
      if (typeof global.openModule === "function") {
        global.openModule("system-config", { controlOrigin: true });
      }
    });
    const openNotifications = () => {
      setRightPanelOpen(false);
      if (setNotificationsFlyoutOpen(true)) {
        if (typeof global.IMIS_PHASE2?.refreshRightPanel === "function") {
          global.IMIS_PHASE2.refreshRightPanel().catch(() => {});
        }
        return;
      }
      if (document.getElementById("imisRightPanel")) {
        setRightPanelOpen(true);
        activateRightTab("notifications");
        if (typeof global.IMIS_PHASE2?.refreshRightPanel === "function") {
          global.IMIS_PHASE2.refreshRightPanel().catch(() => {});
        }
      }
    };
    const openUtilityPanel = (kind) => {
      setRightPanelOpen(false);
      if (typeof global.IMIS_PHASE2?.openUtilityFlyout === "function") {
        global.IMIS_PHASE2.openUtilityFlyout(kind).catch(() => {});
        return;
      }
      if (document.getElementById("imisRightPanel")) {
        setRightPanelOpen(true);
        activateRightTab(kind);
        if (typeof global.IMIS_PHASE2?.refreshRightPanel === "function") {
          global.IMIS_PHASE2.refreshRightPanel().catch(() => {});
        }
        return;
      }
      if (kind === "calendar" && typeof global.openModule === "function") {
        global.openModule("comms-center", { commsPage: "events" });
      } else if (kind === "tasks" && typeof global.openModule === "function") {
        global.openModule("admission-processing-centre");
      }
    };
    document.getElementById("imisHeaderNotifications")?.addEventListener("click", (event) => {
      event.stopPropagation();
      openNotifications();
    });
    document.getElementById("imisNotificationsFlyoutClose")?.addEventListener("click", () => {
      setNotificationsFlyoutOpen(false);
    });
    document.getElementById("imisHeaderUtilityFlyoutClose")?.addEventListener("click", () => {
      setUtilityFlyoutOpen(false);
    });
    document.addEventListener("click", (event) => {
      const notifFlyout = document.getElementById("imisNotificationsFlyout");
      const utilFlyout = document.getElementById("imisHeaderUtilityFlyout");
      const bell = document.getElementById("imisHeaderNotifications");
      const tasksBtn = document.getElementById("imisHeaderTasks");
      const calendarBtn = document.getElementById("imisHeaderCalendar");
      const messagesBtn = document.getElementById("imisHeaderMessages");
      const aiBtn = document.getElementById("imisHeaderAiButton");
      if (notifFlyout && !notifFlyout.hidden) {
        if (!notifFlyout.contains(event.target) && !bell?.contains(event.target)) {
          setNotificationsFlyoutOpen(false);
        }
      }
      if (utilFlyout && !utilFlyout.hidden) {
        if (
          !utilFlyout.contains(event.target) &&
          !tasksBtn?.contains(event.target) &&
          !calendarBtn?.contains(event.target) &&
          !messagesBtn?.contains(event.target) &&
          !aiBtn?.contains(event.target)
        ) {
          setUtilityFlyoutOpen(false);
        }
      }
    });
    document.getElementById("imisHeaderMessages")?.addEventListener("click", (event) => {
      event.stopPropagation();
      if (typeof global.IMIS_HEADER_UTILS?.openMessagesFlyout === "function") {
        global.IMIS_HEADER_UTILS.openMessagesFlyout();
        return;
      }
      if (typeof global.openModule === "function") {
        global.openModule("communication-messages");
        return;
      }
      openHeaderInfoPanel(
        "Messages",
        `<div class="imis-header-utility-card"><p>No messages loaded. Open the Communication module to read and send institution messages.</p></div>`
      );
    });
    document.getElementById("imisHeaderTasks")?.addEventListener("click", (event) => {
      event.stopPropagation();
      openUtilityPanel("tasks");
    });
    document.getElementById("imisHeaderCalendar")?.addEventListener("click", (event) => {
      event.stopPropagation();
      openUtilityPanel("calendar");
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
    applyHeaderRoleVisibility();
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
    global.syncHeaderProfileAvatar = syncHeaderProfileAvatar;
    if (global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE?.subscribeContextRefresh) {
      global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE.subscribeContextRefresh(() => syncHeaderContext());
    }
    global.syncPhase1NavGroups = syncNavGroups;
    global.IMIS_PHASE1 = {
      syncHeaderContext,
      syncNavGroups,
      setRightPanelOpen,
      setUtilityFlyoutOpen,
      setNotificationsFlyoutOpen,
      openHeaderInfoPanel,
      applyHeaderRoleVisibility,
      activateRightTab,
      applyTheme,
      openDashboardAiAssistant,
      showAiAssistantPanel
    };
  }

  /** Force person-name fields to uppercase as the user types (names only). */
  function isPersonNameInput(el) {
    if (!el || el.disabled || el.readOnly) return false;
    const tag = String(el.tagName || "").toUpperCase();
    if (tag !== "INPUT" && tag !== "TEXTAREA") return false;
    if (tag === "INPUT") {
      const type = String(el.type || "text").toLowerCase();
      if (type && type !== "text" && type !== "search") return false;
    }
    if (el.dataset?.nameField != null || el.classList?.contains("imis-name-field")) return true;
    if (el.matches?.("[data-wf-learner-name],[data-wf-staff-name],[name*='learner_name' i],[name*='full_name' i],[name*='staff_name' i]")) return true;
    const key = `${el.name || ""} ${el.id || ""} ${el.getAttribute?.("placeholder") || ""} ${el.getAttribute?.("aria-label") || ""}`.toLowerCase();
    if (!/(^|[^a-z])(full_?name|first_?name|last_?name|middle_?name|other_?name|surname|learner_?name|staff_?name|teacher_?name|user_?name|display_?name|given_?name|family_?name)([^a-z]|$)/i.test(key)
      && !/\b(full name|first name|last name|other name|surname|learner name|staff name)\b/i.test(key)) {
      return false;
    }
    // Exclude username/login and filename-like fields
    if (/\b(user_?name|username|login|email|file.?name|school.?name|institution.?name|batch.?name)\b/i.test(key)
      && !/\b(full_?name|learner_?name|staff_?name|teacher_?name|display_?name)\b/i.test(key)) {
      return false;
    }
    return true;
  }

  function forceNameInputUppercase(el) {
    if (!isPersonNameInput(el)) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = String(el.value || "").toLocaleUpperCase("en-US");
    if (el.value === next) return;
    el.value = next;
    try {
      if (typeof start === "number" && typeof end === "number") {
        el.setSelectionRange(start, end);
      }
    } catch (_) { /* ignore */ }
  }

  function bindMandatoryNameUppercase() {
    if (global.__imisNameUpperBound) return;
    global.__imisNameUpperBound = true;
    document.addEventListener("input", (e) => forceNameInputUppercase(e.target), true);
    document.addEventListener("blur", (e) => forceNameInputUppercase(e.target), true);
    document.addEventListener("change", (e) => forceNameInputUppercase(e.target), true);
  }

  function boot() {
    bindMandatoryNameUppercase();
    init();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})(typeof window !== "undefined" ? window : globalThis);
