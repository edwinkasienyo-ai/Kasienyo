/** IMIS Attendance Ecosystem hub (rev334). */
(function (global) {
  const factory = global.IMIS_ATTENDANCE_ECOSYSTEM_FACTORY;
  if (!factory) return;

  const hub = factory.createAttendanceEcosystemHub({
    moduleId: "attendance-ecosystem",
    subIdPrefix: "att-eco",
    focusKey: "attendanceEcosystemFocus",
    title: "Attendance Ecosystem",
    submodules: {
      "command-center": { title: "Attendance Command Center", subtitle: "KPI cards, today stats, trends." },
      "class-register": { title: "Class Attendance Register", subtitle: "Daily class register with full columns." },
      "lesson-register": { title: "Lesson Attendance Register", subtitle: "Timetable-linked lesson attendance." },
      "teacher-lesson": { title: "Teacher Lesson Attendance", subtitle: "Teacher compliance for lesson marking." },
      biometric: { title: "Biometric Compliance Dashboard", subtitle: "Enrollment stats and donut charts." },
      devices: { title: "Device Operations Dashboard", subtitle: "Device health KPIs." },
      visitors: { title: "Visitor Attendance Management", subtitle: "Visitor register CRUD." },
      workflow: { title: "Attendance Workflow Center", subtitle: "Pending workflow items." },
      exceptions: { title: "Attendance Exceptions Management", subtitle: "Correction workflow." },
      "register-subject": { title: "Subject Attendance Register", subtitle: "Subject-level register." },
      "register-homeroom": { title: "Homeroom Attendance Register", subtitle: "Homeroom register." },
      "register-cbc": { title: "CBC Activity Attendance Register", subtitle: "CBC activity register." },
      "register-club": { title: "Club Attendance Register", subtitle: "Club register." },
      "register-sports": { title: "Sports Attendance Register", subtitle: "Sports register." },
      "register-assembly": { title: "Assembly Attendance Register", subtitle: "Assembly register." },
      "register-examination": { title: "Examination Attendance Register", subtitle: "Exam register." },
      "register-trip": { title: "Educational Trip Attendance Register", subtitle: "Trip register." },
      "gov-compliance": { title: "Attendance Compliance Center", subtitle: "Compliance KPIs and alerts." },
      "gov-forensics": { title: "Attendance Forensics Center", subtitle: "Anomaly and investigation view." },
      "gov-fraud": { title: "Attendance Fraud Detection Dashboard", subtitle: "Fraud risk patterns." },
      "gov-executive": { title: "Attendance Executive Dashboard", subtitle: "Executive summary." },
      "gov-geofencing": { title: "Attendance Geofencing", subtitle: "Zone and mobile check-in stats." },
      "gov-recovery": { title: "Attendance Recovery Management", subtitle: "Missed lesson recovery." },
      "gov-substitute": { title: "Substitute Teacher Management", subtitle: "Substitute coverage." },
      "gov-parent-notifications": { title: "Parent Attendance Notifications", subtitle: "Notification config UI." },
      "gov-ai-intelligence": { title: "AI Attendance Intelligence", subtitle: "Risk scores display." }
    }
  });

  global.IMIS_ATTENDANCE_ECOSYSTEM_HUB = {
    renderAttendanceEcosystemHub: hub.renderHub,
    resolveFocus: hub.resolveFocus,
    SUBMODULES: hub.SUBMODULES
  };
})(typeof window !== "undefined" ? window : globalThis);
