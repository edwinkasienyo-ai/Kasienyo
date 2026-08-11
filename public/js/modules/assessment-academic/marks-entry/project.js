/** Generate Zonal Script — redesign shell (legacy content cleared) */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const SHELL = () => global.IMIS_AA_REDESIGN_SHELL;

  async function mount(container, options = {}) {
    if (!SHELL()?.mountRedesignShell) {
      await AA().loadScript("/js/modules/assessment-academic/aa-redesign-shell.js?v=aa-v13");
    }
    return SHELL().mountRedesignShell(container, options, {
      title: "Generate Zonal Script",
      description: "Generate zonal examination scripts from entered marks.",
      note: "Generate zonal script is being redesigned."
    });
  }

  global.IMIS_AA_MARKS_ENTRY_PROJECT = { mount, sectionId: "project" };
})(typeof window !== "undefined" ? window : globalThis);
