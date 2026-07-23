/** IMIS Learner Attendance & Daily Register Management hub (rev339). */
(function (global) {
  const factory = global.IMIS_LEARNER_ATTENDANCE_FACTORY;
  if (!factory) return;

  const hub = factory.createLearnerAttendanceHub({
    moduleId: "learner-attendance-management",
    subIdPrefix: "lam",
    focusKey: "lamFocus",
    title: "Learner Attendance & Daily Register Management",
    submodules: {
      "lam-dashboard": { title: "Attendance Dashboard", subtitle: "Learner KPIs, trends, and alerts." },
      "daily-register": { title: "Daily Register", subtitle: "No, Photo, LSIN, Admission, Name, Gender, Grade, Stream, Status, Time In/Out, Method, Remarks." },
      "attendance-database": { title: "Learner Attendance Database", subtitle: "Unified learner attendance records." },
      "lesson-attendance": { title: "Lesson Attendance Register", subtitle: "Period-by-period lesson attendance." },
      "exam-attendance": { title: "Examination Attendance", subtitle: "Exam session attendance by room." },
      cocurricular: { title: "Co-Curricular Attendance", subtitle: "Club, sports, assembly, CBC activity, trip." },
      "biometric-centre": { title: "Biometric Attendance Centre", subtitle: "Fingerprint, face, RFID, QR enrollment." },
      "command-centre": { title: "Attendance Command Centre", subtitle: "Live learner clock event feed." },
      "parent-notifications": { title: "Parent Notification Centre", subtitle: "Absence and lateness parent alerts." },
      corrections: { title: "Attendance Corrections Centre", subtitle: "Correction approval workflow." },
      analytics: { title: "Attendance Analytics", subtitle: "Breakdowns, chronic absenteeism, AI risk." },
      audit: { title: "Attendance Audit Centre", subtitle: "Action audit trail." },
      "visitors-digital-register": { title: "Visitors Digital Register", subtitle: "Today's visitor check-in/out — feeds institution dashboard." }
    }
  });

  global.IMIS_LEARNER_ATTENDANCE_HUB = {
    renderLearnerAttendanceHub: hub.renderHub,
    resolveFocus: hub.resolveFocus,
    SUBMODULES: hub.SUBMODULES
  };
})(typeof window !== "undefined" ? window : globalThis);
