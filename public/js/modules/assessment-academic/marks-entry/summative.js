/** Marks Entry — redesign shell (legacy content cleared) */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const SHELL = () => global.IMIS_AA_REDESIGN_SHELL;

  async function mount(container, options = {}) {
    if (!SHELL()?.mountRedesignShell) {
      await AA().loadScript("/js/modules/assessment-academic/aa-redesign-shell.js?v=aa-v13");
    }
    return SHELL().mountRedesignShell(container, options, {
      title: "Marks Entry",
      description: "Enter marks by batch, grade, stream and learning area.",
      note: "Marks entry is being redesigned. Submodule kept; new layout and workflow coming next."
    });
  }

  global.IMIS_AA_MARKS_ENTRY_SUMMATIVE = { mount, sectionId: "summative" };
})(typeof window !== "undefined" ? window : globalThis);
