/** IMIS Lesson Attendance & Teaching Compliance hub (rev347). */
(function (global) {
  const factory = global.IMIS_LESSON_ATTENDANCE_FACTORY;
  if (!factory) return;

  const hub = factory.createLessonAttendanceHub({
    moduleId: "lesson-attendance-compliance",
    subIdPrefix: "latc",
    focusKey: "latcFocus",
    title: "Lesson Attendance & Teaching Compliance Management",
    submodules: {
      "latc-dashboard": { title: "Lesson Attendance Dashboard", subtitle: "Core KPIs, integration flags, and reminder schedule." },
      "lesson-register": { title: "Lesson Register", subtitle: "Operational lesson register by class, subject, and teacher." },
      "teacher-lesson-attendance": { title: "Teacher Lesson Attendance", subtitle: "Teacher lesson attendance with punctuality controls." },
      "learner-lesson-attendance": { title: "Learner Lesson Attendance", subtitle: "Learner lesson attendance coverage and gaps." },
      "lesson-monitoring": { title: "Lesson Monitoring Centre", subtitle: "Live monitoring queue for at-risk lessons." },
      "lesson-recovery": { title: "Lesson Recovery Centre", subtitle: "Plan and track missed lesson recovery workflow." },
      "teaching-compliance": { title: "Teaching Compliance Centre", subtitle: "Compliance scoring and delivery exception control." },
      "lesson-analytics": { title: "Lesson Analytics & Reports", subtitle: "Status/subject analytics and export outputs." },
      "lesson-audit": { title: "Lesson Audit Centre", subtitle: "Audit trail for lesson attendance and compliance actions." }
    }
  });

  global.IMIS_LESSON_ATTENDANCE_HUB = {
    renderLessonAttendanceHub: hub.renderHub,
    resolveFocus: hub.resolveFocus,
    SUBMODULES: hub.SUBMODULES
  };
})(typeof window !== "undefined" ? window : globalThis);
