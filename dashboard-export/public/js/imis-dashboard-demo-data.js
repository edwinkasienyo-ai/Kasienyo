/**
 * IMIS Dashboard Demo Data — SSD-only preview when no institution is selected (rev270).
 */
(function (global) {
  const REV = "rev279";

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
    return isSsd() && !hasInstitutionSelected();
  }

  /** Fill sparse dashboard widgets with preview data (SSD always; others when nearly empty). */
  function useDashboardDemoFill(stats = {}, data = {}) {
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
    return out;
  }

  function mergeDemoData(data = {}, stats = {}) {
    if (!useDashboardDemoFill(stats, data)) return data;
    const out = { ...data, demo: true };
    out.learnersByGrade = demoLearnersByGrade();
    if (isSparse(data.weeklyAttendanceHeatmap)) out.weeklyAttendanceHeatmap = demoWeeklyAttendanceHeatmap();
    if (isSparse(data.performanceTrendByTerm)) out.performanceTrendByTerm = demoPerformanceTrendByTerm();
    out.teachersByLearningArea = demoAllLearningAreaStrength();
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
      la: { type: "bar", labels: LEARNING_AREAS.slice(0, 6), values: LEARNING_AREAS.slice(0, 6).map((_, i) => 3 + i), label: "Learning Area" },
      coverage: { type: "doughnut", labels: ["Covered", "Gap"], values: [74, 26], label: "Coverage" },
      cpd: { type: "bar", labels: ["Q1", "Q2", "Q3", "Q4"], values: [8, 12, 10, 14], label: "CPD" },
      mean: { type: "line", labels: ["Term 1", "Term 2", "Term 3"], values: [52, 56, 59], label: "Mean Score" }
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
      set(`${pfx}-la`, hubDefaults.la);
      set(`${pfx}-coverage`, hubDefaults.coverage);
      set(`${pfx}-cpd`, hubDefaults.cpd);
      set(`${pfx}-mean`, hubDefaults.mean);
    });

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

    return fill;
  }

  function demoLessonAllocationRows() {
    const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
    const dayShort = ["Mon", "Tue", "Wed", "Thu", "Fri"];
    const slots = [
      { start: "08:20", end: "09:00" },
      { start: "09:00", end: "09:40" },
      { start: "10:00", end: "10:40" },
      { start: "10:40", end: "11:20" },
      { start: "13:20", end: "14:00" },
      { start: "14:00", end: "14:40" }
    ];
    const sample = demoTeacherPersonalTimetable("Edwin Onyango");
    const lessonSlots = (sample.slots || []).filter((s) => s.type !== "break");
    const rows = [];
    dayShort.forEach((dayShortLabel, di) => {
      const day_of_week = dayNames[di];
      lessonSlots.forEach((slot, si) => {
        const cell = String((slot.cells || [])[di] || "").trim();
        if (!cell || cell === "X") return;
        const parts = cell.split(/\s+/);
        const gradeStream = parts[0] || "8D";
        const laMap = { MATH: "Mathematics", ENG: "English", SST: "Social Studies", "PRE-TECH": "Pre-Technical Studies" };
        const laKey = (parts[1] || "SST").toUpperCase();
        const gradeMatch = gradeStream.match(/^(\d+)([A-Z])$/i);
        const grade = gradeMatch ? `Grade ${gradeMatch[1]}` : "Grade 8";
        const stream = gradeMatch ? gradeMatch[2] : "D";
        const preset = slots[si] || slots[0];
        rows.push({
          teacher_name: "Edwin Onyango",
          teacher_key: "edwin-onyango",
          grade,
          stream,
          learning_area: laMap[laKey] || "Social Studies",
          day_of_week,
          start_time: preset.start,
          end_time: preset.end,
          slot_label: `${preset.start}-${preset.end}`,
          lesson_type: "Normal"
        });
      });
    });
    ["Teacher Agnes M.", "Teacher Brian K."].forEach((teacher_name, ti) => {
      rows.push({
        teacher_name,
        teacher_key: `demo-t${ti}`,
        grade: "Grade 7",
        stream: "A",
        learning_area: ti === 0 ? "Mathematics" : "English",
        day_of_week: "Monday",
        start_time: "08:20",
        end_time: "09:00",
        slot_label: "08:20-09:00",
        lesson_type: "Normal"
      });
    });
    return rows;
  }

  function renderDemoBanner() {
    if (!useDashboardDemoFill()) return "";
    const strict = canUseDashboardDemo();
    return `<p class="imis-demo-banner dash-intel-demo-banner" role="status"><strong>Demo preview</strong> — sample charts and metrics shown until live records are uploaded${strict ? " (Super System Developer)" : ""}.</p>`;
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
    if (!useDashboardDemoFill()) return;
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
    canUseDashboardDemo,
    useDashboardDemoFill,
    demoAllLearningAreaStrength,
    fullLearningAreaCatalog,
    hasInstitutionSelected,
    renderDemoBanner,
    mergeDemoIntel,
    mergeDemoData,
    mergeDemoCharts,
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
