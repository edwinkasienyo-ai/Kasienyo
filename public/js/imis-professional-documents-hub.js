/** IMIS Professional Documents Engine hub (rev337). */
(function (global) {
  const factory = global.IMIS_PROFESSIONAL_DOCUMENTS_FACTORY;
  if (!factory) return;

  const hub = factory.createProfessionalDocumentsHub({
    moduleId: "teacher-professional",
    subIdPrefix: "pd",
    focusKey: "pdFocus",
    title: "Professional Documents Engine",
    submodules: {
      catalog: { title: "Resource Library", subtitle: "Same catalog as the public resource store." },
      resources: { title: "Resource Library", subtitle: "Browse and download approved documents." },
      dashboard: { title: "Professional Documents Dashboard", subtitle: "KPIs, trends, compliance." },
      generator: { title: "Document Generator", subtitle: "Curriculum-driven document generation." },
      database: { title: "Generated Documents Database", subtitle: "Manage generated documents." },
      curriculum: { title: "Curriculum Intelligence Center", subtitle: "Curriculum nodes and versions." },
      command: { title: "Professional Documents Command Centre", subtitle: "Operational overview." },
      reports: { title: "Reports & Analytics", subtitle: "Reports and work coverage." }
    }
  });

  global.IMIS_PROFESSIONAL_DOCUMENTS_HUB = {
    renderHub: hub.renderHub,
    resolveFocus: hub.resolveFocus,
    SUBMODULES: hub.SUBMODULES
  };

  global.renderTeacherProfessionalHub = hub.renderHub;
})(typeof window !== "undefined" ? window : globalThis);
