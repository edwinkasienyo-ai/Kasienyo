function getCurrentAcademicYear() {
  const calendarYear = new Date().getFullYear();
  return `${calendarYear}/${calendarYear + 1}`;
}

function buildAcademicYearOptions(startYear = 2017, endYear = 2069) {
  const options = [];
  for (let year = startYear; year <= endYear; year += 1) {
    options.push(`${year}/${year + 1}`);
  }
  return options;
}

function getDashboardPerformanceGradeOptions() {
  const fromMeta = Array.isArray(meta?.gradeOptions) && meta.gradeOptions.length ? meta.gradeOptions : [];
  const merged = Array.from(new Set([...INSTITUTION_GRADE_LADDER, ...fromMeta].filter(Boolean)));
  return merged;
}

function buildPerformanceGradeSelectOptions(selectedGrade = "") {
  const grades = getDashboardPerformanceGradeOptions();
  const options = [`<option value="">All Grades</option>`];
  grades.forEach((grade) => {
    options.push(
      `<option value="${escapeHtmlAttribute(grade)}"${grade === selectedGrade ? " selected" : ""}>${escapeHtml(grade)}</option>`
    );
  });
  return options.join("");
}

function renderPerformanceCardHeader(selectedYear = "") {
  const current = selectedYear || dashboardPerformanceAcademicYear || getCurrentAcademicYear();
  const yearOptions = buildAcademicYearOptions(2017, 2069)
    .map(
      (year) =>
        `<option value="${escapeHtmlAttribute(year)}" ${year === current ? "selected" : ""}>${escapeHtml(year)}</option>`
    )
    .join("");
  const isPerLearner = dashboardPerformanceFilters.mode === "per_learner";
  const aggregateFiltersHidden = isPerLearner ? " hidden" : "";
  return `<div class="dashboard-detail-card-header dashboard-detail-card-header--performance">
    <h4>Performance</h4>
    <div class="dash-perf-toolbar" data-perf-toolbar>
      <select id="dashboardPerformanceYearSelect" class="dash-perf-year-select" aria-label="Academic year for performance charts">${yearOptions}</select>
      <select id="dashboardPerformanceModeSelect" class="dash-perf-filter-select" aria-label="Performance drill-down mode">
        <option value="aggregate"${!isPerLearner ? " selected" : ""}>All grades</option>
        <option value="per_learner"${isPerLearner ? " selected" : ""}>Per learner</option>
      </select>
      <select id="dashboardPerformanceGradeSelect" class="dash-perf-filter-select" aria-label="Grade filter"${aggregateFiltersHidden ? " hidden" : ""}>
        ${buildPerformanceGradeSelectOptions(dashboardPerformanceFilters.grade)}
      </select>
      <select id="dashboardPerformanceStreamSelect" class="dash-perf-filter-select" aria-label="Stream filter"${aggregateFiltersHidden ? " hidden" : ""}>
        <option value="">All Streams</option>
      </select>
    </div>
  </div>
  <div class="dash-perf-learner-panel" data-perf-learner-panel${isPerLearner ? "" : " hidden"}>
    <div class="dash-perf-learner-panel__row">
      <label>Grade <select id="dashboardPerformanceLearnerGrade" class="dash-perf-filter-select">${buildPerformanceGradeSelectOptions(dashboardPerformanceFilters.grade)}</select></label>
      <label>Stream <select id="dashboardPerformanceLearnerStream" class="dash-perf-filter-select"><option value="">All Streams</option></select></label>
      <button type="button" id="dashboardPerformanceProcessLearners" class="dash-perf-process-btn">Process</button>
    </div>
    <div class="dash-perf-learner-list" data-perf-learner-list aria-live="polite">
      <p class="small-note">Select a grade (and stream if applicable), tick learner(s), then press Process.</p>
    </div>
  </div>`;
}

function getDashboardPerformanceQueryParams() {
  const params = {};
  if (dashboardPerformanceFilters.mode === "per_learner") {
    if (dashboardPerformanceFilters.grade) params.grade = dashboardPerformanceFilters.grade;
    if (dashboardPerformanceFilters.stream) params.stream = dashboardPerformanceFilters.stream;
    if (dashboardPerformanceFilters.activeLearnerIds.length) {
      params.learner_id = dashboardPerformanceFilters.activeLearnerIds.join(",");
    }
  } else {
    if (dashboardPerformanceFilters.grade) params.grade = dashboardPerformanceFilters.grade;
    if (dashboardPerformanceFilters.stream) params.stream = dashboardPerformanceFilters.stream;
  }
  return params;
}

function buildDashboardSummaryUrl(scope, institutionOverride, academicYear) {
  const yearKey = academicYear || dashboardPerformanceAcademicYear || getCurrentAcademicYear();
  const params = new URLSearchParams({
    scope: String(scope || "institution"),
    academic_year: yearKey
  });
  const perfParams = getDashboardPerformanceQueryParams();
  if (perfParams.grade) params.set("grade", perfParams.grade);
  if (perfParams.stream) params.set("stream", perfParams.stream);
  if (perfParams.learner_id) params.set("learner_id", perfParams.learner_id);
  if (isSuperSystemDeveloperPortal() && scope === "institution" && institutionOverride) {
    params.set("institution_id", String(institutionOverride));
  }
  return `/api/dashboard/summary?${params.toString()}`;
}

function buildInstitutionPerformanceDonutPayload(data = {}, filters = dashboardPerformanceFilters) {
  const perf = data.gradeExamPerformance || {};
  let grades = Array.isArray(perf.grades) ? perf.grades : [];
  if (filters?.grade) {
    const key = normalizeGradeKey(filters.grade);
    grades = grades.filter((row) => normalizeGradeKey(row.grade) === key);
  }
  if (filters?.mode === "per_learner" && filters.activeLearnerIds?.length) {
    const examRows = data.performanceByExam || [];
    let weighted = 0;
    let weight = 0;
    examRows.forEach((row) => {
      const mean = Number(row.meanScore ?? row.mean_score ?? 0);
      const entries = Number(row.totalEntries ?? row.total_entries ?? 1) || 1;
      weighted += mean * entries;
      weight += entries;
    });
    const avg = weight > 0 ? weighted / weight : null;
    if (avg !== null) {
      return {
        segments: [{ color: DASH_CHART_CYAN, value: avg }],
        legend: [
          {
            color: DASH_CHART_CYAN,
            label: `${filters.activeLearnerIds.length} learner(s)`,
            detail: `Mean ${formatNumber(Math.round(avg * 10) / 10)}`
          }
        ]
      };
    }
  }
  const mapped = mapPerformanceLegendRows((data.performanceByExam || []).slice(0, 12));
  if (mapped.length) {
    return {
      segments: mapped.map((row) => ({ color: row.color, value: row.segmentValue })),
      legend: mapped.map((row) => ({ color: row.color, label: row.label, detail: row.detail }))
    };
  }
  if (!grades.length) return { segments: [], legend: [] };
  return {
    segments: grades.map((row, index) => ({
      color: chartColorAt(index + 2),
      value: Number(row.currentMeanScore ?? row.meanScore ?? 0) || 0.001
    })),
    legend: grades.map((row, index) => ({
      color: chartColorAt(index + 2),
      label: String(row.grade || "-"),
      detail: `Mean ${formatNumber(row.currentMeanScore ?? row.meanScore ?? 0)}`
    }))
  };
}

async function refreshDashboardPerformanceCharts(panel, data, scope = "institution") {
  if (!panel) return;
  const perfCard = panel.querySelector(".dashboard-detail-card--performance");
  if (!perfCard) return;
  const performanceHost = perfCard.querySelector('[data-donut-host="performance"]');
  if (scope === "enterprise") {
    const performance = buildPerformanceDonutPayload(data, scope);
    mountDonutPanel(
      performanceHost,
      performance.segments,
      performance.legend.length ? performance.legend : [{ color: "#64748b", label: "No usage data yet", detail: "0" }]
    );
  } else {
    const performance = buildInstitutionPerformanceDonutPayload(data, dashboardPerformanceFilters);
    mountDonutPanel(
      performanceHost,
      performance.segments,
      performance.legend.length ? performance.legend : [{ color: "#64748b", label: "No exam data yet", detail: "0" }]
    );
  }
  paintPerformanceAdvancedCharts(perfCard, data, scope);
  wireDashboardPerformanceEmptyActions(perfCard);
}

function collectStreamsForPerformanceGrade(grade = "", data = {}) {
  const streams = new Set();
  (data.performanceByClass || []).forEach((row) => {
    const rowGrade = String(row.grade || row.form_name || "").trim();
    if (grade && rowGrade && rowGrade !== grade) return;
    const stream = String(row.stream || "").trim();
    if (stream) streams.add(stream);
  });
  (data.performanceByExam || []).forEach((row) => {
    const rowGrade = String(row.grade || "").trim();
    if (grade && rowGrade && rowGrade !== grade) return;
    const stream = String(row.stream || "").trim();
    if (stream) streams.add(stream);
  });
  return Array.from(streams).sort((a, b) => a.localeCompare(b));
}

function populatePerformanceStreamSelect(selectEl, grade = "", data = {}, selectedStream = "") {
  if (!selectEl) return;
  const streams = collectStreamsForPerformanceGrade(grade, data);
  const options = [`<option value="">All Streams</option>`];
  streams.forEach((stream) => {
    options.push(
      `<option value="${escapeHtmlAttribute(stream)}"${stream === selectedStream ? " selected" : ""}>${escapeHtml(stream)}</option>`
    );
  });
  selectEl.innerHTML = options.join("");
  selectEl.disabled = !grade && streams.length === 0;
}

async function loadPerformanceLearnerChecklist(panel, scope = "institution") {
  const listHost = panel?.querySelector("[data-perf-learner-list]");
  if (!listHost) return;
  const grade = String(dashboardPerformanceFilters.grade || "").trim();
  if (!grade) {
    listHost.innerHTML = '<p class="small-note">Select a grade to list registered learners.</p>';
    return;
  }
  listHost.innerHTML = '<p class="small-note">Loading learners…</p>';
  try {
    const rows = await request(`/api/admission/learners?limit=500&search=${encodeURIComponent(grade)}`);
    const stream = String(dashboardPerformanceFilters.stream || "").trim();
    const filtered = (Array.isArray(rows) ? rows : []).filter((row) => {
      const rowGrade = String(row.grade || row.form_name || "").trim();
      if (rowGrade !== grade) return false;
      if (stream) return String(row.stream || "").trim() === stream;
      return true;
    });
    if (!filtered.length) {
      listHost.innerHTML = '<p class="small-note">No learners registered for this grade/stream.</p>';
      return;
    }
    const pending = dashboardPerformanceFilters.pendingLearnerIds;
    listHost.innerHTML = filtered
      .map((row) => {
        const id = Number(row.id || 0);
        const checked = pending.has(id) ? " checked" : "";
        const label = `${row.full_name || "Learner"} · ${row.admission_number || id}`;
        return `<label class="dash-perf-learner-item">
          <input type="checkbox" data-perf-learner-id="${id}" value="${id}"${checked} />
          <span>${escapeHtml(label)}</span>
        </label>`;
      })
      .join("");
    listHost.querySelectorAll("[data-perf-learner-id]").forEach((input) => {
      input.addEventListener("change", () => {
        const learnerId = Number(input.value || 0);
        if (!learnerId) return;
        if (input.checked) dashboardPerformanceFilters.pendingLearnerIds.add(learnerId);
        else dashboardPerformanceFilters.pendingLearnerIds.delete(learnerId);
      });
    });
  } catch (error) {
    listHost.innerHTML = `<p class="small-note">${escapeHtml(error.message || "Could not load learners.")}</p>`;
  }
}

async function reloadDashboardPerformanceData(panel, scope = "institution", academicYear = "") {
  const perfCard = panel?.querySelector(".dashboard-detail-card--performance");
  if (!perfCard) return;
  const toolbar = perfCard.querySelector("[data-perf-toolbar]");
  toolbar?.querySelectorAll("select, button").forEach((el) => {
    el.disabled = true;
  });
  try {
    const institutionOverride = Number(window.dashboardInstitutionOverride || 0) || 0;
    const year = academicYear || dashboardPerformanceAcademicYear || getCurrentAcademicYear();
    const data = await fetchDashboardSummary(scope, institutionOverride, year, true);
    populatePerformanceStreamSelect(
      perfCard.querySelector("#dashboardPerformanceStreamSelect"),
      dashboardPerformanceFilters.grade,
      data,
      dashboardPerformanceFilters.stream
    );
    populatePerformanceStreamSelect(
      perfCard.querySelector("#dashboardPerformanceLearnerStream"),
      dashboardPerformanceFilters.grade,
      data,
      dashboardPerformanceFilters.stream
    );
    await refreshDashboardPerformanceCharts(panel, data, scope);
    if (dashboardPerformanceFilters.mode === "per_learner") {
      await loadPerformanceLearnerChecklist(panel, scope);
    }
  } catch (error) {
    alert(error.message || "Could not load performance data for the selected filters.");
  } finally {
    toolbar?.querySelectorAll("select, button").forEach((el) => {
      el.disabled = false;
    });
  }
}

function syncDashboardPerformanceFilterChrome(panel) {
  const perfCard = panel?.querySelector(".dashboard-detail-card--performance");
  if (!perfCard) return;
  const isPerLearner = dashboardPerformanceFilters.mode === "per_learner";
  perfCard.querySelector("#dashboardPerformanceGradeSelect")?.toggleAttribute("hidden", isPerLearner);
  perfCard.querySelector("#dashboardPerformanceStreamSelect")?.toggleAttribute("hidden", isPerLearner);
  perfCard.querySelector("[data-perf-learner-panel]")?.toggleAttribute("hidden", !isPerLearner);
}

function wireDashboardPerformanceFilters(panel, scope = "institution", initialData = {}) {
  const perfCard = panel?.querySelector(".dashboard-detail-card--performance");
  if (!perfCard || perfCard.dataset.perfFiltersWired === "1") return;
  perfCard.dataset.perfFiltersWired = "1";
  wireDashboardPerformanceEmptyActions(panel);
  syncDashboardPerformanceFilterChrome(panel);
  populatePerformanceStreamSelect(
    perfCard.querySelector("#dashboardPerformanceStreamSelect"),
    dashboardPerformanceFilters.grade,
    initialData,
    dashboardPerformanceFilters.stream
  );
  populatePerformanceStreamSelect(
    perfCard.querySelector("#dashboardPerformanceLearnerStream"),
    dashboardPerformanceFilters.grade,
    initialData,
    dashboardPerformanceFilters.stream
  );

  const yearSelect = perfCard.querySelector("#dashboardPerformanceYearSelect");
  const modeSelect = perfCard.querySelector("#dashboardPerformanceModeSelect");
  const gradeSelect = perfCard.querySelector("#dashboardPerformanceGradeSelect");
  const streamSelect = perfCard.querySelector("#dashboardPerformanceStreamSelect");
  const learnerGrade = perfCard.querySelector("#dashboardPerformanceLearnerGrade");
  const learnerStream = perfCard.querySelector("#dashboardPerformanceLearnerStream");
  const processBtn = perfCard.querySelector("#dashboardPerformanceProcessLearners");

  yearSelect?.addEventListener("change", async (event) => {
    touchDashboardActivity();
    pauseDashboardUserInteraction(20000);
    const year = String(event.target.value || "").trim();
    if (!year) return;
    dashboardPerformanceAcademicYear = year;
    await reloadDashboardPerformanceData(panel, scope, year);
  });

  modeSelect?.addEventListener("change", async (event) => {
    touchDashboardActivity();
    pauseDashboardUserInteraction(20000);
    dashboardPerformanceFilters.mode = String(event.target.value || "aggregate") === "per_learner" ? "per_learner" : "aggregate";
    if (dashboardPerformanceFilters.mode !== "per_learner") {
      dashboardPerformanceFilters.activeLearnerIds = [];
      dashboardPerformanceFilters.pendingLearnerIds.clear();
    }
    syncDashboardPerformanceFilterChrome(panel);
    if (dashboardPerformanceFilters.mode === "per_learner") {
      await loadPerformanceLearnerChecklist(panel, scope);
    }
    await reloadDashboardPerformanceData(panel, scope);
  });

  gradeSelect?.addEventListener("change", async (event) => {
    touchDashboardActivity();
    pauseDashboardUserInteraction(20000);
    dashboardPerformanceFilters.grade = String(event.target.value || "").trim();
    if (!dashboardPerformanceFilters.grade) dashboardPerformanceFilters.stream = "";
    await reloadDashboardPerformanceData(panel, scope);
  });

  streamSelect?.addEventListener("change", async (event) => {
    touchDashboardActivity();
    pauseDashboardUserInteraction(20000);
    dashboardPerformanceFilters.stream = String(event.target.value || "").trim();
    await reloadDashboardPerformanceData(panel, scope);
  });

  learnerGrade?.addEventListener("change", async (event) => {
    touchDashboardActivity();
    pauseDashboardUserInteraction(20000);
    dashboardPerformanceFilters.grade = String(event.target.value || "").trim();
    if (!dashboardPerformanceFilters.grade) dashboardPerformanceFilters.stream = "";
    dashboardPerformanceFilters.pendingLearnerIds.clear();
    dashboardPerformanceFilters.activeLearnerIds = [];
    const institutionOverride = Number(window.dashboardInstitutionOverride || 0) || 0;
    const data = await fetchDashboardSummary(scope, institutionOverride, dashboardPerformanceAcademicYear, true);
    populatePerformanceStreamSelect(learnerStream, dashboardPerformanceFilters.grade, data, "");
    await loadPerformanceLearnerChecklist(panel, scope);
  });

  learnerStream?.addEventListener("change", async (event) => {
    touchDashboardActivity();
    pauseDashboardUserInteraction(20000);
    dashboardPerformanceFilters.stream = String(event.target.value || "").trim();
    dashboardPerformanceFilters.pendingLearnerIds.clear();
    dashboardPerformanceFilters.activeLearnerIds = [];
    await loadPerformanceLearnerChecklist(panel, scope);
  });

  processBtn?.addEventListener("click", async () => {
    touchDashboardActivity();
    pauseDashboardUserInteraction(20000);
    const selected = Array.from(dashboardPerformanceFilters.pendingLearnerIds).filter((id) => id > 0);
    if (!selected.length) {
      alert("Tick at least one learner, then press Process.");
      return;
    }
    dashboardPerformanceFilters.activeLearnerIds = selected;
    await reloadDashboardPerformanceData(panel, scope);
  });
}

async function wireDashboardPerformanceYearSelect(panel, scope = "institution", initialData = {}) {
  const select = panel?.querySelector("#dashboardPerformanceYearSelect");
  if (!select) return;
  const selectedYear = dashboardPerformanceAcademicYear || getCurrentAcademicYear();
  select.value = selectedYear;
  wireDashboardPerformanceFilters(panel, scope, initialData);
}
