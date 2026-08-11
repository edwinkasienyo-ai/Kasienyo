/** Entry Trail — redesign shell (legacy content cleared) */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const SHELL = () => global.IMIS_AA_REDESIGN_SHELL;

  async function mount(container, options = {}) {
    if (!SHELL()?.mountRedesignShell) {
      await AA().loadScript("/js/modules/assessment-academic/aa-redesign-shell.js?v=aa-v13");
    }
    return SHELL().mountRedesignShell(container, options, {
      title: "Entry Trail",
      description: "Audit trail of marks entry and amendments.",
      note: "Entry trail is being redesigned."
    });
  }

  global.IMIS_AA_MARKS_ENTRY_PRACTICAL = { mount, sectionId: "practical" };
})(typeof window !== "undefined" ? window : globalThis);
