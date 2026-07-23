/**
 * Pre-cleanup full module restore (rev413).
 * Removes stale reverted sidebar data and re-wires hubs blocked by truncated dashboard.js.
 */
(function (global) {
  if (typeof SIDEBAR_SUBMODULES === "undefined" || typeof openModule !== "function") {
    console.warn("[IMIS] pre-cleanup module restore skipped — dashboard.js not ready");
    return;
  }

  const REV = "rev413-pre-cleanup-module-restore";

  function sub(parentId, focusKey, rows) {
    return rows.map(([id, label, focus, extra = {}]) => ({
      id,
      label,
      targetModule: parentId,
      options: { [focusKey]: focus, ...extra }
    }));
  }

  const SECURITY_V527_FOCUSES = new Set([
    "dashboard",
    "threat-engine",
    "intrusion-shield",
    "lockdown-control",
    "session-guardian",
    "audit-ledger",
    "compliance-engine",
    "backup-vault"
  ]);

  const LATEST_SUBMODULES = {
    "enterprise-security": [
      { id: "sec-dashboard", label: "Security Dashboard", targetModule: "enterprise-security", options: { securityFocus: "dashboard" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
      { id: "sec-threat-engine", label: "Threat Engine", targetModule: "enterprise-security", options: { securityFocus: "threat-engine" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
      { id: "sec-intrusion", label: "Intrusion Shield", targetModule: "enterprise-security", options: { securityFocus: "intrusion-shield" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
      { id: "sec-lockdown", label: "Lockdown Control", targetModule: "enterprise-security", options: { securityFocus: "lockdown-control" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
      { id: "sec-session", label: "Session Guardian", targetModule: "enterprise-security", options: { securityFocus: "session-guardian" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
      { id: "sec-audit", label: "Audit Ledger", targetModule: "enterprise-security", options: { securityFocus: "audit-ledger" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
      { id: "sec-compliance", label: "Compliance Engine", targetModule: "enterprise-security", options: { securityFocus: "compliance-engine" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
      { id: "sec-backup", label: "Backup Vault", targetModule: "enterprise-security", options: { securityFocus: "backup-vault" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] }
    ],
    "teacher-professional": [
      { id: "pd-dashboard", label: "Professional Documents Dashboard", targetModule: "teacher-professional", options: { pdFocus: "dashboard" } },
      { id: "pd-generator", label: "Document Generator", targetModule: "teacher-professional", options: { pdFocus: "generator" } },
      { id: "pd-database", label: "Generated Documents Database", targetModule: "teacher-professional", options: { pdFocus: "database" } },
      { id: "pd-curriculum", label: "Curriculum Intelligence Center", targetModule: "teacher-professional", options: { pdFocus: "curriculum" } },
      { id: "pd-command", label: "Professional Documents Command Centre", targetModule: "teacher-professional", options: { pdFocus: "command" } },
      { id: "pd-reports", label: "Reports & Analytics", targetModule: "teacher-professional", options: { pdFocus: "reports" } }
    ],
    "system-recycle-bin": [
      { id: "arch-recycle-institution", label: "Institution Recycle & Restore", targetModule: "system-recycle-bin", options: { recycleScope: "institution" } },
      { id: "arch-recycle-enterprise", label: "Enterprise Recycle & Restore", targetModule: "system-recycle-bin", options: { recycleScope: "enterprise" }, roles: ["SUPER_SYSTEM_DEVELOPER"] },
      { id: "arch-historical", label: "Historical Archives", targetModule: "system-recycle-bin", options: { archiveFocus: "historical" } },
      { id: "arch-deleted", label: "Deleted Records", targetModule: "system-recycle-bin", options: { archiveFocus: "deleted" } },
      { id: "arch-permanent", label: "Permanent Delete Logs", targetModule: "system-recycle-bin", options: { archiveFocus: "permanent" } },
      { id: "arch-backup", label: "Backup Restoration", targetModule: "system-recycle-bin", options: { archiveFocus: "backup" } }
    ],
    "governance-hub": [
      { id: "gov-laws-docs", label: "Laws & Policies", targetModule: "laws" },
      { id: "gov-templates", label: "Institution Templates", targetModule: "institution-templates" },
      { id: "gov-circulars", label: "Circulars & School Rules", targetModule: "content-management", options: { contentFocus: "circulars" } },
      { id: "gov-exam-templates", label: "Exam Templates", targetModule: "system-cbc-editor", options: { examTab: "report-templates" } },
      {
        id: "gov-system-config",
        label: "System Configuration",
        targetModule: "system-config",
        options: { controlOrigin: true },
        roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"]
      },
      { id: "gov-uploads", label: "Institution Uploads", targetModule: "system-institution-uploads", roles: ["SUPER_SYSTEM_DEVELOPER"] }
    ],
    "management-staff-service": [
      { id: "staff-hub-home", label: "Users Profile and Bio Data Management", targetModule: "management-staff-service", options: {} },
      { id: "staff-teacher-bio", label: "Teacher Bio Data", targetModule: "management-staff-service", options: { staffCategory: "management-teachers", staffView: "biodata" } },
      { id: "staff-support-bio", label: "Support Staff Bio Data", targetModule: "management-staff-service", options: { staffCategory: "management-non-teaching", staffView: "biodata" } },
      { id: "staff-tp-bio", label: "TP/VL Bio Data", targetModule: "management-staff-service", options: { staffCategory: "management-teachers", presetCategory: "TP/PTC/VL", staffView: "biodata" } },
      { id: "staff-bom-bio", label: "BoM Bio Data", targetModule: "management-staff-service", options: { staffCategory: "management-bom", staffView: "biodata" } },
      { id: "staff-pa-bio", label: "PA Bio Data", targetModule: "management-staff-service", options: { staffCategory: "management-pa", staffView: "biodata" } },
      { id: "staff-sponsors-bio", label: "Sponsors Bio Data", targetModule: "management-staff-service", options: { staffCategory: "management-sponsors", staffView: "biodata" } },
      { id: "staff-sp-bio", label: "Service Providers Bio Data", targetModule: "management-staff-service", options: { staffCategory: "management-service-providers", staffView: "biodata" } }
    ],
    "misconduct-track": [
      { id: "misconduct-entry", label: "Misconduct & Indiscipline Entry", targetModule: "misconduct-track", options: { tab: "register" } },
      { id: "misconduct-database", label: "Misconduct & Indiscipline Database", targetModule: "misconduct-track", options: { tab: "incidents" } },
      { id: "misconduct-catalogue", label: "Offence Catalogue", targetModule: "misconduct-track", options: { tab: "catalogue" } },
      { id: "misconduct-stats", label: "Discipline Statistics", targetModule: "misconduct-track", options: { tab: "stats" } }
    ],
    "content-management": [
      { id: "gov-circulars", label: "Circulars & School Rules", targetModule: "content-management", options: { contentFocus: "circulars" } },
      { id: "gov-curriculum-content", label: "Curriculum Content", targetModule: "content-management", options: { contentFocus: "curriculum" } }
    ],
    "system-config": [
      { id: "sys-config-main", label: "System Configuration", targetModule: "system-config", options: { controlOrigin: true } },
      { id: "sys-config-diagnostics", label: "Diagnostics", targetModule: "system-config", options: { configFocus: "diagnostics" } }
    ]
  };

  Object.entries(LATEST_SUBMODULES).forEach(([parentId, rows]) => {
    SIDEBAR_SUBMODULES[parentId] = rows.slice();
  });

  if (typeof window !== "undefined") {
    window.SIDEBAR_SUBMODULES = SIDEBAR_SUBMODULES;
  }

  if (typeof isSidebarSubmoduleAllowed === "function" && !isSidebarSubmoduleAllowed.__imisPreCleanupPatched) {
    const _origSubAllowed = isSidebarSubmoduleAllowed;
    global.isSidebarSubmoduleAllowed = function patchedSubAllowed(submodule = {}) {
      const label = String(submodule?.label || "");
      if (/\bEnterprise\b/i.test(label) && typeof isSuperSystemDeveloperPortal === "function" && !isSuperSystemDeveloperPortal()) {
        return false;
      }
      if (typeof isSuperSystemDeveloperPortal === "function" && isSuperSystemDeveloperPortal()) return true;
      if (typeof isSystemDeveloperRole === "function" && isSystemDeveloperRole(global.portalContext?.role)) return true;
      return _origSubAllowed(submodule);
    };
    global.isSidebarSubmoduleAllowed.__imisPreCleanupPatched = true;
  }

  if (typeof isSubmoduleTabVisible === "function" && !isSubmoduleTabVisible.__imisPreCleanupPatched) {
    const _origTabVisible = isSubmoduleTabVisible;
    global.isSubmoduleTabVisible = function patchedTabVisible(submodule = {}, parentModuleId = "") {
      if (typeof isSuperSystemDeveloperPortal === "function" && isSuperSystemDeveloperPortal()) return true;
      if (typeof isSystemDeveloperRole === "function" && isSystemDeveloperRole(global.portalContext?.role)) return true;
      if (parentModuleId && Array.isArray(global.ENTERPRISE_PARENT_MODULES) && global.ENTERPRISE_PARENT_MODULES.some((p) => p.id === parentModuleId)) {
        return typeof isSidebarSubmoduleAllowed === "function" ? isSidebarSubmoduleAllowed(submodule) : true;
      }
      return _origTabVisible(submodule, parentModuleId);
    };
    global.isSubmoduleTabVisible.__imisPreCleanupPatched = true;
  }

  async function renderGovernanceHubShell(options = {}) {
    global.currentModule = "governance-hub";
    if (typeof global.stopDashboardAutoRefresh === "function") global.stopDashboardAutoRefresh();
    if (typeof global.syncDashboardChrome === "function") global.syncDashboardChrome();
    if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton("governance-hub");
    const subs = (typeof sidebarSubmodulesFor === "function" ? sidebarSubmodulesFor("governance-hub") : []).filter((item) =>
      typeof isSubmoduleTabVisible === "function" ? isSubmoduleTabVisible(item, "governance-hub") : true
    );
    const subId = String(options.submoduleId || global.currentSidebarSubmoduleId || "").trim();
    const match = subs.find((item) => item.id === subId) || subs[0];
    if (match && match.targetModule !== "governance-hub") {
      global.currentSidebarSubmoduleId = match.id;
      return global.openModule(match.targetModule, { ...match.options, ...options });
    }
    const titleEl = document.getElementById("moduleTitle");
    if (titleEl) titleEl.textContent = "Governance";
    const cards = document.getElementById("cards");
    if (cards) cards.innerHTML = "";
    const formArea = document.getElementById("formArea");
    if (formArea) {
      formArea.innerHTML =
        (typeof renderHorizontalSubmoduleTabs === "function" ? renderHorizontalSubmoduleTabs("governance-hub", match?.id || "") : "") +
        `<div class="module-header-card submodule-section-gold"><h3>Settings & Governance</h3><p class="small-note">Select a governance submodule above.</p></div>`;
      if (typeof bindHorizontalSubmoduleTabs === "function") {
        bindHorizontalSubmoduleTabs("governance-hub", formArea, async (sub) => {
          global.currentSidebarSubmoduleId = sub.id;
          await global.openModule(sub.targetModule, { ...sub.options, ...options });
        });
      }
    }
  }
  global.renderGovernanceHubShell = renderGovernanceHubShell;

  async function routeSecuritySubmodule(targetModule, options = {}) {
    const focus = String(options.securityFocus || "").toLowerCase();
    if (targetModule === "enterprise-security" && (SECURITY_V527_FOCUSES.has(focus) || global.IMIS_SECURITY_MODULE?.renderSecurityModule)) {
      if (global.IMIS_SECURITY_MODULE?.renderSecurityModule) {
        if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton("enterprise-security");
        return global.IMIS_SECURITY_MODULE.renderSecurityModule({
          ...options,
          securitySubId: options.securitySubId || global.currentSidebarSubmoduleId
        });
      }
    }
    return null;
  }

  const EXTRA_HUB_ROUTES = [
    ["system-config", () => global.renderSystemConfigurationHub],
    ["content-management", () => global.renderContentManagementHub],
    ["teacher-professional", () => global.renderTeacherProfessionalHub],
    ["governance-hub", () => renderGovernanceHubShell]
  ];

  if (!openModule.__imisPreCleanupPatched) {
    const chain = openModule;
    const patched = async function preCleanupOpenModule(targetModule, options = {}) {
      if (targetModule === "enterprise-security") {
        const hasFocus =
          options.securityFocus ||
          options.usersScope ||
          options.accessFocus ||
          (global.currentSidebarSubmoduleId && global.currentSidebarSubmoduleId !== "enterprise-security");
        if (!hasFocus) {
          const subs = (typeof sidebarSubmodulesFor === "function" ? sidebarSubmodulesFor("enterprise-security") : []).filter((item) =>
            typeof isSubmoduleTabVisible === "function" ? isSubmoduleTabVisible(item, "enterprise-security") : true
          );
          const first = subs[0];
          if (first) {
            global.currentSidebarSubmoduleId = first.id;
            return patched(first.targetModule, { ...first.options, ...options });
          }
        }
      }

      const secRouted = await routeSecuritySubmodule(targetModule, options);
      if (secRouted !== null) return secRouted;

      if (targetModule === "enterprise-security" && global.IMIS_SECURITY_MODULE?.renderSecurityModule) {
        return global.IMIS_SECURITY_MODULE.renderSecurityModule({
          ...options,
          securitySubId: options.securitySubId || global.currentSidebarSubmoduleId
        });
      }

      if (targetModule === "system-cbc-editor" && global.IMIS_EXAM_ENGINE?.routeSubmodule) {
        const hubTab =
          typeof normalizeExamTabKey === "function"
            ? normalizeExamTabKey(options?.examTab || "exam-planning")
            : String(options?.examTab || "exam-planning");
        const routed = await global.IMIS_EXAM_ENGINE.routeSubmodule(hubTab, { ...options });
        if (routed?.handled) return;
      }

      for (const [modId, getFn] of EXTRA_HUB_ROUTES) {
        if (targetModule === modId) {
          const fn = getFn();
          if (typeof fn === "function") return fn(options);
        }
      }

      return chain(targetModule, options);
    };
    patched.__imisPreCleanupPatched = true;
    patched.__imisEnterpriseRestorePatched = chain.__imisEnterpriseRestorePatched;
    global.openModule = patched;
    if (typeof window !== "undefined") window.openModule = patched;
  }

  if (typeof renderCbcCurriculumEditor === "function" && !renderCbcCurriculumEditor.__imisPreCleanupPatched) {
    const _origCbc = renderCbcCurriculumEditor;
    global.renderCbcCurriculumEditor = async function patchedCbcEditor(options = {}) {
      if (!options._fromExamEngine && global.IMIS_EXAM_ENGINE?.routeSubmodule) {
        const hubTab =
          typeof normalizeExamTabKey === "function"
            ? normalizeExamTabKey(options?.examTab || "exam-generation")
            : String(options?.examTab || "exam-generation");
        const routed = await global.IMIS_EXAM_ENGINE.routeSubmodule(hubTab, { ...options });
        if (routed?.handled) return;
      }
      return _origCbc.call(this, options);
    };
    global.renderCbcCurriculumEditor.__imisPreCleanupPatched = true;
  }

  if (global.IMIS_PHASE6?.renderSecurityHub && !global.IMIS_PHASE6.renderSecurityHub.__imisPreCleanupPatched) {
    const _origSecHub = global.IMIS_PHASE6.renderSecurityHub;
    global.IMIS_PHASE6.renderSecurityHub = async function patchedSecurityHub(options = {}) {
      const subId = String(global.currentSidebarSubmoduleId || options?.submoduleId || "").trim();
      if (!subId || subId === "enterprise-security") {
        const subs = (typeof sidebarSubmodulesFor === "function" ? sidebarSubmodulesFor("enterprise-security") : []).filter((item) =>
          typeof isSubmoduleTabVisible === "function" ? isSubmoduleTabVisible(item, "enterprise-security") : true
        );
        const first = subs[0];
        if (first && typeof global.openModule === "function") {
          global.currentSidebarSubmoduleId = first.id;
          return global.openModule(first.targetModule, { ...first.options, ...options });
        }
      }
      return _origSecHub(options);
    };
    global.IMIS_PHASE6.renderSecurityHub.__imisPreCleanupPatched = true;
  }

  function refreshSidebarIfReady() {
    if (global.IMIS_ENTERPRISE_MODULES_RESTORE?.refreshSidebarIfReady) {
      global.IMIS_ENTERPRISE_MODULES_RESTORE.refreshSidebarIfReady();
    } else if (typeof bindSidebar === "function") {
      bindSidebar();
    } else if (typeof buildEnterpriseSidebar === "function") {
      buildEnterpriseSidebar();
    }
    const fp = document.getElementById("dashUiFingerprint");
    if (fp && global.CLIENT_UI_BUNDLE_ID) {
      const isSsd =
        typeof global.isSuperSystemDeveloperPortal === "function" && global.isSuperSystemDeveloperPortal();
      if (isSsd) {
        const count =
          typeof ENTERPRISE_PARENT_MODULES !== "undefined" ? ENTERPRISE_PARENT_MODULES.length : "";
        fp.textContent = `${global.CLIENT_UI_BUNDLE_ID} · ${count} modules`;
        fp.removeAttribute("hidden");
      } else {
        fp.textContent = "";
        fp.setAttribute("hidden", "true");
      }
    }
  }

  global.IMIS_PRE_CLEANUP_MODULE_RESTORE = {
    REV,
    forceReplaced: Object.keys(LATEST_SUBMODULES),
    refreshSidebarIfReady
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", refreshSidebarIfReady, { once: true });
  } else {
    refreshSidebarIfReady();
  }

  global.addEventListener("imis-portal-context-ready", refreshSidebarIfReady);
  global.addEventListener("imis-enterprise-dashboard-refresh", refreshSidebarIfReady);
})(typeof window !== "undefined" ? window : globalThis);
