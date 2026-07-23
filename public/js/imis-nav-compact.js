/**
 * IMIS compact navigation — modules visible; sub-modules on module press; double-click closes.
 */
(function (global) {
  global.IMIS_NAV_COMPACT = true;

  function collapseAllSubmoduleLists() {
    document.querySelectorAll(".sidebar-submodule-list[data-parent-module]").forEach((list) => {
      list.hidden = true;
    });
  }

  function toggleSubmoduleList(moduleId, forceOpen) {
    const list = document.querySelector(`.sidebar-submodule-list[data-parent-module="${moduleId}"]`);
    if (!list) return false;
    const open = typeof forceOpen === "boolean" ? forceOpen : list.hidden;
    collapseAllSubmoduleLists();
    list.hidden = !open;
    return open;
  }

  global.IMIS_NAV = {
    compact: true,
    collapseAllSubmoduleLists,
    toggleSubmoduleList
  };
})(typeof window !== "undefined" ? window : globalThis);
