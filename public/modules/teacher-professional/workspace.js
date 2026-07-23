/** Teacher Professional Documents — redirects to Professional Documents Engine hub (rev337). */
(function (global) {
  function renderTeacherProfessionalWorkspace(options) {
    if (global.IMIS_PROFESSIONAL_DOCUMENTS_HUB?.renderHub) {
      return global.IMIS_PROFESSIONAL_DOCUMENTS_HUB.renderHub({
        pdFocus: "generator",
        resourceType: options?.resourceType,
        ...options
      });
    }
    if (typeof global.renderTeacherProfessionalHub === "function") {
      return global.renderTeacherProfessionalHub({ pdFocus: "generator", ...options });
    }
    return null;
  }

  global.renderTeacherProfessionalWorkspace = renderTeacherProfessionalWorkspace;
})(typeof window !== "undefined" ? window : globalThis);
