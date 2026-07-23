/**
 * Lazy-loads 6 pillar files per module from /js/workspaces/{engine}/{examTab}/ (rev252).
 */
(function (global) {
  const REV = "rev300";
  const loaded = new Set();
  let manifest = null;

  async function fetchManifest() {
    if (manifest) return manifest;
    try {
      const res = await fetch("/js/workspaces/pillar-manifest.json", { cache: "no-store" });
      manifest = await res.json();
    } catch (_) {
      manifest = { modules: [] };
    }
    return manifest;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[data-pillar-src="${src}"]`)) return resolve();
      const s = document.createElement("script");
      s.src = `${src}?v=300`;
      s.dataset.pillarSrc = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });
  }

  async function loadModulePillars(examTab, engine) {
    const key = `${engine}:${examTab}`;
    if (loaded.has(key)) return global.IMIS_EXAM_PILLAR_REGISTRY?.map?.[examTab]?.Workspace || null;
    const pillars = ["workflow", "audit", "analytics", "notifications", "archive", "workspace"];
    const base = `/js/workspaces/${engine}/${examTab}`;
    for (const p of pillars) {
      try { await loadScript(`${base}/${p}.js`); } catch (e) { console.warn("[pillar-loader]", e.message); }
    }
    loaded.add(key);
    return global.IMIS_EXAM_PILLAR_REGISTRY?.map?.[examTab]?.Workspace || null;
  }

  async function resolveWorkspaceClass(examTab) {
    const foundation = global.IMIS_EXAM_WORKSPACE_REGISTRY?.resolveWorkspaceClass?.(examTab);
    if (foundation) return foundation;
    const m = (await fetchManifest()).modules?.find((x) => x.examTab === examTab);
    const engine = m?.engine || (global.IMIS_ACADEMIC_ENGINE_REGISTRY?.byExamTab?.get?.(examTab) ? "academic" : "exam");
    let Cls = await loadModulePillars(examTab, engine);
    if (Cls) return Cls;
    if (global.IMIS_EXAM_DEDICATED_WORKSPACES?.resolve) {
      Cls = global.IMIS_EXAM_DEDICATED_WORKSPACES.resolve(examTab);
      if (Cls) return Cls;
    }
    const Universal = global.IMIS_EXAM_UNIVERSAL_WORKSPACE?.ImisDedicatedModuleWorkspace;
    const manifestEntry = m || global.IMIS_EXAM_WORKSPACE_REGISTRY?.getManifestEntry?.(examTab);
    if (Universal && manifestEntry) {
      return class extends Universal {
        constructor() {
          super({ manifestEntry });
        }
      };
    }
    return null;
  }

  function initPillarRegistry() {
    const R = global.IMIS_EXAM_PILLAR_REGISTRY || {};
    R.map = R.map || {};
    R.workflows = R.workflows || {};
    R.audits = R.audits || {};
    R.analytics = R.analytics || {};
    R.notifications = R.notifications || {};
    R.archives = R.archives || {};
    R.getWorkflow = (tab) => R.workflows?.[tab];
    R.getAudit = (tab) => R.audits?.[tab];
    R.getAnalytics = (tab) => R.analytics?.[tab];
    R.getNotifications = (tab) => R.notifications?.[tab];
    R.getArchive = (tab) => R.archives?.[tab];
    global.IMIS_EXAM_PILLAR_REGISTRY = R;
  }

  global.IMIS_EXAM_WORKSPACE_LOADER = {
    REV,
    loadModulePillars: async (examTab, engine) => {
      const Cls = await loadModulePillars(examTab, engine);
      initPillarRegistry();
      return Cls;
    },
    resolveWorkspaceClass: async (examTab) => resolveWorkspaceClass(examTab),
    fetchManifest,
    initPillarRegistry
  };
  initPillarRegistry();
})(typeof window !== "undefined" ? window : globalThis);
