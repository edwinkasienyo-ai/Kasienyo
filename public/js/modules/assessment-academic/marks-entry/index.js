/**
 * IMIS Assessment & Academic — marks-entry router
 * rev619 — summative uses live grid; auxiliary tabs use instant placeholders.
 */
(function (global) {
  "use strict";

  const REV = () => global.IMIS_AA_MODULE_REV || global.IMIS_AA_SHARED?.moduleRev?.() || "619-perf-stabilize";
  const AA = () => global.IMIS_AA_SHARED;

  async function ensureRedesignShell() {
    if (!global.IMIS_AA_REDESIGN_SHELL?.mountRedesignShell) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-redesign-shell.js?v=${REV()}`);
    }
    return global.IMIS_AA_REDESIGN_SHELL;
  }

  async function ensureMarksShared() {
    if (!global.IMIS_AA_MARKS_ENTRY_SHARED?.mountMarksEntry) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-marks-entry-shared.js?v=${REV()}`);
    }
    return global.IMIS_AA_MARKS_ENTRY_SHARED;
  }

  function registerPlaceholderSection(id, label, meta) {
    const globalKey = `IMIS_AA_MARKS_ENTRY_${String(id).replace(/-/g, "_").toUpperCase()}`;
    global[globalKey] = {
      sectionId: id,
      mount: async (container, options = {}) => {
        const shell = await ensureRedesignShell();
        return shell.mountRedesignShell(container, options, { ...meta, skipScopeBar: true });
      }
    };
    return { id, label, globalKey, script: `#${REV()}-${id}` };
  }

  global.IMIS_AA_MARKS_ENTRY_SUMMATIVE = {
    sectionId: "summative",
    mount: async (container, options = {}) => {
      const shared = await ensureMarksShared();
      return shared.mountMarksEntry(container, options, "Marks Entry", "Enter marks by batch, grade, stream and learning area.");
    }
  };

  const SECTIONS = [
    { id: "summative", label: "Marks Entry", globalKey: "IMIS_AA_MARKS_ENTRY_SUMMATIVE", script: `#${REV()}-summative` },
    registerPlaceholderSection("formative", "Emergency Marks Entry", {
      title: "Emergency Marks Entry",
      description: "Emergency marks capture when normal entry windows are closed.",
      note: "Emergency marks entry is being redesigned."
    }),
    registerPlaceholderSection("practical", "Entry Trail", {
      title: "Entry Trail",
      description: "Audit trail of marks entry and amendments.",
      note: "Entry trail is being redesigned."
    }),
    registerPlaceholderSection("project", "Generate Zonal Script", {
      title: "Generate Zonal Script",
      description: "Generate zonal examination scripts from entered marks.",
      note: "Generate zonal script is being redesigned."
    }),
    registerPlaceholderSection("bulk-upload", "Bulk Marks Upload", {
      title: "Bulk Marks Upload",
      description: "Upload marks in bulk from structured files.",
      note: "Bulk marks upload is being redesigned."
    })
  ].filter(Boolean);

  function mount(container, options = {}) {
    const HOST = global.IMIS_AA_SUBTAB_HOST;
    if (!HOST?.mountWithSubtabs) {
      container.innerHTML = '<p class="small-note">Sub-tab host not loaded.</p>';
      return;
    }
    return HOST.mountWithSubtabs(container, SECTIONS, { ...options, primaryTab: "marks-entry" });
  }

  global.IMIS_AA_MARKS_ENTRY = { mount, moduleId: "marks-entry", rev: REV() };
})(typeof window !== "undefined" ? window : globalThis);
