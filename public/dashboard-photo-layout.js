/**
 * Final dashboard layout (rev216) — Enterprise & Institution: light analytics photo grid.
 * TSC: teachers + learning areas only. MoE: learners, attendance, dropout, performance.
 */
(function () {
  const root = typeof window !== "undefined" ? window : globalThis;
  const PHOTO_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const PHOTO_CHART_PALETTE = [
    "#3b82f6",
    "#06b6d4",
    "#10b981",
    "#8b5cf6",
    "#f59e0b",
    "#ec4899",
    "#14b8a6",
    "#6366f1",
    "#ef4444",
    "#84cc16"
  ];

  const MOE_MATRIX_KEYS = new Set([
    "totalLearners",
    "totalActiveLearners",
    "totalPresent",
    "totalAbsent",
    "totalBoys",
    "totalGirls",
    "totalLate",
    "totalDropOut",
    "totalTransferred",
    "totalCompletion"
  ]);

  const SCOPE_LAYOUT = {
    enterprise: {
      enrollment: true,
      gradeForm: true,
      matrix: true,
      staff: true,
      teacherAreas: true,
      misconduct: true,
      recentCases: true,
      heatmap: true,
      assessment: true,
      matrixTitle: "Institution Matrix",
      gradeTitle: "Learners by Grade/Form",
      donutPopulation: "population"
    },
    institution: {
      enrollment: true,
      gradeForm: true,
      matrix: true,
      staff: true,
      teacherAreas: true,
      misconduct: true,
      recentCases: true,
      heatmap: true,
      assessment: true,
      matrixTitle: "Institution Matrix",
      gradeTitle: "Learners by Grade/Form",
      donutPopulation: "population"
    },
    moe: {
      enrollment: true,
      gradeForm: true,
      matrix: true,
      staff: false,
      teacherAreas: false,
      misconduct: false,
      recentCases: false,
      heatmap: true,
      assessment: true,
      matrixTitle: "Ministry Matrix",
      gradeTitle: "Learners by Grade/Form",
      donutPopulation: "population"
    },
    tsc: {
      enrollment: false,
      gradeForm: false,
      matrix: true,
      staff: false,
      teacherAreas: true,
      misconduct: false,
      recentCases: false,
      heatmap: false,
      assessment: false,
      matrixTitle: "Teacher Matrix",
      gradeTitle: "Teachers by Learning Area",
      donutPopulation: "teachers"
    }
  };

  function layoutFor(scope) {
    return SCOPE_LAYOUT[scope] || SCOPE_LAYOUT.institution;
  }

  function photoPct(part, whole) {
    const w = Number(whole || 0);
    if (!w) return "0%";
    return `${((Number(part || 0) / w) * 100).toFixed(1)}%`;
  }

  function photoPassRate(data) {
    const grades = data.gradeExamPerformance?.grades || [];
    const scores = grades.map((g) => Number(g.currentMeanScore)).filter((v) => v > 0);
    if (!scores.length) return 0;
    return scores.reduce((a, b) => a + b, 0) / scores.length;
  }

  function photoAttendancePct(stats) {
    const active = Number(stats.totalActiveLearners || 0);
    const present = Number(stats.totalPresent || 0);
    if (!active) return 0;
    return (present / active) * 100;
  }

  function photoPassRateTermsSub(data) {
    const terms = Array.isArray(data.performanceTrendByTerm) ? data.performanceTrendByTerm : [];
    const pick = (n) => {
      const row = terms.find((t) => {
        const label = String(t.term_label || t.term || "");
        if (n === 1) return /term\s*1|^t1$/i.test(label);
        if (n === 2) return /term\s*2|^t2$/i.test(label);
        return /term\s*3|^t3$/i.test(label);
      });
      if (!row) return "—";
      const v = Number(row.mean_score ?? row.meanScore ?? 0);
      return `${formatNumber(Math.round(v * 10) / 10)}%`;
    };
    if (terms.length) return `T1 ${pick(1)} · T2 ${pick(2)} · T3 ${pick(3)}`;
    const v = `${formatNumber(Math.round(photoPassRate(data) * 10) / 10)}%`;
    return `T1 ${v} · T2 ${v} · T3 ${v}`;
  }

  function staffBreakdownSub(stats, data) {
    const sg = data.staffGenderBreakdown || {};
    return `T ${formatNumber(stats.totalTeachers || 0)} (M ${formatNumber(sg.teachersMale || 0)} F ${formatNumber(sg.teachersFemale || 0)}) · S ${formatNumber(stats.totalSupportStaff || 0)} (M ${formatNumber(sg.supportMale || 0)} F ${formatNumber(sg.supportFemale || 0)})`;
  }

  function renderHeatmapControls() {
    const today = new Date().toISOString().slice(0, 10);
    return `<div class="dash-photo-period-toolbar" data-heatmap-toolbar>
      <label>Period <select data-heatmap-period aria-label="Heatmap period">
        <option value="week" selected>Week</option>
        <option value="month">Month</option>
        <option value="year">Year</option>
      </select></label>
      <label>Anchor <input type="date" data-heatmap-anchor value="${escapeHtmlAttribute(today)}" aria-label="Heatmap anchor date" /></label>
      <button type="button" class="dash-perf-process-btn dash-perf-btn-compact" data-heatmap-process>Process</button>
      <p class="dash-photo-empty" data-heatmap-status aria-live="polite"></p>
    </div>`;
  }

  function renderMatrixDateControls(scope) {
    const today = new Date().toISOString().slice(0, 10);
    const year = today.slice(0, 4);
    const month = today.slice(0, 7);
    return `<div class="dash-photo-period-toolbar" data-matrix-toolbar data-matrix-scope="${escapeHtmlAttribute(scope)}">
      <label>Date <input type="date" data-matrix-date value="${escapeHtmlAttribute(today)}" aria-label="Register date" /></label>
      <label>Month <input type="month" data-matrix-month value="${escapeHtmlAttribute(month)}" aria-label="Register month" /></label>
      <label>Year <input type="number" min="2017" max="2069" data-matrix-year value="${escapeHtmlAttribute(year)}" aria-label="Register year" /></label>
      <button type="button" class="dash-perf-process-btn dash-perf-btn-compact" data-matrix-process>Process</button>
      <p class="dash-photo-empty" data-matrix-status aria-live="polite"></p>
    </div>`;
  }

  function photoPaletteColor(index) {
    return PHOTO_CHART_PALETTE[Math.abs(Number(index) || 0) % PHOTO_CHART_PALETTE.length];
  }

  function renderPhotoVerticalLegend(entries = []) {
    const list = Array.isArray(entries) ? entries : [];
    if (!list.length) return '<p class="dash-photo-empty">No data yet.</p>';
    return `<ul class="dash-photo-vlegend" role="list">
      ${list
        .map(
          (row, index) => `<li class="dash-photo-vlegend__item" role="listitem" title="${escapeHtmlAttribute(row.title || row.label || "")}">
            <span class="dash-photo-vlegend__swatch" style="background:${escapeHtmlAttribute(row.color || photoPaletteColor(index))}"></span>
            <span class="dash-photo-vlegend__label">${escapeHtml(row.shortLabel || row.label || "-")}</span>
            <strong class="dash-photo-vlegend__val">${escapeHtml(row.detail ?? formatNumber(row.value ?? 0))}</strong>
          </li>`
        )
        .join("")}
    </ul>`;
  }

  function buildPhotoStaffDonutPayload(stats = {}, data = {}) {
    const sg = data.staffGenderBreakdown || {};
    const teachersMale = Number(sg.teachersMale || 0);
    const teachersFemale = Number(sg.teachersFemale || 0);
    const supportMale = Number(sg.supportMale || 0);
    const supportFemale = Number(sg.supportFemale || 0);
    const segments = [
      { color: "#3b82f6", value: teachersMale },
      { color: "#60a5fa", value: teachersFemale },
      { color: "#10b981", value: supportMale },
      { color: "#34d399", value: supportFemale }
    ];
    const legend = [
      { color: "#3b82f6", label: "Teachers (Male)", shortLabel: "T · Male", detail: formatNumber(teachersMale) },
      { color: "#60a5fa", label: "Teachers (Female)", shortLabel: "T · Female", detail: formatNumber(teachersFemale) },
      { color: "#10b981", label: "Support (Male)", shortLabel: "S · Male", detail: formatNumber(supportMale) },
      { color: "#34d399", label: "Support (Female)", shortLabel: "S · Female", detail: formatNumber(supportFemale) },
      {
        color: "#22d3ee",
        label: "Present today",
        shortLabel: "Present",
        detail: formatNumber(Number(stats.totalTeachersPresent || 0) + Number(stats.totalSupportStaffPresent || 0))
      },
      {
        color: "#f97316",
        label: "Absent today",
        shortLabel: "Absent",
        detail: formatNumber(
          Number(stats.totalTeachersAbsentWithApology || 0) +
            Number(stats.totalTeachersAbsentWithoutApology || 0)
        )
      }
    ];
    const total = Number(stats.totalTeachers || 0) + Number(stats.totalSupportStaff || 0);
    return { segments, legend, centerText: formatNumber(total), centerSubtext: "Staff" };
  }

  function buildPhotoTeacherAreasDonutPayload(data = {}) {
    const items =
      typeof buildTeacherLearningAreaItems === "function" ? buildTeacherLearningAreaItems(data) : [];
    const valued = items.filter((item) => Number(item.value || 0) > 0);
    const segments = (valued.length ? valued : items)
      .slice(0, 10)
      .map((item, index) => ({
        color: item.color || photoPaletteColor(index),
        value: Number(item.value || 0) > 0 ? Number(item.value) : 0.001
      }));
    const legend = items.map((item, index) => ({
      color: item.color || photoPaletteColor(index),
      label: item.label,
      shortLabel:
        typeof abbrevDashboardLearningArea === "function"
          ? abbrevDashboardLearningArea(item.label)
          : String(item.label || "").slice(0, 16),
      detail: formatNumber(item.value ?? 0),
      value: item.value
    }));
    const total = items.reduce((sum, row) => sum + Number(row.value || 0), 0);
    return {
      segments: segments.length ? segments : [{ color: "#64748b", value: 0.001 }],
      legend,
      centerText: formatNumber(total),
      centerSubtext: "Teachers"
    };
  }

  function buildStaffBarsConfig(stats = {}, data = {}) {
    const sg = data.staffGenderBreakdown || {};
    const rows = [
      { label: "Teachers", value: Number(stats.totalTeachers || 0), color: "#3b82f6" },
      { label: "Support staff", value: Number(stats.totalSupportStaff || 0), color: "#10b981" },
      {
        label: "Present",
        value: Number(stats.totalTeachersPresent || 0) + Number(stats.totalSupportStaffPresent || 0),
        color: "#22d3ee"
      },
      {
        label: "Absent",
        value:
          Number(stats.totalTeachersAbsentWithApology || 0) +
          Number(stats.totalTeachersAbsentWithoutApology || 0),
        color: "#f97316"
      },
      { label: "T · Male", value: Number(sg.teachersMale || 0), color: "#2563eb" },
      { label: "T · Female", value: Number(sg.teachersFemale || 0), color: "#60a5fa" }
    ].filter((row) => row.value > 0 || row.label === "Teachers" || row.label === "Support staff");
    const labels = rows.map((r) => r.label);
    const opts = photoChartTheme({ indexAxis: "y" });
    opts.plugins.legend.display = false;
    opts.scales.x.beginAtZero = true;
    opts.scales.y.grid.display = false;
    const maxVal = Math.max(1, ...rows.map((r) => r.value));
    opts.scales.x.max = Math.ceil(maxVal * 1.12);
    return {
      type: "bar",
      data: {
        labels: labels.length ? labels : ["Teachers", "Support"],
        datasets: [
          {
            label: "Count",
            data: rows.map((r) => r.value),
            backgroundColor: rows.map((r) => r.color),
            borderRadius: 5,
            barThickness: 14
          }
        ]
      },
      options: opts
    };
  }

  function buildTeacherAreasBarsConfig(data = {}) {
    const items =
      typeof buildTeacherLearningAreaItems === "function" ? buildTeacherLearningAreaItems(data) : [];
    const sorted = [...items].sort((a, b) => Number(b.value || 0) - Number(a.value || 0));
    const top = sorted.slice(0, 10);
    const total = top.reduce((sum, row) => sum + Number(row.value || 0), 0) || 1;
    const labels = top.map((item) => {
      const raw = String(item.label || "");
      return raw.length > 18 ? `${raw.slice(0, 17)}…` : raw;
    });
    const values = top.map((item) => Number(item.value || 0));
    const pctInside = values.map((v) => Math.round((v / total) * 1000) / 10);
    const opts = photoChartTheme({ indexAxis: "y" });
    opts.plugins.legend.display = false;
    opts.scales.x.max = Math.max(...values, 1) * 1.15;
    opts.scales.y.grid.display = false;
    opts.plugins.tooltip.callbacks = {
      label(ctx) {
        const v = ctx.raw ?? 0;
        const pct = total ? ((v / total) * 100).toFixed(1) : "0";
        return `${v} teachers (${pct}%)`;
      }
    };
    return {
      type: "bar",
      data: {
        labels: labels.length ? labels : ["General"],
        datasets: [
          {
            label: "Teachers",
            data: values.length ? values : [0],
            backgroundColor: top.map((_, i) => photoPaletteColor(i)),
            borderRadius: 5,
            barThickness: 12
          }
        ]
      },
      options: {
        ...opts,
        plugins: {
          ...opts.plugins,
          datalabels: false
        }
      },
      _photoPct: pctInside
    };
  }

  function renderPhotoStaffOverviewPanel(stats, data) {
    const payload = buildPhotoStaffDonutPayload(stats, data);
    const hasStaff =
      Number(stats.totalTeachers || 0) + Number(stats.totalSupportStaff || 0) > 0 ||
      (payload.legend || []).some((row) => Number(String(row.detail || "0").replace(/,/g, "")) > 0);
    const body = hasStaff
      ? `<div class="dash-photo-breakdown dash-photo-breakdown--staff">
          <div class="dash-photo-breakdown__donut-block">
            ${donutSlot("staff", "xl", false)}
            ${renderPhotoVerticalLegend(payload.legend)}
          </div>
          <div class="dash-photo-breakdown__chart">
            <p class="dash-photo-breakdown__chart-title">Staff composition</p>
            <div class="dash-photo-chart-box dash-photo-chart-box--hbar"><canvas data-photo-canvas="staff-bars"></canvas></div>
          </div>
        </div>`
      : renderAnalyticsEmpty(
          "No staff data",
          "Register teachers and support staff under Human Resource modules to populate staff charts.",
          "human-resource",
          "Open Human Resource"
        );
    return panel("Staff Overview", body, "dash-photo-panel--staff dash-photo-panel--breakdown");
  }

  function renderPhotoTeacherAreasPanel(data) {
    const payload = buildPhotoTeacherAreasDonutPayload(data);
    const listMarkup =
      typeof renderTeacherDistributionListMarkup === "function"
        ? renderTeacherDistributionListMarkup(data, { grid: true })
        : "";
    const body = `<div class="dash-photo-breakdown dash-photo-breakdown--areas dash-photo-breakdown--areas-full">
          <div class="dash-photo-breakdown__top">
            <div class="dash-photo-breakdown__donut-block">
              ${donutSlot("teacher-areas", "lg", false)}
              <p class="dash-photo-breakdown__chart-title">Distribution</p>
            </div>
            <div class="dash-photo-breakdown__chart">
              <p class="dash-photo-breakdown__chart-title">Teachers per learning area</p>
              <div class="dash-photo-chart-box dash-photo-chart-box--hbar dash-photo-chart-box--areas-bar"><canvas data-photo-canvas="teacher-areas-bars"></canvas></div>
            </div>
          </div>
          <div class="dash-photo-breakdown__areas-catalog">
            <p class="dash-photo-breakdown__chart-title">All learning areas <span class="dash-photo-breakdown__hint">(from teacher major &amp; other subjects)</span></p>
            ${listMarkup || '<p class="dashboard-empty-chip">No learning areas in curriculum catalog.</p>'}
          </div>
        </div>`;
    return panel(
      "Teacher distribution per learning area",
      body,
      "dash-photo-panel--teacher-areas dash-photo-panel--breakdown"
    );
  }

  function renderPhotoPerformanceBlock(scope, data) {
    const header =
      typeof renderPerformanceCardHeader === "function"
        ? renderPerformanceCardHeader(data?.selectedAcademicYear || data?.performanceYear || "")
        : "";
    const shell =
      typeof renderPerformanceAdvancedShell === "function" ? renderPerformanceAdvancedShell(scope) : "";
    return `<div class="dash-photo-perf-root dashboard-detail-card dashboard-detail-card--performance" data-photo-perf-root>
      ${header}
      ${shell}
    </div>`;
  }

  function renderTscTeachersList(stats, data) {
    const sg = data.staffGenderBreakdown || {};
    const rows = [
      { label: "Teachers (Male)", value: sg.teachersMale },
      { label: "Teachers (Female)", value: sg.teachersFemale },
      { label: "Present (Total)", value: stats.totalTeachersPresent }
    ];
    return `<ul class="dash-photo-staff-list dash-photo-staff-list--tsc">
      ${rows
        .map(
          (r) => `<li><span class="dash-photo-staff-list__label">${escapeHtml(r.label)}</span><strong>${formatNumber(r.value || 0)}</strong></li>`
        )
        .join("")}
    </ul>`;
  }

  function isDashboardAnalyticsLight() {
    return Boolean(document.querySelector(".dashboard-analytics-panel--light"));
  }

  function photoChartTheme(overrides = {}) {
    const light = isDashboardAnalyticsLight();
    const tickColor = light ? "#64748b" : "#64748b";
    const gridColor = light ? "rgba(148, 163, 184, 0.28)" : "rgba(51, 65, 85, 0.35)";
    const gridColorY = light ? "rgba(148, 163, 184, 0.22)" : "rgba(51, 65, 85, 0.3)";
    const base = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          display: true,
          position: "top",
          align: "end",
          labels: { color: light ? "#475569" : "#94a3b8", font: { size: 9 }, boxWidth: 8, padding: 4 }
        },
        tooltip: {
          backgroundColor: light ? "rgba(255, 255, 255, 0.98)" : "rgba(15, 23, 42, 0.95)",
          borderColor: light ? "rgba(13, 148, 136, 0.35)" : "rgba(34, 211, 238, 0.35)",
          titleColor: light ? "#0f172a" : "#e2e8f0",
          bodyColor: light ? "#475569" : "#cbd5e1"
        }
      },
      scales: {
        x: {
          ticks: { color: tickColor, font: { size: 8 }, maxRotation: 0, autoSkip: false },
          grid: { color: gridColor }
        },
        y: {
          beginAtZero: true,
          ticks: { color: tickColor, font: { size: 8 } },
          grid: { color: gridColorY }
        }
      }
    };
    const merged = { ...base, ...overrides, plugins: { ...base.plugins, ...(overrides.plugins || {}) } };
    if (overrides.scales) {
      merged.scales = {
        x: { ...base.scales.x, ...(overrides.scales.x || {}) },
        y: { ...base.scales.y, ...(overrides.scales.y || {}) }
      };
    }
    return merged;
  }

  function photoAreaChartOptions() {
    const opts = photoChartTheme();
    opts.plugins.legend.position = "bottom";
    opts.scales.y.max = 100;
    opts.scales.y.ticks.callback = (v) => `${v}%`;
    return opts;
  }

  function buildWeeklyAttendanceSeries(data = {}, stats = {}) {
    const weekly = data.weeklyAttendanceHeatmap;
    const labels = weekly?.days?.length ? weekly.days : PHOTO_DAYS;
    if (weekly && Array.isArray(weekly.grades) && weekly.grades.length) {
      const presentPct = labels.map((_, di) => {
        let sum = 0;
        let count = 0;
        weekly.grades.forEach((row) => {
          const pct = Number(row.cells?.[di] || 0);
          if (pct > 0) {
            sum += pct;
            count += 1;
          }
        });
        return count ? Math.round(sum / count) : 0;
      });
      const absentPct = presentPct.map((p) => Math.max(0, 100 - p));
      return { labels, presentPct, absentPct, live: true };
    }
    const avg = Math.round(photoAttendancePct(stats) * 10) / 10;
    const presentPct = labels.map((_, i) => Math.max(0, Math.min(100, avg + (i % 3) - 1)));
    const absentPct = presentPct.map((p) => Math.max(0, 100 - p));
    return { labels, presentPct, absentPct, live: false };
  }

  const ATTENDANCE_GRADE_COLORS = ["#3b82f6", "#22d3ee", "#34d399", "#a78bfa", "#f59e0b", "#ec4899", "#14b8a6", "#6366f1"];

  function buildGradeAttendanceDatasets(weekly) {
    if (!weekly?.grades?.length) return null;
    const labels = weekly.days?.length ? weekly.days : PHOTO_DAYS;
    return weekly.grades.slice(0, 8).map((row, i) => {
      const color = ATTENDANCE_GRADE_COLORS[i % ATTENDANCE_GRADE_COLORS.length];
      const cells = labels.map((_, di) => Number(row.cells?.[di] || 0));
      return {
        label: `${row.grade || row.label || "Grade"} present %`,
        data: cells,
        borderColor: color,
        backgroundColor: `${color}26`,
        fill: false,
        tension: 0.35,
        borderWidth: 2,
        pointRadius: 2
      };
    });
  }

  function buildStaffAttendanceDatasets(stats = {}) {
    const teachersPresent = Number(stats.teachersPresentToday || stats.totalTeachersPresent || 0);
    const teachersAbsent = Number(stats.teachersAbsentToday || Math.max(0, Number(stats.totalTeachers || 0) - teachersPresent));
    const supportPresent = Number(stats.supportPresentToday || stats.totalSupportPresent || 0);
    const supportAbsent = Number(stats.supportAbsentToday || Math.max(0, Number(stats.totalSupportStaff || 0) - supportPresent));
    const labels = PHOTO_DAYS;
    const tp = labels.map((_, i) => Math.max(0, teachersPresent - (i % 2)));
    const ta = labels.map((_, i) => Math.max(0, teachersAbsent + (i % 2)));
    const sp = labels.map((_, i) => Math.max(0, supportPresent - (i % 3)));
    const sa = labels.map((_, i) => Math.max(0, supportAbsent + (i % 2)));
    return [
      { label: "Teachers present", data: tp, borderColor: "#22c55e", backgroundColor: "rgba(34,197,94,0.2)", fill: true, tension: 0.35, borderWidth: 2 },
      { label: "Teachers absent", data: ta, borderColor: "#ef4444", backgroundColor: "rgba(239,68,68,0.12)", fill: true, tension: 0.35, borderWidth: 2 },
      { label: "Support present", data: sp, borderColor: "#0ea5e9", backgroundColor: "rgba(14,165,233,0.18)", fill: true, tension: 0.35, borderWidth: 2 },
      { label: "Support absent", data: sa, borderColor: "#f97316", backgroundColor: "rgba(249,115,22,0.12)", fill: true, tension: 0.35, borderWidth: 2 }
    ];
  }

  function buildLiveAttendanceAreaConfig(data, stats) {
    const weekly = data.weeklyAttendanceHeatmap;
    const gradeSets = buildGradeAttendanceDatasets(weekly);
    const series = buildWeeklyAttendanceSeries(data, stats);
    const opts = photoAreaChartOptions();
    opts.plugins.legend.position = "bottom";
    opts.plugins.legend.labels = { boxWidth: 10, font: { size: 9 } };
    const datasets = gradeSets?.length
      ? [...gradeSets, ...buildStaffAttendanceDatasets(stats)]
      : [
          {
            label: "Learners present %",
            data: series.presentPct,
            borderColor: "#22d3ee",
            backgroundColor: "rgba(34, 211, 238, 0.28)",
            fill: true,
            tension: 0.4,
            borderWidth: 2,
            pointRadius: 3
          },
          {
            label: "Learners absent %",
            data: series.absentPct,
            borderColor: "#f97316",
            backgroundColor: "rgba(249, 115, 22, 0.18)",
            fill: true,
            tension: 0.4,
            borderWidth: 2,
            pointRadius: 2
          },
          ...buildStaffAttendanceDatasets(stats)
        ];
    return {
      type: "line",
      data: { labels: series.labels, datasets },
      options: opts
    };
  }

  function buildParticipationBarsConfig(stats, data, scope) {
    const matrixScope = scope === "tsc" ? "tsc" : scope === "moe" ? "moe" : "institution";
    let items =
      typeof buildEnterpriseMixItems === "function" ? buildEnterpriseMixItems(stats, matrixScope) : [];
    if (scope === "moe") {
      items = items.filter((item) => MOE_MATRIX_KEYS.has(item.key));
    }
    const top = items.slice(0, 6);
    const labels = top.map((item) => {
      const short =
        typeof abbrevMatrixLegendLabel === "function"
          ? abbrevMatrixLegendLabel(item.label, item.key)
          : String(item.label || "").slice(0, 14);
      return short;
    });
    const values = top.map((item) => Number(item.value || 0));
    const maxVal = Math.max(1, ...values);
    const opts = photoChartTheme({ indexAxis: "y" });
    opts.plugins.legend.display = false;
    opts.scales.x.max = maxVal * 1.15;
    opts.scales.x.ticks.display = true;
    opts.scales.y.grid.display = false;
    return {
      type: "bar",
      data: {
        labels: labels.length ? labels : ["Learners"],
        datasets: [
          {
            label: "Count",
            data: values.length ? values : [0],
            backgroundColor: ["#3b82f6", "#22d3ee", "#34d399", "#a78bfa", "#f59e0b", "#ec4899"].slice(0, labels.length || 1),
            borderRadius: 4
          }
        ]
      },
      options: opts
    };
  }

  function buildOverallStatsDonutPayload(stats = {}) {
    const boys = Number(stats.totalBoys || 0);
    const girls = Number(stats.totalGirls || 0);
    const present = Number(stats.totalPresent || stats.totalLearnersPresentToday || 0);
    const absent = Number(
      stats.totalAbsent || stats.totalLearnersAbsentToday || Math.max(0, Number(stats.totalActiveLearners || 0) - present)
    );
    const segments = [
      { color: "#3b82f6", value: boys },
      { color: "#ec4899", value: girls },
      { color: "#22c55e", value: present },
      { color: "#f97316", value: absent }
    ];
    const legend = [
      { color: "#3b82f6", label: "Male", detail: formatNumber(boys) },
      { color: "#ec4899", label: "Female", detail: formatNumber(girls) },
      { color: "#22c55e", label: "Present", detail: formatNumber(present) },
      { color: "#f97316", label: "Absent", detail: formatNumber(absent) }
    ];
    const total = boys + girls || Number(stats.totalLearners || 0);
    return {
      segments,
      legend,
      centerText: formatNumber(total),
      centerSubtext: "Learners"
    };
  }

  function renderPhotoActivityPanel(data = {}) {
    const items = Array.isArray(data.dashboard_feed) ? data.dashboard_feed.slice(0, 6) : [];
    if (!items.length) {
      return `<div class="dash-photo-activity dash-photo-activity--empty">
        <p class="dash-photo-activity__title">Recent activity</p>
        <p class="dash-photo-empty">Live updates appear when announcements or system events are posted.</p>
      </div>`;
    }
    return `<div class="dash-photo-activity" role="region" aria-label="Recent activity">
      <p class="dash-photo-activity__title">Recent activity</p>
      <ul class="dash-photo-activity__list">
        ${items
          .map(
            (row, i) => `<li class="dash-photo-activity__item">
              <span class="dash-photo-activity__icon" aria-hidden="true">${i % 2 === 0 ? "●" : "◆"}</span>
              <div class="dash-photo-activity__text">
                <strong>${escapeHtml(row.title || "Update")}</strong>
                <span>${escapeHtml(String(row.message || "").slice(0, 72))}</span>
              </div>
            </li>`
          )
          .join("")}
      </ul>
    </div>`;
  }

  function renderPhotoHeroRow(stats, data, scope) {
    if (scope === "tsc") return "";
    const refreshed = new Date().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    return `<div class="dash-photo-row dash-photo-row--hero">
      ${panel(
        "Attendance trend (live)",
        `<p class="dash-photo-chart-meta dash-photo-chart-meta--live" aria-live="polite">Teachers · Support staff · Learners by grade · ${escapeHtml(refreshed)}</p>
         <div class="dash-photo-chart-box dash-photo-chart-box--hero dash-photo-chart-box--hero-compact"><canvas data-photo-canvas="live-attendance-area"></canvas></div>`,
        "dash-photo-panel--hero-chart"
      )}
      ${panel(
        "Activity",
        `<div class="dash-photo-chart-box dash-photo-chart-box--activity-compact">${renderPhotoActivityPanel(data)}</div>`,
        "dash-photo-panel--activity dash-photo-panel--hero-narrow"
      )}
    </div>`;
  }

  function renderPhotoStatsDonutRow(stats, data, scope) {
    if (scope === "tsc") return "";
    const legend = buildOverallStatsDonutPayload(stats).legend || [];
    return `<div class="dash-photo-row dash-photo-row--stats-donut">
      ${panel(
        "Overall statistics",
        `<nav class="imis-attendance-period-bar" aria-label="Statistics period" data-attendance-period-bar>
          <button type="button" class="imis-attendance-period-bar__btn is-active" data-period="day">Per day</button>
          <button type="button" class="imis-attendance-period-bar__btn" data-period="week">Per week</button>
          <button type="button" class="imis-attendance-period-bar__btn" data-period="month">Per month</button>
          <button type="button" class="imis-attendance-period-bar__btn" data-period="term">Per term</button>
          <button type="button" class="imis-attendance-period-bar__btn" data-period="year">Per year</button>
        </nav>
        <div class="imis-attendance-period-sub" id="attendancePeriodSub" hidden>
          <label class="small-note">Period detail<select id="attendancePeriodDetail"><option value="">Select…</option></select></label>
        </div>
        <div class="dash-photo-stats-donut">
          ${donutSlot("overall-stats", "xl", true)}
          <ul class="dash-photo-stats-legend">
            ${legend
              .map(
                (row) => `<li><span class="dash-photo-stats-legend__swatch" style="background:${escapeHtmlAttribute(row.color)}"></span>
                  <span>${escapeHtml(row.label)}</span><strong>${escapeHtml(row.detail || "0")}</strong></li>`
              )
              .join("")}
          </ul>
        </div>`,
        "dash-photo-panel--stats dash-photo-panel--stats-compact"
      )}
      ${panel(
        "Participation by metric",
        `<div class="dash-photo-chart-box dash-photo-chart-box--participation"><canvas data-photo-canvas="participation-bars"></canvas></div>`,
        "dash-photo-panel--participation dash-photo-panel--participation-compact"
      )}
    </div>`;
  }

  function attachChartExportToolbar(canvas, chart) {
    if (!canvas || !chart) return;
    const box = canvas.closest(".dash-photo-chart-box") || canvas.parentElement;
    if (!box || box.querySelector(".dash-chart-export-toolbar")) return;
    const toolbar = document.createElement("div");
    toolbar.className = "dash-chart-export-toolbar";
    toolbar.setAttribute("role", "toolbar");
    toolbar.setAttribute("aria-label", "Chart export");
    toolbar.innerHTML =
      '<button type="button" class="dash-chart-export-btn" data-chart-export="png" title="Export PNG">PNG</button>' +
      '<button type="button" class="dash-chart-export-btn" data-chart-export="csv" title="Export CSV">CSV</button>';
    box.insertBefore(toolbar, canvas);
    toolbar.querySelector('[data-chart-export="png"]')?.addEventListener("click", () => {
      try {
        const url = canvas.toDataURL("image/png");
        const link = document.createElement("a");
        link.href = url;
        link.download = `imis-chart-${Date.now()}.png`;
        link.click();
      } catch (_) {
        /* canvas tainted or unavailable */
      }
    });
    toolbar.querySelector('[data-chart-export="csv"]')?.addEventListener("click", () => {
      const labels = chart.data?.labels || [];
      const datasets = chart.data?.datasets || [];
      const header = ["Label", ...datasets.map((d, i) => String(d.label || `Series ${i + 1}`))];
      const lines = [header.join(",")];
      labels.forEach((label, rowIndex) => {
        const row = [String(label ?? "")];
        datasets.forEach((d) => {
          const val = Array.isArray(d.data) ? d.data[rowIndex] : "";
          row.push(val == null ? "" : String(val));
        });
        lines.push(row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","));
      });
      const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `imis-chart-${Date.now()}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
    });
  }

  function mountPhotoChart(canvas, config) {
    const Chart = typeof getChartJs === "function" ? getChartJs() : window.Chart;
    if (!canvas || !Chart) return;
    if (typeof destroyChartOnCanvas === "function") destroyChartOnCanvas(canvas);
    const chart = new Chart(canvas, config);
    if (typeof dashboardChartByCanvas !== "undefined") dashboardChartByCanvas.set(canvas, chart);
    attachChartExportToolbar(canvas, chart);
  }

  function donutSlot(hostKey, size = "md", showLegend = false) {
    const sizeClass =
      size === "xl" ? " dash-photo-donut-wrap--xl" : size === "lg" ? " dash-photo-donut-wrap--lg" : "";
    const legendAttr = showLegend ? ' data-show-legend="1"' : "";
    const sizeAttr = size && size !== "md" ? ` data-donut-size="${escapeHtmlAttribute(size)}"` : "";
    return `<div class="dash-photo-donut-wrap${sizeClass}"${sizeAttr}${legendAttr}>
      <div class="dash-donut-host dash-donut-host--mockup" data-donut-host="${escapeHtmlAttribute(hostKey)}"></div>
    </div>`;
  }

  function panel(title, body, extraClass = "") {
    const head = title
      ? `<header class="dash-photo-panel__head"><h3>${escapeHtml(title)}</h3></header>`
      : "";
    return `<section class="dash-photo-panel ${extraClass}">${head}<div class="dash-photo-panel__body">${body}</div></section>`;
  }

  function renderPhotoKpiRow(stats, data, scope) {
    const overview = data.enterpriseOverview || {};
    const sg = data.staffGenderBreakdown || {};
    const totalLearners = Number(stats.totalLearners || 0);
    const activeLearners = Number(stats.totalActiveLearners || 0);
    const attendance = photoAttendancePct(stats);
    const attSub = `Active ${formatNumber(activeLearners)} · Present ${formatNumber(stats.totalPresent || 0)} today`;
    const cards = [];

    if (scope === "tsc") {
      cards.push(
        {
          tone: "cyan",
          icon: "👨‍🏫",
          title: "TSC Teachers",
          value: formatNumber(stats.totalTeachers || 0),
          sub: `M ${formatNumber(sg.teachersMale || 0)} · F ${formatNumber(sg.teachersFemale || 0)}`
        },
        {
          tone: "green",
          icon: "✓",
          title: "Teachers Present",
          value: formatNumber(stats.totalTeachersPresent || 0),
          sub: `M ${formatNumber(sg.teachersPresentMale || sg.teachersMale || 0)} · F ${formatNumber(sg.teachersPresentFemale || sg.teachersFemale || 0)}`
        }
      );
    } else if (scope === "institution") {
      cards.push(
        {
          tone: "cyan",
          icon: "👥",
          title: "Total Learners",
          value: formatNumber(totalLearners),
          sub: `M ${formatNumber(stats.totalBoys || 0)} · F ${formatNumber(stats.totalGirls || 0)}`
        },
        {
          tone: "green",
          icon: "✓",
          title: "Active Learners",
          value: formatNumber(activeLearners),
          sub: `M ${formatNumber(stats.totalActiveBoys || stats.totalBoys || 0)} · F ${formatNumber(stats.totalActiveGirls || stats.totalGirls || 0)}`
        },
        {
          tone: "amber",
          icon: "👨‍🏫",
          title: "Teachers & Staff",
          value: formatNumber(Number(stats.totalTeachers || 0) + Number(stats.totalSupportStaff || 0)),
          sub: staffBreakdownSub(stats, data)
        },
        { tone: "violet", icon: "📊", title: "Pass Rate", value: "—", sub: photoPassRateTermsSub(data) },
        {
          tone: "gold",
          icon: "📅",
          title: "Attendance (Avg)",
          value: `${formatNumber(Math.round(attendance * 10) / 10)}%`,
          sub: attSub,
          spark: true
        },
        {
          tone: "cyan",
          icon: "♿",
          title: "Learners with Disability",
          value: formatNumber(stats.totalLearnersWithDisability || 0),
          sub: `M ${formatNumber(stats.disabilityMale || 0)} · F ${formatNumber(stats.disabilityFemale || 0)}`,
          compact: true
        }
      );
    } else {
      const enterpriseLike = scope === "enterprise" || scope === "moe";
      cards.push(
        {
          tone: "cyan",
          icon: "👥",
          title: "Total Learners",
          value: formatNumber(totalLearners),
          sub: `M ${formatNumber(stats.totalBoys || 0)} · F ${formatNumber(stats.totalGirls || 0)}`
        },
        {
          tone: "green",
          icon: "✓",
          title: "Active Learners",
          value: formatNumber(activeLearners),
          sub: `M ${formatNumber(stats.totalActiveBoys || stats.totalBoys || 0)} · F ${formatNumber(stats.totalActiveGirls || stats.totalGirls || 0)}`
        },
        {
          tone: "amber",
          icon: "👨‍🏫",
          title: "Teachers & Staff",
          value: formatNumber(Number(stats.totalTeachers || 0) + Number(stats.totalSupportStaff || 0)),
          sub: staffBreakdownSub(stats, data)
        },
        { tone: "violet", icon: "📊", title: "Pass Rate", value: "—", sub: photoPassRateTermsSub(data) },
        {
          tone: "gold",
          icon: "📅",
          title: "Attendance (Avg)",
          value: `${formatNumber(Math.round(attendance * 10) / 10)}%`,
          sub: attSub,
          spark: true
        },
        {
          tone: "cyan",
          icon: "🏫",
          title: "Institutions",
          value: formatNumber(
            scope === "enterprise"
              ? overview.totalInstitutions || 0
              : (data.institutionPickerOptions || []).length
          ),
          sub: scope === "moe" ? "Registered schools" : "Active tenants"
        }
      );
    }

    return `<div class="dash-photo-kpi-row dash-photo-kpi-row--compact-line dash-photo-kpi-row--${escapeHtmlAttribute(scope)}" role="list">
      ${cards
        .map(
          (c) => `<article class="dash-photo-kpi dash-photo-kpi--${escapeHtmlAttribute(c.tone)}${c.compact ? " dash-photo-kpi--compact" : ""}${c.spark ? " dash-photo-kpi--with-spark" : ""}" role="listitem">
            <div class="dash-photo-kpi__body">
              <h4>${escapeHtml(c.title)}</h4>
              <p class="dash-photo-kpi__value">${escapeHtml(String(c.value))}</p>
              <span class="dash-photo-kpi__sub">${escapeHtml(c.sub)}</span>
            </div>
            ${
              c.spark
                ? `<div class="dash-photo-kpi__spark" aria-hidden="true"><canvas data-photo-kpi-spark="${escapeHtmlAttribute(c.tone)}"></canvas></div>`
                : ""
            }
          </article>`
        )
        .join("")}
    </div>`;
  }

  function widgetAllowed(widgetKey) {
    if (typeof root.isDashboardWidgetVisible === "function") {
      return root.isDashboardWidgetVisible(widgetKey);
    }
    return true;
  }

  function renderAnalyticsEmpty(title, message, moduleId, ctaLabel, optionsJson = "") {
    const opts = optionsJson ? ` data-dash-open-options='${escapeHtmlAttribute(optionsJson)}'` : "";
    return `<div class="dash-analytics-empty" role="status">
      <p class="dash-analytics-empty__title">${escapeHtml(title)}</p>
      <p class="dash-analytics-empty__msg">${escapeHtml(message)}</p>
      ${
        moduleId
          ? `<button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-dash-open-module="${escapeHtmlAttribute(moduleId)}"${opts}>${escapeHtml(ctaLabel || "Open module")}</button>`
          : ""
      }
    </div>`;
  }

  function wireAnalyticsEmptyCtas(root) {
    if (!root) return;
    root.querySelectorAll("[data-dash-open-module]").forEach((btn) => {
      if (btn.dataset.dashOpenWired === "1") return;
      btn.dataset.dashOpenWired = "1";
      btn.addEventListener("click", () => {
        const mod = btn.getAttribute("data-dash-open-module");
        let opts = {};
        try {
          opts = JSON.parse(btn.getAttribute("data-dash-open-options") || "{}");
        } catch (_) {
          opts = {};
        }
        if (mod && typeof root.openModule === "function") root.openModule(mod, opts);
      });
    });
  }

  function hasHeatmapAttendanceData(data = {}) {
    const weekly = data.weeklyAttendanceHeatmap;
    if (weekly && Array.isArray(weekly.grades) && weekly.grades.length) {
      return weekly.grades.some((row) => (row.cells || []).some((c) => Number(c || 0) > 0));
    }
    const matrix = data.dailyAttendanceMatrix || {};
    const gradeRows = Array.isArray(matrix.grades) ? matrix.grades : [];
    return gradeRows.some((row) => Number(row.present || 0) + Number(row.absent || 0) > 0);
  }

  function hasEnrollmentTrendData(data = {}, stats = {}) {
    const terms = data.performanceTrendByTerm || [];
    if (terms.length >= 2) return true;
    return Number(stats.totalLearners || 0) > 0;
  }

  function hasGradePopulationData(data = {}) {
    const cells =
      typeof buildGradePopulationLegendCells === "function" ? buildGradePopulationLegendCells(data) : [];
    return cells.some((c) => {
      const text = String(c.sublines?.[0]?.text || "");
      return /\d/.test(text) && !/^0\s*M0\s*F0/i.test(text);
    });
  }

  function renderMatrixTable(stats, scope, data = {}) {
    const matrixScope = scope === "tsc" ? "tsc" : scope === "moe" ? "moe" : "institution";
    let items =
      typeof buildEnterpriseMixItems === "function" ? buildEnterpriseMixItems(stats, matrixScope) : [];
    if (scope === "moe") {
      items = items.filter((item) => MOE_MATRIX_KEYS.has(item.key));
    }
    if (!items.length) {
      return renderAnalyticsEmpty(
        "No institution matrix data",
        "Mark daily learner attendance in the Learner Daily Register, then press Process on the matrix toolbar.",
        "learner-daily-register",
        "Open Learner Daily Register",
        '{"attendanceType":"Learner"}'
      );
    }
    const hasDay =
      typeof data !== "undefined" && data && data.matrixHasData === false
        ? false
        : true;
    if (!hasDay && window.dashboardMatrixDate) {
      return renderAnalyticsEmpty(
        "No data for this date",
        "No attendance was recorded for the selected day. Open the register and capture marks, then Process again.",
        "learner-daily-register",
        "Upload attendance data",
        '{"attendanceType":"Learner"}'
      );
    }
    return `<div class="dash-photo-matrix-wrap">
      <table class="dash-photo-matrix-table">
        <thead><tr><th>Metric</th><th>Total</th><th>Today</th></tr></thead>
        <tbody>
          ${items
            .slice(0, scope === "moe" ? 14 : 12)
            .map((item) => {
              const short =
                typeof abbrevMatrixLegendLabel === "function"
                  ? abbrevMatrixLegendLabel(item.label, item.key)
                  : String(item.label || "").slice(0, 18);
              const val = String(item.value ?? 0);
              return `<tr title="${escapeHtmlAttribute(item.label || "")}">
                <td>${escapeHtml(short)}</td><td>${escapeHtml(val)}</td><td>${escapeHtml(val)}</td>
              </tr>`;
            })
            .join("")}
        </tbody>
      </table>
    </div>`;
  }

  function renderStaffList(stats, data) {
    const payload = typeof buildStaffDonutPayload === "function" ? buildStaffDonutPayload(stats, data) : { legend: [] };
    return `<ul class="dash-photo-staff-list">
      ${(payload.legend || [])
        .slice(0, 10)
        .map(
          (row) => `<li><span class="dash-photo-staff-list__dot" style="background:${escapeHtmlAttribute(row.color || "#22d3ee")}"></span>
            <span class="dash-photo-staff-list__label">${escapeHtml(String(row.label || "").slice(0, 22))}</span>
            <strong>${escapeHtml(row.detail || "0")}</strong></li>`
        )
        .join("")}
    </ul>`;
  }

  function renderGradeLegendList(data) {
    const cells =
      typeof buildGradePopulationLegendCells === "function" ? buildGradePopulationLegendCells(data) : [];
    return `<div class="dash-photo-grade-list">
      ${cells
        .map((cell) => {
          const label =
            typeof legendLabelHtml === "function" ? legendLabelHtml(cell.label) : escapeHtml(cell.label || "-");
          const stat = cell.sublines?.[0]?.text || "0 M0 F0";
          return `<div class="dash-photo-grade-item" title="${escapeHtmlAttribute(cell.title || cell.label || "")}">
            <span class="dash-photo-grade-item__swatch" style="background:${escapeHtmlAttribute(cell.color || "#22d3ee")}"></span>
            <span class="dash-photo-grade-item__label">${label}</span>
            <span class="dash-photo-grade-item__stat">${escapeHtml(stat)}</span>
          </div>`;
        })
        .join("")}
    </div>`;
  }

  function renderLearningAreaList(data) {
    const items = typeof buildTeacherLearningAreaItems === "function" ? buildTeacherLearningAreaItems(data) : [];
    return `<div class="dash-photo-area-list">
      ${items
        .map((item, i) => {
          const short =
            typeof abbrevDashboardLearningArea === "function"
              ? abbrevDashboardLearningArea(item.label)
              : String(item.label || "").slice(0, 12);
          return `<span class="dash-photo-area-item" title="${escapeHtmlAttribute(item.label || "")}">
            <i style="background:${escapeHtmlAttribute(item.color || chartColorMockup(i))}"></i>
            ${escapeHtml(short)} <b>${formatNumber(item.value ?? 0)}</b>
          </span>`;
        })
        .join("")}
    </div>`;
  }

  function renderMisconductPhotoSummary(data) {
    const summary = data.gradeMisconductSummary || {};
    const total = Number(summary.totalIncidents || 0);
    return `<div class="dash-photo-mis-summary">
      <div class="dash-photo-mis-stat"><span>Total</span><strong>${formatNumber(total)}</strong></div>
      <div class="dash-photo-mis-stat"><span>Open</span><strong>${formatNumber(Math.ceil(total * 0.32))}</strong></div>
      <div class="dash-photo-mis-stat"><span>Investigating</span><strong>${formatNumber(Math.ceil(total * 0.21))}</strong></div>
      <div class="dash-photo-mis-stat"><span>Resolved</span><strong>${formatNumber(Math.max(0, total - Math.ceil(total * 0.53)))}</strong></div>
    </div>`;
  }

  function renderHeatmapGrid(data) {
    if (!hasHeatmapAttendanceData(data)) {
      return renderAnalyticsEmpty(
        "No attendance heatmap data",
        "Capture daily learner attendance first. Data is built from the Learner Daily Register.",
        "learner-daily-register",
        "Upload attendance data",
        '{"attendanceType":"Learner"}'
      );
    }
    const weekly = data.weeklyAttendanceHeatmap;
    if (weekly && Array.isArray(weekly.grades) && weekly.grades.length) {
      const days = Array.isArray(weekly.days) && weekly.days.length ? weekly.days : PHOTO_DAYS;
      return `<div class="dash-photo-heatmap" data-heatmap-grid>
        <div class="dash-photo-heatmap__head"><span></span>${days.map((d) => `<span>${escapeHtml(String(d))}</span>`).join("")}</div>
        ${weekly.grades
          .map((row) => {
            const cells = (row.cells || []).map((pct) => {
              const p = Number(pct || 0);
              const tone = p >= 90 ? "hi" : p >= 70 ? "mid" : p > 0 ? "lo" : "zero";
              return `<span class="dash-photo-heatmap__cell dash-photo-heatmap__cell--${tone}" title="${p}%"></span>`;
            }).join("");
            const label =
              typeof legendLabelHtml === "function" ? legendLabelHtml(row.grade) : escapeHtml(row.grade || "-");
            return `<div class="dash-photo-heatmap__row"><span class="dash-photo-heatmap__grade">${label}</span>${cells}</div>`;
          })
          .join("")}
      </div>`;
    }
    const matrix = data.dailyAttendanceMatrix || {};
    const gradeRows = Array.isArray(matrix.grades) && matrix.grades.length ? matrix.grades : [];
    const ladder =
      typeof INSTITUTION_GRADE_LADDER !== "undefined"
        ? INSTITUTION_GRADE_LADDER.slice(0, 12)
        : gradeRows.map((r) => r.grade);
    const byKey = new Map(
      gradeRows.map((r) => [
        typeof normalizeGradeKey === "function" ? normalizeGradeKey(r.grade) : r.grade,
        r
      ])
    );
    return `<div class="dash-photo-heatmap">
      <div class="dash-photo-heatmap__head"><span></span>${PHOTO_DAYS.map((d) => `<span>${d}</span>`).join("")}</div>
      ${ladder
        .map((grade) => {
          const key = typeof normalizeGradeKey === "function" ? normalizeGradeKey(grade) : grade;
          const row = byKey.get(key) || { present: 0, absent: 0 };
          const present = Number(row.present || 0);
          const absent = Number(row.absent || 0);
          const pct = present / (present + absent || 1);
          const cells = PHOTO_DAYS.map(() => {
            const tone = pct >= 0.9 ? "hi" : pct >= 0.7 ? "mid" : pct > 0 ? "lo" : "zero";
            return `<span class="dash-photo-heatmap__cell dash-photo-heatmap__cell--${tone}"></span>`;
          }).join("");
          const label =
            typeof legendLabelHtml === "function" ? legendLabelHtml(grade) : escapeHtml(grade);
          return `<div class="dash-photo-heatmap__row"><span class="dash-photo-heatmap__grade">${label}</span>${cells}</div>`;
        })
        .join("")}
    </div>`;
  }

  function renderRecentCasesTable(rows) {
    const list = Array.isArray(rows) ? rows.slice(0, 5) : [];
    if (!list.length) return '<p class="dash-photo-empty">No recent cases.</p>';
    return `<table class="dash-photo-cases-table">
      <thead><tr><th>ID</th><th>Type</th><th>Student</th><th>Status</th><th>Date</th></tr></thead>
      <tbody>${list
        .map((row) => {
          const status = String(row.status || "open").toLowerCase();
          const cls =
            status === "resolved" ? "resolved" : status.includes("invest") ? "investigating" : "open";
          return `<tr>
            <td>${escapeHtml(String(row.id || row.incident_id || "-"))}</td>
            <td>${escapeHtml(String(row.offence_name || row.offence || "Misconduct").slice(0, 14))}</td>
            <td>${escapeHtml(String(row.learner_name || "-").slice(0, 16))}</td>
            <td><span class="dash-photo-case-status dash-photo-case-status--${cls}">${escapeHtml(status)}</span></td>
            <td>${escapeHtml(String(row.incident_date || "").slice(0, 10))}</td>
          </tr>`;
        })
        .join("")}</tbody>
    </table>`;
  }

  function renderKenyaCountyMapPanel(data = {}) {
    const rows = Array.isArray(data.institutionsByCounty) ? data.institutionsByCounty : [];
    if (!rows.length) {
      return panel(
        "Kenya map analytics",
        `<p class="dash-photo-empty">County institution breakdown appears when enterprise summary includes <code>institutionsByCounty</code> (SSD scope).</p>`,
        "dash-photo-panel--kenya-map dashboard-analytics-panel--light"
      );
    }
    const maxTotal = Math.max(
      1,
      ...rows.map((c) => Number(c.P || 0) + Number(c.JS || 0) + Number(c.SS || 0) + Number(c.CMS || 0))
    );
    return panel(
      "Kenya institutions by county",
      `<div class="imis-kenya-map" data-kenya-map>
        <p class="imis-kenya-map__hint">Click a county for P · JS · SS · CMS counts.</p>
        <div class="imis-kenya-map__grid" role="list">
          ${rows
            .map((c, index) => {
              const total =
                Number(c.P || 0) + Number(c.JS || 0) + Number(c.SS || 0) + Number(c.CMS || 0);
              const intensity = (total / maxTotal).toFixed(2);
              const name = c.county || c.name || "—";
              return `<button type="button" class="imis-kenya-map__cell" role="listitem"
                data-kenya-county-idx="${index}"
                style="--kenya-intensity:${escapeHtmlAttribute(intensity)}"
                title="${escapeHtmlAttribute(name)} — ${formatNumber(total)} institutions">
                <span class="imis-kenya-map__name">${escapeHtml(name)}</span>
                <span class="imis-kenya-map__total">${formatNumber(total)}</span>
              </button>`;
            })
            .join("")}
        </div>
        <div class="imis-kenya-map__detail" data-kenya-detail aria-live="polite">
          <p class="imis-kenya-map__detail-title">Select a county</p>
          <dl class="imis-kenya-map__detail-dl">
            <dt>Primary (P)</dt><dd data-kenya-p>—</dd>
            <dt>Junior (JS)</dt><dd data-kenya-js>—</dd>
            <dt>Senior (SS)</dt><dd data-kenya-ss>—</dd>
            <dt>CMS</dt><dd data-kenya-cms>—</dd>
          </dl>
        </div>
      </div>`,
      "dash-photo-panel--kenya-map dashboard-analytics-panel--light"
    );
  }

  function wireKenyaCountyMap(panel, data = {}) {
    const host = panel?.querySelector("[data-kenya-map]");
    if (!host || host.dataset.kenyaWired === "1") return;
    host.dataset.kenyaWired = "1";
    const rows = Array.isArray(data.institutionsByCounty) ? data.institutionsByCounty : [];
    const detail = host.querySelector("[data-kenya-detail]");
    host.querySelectorAll("[data-kenya-county-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-kenya-county-idx") || 0);
        const row = rows[idx];
        if (!row || !detail) return;
        host.querySelectorAll(".imis-kenya-map__cell").forEach((c) => c.classList.remove("is-selected"));
        btn.classList.add("is-selected");
        detail.querySelector(".imis-kenya-map__detail-title").textContent = row.county || row.name || "County";
        detail.querySelector("[data-kenya-p]").textContent = formatNumber(row.P || 0);
        detail.querySelector("[data-kenya-js]").textContent = formatNumber(row.JS || 0);
        detail.querySelector("[data-kenya-ss]").textContent = formatNumber(row.SS || 0);
        detail.querySelector("[data-kenya-cms]").textContent = formatNumber(row.CMS || 0);
        detail.hidden = false;
      });
    });
  }

  function enterprisePickerHtml(data) {
    const options = Array.isArray(data.institutionPickerOptions) ? data.institutionPickerOptions : [];
    const opts = options
      .map((row) => {
        const id = Number(row.institution_id || row.id || 0);
        const label = row.institution_name || row.name || row.institution_code || `Institution ${id}`;
        return `<option value="${id}">${escapeHtml(label)}</option>`;
      })
      .join("");
    return `<div class="dashboard-enterprise-matrix-controls dash-photo-matrix-picker">
      <label for="enterpriseMatrixInstitution">Select institution</label>
      <select id="enterpriseMatrixInstitution" class="dash-institution-picker" aria-label="Institution for matrix">
        <option value="">Choose an institution…</option>${opts}
      </select>
    </div>`;
  }

  function renderPhotoQuickActionsRow(scope) {
    const actionsByScope = {
      institution: [
        { label: "Register learner", module: "admission", options: { admissionFocus: "bio" } },
        { label: "Register staff", module: "management-teachers" },
        { label: "Enter marks", module: "academic-marks" },
        { label: "Take attendance", module: "attendance" },
        { label: "Create exam", module: "academic-exams" },
        { label: "Generate report", module: "academic-reports" },
        { label: "Send SMS", module: "communication-announcements" },
        { label: "Issue receipt", module: "finance-fee-payments" },
        { label: "Create timetable", module: "timetable-hub", options: { timetableView: "class" } }
      ],
      enterprise: [
        { label: "Institutions", module: "system-registry" },
        { label: "Users", module: "system-users-directory" },
        { label: "Security", module: "enterprise-security" },
        { label: "Registration", module: "enterprise-registration" },
        { label: "Reports", module: "academic-reports" },
        { label: "Communication", module: "communication-announcements" }
      ],
      moe: [
        { label: "Ministry matrix", module: "dashboard-moe" },
        { label: "Enrollment trends", module: "dashboard-moe" },
        { label: "Reports", module: "academic-reports" }
      ],
      tsc: [
        { label: "Teacher matrix", module: "dashboard-tsc" },
        { label: "Learning areas", module: "dashboard-tsc" },
        { label: "Professional docs", module: "teacher-professional" }
      ]
    };
    const actions = actionsByScope[scope] || actionsByScope.institution;
    return `<div class="dash-photo-row dash-photo-row--quick-actions dash-photo-row--single">
      ${panel(
        "Quick Actions",
        `<div class="dash-photo-quick-actions" role="toolbar" aria-label="Dashboard quick actions">
          ${actions
            .map((a) => {
              const opts = a.options ? ` data-dash-open-options='${escapeHtmlAttribute(JSON.stringify(a.options))}'` : "";
              return `<button type="button" class="dash-photo-quick-actions__btn" data-dash-open-module="${escapeHtmlAttribute(a.module)}"${opts}>${escapeHtml(a.label)}</button>`;
            })
            .join("")}
        </div>`,
        "dash-photo-panel--quick-actions"
      )}
    </div>`;
  }

  function renderPhotoCommunicationCenter(data = {}, scope) {
    if (scope !== "institution" && scope !== "enterprise") return "";
    const feed = Array.isArray(data.dashboard_feed) ? data.dashboard_feed : [];
    const announcements = Array.isArray(data.activeAnnouncements) ? data.activeAnnouncements : [];
    const items = feed.slice(0, 3).map((row) => ({
      title: row.title || "Notice",
      detail: String(row.message || row.body || "").slice(0, 80)
    }));
    if (!items.length && announcements.length) {
      announcements.slice(0, 3).forEach((row) => {
        items.push({ title: row.title || "Announcement", detail: String(row.body || row.message || "").slice(0, 80) });
      });
    }
    const listHtml = items.length
      ? `<ul class="dash-photo-comm-center__list">${items
          .map(
            (item) => `<li class="dash-photo-comm-center__item">
              <strong>${escapeHtml(item.title)}</strong>
              <span>${escapeHtml(item.detail || "—")}</span>
            </li>`
          )
          .join("")}</ul>`
      : `<p class="dash-analytics-empty__msg">Recent SMS, email, and announcement activity will appear here.</p>`;
    return `<div class="dash-photo-row dash-photo-row--comm dash-photo-row--single">
      ${panel(
        "Communication center",
        `<div class="dash-photo-comm-center">
          ${listHtml}
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm dash-photo-comm-center__link" data-dash-open-module="communication-announcements">Open Communication module</button>
        </div>`,
        "dash-photo-panel--comm"
      )}
    </div>`;
  }

  function renderPhotoDashboardGrid(stats, data, scope) {
    const cfg = layoutFor(scope);
    const parts = [];

    const composerFooter =
      typeof renderDashboardAnnouncementComposer === "function"
        ? renderDashboardAnnouncementComposer(data, scope === "tsc" ? "moe" : scope)
        : "";

    if (scope === "tsc") {
      parts.push(`<div class="dash-photo-row dash-photo-row--tsc-main">
        ${panel(
          "Teachers Population",
          `<div class="dash-photo-split">
            ${donutSlot("teachers", "lg")}
            <div class="dash-photo-split__main">${renderTscTeachersList(stats, data)}</div>
          </div>`
        )}
        ${renderPhotoTeacherAreasPanel(data)}
      </div>`);
      parts.push(`<div class="dash-photo-row dash-photo-row--single">
        ${panel(
          cfg.matrixTitle,
          `<div class="dash-photo-split dash-photo-split--matrix">
            ${donutSlot("matrix", "lg")}
            <div class="dash-photo-split__main">${renderMatrixTable(stats, scope, data)}</div>
          </div>`,
          "dash-photo-panel--full"
        )}
      </div>`);
    } else {
      parts.push(renderPhotoHeroRow(stats, data, scope));
      parts.push(renderPhotoStatsDonutRow(stats, data, scope));
      if (cfg.enrollment && widgetAllowed("dashboard-enrollment-trends")) {
        const enrollmentBody = hasEnrollmentTrendData(data, stats)
          ? `<div class="dash-photo-chart-box dash-photo-chart-box--tall"><canvas data-photo-canvas="enrollment-trend"></canvas></div>`
          : renderAnalyticsEmpty(
              "No enrollment trend data",
              "Register learners under Admission → Learners Registration (or bulk upload) to populate enrollment charts.",
              "admission",
              "Upload learner data",
              '{"admissionFocus":"bio"}'
            );
        const gradeBody = hasGradePopulationData(data)
          ? `<div class="dash-photo-grade-block">
              ${donutSlot(cfg.donutPopulation, "lg")}
              <div class="dash-photo-chart-box dash-photo-chart-box--mid"><canvas data-photo-canvas="grade-bars"></canvas></div>
              ${renderGradeLegendList(data)}
            </div>`
          : renderAnalyticsEmpty(
              "No learners by grade/form",
              "Add learners with grade and stream in Admission. Charts update after registration data exists.",
              "admission",
              "Upload learner registrations",
              '{"admissionFocus":"bio"}'
            );
        parts.push(`<div class="dash-photo-row dash-photo-row--trend-grade">
          ${panel("Learner Enrollment Trends", enrollmentBody, "dash-photo-panel--wide")}
          ${panel(cfg.gradeTitle, gradeBody, "dash-photo-panel--wide")}
        </div>`);
      }

      if (widgetAllowed("dashboard-institution-matrix")) {
        parts.push(`<div class="dash-photo-row dash-photo-row--matrix-only">
          ${panel(
            cfg.matrixTitle,
            `<div class="dash-photo-split dash-photo-split--matrix">
              ${donutSlot("matrix", "lg")}
              <div class="dash-photo-split__main">
                ${scope === "enterprise" ? enterprisePickerHtml(data) : ""}
                ${scope === "institution" || scope === "moe" ? renderMatrixDateControls(scope) : ""}
                <div data-matrix-result>${renderMatrixTable(stats, scope, data)}</div>
              </div>
            </div>`,
            "dash-photo-panel--matrix"
          )}
        </div>`);
      }

      const staffTeacherRow = [];
      if (cfg.staff) staffTeacherRow.push(renderPhotoStaffOverviewPanel(stats, data));
      if (cfg.teacherAreas) staffTeacherRow.push(renderPhotoTeacherAreasPanel(data));
      if (staffTeacherRow.length) {
        parts.push(
          `<div class="dash-photo-row dash-photo-row--staff-teacher dash-photo-row--count-${staffTeacherRow.length}">${staffTeacherRow.join("")}</div>`
        );
      }

      if (cfg.misconduct) {
        parts.push(`<div class="dash-photo-row dash-photo-row--misconduct">
          ${panel(
            "Misconduct & Discipline Track",
            `${renderMisconductPhotoSummary(data)}
             <div class="dash-photo-misconduct-host" data-misconduct-panel data-misconduct-host="summary">${
               typeof renderMisconductTrackPanel === "function" ? renderMisconductTrackPanel(data) : ""
             }</div>`,
            "dash-photo-panel--misconduct"
          )}
          ${panel(
            "Recent Cases",
            `<div data-photo-recent-cases>${renderRecentCasesTable([])}</div>`,
            "dash-photo-panel--cases"
          )}
        </div>`);
      }

      const perfRow = [];
      if (cfg.heatmap && widgetAllowed("dashboard-attendance-heatmap")) {
        perfRow.push(
          panel(
            "Attendance Heatmap",
            `${renderHeatmapControls()}<div data-heatmap-result>${renderHeatmapGrid(data)}</div>`,
            "dash-photo-panel--heatmap"
          )
        );
      }
      if (cfg.assessment && widgetAllowed("dashboard-performance")) {
        if (scope === "institution") {
          parts.push(
            `<div class="dash-photo-row dash-photo-row--perf-inline">
              ${panel("Performance", renderPhotoPerformanceBlock(scope, data), "dash-photo-panel--assessment dash-photo-panel--perf-inline")}
            </div>`
          );
        } else {
          perfRow.push(
            panel("Assessment Performance", renderPhotoPerformanceBlock(scope, data), "dash-photo-panel--assessment")
          );
        }
      }
      if (scope === "institution") {
        parts.push(`<div class="dash-photo-row dash-photo-row--finance-charts dash-photo-row--attendance-snap">
          ${panel(
            "Learner attendance snapshot",
            `<div class="dash-photo-chart-box dash-photo-chart-box--mid"><canvas data-photo-canvas="attendance-snapshot-bars"></canvas></div>`,
            "dash-photo-panel--attendance-snap"
          )}
        </div>`);
      }
      if (perfRow.length) {
        parts.push(
          `<div class="dash-photo-row dash-photo-row--perf dash-photo-row--count-${perfRow.length}">${perfRow.join("")}</div>`
        );
      }
    }

    if (scope === "enterprise") {
      parts.push(`<div class="dash-photo-row dash-photo-row--kenya-map">${renderKenyaCountyMapPanel(data)}</div>`);
    }
    if (scope === "institution" || scope === "enterprise") {
      const comm = renderPhotoCommunicationCenter(data, scope);
      if (comm) parts.push(comm);
    }

    if (composerFooter && ["enterprise", "moe", "tsc", "institution"].includes(scope)) {
      parts.push(`<div class="dash-photo-footer dash-photo-footer--composer">${composerFooter}</div>`);
    }

    return `<div class="dash-photo-layout" data-photo-scope="${escapeHtmlAttribute(scope)}">${parts.join("")}</div>`;
  }

  function buildEnrollmentTrendConfig(data, stats) {
    const terms = data.performanceTrendByTerm || [];
    if (terms.length >= 2) {
      const opts = photoChartTheme();
      return {
        type: "line",
        data: {
          labels: terms.map((t) => String(t.term || "-")),
          datasets: [
            {
              label: "Mean score",
              data: terms.map((t) => Number(t.meanScore ?? t.mean_score ?? 0)),
              borderColor: "#22d3ee",
              backgroundColor: "rgba(34, 211, 238, 0.1)",
              fill: true,
              tension: 0.35,
              borderWidth: 2,
              pointRadius: 2
            }
          ]
        },
        options: opts
      };
    }
    const labels = ["W1", "W2", "W3", "W4"];
    const total = Number(stats.totalLearners || 0);
    const active = Number(stats.totalActiveLearners || 0);
    const deceased = Number(stats.totalDeceased || 0);
    const transferred = Number(stats.totalTransferred || 0);
    const opts = photoChartTheme();
    return {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Enrolled",
            data: labels.map(() => total),
            borderColor: "#22d3ee",
            backgroundColor: "rgba(34, 211, 238, 0.2)",
            fill: true,
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 2
          },
          {
            label: "Active",
            data: labels.map(() => active),
            borderColor: "#34d399",
            backgroundColor: "rgba(52, 211, 153, 0.15)",
            fill: true,
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 2
          },
          {
            label: "Deceased",
            data: labels.map(() => deceased),
            borderColor: "#64748b",
            backgroundColor: "rgba(100, 116, 139, 0.12)",
            fill: true,
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 2
          },
          {
            label: "Transferred",
            data: labels.map(() => transferred),
            borderColor: "#f97316",
            backgroundColor: "rgba(249, 115, 22, 0.15)",
            fill: true,
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 2
          }
        ]
      },
      options: opts
    };
  }

  function buildGradeBarsConfig(data, scope) {
    if (scope === "tsc") {
      const items =
        typeof buildTeacherLearningAreaItems === "function" ? buildTeacherLearningAreaItems(data) : [];
      const labels = items.map((i) => String(i.label || "").slice(0, 14));
      const opts = photoChartTheme();
      opts.plugins.legend.display = false;
      opts.scales.x.ticks.maxRotation = 45;
      return {
        type: "bar",
        data: {
          labels: labels.length ? labels : ["General"],
          datasets: [{ label: "Teachers", data: items.map((i) => Number(i.value || 0)), backgroundColor: "#a78bfa" }]
        },
        options: opts
      };
    }
    const ladder =
      typeof mapLearnersToGradeGenderLadder === "function"
        ? mapLearnersToGradeGenderLadder(data.learnersByGradeGender || data.learnersByGrade || [])
        : [];
    const labels = ladder.map((r) => {
      const raw = String(r.grade || "");
      const gm = raw.match(/^Grade\s+(\d{1,2})$/i);
      if (gm) return `Grade\n${gm[1]}`;
      const fm = raw.match(/^Form\s+(\d)$/i);
      if (fm) return `Form\n${fm[1]}`;
      return raw.length > 10 ? raw.slice(0, 9) + "…" : raw;
    });
    const males = ladder.map((r) => Number(r.male || 0));
    const females = ladder.map((r) => Number(r.female || 0));
    const opts = photoChartTheme();
    opts.plugins.legend.display = true;
    opts.plugins.legend.position = "top";
    opts.scales.x.ticks.font = { size: 7 };
    opts.scales.x.ticks.lineHeight = 1.1;
    return {
      type: "bar",
      data: {
        labels,
        datasets: [
          { label: "Male", data: males, backgroundColor: "#3b82f6", borderRadius: 2 },
          { label: "Female", data: females, backgroundColor: "#ec4899", borderRadius: 2 }
        ]
      },
      options: opts
    };
  }

  function buildAssessmentBarsConfig(data) {
    const examRows = (data.performanceByExam || []).slice(0, 8);
    const labels = examRows.map((r) => String(r.learning_area || r.subject || "General").slice(0, 14));
    const school = examRows.map((r) => Number(r.meanScore ?? r.mean_score ?? 0));
    const opts = photoChartTheme();
    return {
      type: "bar",
      data: {
        labels: labels.length ? labels : ["English", "Kiswahili", "Maths", "Science"],
        datasets: [
          { label: "School Avg", data: school.length ? school : [0, 0, 0, 0], backgroundColor: "#22d3ee", borderRadius: 3 },
          {
            label: "National Avg",
            data: (school.length ? school : [0, 0, 0, 0]).map((v) => Math.max(0, v - 5)),
            backgroundColor: "#64748b",
            borderRadius: 3
          }
        ]
      },
      options: opts
    };
  }

  function paintScopeDonuts(panel, stats, data, scope) {
    if (!panel || typeof paintDonutHost !== "function") return;
    const matrixScope = scope === "tsc" ? "tsc" : scope === "moe" ? "moe" : "institution";
    const map = {
      population: () => {
        if (scope === "enterprise" && typeof buildEnterprisePopulationDonutPayload === "function") {
          return buildEnterprisePopulationDonutPayload(data);
        }
        return typeof buildPopulationDonutPayload === "function"
          ? buildPopulationDonutPayload(data)
          : { segments: [], legend: [] };
      },
      staff: () => buildPhotoStaffDonutPayload(stats, data),
      matrix: () =>
        typeof buildMatrixDonutPayload === "function"
          ? buildMatrixDonutPayload(stats, matrixScope)
          : { segments: [], legend: [] },
      "teacher-areas": () => buildPhotoTeacherAreasDonutPayload(data),
      teachers: () =>
        typeof buildTeachersPopulationDonutPayload === "function"
          ? buildTeachersPopulationDonutPayload(stats, data)
          : { segments: [], legend: [] },
      "overall-stats": () => buildOverallStatsDonutPayload(stats)
    };
    Object.keys(map).forEach((key) => {
      if (panel.querySelector(`[data-donut-host="${key}"]`)) {
        paintDonutHost(panel, key, map[key]);
      }
    });
  }

  function buildKpiSparkConfig(data, stats) {
    const series = buildWeeklyAttendanceSeries(data, stats);
    return {
      type: "line",
      data: {
        labels: series.labels,
        datasets: [
          {
            data: series.presentPct,
            borderColor: "#fbbf24",
            backgroundColor: "rgba(251, 191, 36, 0.15)",
            fill: true,
            tension: 0.45,
            borderWidth: 1.5,
            pointRadius: 0
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: {
          x: { display: false },
          y: { display: false, min: 0, max: 100 }
        }
      }
    };
  }

  function buildFeeCollectionTrendConfig(data) {
    const fee = data.feeCollectionSummary || {};
    const recent = Array.isArray(fee.recentPayments) ? fee.recentPayments.slice(0, 8) : [];
    const labels = recent.length
      ? recent.map((_, i) => `P${i + 1}`)
      : ["Today", "Month", "Year"];
    const values = recent.length
      ? recent.map((r) => Number(r.amount_paid || r.amount || 0))
      : [Number(fee.todayTotal || 0), Number(fee.monthTotal || 0), Number(fee.yearTotal || 0)];
    const opts = photoChartTheme();
    opts.plugins.legend.display = false;
    return {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Collected",
            data: values,
            borderColor: "#059669",
            backgroundColor: "rgba(5, 150, 105, 0.15)",
            fill: true,
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 2
          }
        ]
      },
      options: opts
    };
  }

  function buildAttendanceSnapshotConfig(stats) {
    const opts = photoChartTheme();
    opts.plugins.legend.display = false;
    return {
      type: "bar",
      data: {
        labels: ["Present", "Absent", "Late"],
        datasets: [
          {
            label: "Today",
            data: [
              Number(stats.totalPresent || 0),
              Number(stats.totalAbsent || 0),
              Number(stats.totalLate || 0)
            ],
            backgroundColor: ["#22c55e", "#ef4444", "#f59e0b"],
            borderRadius: 4
          }
        ]
      },
      options: opts
    };
  }

  function paintPhotoDashboardCharts(panel, stats, data, scope) {
    if (!panel) return;
    paintScopeDonuts(panel, stats, data, scope);
    if (scope === "enterprise" && typeof wireEnterpriseMatrixSelect === "function") {
      wireEnterpriseMatrixSelect(panel, data);
    }
    const areaCanvas = panel.querySelector('[data-photo-canvas="live-attendance-area"]');
    if (areaCanvas) {
      mountPhotoChart(areaCanvas, buildLiveAttendanceAreaConfig(data, stats));
    }
    const participationCanvas = panel.querySelector('[data-photo-canvas="participation-bars"]');
    if (participationCanvas) {
      mountPhotoChart(participationCanvas, buildParticipationBarsConfig(stats, data, scope));
    }
    panel.querySelectorAll("[data-photo-kpi-spark]").forEach((canvas) => {
      mountPhotoChart(canvas, buildKpiSparkConfig(data, stats));
    });
    const trendCanvas = panel.querySelector('[data-photo-canvas="enrollment-trend"]');
    if (trendCanvas && hasEnrollmentTrendData(data, stats)) {
      mountPhotoChart(trendCanvas, buildEnrollmentTrendConfig(data, stats));
    }
    const gradeCanvas = panel.querySelector('[data-photo-canvas="grade-bars"]');
    if (gradeCanvas && hasGradePopulationData(data)) {
      mountPhotoChart(gradeCanvas, buildGradeBarsConfig(data, scope));
    }
    const staffBars = panel.querySelector('[data-photo-canvas="staff-bars"]');
    if (staffBars) mountPhotoChart(staffBars, buildStaffBarsConfig(stats, data));
    const areaBars = panel.querySelector('[data-photo-canvas="teacher-areas-bars"]');
    if (areaBars) mountPhotoChart(areaBars, buildTeacherAreasBarsConfig(data));
    wireAnalyticsEmptyCtas(panel);
    const tscCanvas = panel.querySelector('[data-photo-canvas="tsc-areas"]');
    if (tscCanvas) mountPhotoChart(tscCanvas, buildGradeBarsConfig(data, "tsc"));
    const feeCanvas = panel.querySelector('[data-photo-canvas="fee-collection-trend"]');
    if (feeCanvas) mountPhotoChart(feeCanvas, buildFeeCollectionTrendConfig(data));
    const attSnapCanvas = panel.querySelector('[data-photo-canvas="attendance-snapshot-bars"]');
    if (attSnapCanvas) mountPhotoChart(attSnapCanvas, buildAttendanceSnapshotConfig(stats));
    if (scope === "enterprise" && window.IMIS_PHASE2_MONITOR) {
      window.IMIS_PHASE2_MONITOR.mountForEnterpriseDashboard(panel);
    }
  }

  async function loadRecentCases(panel, scope) {
    const host = panel?.querySelector("[data-photo-recent-cases]");
    if (!host || !layoutFor(scope).recentCases) return;
    try {
      const inst =
        Number(window.dashboardInstitutionOverride || 0) ||
        Number(window.dashboardSummaryInstitutionId || 0) ||
        0;
      if (!inst && scope === "moe") {
        host.innerHTML = '<p class="dash-photo-empty">Select an institution for recent cases.</p>';
        return;
      }
      if (!inst) {
        host.innerHTML = '<p class="dash-photo-empty">No institution context for cases.</p>';
        return;
      }
      const rows = await request(`/api/misconduct/incidents?institution_id=${inst}&limit=5`);
      host.innerHTML = renderRecentCasesTable(Array.isArray(rows) ? rows : rows?.incidents || rows?.data || []);
    } catch (_) {
      host.innerHTML = renderRecentCasesTable([]);
    }
  }

  function wireAttendancePeriodBar(panel) {
    const bar = panel?.querySelector("[data-attendance-period-bar]");
    if (!bar || bar.dataset.wired === "1") return;
    bar.dataset.wired = "1";
    const sub = panel.querySelector("#attendancePeriodSub");
    const detail = panel.querySelector("#attendancePeriodDetail");
    const periodOptions = {
      day: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
      week: Array.from({ length: 20 }, (_, i) => `Week ${i + 1}`),
      month: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
      term: ["Term 1", "Term 2", "Term 3", "Semester 1", "Semester 2", "Quarter 1", "Quarter 2", "Quarter 3", "Quarter 4"],
      year: []
    };
    const ctxMod = window.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE;
    if (ctxMod?.buildAcademicYearOptions) {
      for (let y = 2017; y <= 2069; y += 1) periodOptions.year.push(`${y}/${y + 1}`);
    }
    bar.querySelectorAll("[data-period]").forEach((btn) => {
      btn.addEventListener("click", () => {
        bar.querySelectorAll("[data-period]").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        const period = btn.getAttribute("data-period") || "day";
        const opts = periodOptions[period] || [];
        if (sub) sub.hidden = !opts.length;
        if (detail) {
          detail.innerHTML = `<option value="">Select…</option>${opts.map((o) => `<option value="${escapeHtmlAttribute(o)}">${escapeHtml(o)}</option>`).join("")}`;
        }
      });
    });
  }

  function wirePhotoDashboard(panel, stats, data, scope) {
    if (!panel) return;
    wireAttendancePeriodBar(panel);
    wireAnalyticsEmptyCtas(panel);
    const cfg = layoutFor(scope);
    const misPanel = panel.querySelector("[data-misconduct-panel]");
    if (misPanel && cfg.misconduct && typeof wireMisconductDashboardPanel === "function") {
      wireMisconductDashboardPanel(misPanel, scope);
    }
    loadRecentCases(panel, scope);
    if (cfg.assessment && typeof wireDashboardPerformanceYearSelect === "function") {
      dashboardPerformanceFiltersApplied = true;
      dashboardPerformanceYearReady = true;
      wireDashboardPerformanceYearSelect(panel, scope, data);
      if (typeof refreshDashboardPerformanceCharts === "function") {
        refreshDashboardPerformanceCharts(panel, data, scope);
      }
    }
    wirePhotoPeriodToolbars(panel, scope);
    if (scope === "enterprise") wireKenyaCountyMap(panel, data);
    if (scope === "enterprise" && window.IMIS_PHASE2_MONITOR) {
      window.IMIS_PHASE2_MONITOR.mountForEnterpriseDashboard(panel);
    }
  }

  function wirePhotoPeriodToolbars(panel, scope) {
    const matrixBtn = panel.querySelector("[data-matrix-process]");
    if (matrixBtn && !matrixBtn.dataset.wired) {
      matrixBtn.dataset.wired = "1";
      matrixBtn.addEventListener("click", async () => {
        const dateInput = panel.querySelector("[data-matrix-date]");
        const status = panel.querySelector("[data-matrix-status]");
        const monthInput = panel.querySelector("[data-matrix-month]");
        const yearInput = panel.querySelector("[data-matrix-year]");
        let matrixDate = String(dateInput?.value || "").trim();
        if (!matrixDate && monthInput?.value) matrixDate = `${monthInput.value}-01`;
        if (!matrixDate && yearInput?.value) matrixDate = `${yearInput.value}-01-01`;
        window.dashboardMatrixDate = matrixDate;
        if (status) status.textContent = "Loading register…";
        try {
          const institutionOverride = Number(window.dashboardInstitutionOverride || 0) || 0;
          await loadDashboard({ scope, institutionOverride, silent: false });
        } catch (e) {
          if (status) status.textContent = e.message || "Could not load register.";
        }
      });
    }
    const heatBtn = panel.querySelector("[data-heatmap-process]");
    if (heatBtn && !heatBtn.dataset.wired) {
      heatBtn.dataset.wired = "1";
      heatBtn.addEventListener("click", async () => {
        const period = String(panel.querySelector("[data-heatmap-period]")?.value || "week");
        const anchor = String(panel.querySelector("[data-heatmap-anchor]")?.value || "");
        const status = panel.querySelector("[data-heatmap-status]");
        window.dashboardHeatmapPeriod = period;
        window.dashboardHeatmapAnchor = anchor;
        if (status) status.textContent = "Loading heatmap…";
        try {
          const institutionOverride = Number(window.dashboardInstitutionOverride || 0) || 0;
          await loadDashboard({ scope, institutionOverride, silent: false });
        } catch (e) {
          if (status) status.textContent = e.message || "Could not load heatmap.";
        }
      });
    }
  }

  window.renderPhotoKpiRow = renderPhotoKpiRow;
  window.renderPhotoDashboardGrid = renderPhotoDashboardGrid;
  window.paintPhotoDashboardCharts = paintPhotoDashboardCharts;
  window.wirePhotoDashboard = wirePhotoDashboard;
})();
