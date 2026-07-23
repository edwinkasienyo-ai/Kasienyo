/**
 * IMIS Dedicated Workspace Registry (rev300) — 6 pillar files per module, lazy-loaded.
 */
(function (global) {
  const REV = "rev300";

  const FOUNDATION_WORKSPACES = new Set([
    "event-bus", "configuration", "workflow", "approval-matrix", "academic-calendar-mgmt"
  ]);

  function buildAllModuleTabs() {
    const tabs = new Set();
    global.IMIS_EXAM_ENGINE_REGISTRY?.modules?.forEach((m) => tabs.add(m.examTab));
    global.IMIS_ACADEMIC_ENGINE_REGISTRY?.modules?.forEach((m) => tabs.add(m.examTab));
    return tabs;
  }

  let allModulesCache = null;

  function getAllModules() {
    if (!allModulesCache || allModulesCache.size === 0) {
      allModulesCache = buildAllModuleTabs();
    }
    return allModulesCache;
  }

  const PHASE1_REQUIRED = getAllModules();

  let manifestCache = null;
  let manifestByTab = new Map();

  function getFoundationRegistry() {
    const W = global.IMIS_EXAM_FOUNDATION_WORKSPACES || {};
    return {
      "event-bus": W.ExamEventBusWorkspace,
      configuration: W.ExamConfigurationWorkspace,
      workflow: W.ExamWorkflowGovernanceWorkspace,
      "approval-matrix": W.ExamApprovalMatrixWorkspace,
      "academic-calendar-mgmt": W.AcadAcademicCalendarWorkspace
    };
  }

  async function loadManifest() {
    if (manifestCache) return manifestCache;
    const F = global.IMIS_EXAM_MODULE_FOUNDATION;
    if (F?.apiFetch) {
      try {
        manifestCache = await F.apiFetch("/api/exam-engine/registry/manifest");
        manifestByTab = new Map((manifestCache.modules || []).map((m) => [m.examTab, m]));
        return manifestCache;
      } catch (_) { /* fallback */ }
    }
    try {
      const res = await fetch("/js/workspaces/pillar-manifest.json", { cache: "no-store" });
      const pillar = await res.json();
      const modules = (pillar.modules || []).map((m) => ({
        examTab: m.examTab,
        engine: m.engine,
        label: m.examTab.replace(/-/g, " "),
        group: "Core",
        workflowStates: ["Draft", "Submitted", "Approved", "Published", "Archived"]
      }));
      manifestCache = { modules, rev: pillar.rev };
      manifestByTab = new Map(modules.map((m) => [m.examTab, m]));
      return manifestCache;
    } catch (_) {
      return null;
    }
  }

  function getManifestEntry(examTab) {
    if (!manifestByTab.size) {
      const regMod =
        global.IMIS_EXAM_ENGINE_REGISTRY?.byExamTab?.get?.(examTab) ||
        global.IMIS_ACADEMIC_ENGINE_REGISTRY?.byExamTab?.get?.(examTab);
      if (regMod) {
        return {
          examTab: regMod.examTab,
          engine: regMod.engine || "exam",
          label: regMod.label,
          group: regMod.group || "Core",
          workflowStates: ["Draft", "Submitted", "Returned", "Approved", "Published", "Archived"]
        };
      }
    }
    return manifestByTab.get(examTab) || null;
  }

  function resolveFoundationClass(examTab) {
    return getFoundationRegistry()[String(examTab || "").trim()] || null;
  }

  function hasDedicatedWorkspace(examTab) {
    const key = String(examTab || "").trim();
    if (resolveFoundationClass(key)) return true;
    if (getAllModules().has(key)) return true;
    return Boolean(getManifestEntry(key));
  }

  async function resolveWorkspaceClass(examTab) {
    const key = String(examTab || "").trim();
    const foundationCls = resolveFoundationClass(key);
    if (foundationCls) return foundationCls;
    if (global.IMIS_EXAM_WORKSPACE_LOADER?.resolveWorkspaceClass) {
      return global.IMIS_EXAM_WORKSPACE_LOADER.resolveWorkspaceClass(key);
    }
    return null;
  }

  function renderDedicatedWorkspace(spec, sectionIdx = 0) {
    const key = spec?.examTab;
    const foundationCls = resolveFoundationClass(key);
    const F = global.IMIS_EXAM_MODULE_FOUNDATION;
    const sections = spec?.sections || ["Overview"];
    const section = sections[sectionIdx] || sections[0];
    const shell = `<div class="imis-exam-mod-wrap imis-exam-mod-wrap--dedicated" data-mod-tab="${key}" data-mod-dedicated="1" data-mod-section="${section}">
      <div class="imis-exam-dedicated-mount" data-dedicated-mount><p class="small-note">Loading ${key} workspace…</p></div>
    </div>`;

    return {
      html: shell,
      mount: async (root) => {
        const host = root?.querySelector?.("[data-dedicated-mount]") || root;
        if (!host) return null;
        if (!F?.ImisModuleFoundation) {
          host.innerHTML = `<p class="small-note" style="color:#b45309">Module foundation not loaded — hard refresh (Ctrl+Shift+R).</p>`;
          return null;
        }
        host.innerHTML = `<p class="small-note">Loading ${key} workspace…</p>`;
        await loadManifest();
        let Cls = foundationCls;
        if (!Cls) {
          try {
            Cls = await resolveWorkspaceClass(key);
          } catch (err) {
            console.warn("[exam-workspace-registry]", key, err);
          }
        }
        if (!Cls) {
          host.innerHTML = `<p class="small-note" style="color:#b45309">Workspace unavailable for <strong>${key}</strong>. Check network and reload.</p>`;
          return null;
        }
        return F.ImisModuleFoundation.mount(host, Cls);
      },
      preload: () => loadManifest()
    };
  }

  function assertArchitecture(examTab) {
    if (!getAllModules().has(examTab) && !getManifestEntry(examTab)) return true;
    if (hasDedicatedWorkspace(examTab)) return true;
    console.error(`[IMIS ARCHITECTURE VIOLATION] Module '${examTab}' requires dedicated workspace.`);
    return false;
  }

  void loadManifest();

  global.IMIS_EXAM_WORKSPACE_REGISTRY = {
    REV,
    ALL_MODULES: getAllModules(),
    PHASE1_REQUIRED,
    FOUNDATION_WORKSPACES,
    loadManifest,
    getManifestEntry,
    resolveWorkspaceClass: resolveFoundationClass,
    hasDedicatedWorkspace,
    renderDedicatedWorkspace,
    assertArchitecture,
    refreshModuleTabs: () => {
      allModulesCache = buildAllModuleTabs();
      return allModulesCache;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
