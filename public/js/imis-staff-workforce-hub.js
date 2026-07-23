/** IMIS Staff Attendance & Workforce Management hub (rev339). */
(function (global) {
  const factory = global.IMIS_STAFF_WORKFORCE_FACTORY;
  if (!factory) return;

  const hub = factory.createStaffWorkforceHub({
    moduleId: "staff-workforce-management",
    subIdPrefix: "swm",
    focusKey: "swmFocus",
    title: "Staff Attendance & Workforce Management",
    submodules: {
      "clock-in-out-management": { title: "Clock In Clock Out Management", subtitle: "Set clock-in and clock-out times by category." },
      "teacher-clock": { title: "Teacher Daily Clock-In & Clock-Out", subtitle: "Username and face-verified clock events." },
      "support-clock": { title: "Support Staff Clock-In & Clock-Out", subtitle: "Username and face-verified clock events." },
      "attendance-database": { title: "Attendance Database", subtitle: "Unified staff attendance records." },
      "biometric-centre": { title: "Biometric Management Centre", subtitle: "Enrollment and coverage." },
      "command-centre": { title: "Attendance Command Centre", subtitle: "Live clock event feed." },
      corrections: { title: "Attendance Corrections Centre", subtitle: "Correction approval workflow." },
      analytics: { title: "Workforce Analytics", subtitle: "Lateness, overtime, and breakdowns." },
      devices: { title: "Device Monitoring Centre", subtitle: "Terminal health and sync." },
      audit: { title: "Attendance Audit Centre", subtitle: "Action audit trail." }
    }
  });

  global.IMIS_STAFF_WORKFORCE_HUB = {
    renderStaffWorkforceHub: hub.renderHub,
    resolveFocus: hub.resolveFocus,
    SUBMODULES: hub.SUBMODULES
  };
})(typeof window !== "undefined" ? window : globalThis);
