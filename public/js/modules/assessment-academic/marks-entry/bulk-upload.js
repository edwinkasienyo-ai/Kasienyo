/** Bulk Marks Upload — redesign shell (prototype form cleared) */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const SHELL = () => global.IMIS_AA_REDESIGN_SHELL;

  async function mount(container, options = {}) {
    if (!SHELL()?.mountRedesignShell) {
      await AA().loadScript("/js/modules/assessment-academic/aa-redesign-shell.js?v=aa-v13");
    }
    return SHELL().mountRedesignShell(container, options, {
      title: "Bulk Marks Upload",
      description: "Upload marks in bulk from structured files.",
      note: "Bulk marks upload is being redesigned."
    });
  }

  global.IMIS_AA_MARKS_ENTRY_BULK_UPLOAD = { mount, sectionId: "bulk-upload" };
})(typeof window !== "undefined" ? window : globalThis);
