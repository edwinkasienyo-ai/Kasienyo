/**
 * IMIS Dashboard Demo Data — SSD-only preview when no institution is selected (rev270).
 */
(function (global) {
  const REV = "rev283";

  const GRADES = Array.isArray(global.INSTITUTION_GRADE_LADDER) && global.INSTITUTION_GRADE_LADDER.length
    ? global.INSTITUTION_GRADE_LADDER
    : ["PG", "PP1", "PP2", "G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8", "G9"];

  const STREAMS = ["A", "B", "C"];
  const LEARNING_AREAS = ["Mathematics", "English", "Kiswahili", "Science", "Social Studies", "CRE"];
  const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const PERIODS = ["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8"];

  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div");
    d.textContent = String(t ?? "");
    return d.innerHTML;
  }

  function escAttr(t) {
    return String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  function fmtNum(n) {
    if (typeof formatNumber === "function") return formatNumber(n);
    return Number(n || 0).toLocaleString();
  }

  function isSsd() {
    return typeof global.isSuperSystemDeveloperPortal === "function" && global.isSuperSystemDeveloperPortal();
  }

  function hasInstitutionSelected() {
    const inst = Number(global.dashboardSummaryInstitutionId || global.dashboardInstitutionOverride || 0);
    return inst > 0;
  }

  function canUseDashboardDemo() {
    if (global.IMIS_DISABLE_ALL_DEMOS) return false;
    return isSsd() && !hasInstitutionSelected();
  }

  /** Fill sparse dashboard widgets with preview data (SSD always; others when nearly empty). */
  function useDashboardDemoFill(stats = {}, data = {}) {
    if (global.IMIS_DISABLE_ALL_DEMOS) return false;
    if (isSsd()) return true;
    const learners = Number(stats.totalLearners || 0);
    const teachers = Number(stats.totalTeachers || 0);
    const hasGradeData = Array.isArray(data.learnersByGrade) && data.learnersByGrade.some((r) => Number(r.total || 0) > 0);
    return learners < 8 && teachers < 2 && !hasGradeData;
  }

  function fullLearningAreaCatalog() {
    if (typeof global.getLessonAllocationLearningAreas === "function") {
      return global.getLessonAllocationLearningAreas();
    }
    return [
      ...LEARNING_AREAS,
      "Pre-Technical Studies",
      "Agriculture",
      "Home Science",
      "Physical Education",
      "Creative Arts"
    ];
  }

  function demoAllLearningAreaStrength() {
    return fullLearningAreaCatalog().map((label, i) => ({
      label,
      learning_area: label,
      total: 2 + (i % 6),
      value: 2 + (i % 6)
    }));
  }

  function isSparse(value) {
    if (value == null) return true;
    if (Array.isArray(value)) return !value.length;
    if (typeof value === "object") return !Object.keys(value).length;
    if (typeof value === "number") return !Number(value);
    return !String(value).trim();
  }

  function demoLearnersByGrade() {
    const base = [42, 38, 40, 55, 58, 62, 60, 57, 54, 48, 46, 44];
    return GRADES.map((grade, i) => ({
      grade,
      grade_label: grade,
      total: base[i] || 40 + i * 2,
      male: Math.round((base[i] || 40) * 0.52),
      female: Math.round((base[i] || 40) * 0.48),
      present: Math.round((base[i] || 40) * 0.88),
      absent: Math.round((base[i] || 40) * 0.12)
    }));
  }

  function demoWeeklyAttendanceHeatmap() {
    return {
      grades: GRADES.slice(-6).map((grade, gi) => ({
        grade,
        cells: WEEK_DAYS.map((_, di) => 72 + ((gi + di) % 5) * 5)
      }))
    };
  }

  function demoLessonHeatmapCells() {
    return GRADES.slice(-4).map((_, gi) =>
      PERIODS.map((_, pi) => {
        const v = 55 + ((gi * 3 + pi * 2) % 40);
        return v;
      })
    );
  }

  function demoTeacherCompliance() {
    return [
      { name: "Teacher Agnes M.", onPct: 96, latePct: 3, missPct: 1 },
      { name: "Teacher Brian K.", onPct: 88, latePct: 8, missPct: 4 },
      { name: "Teacher Catherine W.", onPct: 72, latePct: 15, missPct: 13 },
      { name: "Teacher David O.", onPct: 94, latePct: 4, missPct: 2 },
      { name: "Teacher Elizabeth N.", onPct: 81, latePct: 12, missPct: 7 },
      { name: "Teacher Francis P.", onPct: 90, latePct: 6, missPct: 4 },
      { name: "Teacher Grace Q.", onPct: 85, latePct: 10, missPct: 5 }
    ];
  }

  function demoLaCompliance() {
    return LEARNING_AREAS.map((la, i) => ({
      name: la,
      onPct: 78 + (i % 4) * 5,
      latePct: 10 + (i % 3) * 2,
      missPct: 8 - (i % 2) * 3
    }));
  }

  function demoLessonCoverageByTeacher() {
    return [
      { name: "Teacher Agnes M.", learning_area: "Mathematics", pct: 94 },
      { name: "Teacher Brian K.", learning_area: "English", pct: 88 },
      { name: "Teacher Catherine W.", learning_area: "Kiswahili", pct: 72 },
      { name: "Edwin Onyango", learning_area: "Pre-Technical Studies", pct: 91 },
      { name: "Teacher David O.", learning_area: "Science", pct: 86 },
      { name: "Teacher Elizabeth N.", learning_area: "Social Studies", pct: 79 },
      { name: "Teacher Francis P.", learning_area: "CRE", pct: 83 }
    ];
  }

  function demoComplianceScores() {
    return {
      teachers: demoLessonCoverageByTeacher(),
      support: [
        { name: "Support Alice N.", learning_area: "Library", pct: 90 },
        { name: "Support Mark T.", learning_area: "ICT Lab", pct: 84 },
        { name: "Support Ruth K.", learning_area: "Kitchen", pct: 77 }
      ]
    };
  }

  function demoPerformanceMatrix() {
    const cells = [];
    GRADES.slice(-3).forEach((grade, gi) => {
      STREAMS.forEach((stream, si) => {
        LEARNING_AREAS.slice(0, 4).forEach((la, li) => {
          cells.push({
            grade,
            stream,
            learning_area: la,
            mean: 48 + ((gi + si + li) % 7) * 4
          });
        });
      });
    });
    return { grades: GRADES.slice(-3), streams: STREAMS, learningAreas: LEARNING_AREAS.slice(0, 4), cells };
  }

  function demoPerformanceTrendByTerm() {
    return [
      { term: "Term 1", meanScore: 52, mean_score: 52 },
      { term: "Term 2", meanScore: 56, mean_score: 56 },
      { term: "Term 3", meanScore: 59, mean_score: 59 }
    ];
  }

  function demoAttendanceTrendByGrade() {
    return GRADES.map((grade, i) => ({
      grade,
      values: WEEK_DAYS.map((_, di) => 78 + ((i + di) % 6) * 3)
    }));
  }

  function demoLiveLessonsPayload() {
    return {
      demo: true,
      day: "Monday",
      summary: { scheduled: 8, completed: 3, ongoing: 2, missed: 1, late: 2, compliance_pct: 68 },
      lessons: [
        { status_icon: "🟢", status_label: "On Time", status_tone: "green", time: "08:00 – 08:40", grade: "Grade 7", stream: "A", learning_area: "Mathematics", teacher: "Teacher Agnes M.", clock_in: "07:58", clock_out: "—", compliance_pct: 100 },
        { status_icon: "🟡", status_label: "Late", status_tone: "amber", time: "08:40 – 09:20", grade: "Grade 8", stream: "B", learning_area: "English", teacher: "Teacher Brian K.", clock_in: "08:52", clock_out: "—", compliance_pct: 70 },
        { status_icon: "🔴", status_label: "Not Attended", status_tone: "red", time: "09:20 – 10:00", grade: "Grade 9", stream: "—", learning_area: "Kiswahili", teacher: "Teacher Catherine W.", clock_in: "—", clock_out: "—", compliance_pct: 0 },
        { status_icon: "🟢", status_label: "On Time", status_tone: "green", time: "10:00 – 10:40", grade: "Grade 7", stream: "A", learning_area: "Science", teacher: "Teacher David O.", clock_in: "09:58", clock_out: "10:38", compliance_pct: 100 },
        { status_icon: "⏳", status_label: "Pending", status_tone: "cyan", time: "10:40 – 11:20", grade: "Grade 8", stream: "A", learning_area: "Social Studies", teacher: "Teacher Elizabeth N.", clock_in: "—", clock_out: "—", compliance_pct: 0 }
      ]
    };
  }

  function demoIntelBase(stats = {}) {
    const learners = Number(stats.totalLearners || 640);
    return {
      demo: true,
      attendanceRatePct: 88,
      lessonCoveragePct: 74,
      activeTenders: 6,
      pastTenders: 14,
      tenderApplications: 22,
      tendersDraft: 2,
      tendersPublished: 4,
      tendersClosing: 2,
      tendersAwarded: 3,
      tendersClosed: 8,
      tendersExpired: 4,
      tendersCancelled: 2,
      attendanceDaily: WEEK_DAYS.map((_, i) => Math.round(learners * (0.82 + i * 0.015))),
      attendanceLabels: WEEK_DAYS,
      trendLabels: ["Term 1", "Term 2", "Term 3"],
      enrollmentTrend: [learners - 40, learners - 18, learners],
      teachersByLearningArea: LEARNING_AREAS.map((learning_area, i) => ({ learning_area, total: 3 + (i % 4) })),
      performanceMatrix: demoPerformanceMatrix(),
      attendanceTrendByGrade: demoAttendanceTrendByGrade(),
      teacherCompliance: demoTeacherCompliance(),
      laCompliance: demoLaCompliance(),
      lessonCoverageByTeacher: demoLessonCoverageByTeacher(),
      complianceScores: demoComplianceScores(),
      lessonHeatmap: { days: WEEK_DAYS, periods: PERIODS, rows: demoLessonHeatmapCells() }
    };
  }

  function mergeDemoIntel(intel = {}, stats = {}, data = {}) {
    if (!useDashboardDemoFill(stats, data)) return intel;
    const demo = demoIntelBase(stats);
    const out = { ...intel, demo: true };
    Object.keys(demo).forEach((k) => {
      if (isSparse(intel[k])) out[k] = demo[k];
    });
    if (isSparse(intel.teachersByLearningArea) && isSparse(data.teachersByLearningArea)) {
      out.teachersByLearningArea = demo.teachersByLearningArea;
    }
    if (isSparse(intel.weeklyAttendanceHeatmap) && isSparse(data.weeklyAttendanceHeatmap)) {
      out.weeklyAttendanceHeatmap = demoWeeklyAttendanceHeatmap();
    }
    if (isSparse(intel.teacherMeanByStream)) {
      out.teacherMeanByStream = STREAMS.map((stream, i) => ({ stream, label: `Stream ${stream}`, value: 55 + i * 4 }));
    }
    if (isSparse(intel.teacherMeanByGrade)) {
      out.teacherMeanByGrade = GRADES.slice(-6).map((grade, i) => ({ grade, label: grade, value: 48 + i * 3 }));
    }
    if (isSparse(intel.meanScore)) out.meanScore = 56;
    if (isSparse(intel.dailyAttendanceRegister)) {
      out.dailyAttendanceRegister = {
        teachers: [],
        supportStaff: [],
        learnersByGrade: GRADES.map((grade) => ({
          grade,
          present: 0,
          absent: 0,
          late: 0,
          excused: 0
        }))
      };
    }
    return out;
  }

  function mergeDemoData(data = {}, stats = {}) {
    if (!useDashboardDemoFill(stats, data)) return data;
    const out = { ...data, demo: true };
    out.learnersByGrade = demoLearnersByGrade();
    if (isSparse(data.weeklyAttendanceHeatmap)) out.weeklyAttendanceHeatmap = demoWeeklyAttendanceHeatmap();
    if (isSparse(data.performanceTrendByTerm)) out.performanceTrendByTerm = demoPerformanceTrendByTerm();
    const dashScope = String(global.currentDashboardScope || "institution").toLowerCase();
    if (dashScope === "enterprise") {
      out.teachersByLearningArea = demoAllLearningAreaStrength();
    } else {
      out.teachersByLearningArea = fullLearningAreaCatalog().map((label) => ({
        learning_area: label,
        label,
        total: 0,
        value: 0
      }));
    }
    if (isSparse(data.lessonCoveragePct)) out.lessonCoveragePct = 74;
    if (isSparse(stats.totalLearners)) {
      out._demoStats = { totalLearners: 640, totalActiveLearners: 612, totalPresent: 538, totalTeachers: 28, totalSupportStaff: 12, totalFeesCollectedToday: 48500, totalDropOut: 3, totalCompletion: 18, totalBoys: 330, totalGirls: 310 };
    }
    return out;
  }

  function mergeDemoCharts(charts = {}, scope = "institution", intel = {}, stats = {}, data = {}) {
    if (!useDashboardDemoFill(stats, data)) return charts;
    const attLabels = WEEK_DAYS;
    const gradeRows = demoLearnersByGrade();
    const gradeLabels = gradeRows.map((r) => r.grade);
    const gradeValues = gradeRows.map((r) => r.total);
    const prefix = scope === "enterprise" ? "ent" : "inst";
    const fill = { ...charts };

    const set = (id, cfg) => {
      if (!id || !cfg) return;
      fill[id] = { ...cfg };
    };

    set(`${prefix}-lesson-attendance`, { type: "line", labels: attLabels, values: attLabels.map((_, i) => 82 + i * 2), label: "Lesson Attendance" });
    set(`${prefix}-class-attendance`, { type: "line", labels: attLabels, values: attLabels.map((_, i) => 86 + i), label: "Class Attendance" });
    set(`${prefix}-lesson-coverage`, { type: "doughnut", labels: ["Covered", "Gap"], values: [74, 26], label: "Coverage" });
    set(`${prefix}-coverage-trend`, { type: "line", labels: attLabels, values: attLabels.map((_, i) => 68 + i * 1.5), label: "Coverage Trend" });
    set(`${prefix}-performance`, { type: "matrix", matrix: demoPerformanceMatrix(), label: "Performance" });
    set(`${prefix}-attendance`, { type: "line", labels: gradeLabels, values: gradeLabels.map((_, i) => 80 + (i % 5) * 3), label: "Attendance by Grade" });
    set("inst-attendance-snapshot", { type: "line", labels: attLabels, values: attLabels.map((_, i) => 84 + i), label: "Weekly Attendance" });
    set(`${prefix}-tender-pipeline`, { type: "bar", labels: ["Draft", "Published", "Closing", "Awarded"], values: [2, 4, 2, 3], label: "Pipeline" });
    set(`${prefix}-tender-active`, { type: "doughnut", labels: ["Active", "Closing"], values: [6, 2], label: "Tenders" });
    set(`${prefix}-tender-apps`, { type: "line", labels: attLabels, values: attLabels.map(() => 22), label: "Applications" });
    set(`${prefix}-tender-past`, { type: "bar", labels: ["Closed", "Expired"], values: [8, 4], label: "Past" });
    set("inst-grade", { type: "bar", labels: gradeLabels, values: gradeValues, label: "Learners" });
    set("inst-gender", { type: "doughnut", labels: ["Male", "Female"], values: [330, 310], label: "Gender" });

    if (scope === "moe" || scope === "enterprise") {
      set("ent-performance", fill[`${prefix}-performance`]);
      set("ent-attendance", fill[`${prefix}-attendance`]);
      set("ent-enrollment", { type: "line", labels: ["Term 1", "Term 2", "Term 3"], values: [600, 620, 640], label: "Enrollment" });
      set("ent-population", { type: "doughnut", labels: ["Primary", "Junior", "Senior"], values: [320, 180, 140], label: "Population" });
      set("ent-institutions", { type: "bar", labels: ["Nairobi", "Kiambu", "Nakuru", "Kisumu"], values: [42, 38, 31, 28], label: "Institutions" });
      set("ent-capitation", { type: "doughnut", labels: ["Received", "Pending"], values: [72, 28], label: "Capitation" });
      set("ent-providers", { type: "doughnut", labels: ["Active", "Inactive"], values: [18, 6], label: "Providers" });
      set("ent-hub-bom-enrollment", { type: "line", labels: ["Term 1", "Term 2", "Term 3"], values: [600, 620, 640], label: "Enrollment" });
      set("ent-hub-bom-governance", { type: "bar", labels: ["Meetings", "Resolutions", "Audits"], values: [12, 8, 4], label: "Governance" });
      set("ent-hub-bom-finance", { type: "bar", labels: ["Income", "Expense", "Balance"], values: [420, 310, 110], label: "Finance" });
      set("ent-hub-bom-risk", { type: "bar", labels: ["Low", "Medium", "High"], values: [14, 6, 2], label: "Risk" });
    }

    set("inst-hub-bom-enrollment", { type: "line", labels: ["Term 1", "Term 2", "Term 3"], values: [580, 610, 640], label: "Enrollment" });
    set("inst-hub-bom-governance", { type: "bar", labels: ["Meetings", "Resolutions", "Audits"], values: [6, 4, 2], label: "Governance" });
    set("inst-hub-bom-finance", { type: "bar", labels: ["Fees", "Capitation", "Grants"], values: [180, 120, 45], label: "Finance" });
    set("inst-hub-bom-risk", { type: "bar", labels: ["Low", "Medium", "High"], values: [8, 3, 1], label: "Risk" });

    const streamLabels = STREAMS.map((s) => `Stream ${s}`);
    const streamValues = [58, 62, 55];
    const meanGradeLabels = GRADES.slice(-6);
    const meanGradeValues = meanGradeLabels.map((_, i) => 48 + i * 3);
    const perfQuad = {
      "teacher-live-mean": { type: "line", labels: attLabels, values: attLabels.map((_, i) => 52 + i * 1.5), label: "Live Mean Score" },
      "teacher-live-att": { type: "line", labels: attLabels, values: attLabels.map((_, i) => 84 + i), label: "Live Attendance" },
      "teacher-mean-stream": { type: "bar", labels: streamLabels, values: streamValues, label: "Mean by Stream" },
      "teacher-mean-grade-detail": { type: "bar", labels: meanGradeLabels, values: meanGradeValues, label: "Mean per Grade" }
    };
    Object.entries(perfQuad).forEach(([id, cfg]) => set(id, cfg));

    const hubPrefixes = ["inst-hub-fin", "inst-hub-hr", "inst-hub-tsc", "inst-hub-parent", "inst-hub-bom"];
    const hubDefaults = {
      capitation: { type: "doughnut", labels: ["Received", "Pending"], values: [72, 28], label: "Capitation" },
      fees: { type: "line", labels: ["Term 1", "Term 2", "Term 3"], values: [120, 145, 180], label: "Fees" },
      term: { type: "bar", labels: ["Term 1", "Term 2", "Term 3"], values: [180, 210, 240], label: "Term" },
      expense: { type: "bar", labels: ["Salaries", "Ops", "Capital"], values: [120, 80, 40], label: "Expense" },
      attendance: { type: "line", labels: attLabels, values: attLabels.map((_, i) => 88 - i), label: "Attendance" },
      qualification: { type: "doughnut", labels: ["Degree", "Diploma", "Certificate"], values: [14, 10, 4], label: "Qualification" },
      workload: { type: "bar", labels: ["Light", "Normal", "Heavy"], values: [6, 18, 4], label: "Workload" },
      lesson: { type: "stacked", labels: attLabels, values: attLabels.map((_, i) => 20 + i * 2), label: "Lessons" },
      la: { type: "bar", labels: fullLearningAreaCatalog(), values: fullLearningAreaCatalog().map((_, i) => 3 + (i % 4)), label: "Learning Area" },
      coverage: { type: "doughnut", labels: ["Covered", "Gap"], values: [74, 26], label: "Coverage" },
      cpd: { type: "bar", labels: ["Q1", "Q2", "Q3", "Q4"], values: [8, 12, 10, 14], label: "CPD" },
      mean: { type: "line", labels: ["Term 1", "Term 2", "Term 3"], values: [52, 56, 59], label: "Mean Score" }
    };
    const laCatalog = fullLearningAreaCatalog();
    const laChartCfg = {
      type: "bar",
      labels: laCatalog,
      values: scope === "enterprise"
        ? laCatalog.map((_, i) => 3 + (i % 4))
        : laCatalog.map(() => 0),
      label: "Teachers by Learning Area"
    };
    hubPrefixes.forEach((pfx) => {
      set(`${pfx}-capitation`, hubDefaults.capitation);
      set(`${pfx}-fees`, hubDefaults.fees);
      set(`${pfx}-term`, hubDefaults.term);
      set(`${pfx}-expense`, hubDefaults.expense);
      set(`${pfx}-attendance`, hubDefaults.attendance);
      set(`${pfx}-qualification`, hubDefaults.qualification);
      set(`${pfx}-workload`, hubDefaults.workload);
      set(`${pfx}-lesson`, hubDefaults.lesson);
      set(`${pfx}-la`, laChartCfg);
      set(`${pfx}-coverage`, hubDefaults.coverage);
      set(`${pfx}-cpd`, hubDefaults.cpd);
      set(`${pfx}-mean`, hubDefaults.mean);
    });
    if (scope === "enterprise") {
      set("teachers-la-catalog", laChartCfg);
    }

    const teacherCharts = [
      "teacher-mean", "teacher-la", "teacher-grade", "teacher-mean-la-detail",
      "teacher-mean-inst-la", "teacher-mean-grade-la", "teacher-assess", "teacher-assign",
      "teacher-growth", "teacher-discipline", "teacher-attendance", "teacher-submission",
      "teacher-intervention", "teacher-risk", "teacher-competency", "teacher-term"
    ];
    teacherCharts.forEach((id, i) => {
      const t = id.includes("assign") || id.includes("coverage") ? "doughnut" : id.includes("mean") || id.includes("grade") ? "bar" : "line";
      set(id, {
        type: t,
        labels: t === "doughnut" ? ["Done", "Pending"] : attLabels,
        values: t === "doughnut" ? [68, 32] : attLabels.map((_, j) => 50 + i * 2 + j),
        label: id.replace(/^teacher-/, "")
      });
    });

    const enterpriseIds = [
      "enterprise-cpu-gauge", "enterprise-ram-gauge", "enterprise-storage-donut", "enterprise-api-line",
      "enterprise-sessions-live", "enterprise-queue-status", "enterprise-db-health", "enterprise-backup-status",
      "enterprise-enroll-by-inst", "enterprise-enroll-by-grade", "enterprise-enroll-gender-donut", "enterprise-enroll-trend",
      "enterprise-admission-trend", "enterprise-transfer-trend", "enterprise-new-inst-year", "enterprise-growth-gauge",
      "enterprise-mean-score", "enterprise-perf-trend", "enterprise-inst-rankings", "enterprise-subject-rankings",
      "enterprise-grade-rankings", "enterprise-perf-dist", "enterprise-learner-att-today", "enterprise-teacher-att-today",
      "enterprise-staff-att-today", "enterprise-att-trend", "enterprise-att-heatmap", "enterprise-fee-collection-trend",
      "enterprise-revenue-trend", "enterprise-expenditure-trend", "enterprise-budget-utilization", "enterprise-teacher-population",
      "enterprise-qualification-analysis", "enterprise-teacher-dist-county", "enterprise-staffing-gaps",
      "enterprise-cbc-compliance", "enterprise-att-compliance", "enterprise-lesson-compliance", "enterprise-exam-compliance",
      "enterprise-enroll-forecast", "enterprise-revenue-forecast", "enterprise-dropout-forecast", "enterprise-staffing-forecast",
      "enterprise-kenya-county-map", "enterprise-live-inst-activity", "enterprise-live-lesson-att", "enterprise-live-att-feed",
      "enterprise-live-alerts", "enterprise-live-notifications"
    ];
    enterpriseIds.forEach((id) => set(id, fillDemoChart(id, id.includes("gauge") ? "gauge" : id.includes("donut") ? "doughnut" : id.includes("heatmap") ? "heatmap" : "line", id)));

    const instIds = [
      "inst-att-present", "inst-att-absent", "inst-att-late", "inst-att-excused", "inst-att-sick",
      "inst-att-daily-trend", "inst-att-weekly-trend", "inst-att-grade-heatmap", "inst-mean-score", "inst-perf-trend",
      "inst-top-stream", "inst-subject-perf", "inst-grade-rankings", "inst-teacher-perf", "inst-exam-schedule",
      "inst-exam-completion", "inst-cbc-coverage", "inst-cbc-competency", "inst-cbc-strands", "inst-fee-collected",
      "inst-fee-outstanding", "inst-fee-trend", "inst-defaulters", "inst-staff-dist", "inst-staff-att", "inst-leave-summary",
      "inst-enrollment-trend", "inst-grade-dist", "inst-gender-dist", "inst-discipline-open", "inst-discipline-trend",
      "inst-health-cases", "inst-health-trend", "inst-resource-util", "inst-compliance-score", "inst-risk-heatmap",
      "inst-dropout-prediction", "inst-fee-defaulter-prediction", "inst-communications", "inst-events"
    ];
    instIds.forEach((id) => set(id, fillDemoChart(id)));

    const moeIds = [
      "moe-enrollment-by-county", "moe-enrollment-trend", "moe-gender-parity-donut", "moe-gender-parity-trend",
      "moe-cbc-compliance-gauge", "moe-cbc-coverage-by-grade", "moe-exam-completion", "moe-national-mean-trend",
      "moe-subject-performance", "moe-attendance-national", "moe-attendance-heatmap", "moe-infrastructure-status",
      "moe-resource-allocation", "moe-performance-rankings", "moe-strategic-goals", "moe-policy-monitor",
      "moe-county-heatmap", "moe-quality-indicators", "moe-dropout-trend", "moe-bursary-analysis"
    ];
    moeIds.forEach((id) => set(id, fillDemoChart(id)));

    const tscIds = [
      "tsc-teacher-population", "tsc-qualification-breakdown", "tsc-gender-dist", "tsc-county-dist",
      "tsc-att-heatmap", "tsc-lessons-planned-vs-taught", "tsc-plan-status", "tsc-cpd-hours",
      "tsc-workload-dist", "tsc-leave-analysis", "tsc-absenteeism-trend", "tsc-retirements",
      "tsc-appraisal-status", "tsc-promotion-pipeline", "tsc-transfer-flow", "tsc-discipline-cases", "tsc-risk-indicators"
    ];
    tscIds.forEach((id) => set(id, fillDemoChart(id)));

    const finIds = [
      "fin-fee-collection-trend", "fin-revenue-trend", "fin-expenditure-trend", "fin-budget-utilization",
      "fin-cash-flow", "fin-outstanding-balances", "fin-debtors-analysis", "fin-creditors-analysis",
      "fin-payment-methods", "fin-collection-efficiency", "fin-income-trend", "fin-forecast",
      "fin-risk-matrix", "fin-capitation-breakdown", "fin-term-analysis", "fin-pending-invoices-table",
      "fin-pending-payments-table", "fin-approvals-queue"
    ];
    finIds.forEach((id) => set(id, fillDemoChart(id, id.includes("table") ? "table" : "line")));

    const hrIds = [
      "hr-staff-population", "hr-staff-att-daily", "hr-staff-att-trend", "hr-qualification-breakdown",
      "hr-gender-dist", "hr-age-distribution", "hr-leave-types", "hr-leave-trend", "hr-leave-balance",
      "hr-recruitment-pipeline", "hr-appraisal-status", "hr-promotion-trend", "hr-workload-dist",
      "hr-cpd-progress", "hr-la-catalog", "hr-county-catalog", "hr-contract-tracking", "hr-retirement-forecast",
      "hr-turnover-rate", "hr-workforce-plan"
    ];
    hrIds.forEach((id) => set(id, fillDemoChart(id)));

    const lrnrIds = [
      "lrnr-att-summary", "lrnr-att-trend", "lrnr-mean-score", "lrnr-la-performance", "lrnr-term-comparison",
      "lrnr-cbc-coverage", "lrnr-competency-radar", "lrnr-assignment-status", "lrnr-assessment-calendar",
      "lrnr-timetable-today", "lrnr-events-calendar"
    ];
    lrnrIds.forEach((id) => set(id, fillDemoChart(id, id.includes("radar") ? "radar" : id.includes("calendar") ? "calendar" : "line")));

    const supIds = ["sup-attendance-summary", "sup-att-trend", "sup-performance-score", "sup-performance-trend"];
    supIds.forEach((id) => set(id, fillDemoChart(id)));

    const svcIds = [
      "svc-active-contracts", "svc-contract-timeline", "svc-service-requests", "svc-request-trend",
      "svc-purchase-orders", "svc-po-status-donut", "svc-invoices-table", "svc-payment-status",
      "svc-deliveries", "svc-delivery-trend", "svc-contract-performance", "svc-payment-trend",
      "svc-compliance-score", "svc-compliance-trend", "svc-service-ratings"
    ];
    svcIds.forEach((id) => set(id, fillDemoChart(id)));

    const bomIds = ["bom-inst-performance", "bom-strategic-goals", "bom-infra-projects", "bom-budget-summary",
      "bom-financial-oversight", "bom-compliance-report", "bom-risk-matrix", "bom-growth-trend",
      "bom-dev-pipeline", "bom-governance-workflow"];
    bomIds.forEach((id) => set(id, fillDemoChart(id)));

    const prntIds = [
      "prnt-att-trend", "prnt-att-status-donut", "prnt-mean-score", "prnt-la-performance", "prnt-term-comparison",
      "prnt-year-comparison", "prnt-competency-radar", "prnt-cbc-coverage", "prnt-assignment-trend",
      "prnt-assignment-status", "prnt-fee-statement", "prnt-fee-trend", "prnt-discipline-summary",
      "prnt-discipline-trend", "prnt-exam-results", "prnt-timetable", "prnt-events-calendar", "prnt-communications-feed"
    ];
    prntIds.forEach((id) => set(id, fillDemoChart(id)));

    const tchrIds = [
      "tchr-timetable-today", "tchr-lesson-compliance", "tchr-attendance-register", "tchr-att-trend",
      "tchr-learner-progress", "tchr-subject-mean", "tchr-grade-mean", "tchr-stream-mean", "tchr-cbc-coverage",
      "tchr-competency-progress", "tchr-assessment-completion", "tchr-assignment-status", "tchr-submission-trend",
      "tchr-markbook-summary", "tchr-exam-tasks", "tchr-live-lesson", "tchr-mean-trend", "tchr-la-dist", "tchr-discipline-by-grade"
    ];
    tchrIds.forEach((id) => set(id, fillDemoChart(id)));

    return fill;
  }

  function demoLessonAllocationRows() {
    const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    const slots = [
      { start: "08:00", end: "08:40" },
      { start: "08:40", end: "09:20" },
      { start: "09:30", end: "10:10" },
      { start: "10:10", end: "10:50" },
      { start: "11:20", end: "12:00" },
      { start: "14:00", end: "14:40" },
      { start: "14:40", end: "15:20" }
    ];
    const teachers = [
      "Edwin Onyango", "Teacher Agnes M.", "Teacher Brian K.", "Teacher Catherine W.", "Teacher David O.",
      "Teacher Elizabeth N.", "Teacher Francis P.", "Teacher Grace L.", "Teacher Henry M.", "Teacher Irene K."
    ];
    const grades = ["Grade 7", "Grade 8", "Grade 9", "Grade 6", "Grade 5"];
    const streams = ["Blue", "Orange", "Yellow", "Violet"];
    const areas = ["Mathematics", "English", "Kiswahili", "Social Studies", "Pre-Technical Studies", "Science", "CRE"];
    const rows = [];
    teachers.forEach((teacher_name, ti) => {
      dayNames.forEach((day_of_week, di) => {
        const preset = slots[(ti + di) % slots.length];
        rows.push({
          teacher_name,
          teacher_key: `demo-t${ti}`,
          grade: grades[ti % grades.length],
          stream: streams[ti % streams.length],
          learning_area: areas[(ti + di) % areas.length],
          day_of_week,
          start_time: preset.start,
          end_time: preset.end,
          slot_label: `${preset.start}-${preset.end}`,
          lesson_type: "Normal",
          lesson_order: (ti % 3) + 1
        });
      });
    });
    return rows;
  }

  function renderDemoBanner() {
    return "";
  }

  function complianceTone(pct) {
    const p = Number(pct || 0);
    if (p >= 85) return "ok";
    if (p >= 70) return "warn";
    return "crit";
  }

  function renderComplianceChips(rows = [], horizontal = true) {
    const cls = horizontal ? "dash-intel-compliance-strip dash-intel-compliance-strip--scroll" : "";
    const chips = (rows || []).map((r) => {
      const tone = complianceTone(r.onPct);
      return `<span class="dash-intel-compliance-chip dash-intel-compliance-chip--${tone}" title="${escAttr(r.name)}: On ${r.onPct}%">
        <strong>${esc(r.name)}</strong>
        <em>On ${r.onPct}% · Late ${r.latePct}% · Miss ${r.missPct}%</em>
      </span>`;
    }).join("");
    return `<div class="${cls}">${chips}</div>`;
  }

  function paintLessonHeatmap(root, payload = {}) {
    const host = root?.querySelector("[data-lesson-heatmap-host]");
    if (!host) return;
    const hm = payload.lessonHeatmap || demoIntelBase().lessonHeatmap;
    const days = hm.days || WEEK_DAYS;
    const periods = hm.periods || PERIODS;
    const rows = hm.rows || demoLessonHeatmapCells();
    const body = rows.map((cells, ri) => {
      const grade = GRADES[GRADES.length - rows.length + ri] || `G${ri + 1}`;
      const rowCells = (cells || []).map((pct) => {
        const p = Number(pct || 0);
        const tone = p >= 90 ? "hi" : p >= 75 ? "mid" : p > 0 ? "lo" : "zero";
        return `<span class="dash-intel-heatmap__cell dash-intel-heatmap__cell--${tone}" title="${p}%"></span>`;
      }).join("");
      return `<div class="dash-intel-heatmap__row"><span class="dash-intel-heatmap__grade">${esc(grade)}</span>${rowCells}</div>`;
    }).join("");
    host.innerHTML = `<div class="dash-intel-heatmap dash-intel-heatmap--week-full dash-intel-heatmap--lesson">
      <div class="dash-intel-heatmap__head"><span></span>${days.map((d) => `<span>${esc(d)}</span>`).join("")}</div>
      ${body}
    </div>`;
    host.dataset.intelChartPainted = "1";
  }

  function paintPerformanceMatrix(root, matrix = {}) {
    const card = root?.querySelector('[data-chart-id$="-performance"]');
    const wrap = card?.querySelector(".dash-intel-chart-wrap");
    if (!wrap) return;
    const m = matrix.grades?.length ? matrix : demoPerformanceMatrix();
    const head = `<tr><th>Grade / Stream</th>${m.learningAreas.map((la) => `<th>${esc(la.replace(/^Grade\s*/i, ""))}</th>`).join("")}</tr>`;
    const body = m.grades.flatMap((grade) =>
      m.streams.map((stream) => {
        const cells = m.learningAreas.map((la) => {
          const hit = (m.cells || []).find((c) => c.grade === grade && c.stream === stream && c.learning_area === la);
          const mean = Number(hit?.mean || 0);
          const tone = mean >= 60 ? "hi" : mean >= 45 ? "mid" : mean > 0 ? "lo" : "zero";
          return `<td class="dash-intel-perf-matrix__cell dash-intel-perf-matrix__cell--${tone}">${mean ? mean.toFixed(0) : "—"}</td>`;
        }).join("");
        return `<tr><th>${esc(grade)} ${esc(stream)}</th>${cells}</tr>`;
      })
    ).join("");
    wrap.innerHTML = `<div class="dash-intel-perf-matrix-wrap"><table class="dash-intel-perf-matrix"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
    wrap.dataset.intelChartPainted = "1";
  }

  function patchDemoComplianceLists(root, intel = {}) {
    const scope = String(global.currentDashboardScope || "institution").toLowerCase();
    if (!useDashboardDemoFill() || scope !== "enterprise") return;
    const teachers = intel.teacherCompliance || demoTeacherCompliance();
    const las = intel.laCompliance || demoLaCompliance();
    const tHost = root?.querySelector("[data-teacher-compliance-host]");
    const laHost = root?.querySelector("[data-la-compliance-host]");
    if (tHost && !tHost.dataset.intelChartPainted) {
      tHost.innerHTML = renderComplianceChips(teachers, true);
      tHost.dataset.intelChartPainted = "1";
    }
    if (laHost && !laHost.dataset.intelChartPainted) {
      laHost.innerHTML = renderComplianceChips(las.map((r) => ({ name: r.name, onPct: r.onPct, latePct: r.latePct, missPct: r.missPct })), true);
      laHost.classList.add("dash-intel-la-compliance-host");
      laHost.dataset.intelChartPainted = "1";
    }
  }

  function applyDemoPatches(root, intel = {}) {
    if (!useDashboardDemoFill() || !root) return;
    paintLessonHeatmap(root, intel);
    paintPerformanceMatrix(root, intel.performanceMatrix);
    patchDemoComplianceLists(root, intel);
  }

  function demoRegisterLearners(grade = "Grade 8", stream = "D") {
    const names = [
      "Amina Wanjiku", "Brian Otieno", "Caroline Akinyi", "Daniel Mutua",
      "Esther Chebet", "Francis Kamau", "Grace Njeri", "Henry Ochieng",
      "Irene Wambui", "James Kipchoge", "Kevin Mwangi", "Lucy Adhiambo"
    ];
    return names.map((person_name, i) => ({
      id: 9000 + i,
      person_name,
      admission_number: `DEM${String(i + 1).padStart(3, "0")}`,
      grade,
      stream
    }));
  }

  function demoRegisterMisconduct() {
    return [
      { date: "2026-06-02", learner: "Brian Otieno", grade: "Grade 8", category: "Playing truancy", action: "Counselled" },
      { date: "2026-06-04", learner: "Daniel Mutua", grade: "Grade 8", category: "Defiance of lawful instructions", action: "Parent notified" },
      { date: "2026-06-06", learner: "Kevin Mwangi", grade: "Grade 8", category: "Bullying of other learners", action: "Discipline committee" }
    ];
  }

  const DEMO_SCOPE_STATS = {
    learner: {
      attendanceRate: 94, daysPresent: 47, meanScore: 72,
      assignmentsDue: 3, assessmentsPending: 1,
      cbcCompetencies: 18, achievements: 5, upcomingEvents: 2,
      attendanceRatePct: 94, assignmentsPending: 3
    },
    "support-staff": {
      attendanceRate: 97, tasksCompleted: 8, tasksPending: 3,
      maintenanceOpen: 2, inventoryPending: 1, performanceScore: 85,
      attendanceRatePct: 97
    },
    "service-provider": {
      activeContracts: 3, expiringContracts: 1, serviceRequests: 5,
      posPending: 2, deliveriesPending: 1, invoicesOutstanding: 4,
      avgRating: 4.2, complianceScore: 91
    }
  };

  function demoLearnerTimetable() {
    return [
      { time: "08:00", subject: "Mathematics", teacher: "Teacher Agnes M.", room: "7A" },
      { time: "08:40", subject: "English", teacher: "Teacher Brian K.", room: "7A" },
      { time: "10:00", subject: "Science", teacher: "Teacher David O.", room: "Lab 1" },
      { time: "10:40", subject: "Kiswahili", teacher: "Teacher Catherine W.", room: "7A" }
    ];
  }

  function demoLearnerAchievements() {
    return [
      { icon: "🏆", label: "Academic Excellence", date: "2026-05-12" },
      { icon: "📅", label: "Perfect Attendance", date: "2026-04-30" },
      { icon: "🎯", label: "CBC Mastery", date: "2026-05-01" },
      { icon: "📚", label: "Subject Champion", date: "2026-03-18" },
      { icon: "📈", label: "Improvement Award", date: "2026-02-22" }
    ];
  }

  function demoSupportSchedule() {
    return [
      { time: "06:30", subject: "Grounds — Morning sweep", teacher: "Supervisor", room: "Compound" },
      { time: "08:00", subject: "Kitchen prep", teacher: "Catering lead", room: "Kitchen" },
      { time: "12:00", subject: "Lunch service", teacher: "Catering lead", room: "Dining" },
      { time: "15:30", subject: "Store inventory", teacher: "Stores", room: "Store" }
    ];
  }

  function demoSupportDuties() {
    return [
      { title: "Clean Block B corridors", status: "Completed" },
      { title: "Restock soap dispensers", status: "Pending" },
      { title: "Report broken window — Lab 2", status: "In progress" }
    ];
  }

  function demoServiceCompliance() {
    return { score: 91, items: [{ label: "Insurance", status: "Valid" }, { label: "Tax Compliance", status: "Current" }, { label: "Safety Audit", status: "Due in 30d" }] };
  }

  function mergeDemoScopeIntel(scope, intel = {}, stats = {}) {
    if (!useDashboardDemoFill(stats)) return intel;
    const base = DEMO_SCOPE_STATS[scope];
    if (!base) return intel;
    const out = { ...intel };
    Object.keys(base).forEach((k) => {
      if (isSparse(intel[k])) out[k] = base[k];
    });
    return out;
  }

  function mergeDemoScopeData(scope, data = {}, stats = {}) {
    if (!useDashboardDemoFill(stats, data)) return data;
    const out = { ...data };
    if (scope === "learner") {
      out.timetable = out.timetable || demoLearnerTimetable();
      out.achievements = out.achievements || demoLearnerAchievements();
      out.disciplineStatus = out.disciplineStatus || "No open cases";
      out.resources = out.resources || [{ label: "CBC Math Guide", module: "content-management" }, { label: "Science Revision", module: "content-management" }];
      out.announcements = out.announcements || [{ title: "Sports Day", message: "Friday 14 June — wear house colours." }];
      out.events = out.events || [{ title: "Parent-Teacher Meeting", date: "2026-06-20" }];
      out.learnerScope = { timetable: out.timetable, achievements: out.achievements, disciplineStatus: out.disciplineStatus, resources: out.resources, announcements: out.announcements, events: out.events };
    }
    if (scope === "support-staff") {
      out.schedule = out.schedule || demoSupportSchedule();
      out.duties = out.duties || demoSupportDuties();
      out.maintenanceTasks = out.maintenanceTasks || [{ title: "Fix tap — Block A", status: "Open" }, { title: "Paint fence", status: "Scheduled" }];
      out.facilityRequests = out.facilityRequests || [{ title: "Broken projector", status: "Open" }];
      out.inventoryRequests = out.inventoryRequests || [{ title: "Cleaning supplies", status: "Pending" }];
      out.notifications = out.notifications || [{ title: "Duty assignment", message: "Afternoon shift updated.", severity: "info" }];
      out.supportScope = { schedule: out.schedule, duties: out.duties, maintenanceTasks: out.maintenanceTasks, facilityRequests: out.facilityRequests, inventoryRequests: out.inventoryRequests, notifications: out.notifications };
    }
    if (scope === "service-provider") {
      out.compliance = out.compliance || demoServiceCompliance();
      out.serviceRequests = out.serviceRequests || [{ title: "Catering delivery", status: "Open" }, { title: "ICT maintenance", status: "In progress" }];
      out.notifications = out.notifications || [{ title: "PO issued", message: "Purchase order #4421 awaiting delivery.", severity: "info" }];
      out.ratings = out.ratings || { avg: 4.2 };
      out.serviceScope = { compliance: out.compliance, serviceRequests: out.serviceRequests, notifications: out.notifications, ratings: out.ratings };
    }
    return out;
  }

  function fillDemoChart(id, type = "line", label = "Preview") {
    const attLabels = WEEK_DAYS;
    const cfg = { type, labels: attLabels, values: attLabels.map((_, i) => 40 + i * 8), label };
    if (type === "doughnut" || type === "gauge") {
      cfg.labels = ["A", "B", "C"];
      cfg.values = [55, 30, 15];
    }
    if (type === "heatmap" || type === "matrix") {
      cfg.labels = GRADES.slice(-4);
      cfg.values = GRADES.slice(-4).map((_, i) => 50 + i * 10);
    }
    if (type === "table" || type === "calendar") {
      cfg.labels = ["Item 1", "Item 2"];
      cfg.values = [1, 2];
    }
    return cfg;
  }

  function demoTeacherPersonalTimetable(teacherName = "Edwin Onyango") {
    const slots = [
      { time: "Assembly", type: "break", cells: ["Assembly", "Assembly", "Assembly", "Assembly", "Assembly"] },
      { time: "8:20-9:00", cells: ["8D Social Studies", "8D Pre-Technical Studies", "8D Social Studies", "8D Mathematics", "8D English"] },
      { time: "9:00-9:40", cells: ["8D Mathematics", "8D Social Studies", "8D English", "8D Pre-Technical Studies", "8D Social Studies"] },
      { time: "Morning Break", type: "break", cells: ["Break", "Break", "Break", "Break", "Break"] },
      { time: "10:00-10:40", cells: ["8D English", "8D Mathematics", "8D Pre-Technical Studies", "8D Social Studies", "8D Mathematics"] },
      { time: "10:40-11:20", cells: ["8D Pre-Technical Studies", "8D English", "8D Mathematics", "8D English", "8D Pre-Technical Studies"] },
      { time: "Lunch", type: "break", cells: ["Lunch", "Lunch", "Lunch", "Lunch", "Lunch"] },
      { time: "13:20-14:00", cells: ["8D Social Studies", "8D Mathematics", "8D English", "8D Pre-Technical Studies", "8D English"] },
      { time: "14:00-14:40", cells: ["8D Mathematics", "8D English", "8D Social Studies", "8D Mathematics", "8D Social Studies"] }
    ];
    return { teacherName, days: WEEK_DAYS, slots };
  }

  global.IMIS_DASHBOARD_DEMO = {
    version: REV,
    REV,
    DEMO_SCOPE_STATS,
    canUseDashboardDemo,
    useDashboardDemoFill,
    demoAllLearningAreaStrength,
    fullLearningAreaCatalog,
    hasInstitutionSelected,
    renderDemoBanner,
    mergeDemoIntel,
    mergeDemoData,
    mergeDemoScopeIntel,
    mergeDemoScopeData,
    mergeDemoCharts,
    demoLearnerAchievements,
    demoLearnerTimetable,
    demoLiveLessonsPayload,
    demoLearnersByGrade,
    demoWeeklyAttendanceHeatmap,
    demoRegisterLearners,
    demoRegisterMisconduct,
    demoTeacherPersonalTimetable,
    demoLessonAllocationRows,
    demoLessonCoverageByTeacher,
    demoComplianceScores,
    paintLessonHeatmap,
    paintPerformanceMatrix,
    patchDemoComplianceLists,
    applyDemoPatches
  };
})(typeof window !== "undefined" ? window : globalThis);
