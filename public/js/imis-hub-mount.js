/**
 * Shared dashboard mount helper — hubs render into #formArea (not #moduleContent).
 */
(function (global) {
  function prepareHubMount(options = {}) {
    const sidebarId = options.sidebarId || options.moduleId || null;
    const parentTitle = options.parentTitle || options.title || "Module";
    const statusMessage = options.statusMessage || `${parentTitle} ready.`;

    if (sidebarId && typeof global.setActiveSidebarButton === "function") {
      global.setActiveSidebarButton(sidebarId);
    }
    const moduleTitle = document.getElementById("moduleTitle");
    if (moduleTitle) moduleTitle.textContent = parentTitle;

    const cards = document.getElementById("cards");
    if (cards) cards.innerHTML = options.cardsHtml || "";

    const formArea = options.host || document.getElementById("formArea");
    if (!formArea) return null;
    if (!options.host) {
      formArea.innerHTML = "";
      if (typeof global.resetDataTable === "function") {
        global.resetDataTable(statusMessage);
      }
    }
    return formArea;
  }

  global.IMIS_HUB_MOUNT = { prepareHubMount };
})(typeof window !== "undefined" ? window : globalThis);
