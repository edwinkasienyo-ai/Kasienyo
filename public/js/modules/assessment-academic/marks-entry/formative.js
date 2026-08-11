/** Emergency Marks Entry — redesign shell (legacy content cleared) */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const SHELL = () => global.IMIS_AA_REDESIGN_SHELL;

  async function mount(container, options = {}) {
    if (!SHELL()?.mountRedesignShell) {
      await AA().loadScript("/js/modules/assessment-academic/aa-redesign-shell.js?v=aa-v13");
    }
    return SHELL().mountRedesignShell(container, options, {
      title: "Emergency Marks Entry",
      description: "Emergency marks capture when normal entry windows are closed.",
      note: "Emergency marks entry is being redesigned."
    });
  }

  global.IMIS_AA_MARKS_ENTRY_FORMATIVE = { mount, sectionId: "formative" };
})(typeof window !== "undefined" ? window : globalThis);
