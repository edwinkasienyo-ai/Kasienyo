/**
 * IMIS Institution Command Center — executive dashboard (rev483).
 * Live data only — no demo fallbacks.
 */
(function (global) {
  const API = "/api/dashboard/institution-command-center";
  const REV = "rev483";

  const FULL_ACCESS_ROLES = new Set([
    "HEAD_OF_INSTITUTION",
    "HEAD_OF_INSTITUTION_2",
    "DEPUTY_HEAD_OF_INSTITUTION",
    "ICT_MANAGER",
    "ADMIN",
    "SYSTEM_ADMINISTRATOR",
    "SUPER_SYSTEM_DEVELOPER",
    "SYSTEM_DEVELOPER"
  ]);

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function fmt(n) {
    if (n == null || n === "" || Number.isNaN(Number(n))) return "—";
    return Number(n).toLocaleString();
  }

  function pct(n) {
    if (n == null || n === "" || Number.isNaN(Number(n))) return "—";
    return `${Number(n).toFixed(1)}%`;
  }

  function noData(msg = "No Data Available") {
    return `<p class="icc-empty">${esc(msg)}</p>`;
  }

  function resolveRole() {
    if (typeof resolveActorRoleKey === "function") {
      return resolveActorRoleKey(global.portalContext?.role || global.dashboardAuthenticatedRoleHint || "");
    }
    return String(global.portalContext?.role || "").toUpperCase();
  }

  function canSeeSection(sectionId) {
    const role = resolveRole();
    if (FULL_ACCESS_ROLES.has(role)) return true;
    if (role === "TEACHER") {
      return !["staffAnalytics", "executive", "reports"].includes(sectionId);
    }
    if (role === "REGISTRAR") {
      return !["performance", "cbc", "staffAnalytics", "timetable", "executive"].includes(sectionId);
    }
    if (role.includes("FINANCE") || role === "FINANCE_OFFICER") {
      return ["overview", "attendance", "alerts", "quickActions", "reports"].includes(sectionId);
    }
    return ["overview", "attendance", "gradePopulation", "alerts", "quickActions"].includes(sectionId);
  }

  async function apiGet(path) {
    const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
    const res = await fetch(path, {
      cache: "no-store",
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    return data;
  }

  function kpiCard(label, value, sub = "") {
    return `<article class="icc-kpi"><span class="icc-kpi__label">${esc(label)}</span><strong class="icc-kpi__value">${esc(String(value ?? "—"))}</strong>${sub ? `<span class="icc-kpi__sub">${esc(sub)}</span>` : ""}</article>`;
  }

  function section(title, icon, body, id) {
    if (!canSeeSection(id)) return "";
    return `<section class="icc-section" id="icc-${esc(id)}" data-icc-section="${esc(id)}">
      <header class="icc-section__head"><i class="fa-solid ${esc(icon)}" aria-hidden="true"></i><h3>${esc(title)}</h3></header>
      <div class="icc-section__body">${body}</div>
    </section>`;
  }

  function tableHtml(cols, rows, rowFn) {
    if (!rows?.length) return noData();
    return `<div class="icc-table-wrap"><table class="icc-table"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.map(rowFn).join("")}</tbody></table></div>`;
  }

  function barChart(items, valueKey = "total", labelKey = "grade") {
    if (!items?.length) return noData();
    const max = Math.max(...items.map((i) => Number(i[valueKey] || 0)), 1);
    return `<div class="icc-bars">${items
      .map((item) => {
        const val = Number(item[valueKey] || 0);
        const w = Math.max(2, Math.round((val / max) * 100));
        return `<div class="icc-bar-row"><span class="icc-bar-row__label">${esc(item[labelKey])}</span><span class="icc-bar-row__track"><span class="icc-bar-row__fill" style="width:${w}%"></span></span><span class="icc-bar-row__val">${fmt(val)}</span></div>`;
      })
      .join("")}</div>`;
  }

  function renderOverview(d) {
    const l = d.overview?.learners || {};
    const s = d.overview?.staff || {};
    const pwdCats = (l.pwdCategories || []).map((c) => `${c.category}: ${c.total}`).join(" · ") || "—";
    return `<div class="icc-kpi-grid icc-kpi-grid--8">
      ${kpiCard("Total Learners", fmt(l.total))}
      ${kpiCard("Male Learners", fmt(l.male))}
      ${kpiCard("Female Learners", fmt(l.female))}
      ${kpiCard("Learners With Disabilities", fmt(l.pwdTotal), pwdCats)}
      ${kpiCard("Total Staff", fmt(s.total))}
      ${kpiCard("Teaching Staff", fmt(s.teaching))}
      ${kpiCard("Support Staff", fmt(s.support))}
      ${kpiCard("Administrative Staff", fmt(s.administrative))}
    </div>`;
  }

  function renderAttendance(d) {
    const t = d.attendance?.teachers || {};
    const l = d.attendance?.learners || {};
    return `<div class="icc-att-grid">
      <div class="icc-att-block"><h4>Teachers</h4><ul class="icc-stat-list">
        <li><span>Present</span><strong>${fmt(t.present)}</strong></li>
        <li><span>Absent</span><strong>${fmt(t.absent)}</strong></li>
        <li><span>On Leave</span><strong>${fmt(t.onLeave)}</strong></li>
        <li><span>Late</span><strong>${fmt(t.late)}</strong></li>
      </ul></div>
      <div class="icc-att-block"><h4>Learners</h4><ul class="icc-stat-list">
        <li><span>Present</span><strong>${fmt(l.present)}</strong></li>
        <li><span>Absent</span><strong>${fmt(l.absent)}</strong></li>
        <li><span>Sick</span><strong>${fmt(l.sick)}</strong></li>
        <li><span>Excused</span><strong>${fmt(l.excused)}</strong></li>
        <li><span>Suspended</span><strong>${fmt(l.suspended)}</strong></li>
      </ul></div>
      <div class="icc-att-rates">
        <div class="icc-rate"><span>Learner Attendance</span><strong>${pct(d.attendance?.learnerRate)}</strong></div>
        <div class="icc-rate"><span>Teacher Attendance</span><strong>${pct(d.attendance?.teacherRate)}</strong></div>
      </div>
      <div class="icc-att-trend"><h4>Weekly Trend</h4>${barChart(
        (d.attendance?.trends?.week?.labels || []).map((label, i) => ({
          grade: label,
          total: (d.attendance?.trends?.week?.values || [])[i] || 0
        })),
        "total",
        "grade"
      )}</div>
    </div>`;
  }

  function renderGradePopulation(d) {
    const rows = d.gradePopulation || [];
    return `<div class="icc-split">${barChart(rows, "total", "grade")}${tableHtml(
      ["Grade", "Male", "Female", "Total", "Present", "Absent"],
      rows,
      (r) => `<tr><td>${esc(r.grade)}</td><td>${fmt(r.male)}</td><td>${fmt(r.female)}</td><td>${fmt(r.total)}</td><td>${fmt(r.present)}</td><td>${fmt(r.absent)}</td></tr>`
    )}</div>`;
  }

  function renderStreamAnalytics(d) {
    if (!d.hasStreams) return noData("No streams configured for this institution.");
    const rows = d.streamPopulation || [];
    return tableHtml(
      ["Grade", "Stream", "Male", "Female", "Total"],
      rows,
      (r) => `<tr><td>${esc(r.grade)}</td><td>${esc(r.stream)}</td><td>${fmt(r.male)}</td><td>${fmt(r.female)}</td><td>${fmt(r.total)}</td></tr>`
    );
  }

  function renderPerformance(d) {
    const p = d.performance || {};
    if (!p.institutionMeanScore && !(p.gradePerformance || []).length) return noData();
    return `<div class="icc-kpi-grid icc-kpi-grid--6">
      ${kpiCard("Institution Mean Score", p.institutionMeanScore ?? "—")}
      ${kpiCard("Institution Mean Grade", p.institutionMeanGrade ?? "—")}
      ${kpiCard("Best Grade Score", p.bestGradeScore ?? "—")}
      ${kpiCard("Lowest Grade Score", p.lowestGradeScore ?? "—")}
      ${kpiCard("Target Grade", p.targetGrade ?? "—")}
      ${kpiCard("Improvement %", p.improvementPct != null ? `${p.improvementPct}%` : "—", "vs previous term")}
    </div>
    <h4 class="icc-subhead">Grade Performance</h4>
    ${tableHtml(
      ["Grade", "Mean Score", "Mean Grade", "Rank"],
      p.gradePerformance || [],
      (r) => `<tr><td>${esc(r.grade)}</td><td>${esc(r.meanScore ?? "—")}</td><td>${esc(r.meanGrade ?? "—")}</td><td>${fmt(r.rank)}</td></tr>`
    )}
    <h4 class="icc-subhead">Learning Area Performance</h4>
    ${tableHtml(
      ["Subject", "Mean Score", "Mean Grade"],
      p.learningAreaPerformance || [],
      (r) => `<tr><td>${esc(r.subject)}</td><td>${esc(r.meanScore ?? "—")}</td><td>${esc(r.meanGrade ?? "—")}</td></tr>`
    )}`;
  }

  function renderDiscipline(d) {
    const disc = d.discipline || {};
    if (!disc.disciplineOpen && !disc.disciplineResolved && !(disc.misconductByType || []).length) return noData();
    return `<div class="icc-kpi-grid icc-kpi-grid--4">
      ${kpiCard("Active Cases", fmt(disc.disciplineOpen))}
      ${kpiCard("Resolved Cases", fmt(disc.disciplineResolved))}
      ${kpiCard("Open Alerts", fmt(d.alerts?.outstandingDiscipline))}
      ${kpiCard("Case Types", fmt((disc.misconductByType || []).length))}
    </div>
    ${tableHtml(
      ["Type", "Count"],
      disc.misconductByType || [],
      (r) => `<tr><td>${esc(r.label || r.type)}</td><td>${fmt(r.count)}</td></tr>`
    )}`;
  }

  function renderDuty(d) {
    const roster = d.dutyRoster || [];
    if (!roster.length) return noData("No duty roster for today.");
    return roster
      .map(
        (r) => `<div class="icc-duty-card">
        <div class="icc-duty-person"><strong>${esc(r.onDuty?.name)}</strong><span>${esc(r.onDuty?.role)}</span><small>${esc(r.onDuty?.station)}</small></div>
        <div class="icc-duty-person"><strong>${esc(r.devotion?.name)}</strong><span>${esc(r.devotion?.role)}</span><small>${esc(r.devotion?.station)}</small></div>
      </div>`
      )
      .join("");
  }

  function renderStaffAnalytics(d) {
    const rows = d.staffAnalytics || [];
    if (!rows.length) return noData();
    return tableHtml(
      ["Teacher", "Learning Area", "Allocated", "Taught", "Missed", "Workload %"],
      rows,
      (r) =>
        `<tr><td>${esc(r.name)}</td><td>${esc(r.learningArea)}</td><td>${fmt(r.lessonsAllocated)}</td><td>${fmt(r.lessonsTaught)}</td><td>${fmt(r.lessonsMissed)}</td><td>${fmt(r.workloadScore)}%</td></tr>`
    );
  }

  function renderTimetable(d) {
    const t = d.timetable || {};
    return `<div class="icc-kpi-grid icc-kpi-grid--4">
      ${kpiCard("Scheduled Today", fmt(t.scheduledToday))}
      ${kpiCard("Completed", fmt(t.completedToday))}
      ${kpiCard("Pending", fmt(t.pendingToday))}
      ${kpiCard("Missed", fmt(t.missedToday))}
    </div>`;
  }

  function renderCbc(d) {
    const c = d.cbc || {};
    if (!c.competenciesAssessed && !c.bands?.exceeding) return noData();
    return `<div class="icc-kpi-grid icc-kpi-grid--5">
      ${kpiCard("Assessed", fmt(c.competenciesAssessed))}
      ${kpiCard("Achieved", fmt(c.competenciesAchieved))}
      ${kpiCard("Need Support", fmt(c.learnersNeedingSupport))}
      ${kpiCard("Projects Done", fmt(c.projectsCompleted))}
      ${kpiCard("Projects Pending", fmt(c.projectsPending))}
    </div>`;
  }

  function renderInclusion(d) {
    const inc = d.inclusion || {};
    if (!(inc.categories || []).length) return noData();
    return `<div class="icc-split">
      ${tableHtml(["Category", "Total"], inc.categories, (r) => `<tr><td>${esc(r.category)}</td><td>${fmt(r.total)}</td></tr>`)}
      ${tableHtml(["Grade", "Learners"], inc.grades, (r) => `<tr><td>${esc(r.grade)}</td><td>${fmt(r.total)}</td></tr>`)}
    </div>`;
  }

  function renderEvents(d) {
    const rows = d.events || [];
    if (!rows.length) return noData();
    return tableHtml(
      ["Event", "Type", "Start", "Grade"],
      rows,
      (r) => `<tr><td>${esc(r.title)}</td><td>${esc(r.type)}</td><td>${esc(String(r.start || "").slice(0, 16))}</td><td>${esc(r.grade || "—")}</td></tr>`
    );
  }

  function renderAlerts(d) {
    const items = d.alerts?.items || [];
    if (!items.length) return noData("No active alerts.");
    return `<ul class="icc-alerts">${items.map((a) => `<li><span>${esc(a.label)}</span><strong>${fmt(a.count)}</strong></li>`).join("")}</ul>`;
  }

  function renderQuickActions() {
    const actions = [
      { label: "Add Learner", module: "admission", focus: "admission-form" },
      { label: "Add Staff", module: "management-teachers" },
      { label: "Record Attendance", module: "attendance-learner-register" },
      { label: "Enter Marks", module: "exam-entry" },
      { label: "Create Timetable", module: "timetable-hub" },
      { label: "Register Discipline", module: "misconduct-track" }
    ];
    return `<div class="icc-actions">${actions
      .map(
        (a) =>
          `<button type="button" class="icc-action-btn" data-icc-action="${esc(a.module)}" data-icc-focus="${esc(a.focus || "")}">${esc(a.label)}</button>`
      )
      .join("")}</div>`;
  }

  function renderReports() {
    const reports = [
      "Enrollment Report",
      "Gender Report",
      "Disability Report",
      "Attendance Report",
      "Performance Report",
      "Discipline Report",
      "Staff Report"
    ];
    return `<div class="icc-reports">${reports.map((r) => `<button type="button" class="icc-report-btn" data-icc-report="${esc(r)}">${esc(r)}</button>`).join("")}</div>`;
  }

  function renderInstitutionActivity(d) {
    const rows = d.institutionActivity || [];
    if (!rows.length) return noData("No recent institution activity.");
    return `<table class="dashboard-table icc-activity-table"><thead><tr><th>When</th><th>User</th><th>Action</th><th>Summary</th></tr></thead><tbody>${rows
      .slice(0, 25)
      .map(
        (r) =>
          `<tr><td>${esc(r.created_at || "—")}</td><td>${esc(r.actor_name || "—")}</td><td>${esc(r.action || "—")}</td><td>${esc(r.summary || r.entity_name || "—")}</td></tr>`
      )
      .join("")}</tbody></table>`;
  }

  function renderExecutive(d) {
    const lines = d.executiveSummary || [];
    if (!lines.length) return noData();
    return `<ul class="icc-executive">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`;
  }

  function buildHtml(d) {
    return `<div class="icc-command-center" data-rev="${REV}">
      <header class="icc-header">
        <div class="icc-header__titles">
          <h2 class="icc-header__title">Institution Command Center</h2>
          <p class="icc-header__sub">Live institutional intelligence — ${esc(d.generatedAt ? new Date(d.generatedAt).toLocaleString() : "—")}</p>
        </div>
        <button type="button" class="icc-refresh-btn" id="iccRefreshBtn"><i class="fa-solid fa-rotate-right"></i> Refresh</button>
      </header>
      ${section("Institution Overview", "fa-chart-pie", renderOverview(d), "overview")}
      ${section("Institution Attendance Center", "fa-user-check", renderAttendance(d), "attendance")}
      ${section("Learner Population Analytics", "fa-users", renderGradePopulation(d), "gradePopulation")}
      ${section("Stream Analytics", "fa-layer-group", renderStreamAnalytics(d), "streamAnalytics")}
      ${section("Academic Performance Center", "fa-graduation-cap", renderPerformance(d), "performance")}
      ${section("Discipline Management Center", "fa-gavel", renderDiscipline(d), "discipline")}
      ${section("Teacher on Duty Center", "fa-person-chalkboard", renderDuty(d), "duty")}
      ${section("Staff Management Analytics", "fa-chalkboard-user", renderStaffAnalytics(d), "staffAnalytics")}
      ${section("Timetable Analytics", "fa-calendar-check", renderTimetable(d), "timetable")}
      ${section("CBC / CBE Analytics", "fa-book-open", renderCbc(d), "cbc")}
      ${section("Inclusion & Special Needs", "fa-wheelchair", renderInclusion(d), "inclusion")}
      ${section("Events & Calendar", "fa-calendar-days", renderEvents(d), "events")}
      ${section("Institution Activity", "fa-clock-rotate-left", renderInstitutionActivity(d), "institutionActivity")}
      ${section("Alerts Center", "fa-bell", renderAlerts(d), "alerts")}
      ${section("Quick Action Center", "fa-bolt", renderQuickActions(), "quickActions")}
      ${section("Reports Center", "fa-file-lines", renderReports(), "reports")}
      ${section("Executive Summary", "fa-lightbulb", renderExecutive(d), "executive")}
    </div>`;
  }

  function wireActions(panel) {
    panel.querySelector("#iccRefreshBtn")?.addEventListener("click", () => {
      void render(panel, { force: true });
    });
    panel.querySelectorAll("[data-icc-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mod = btn.getAttribute("data-icc-action");
        const focus = btn.getAttribute("data-icc-focus");
        if (typeof global.openModule === "function") {
          void global.openModule(mod, focus ? { focus } : {});
        }
      });
    });
    panel.querySelectorAll("[data-icc-report]").forEach((btn) => {
      btn.addEventListener("click", () => {
        alert(`Report "${btn.getAttribute("data-icc-report")}" — generate from Reports module when data is available.`);
      });
    });
  }

  const payloadCache = { key: "", data: null, expires: 0 };
  const CACHE_MS = 30000;

  async function fetchPayload(institutionId, bypassCache = false) {
    const key = String(institutionId || 0);
    const now = Date.now();
    if (!bypassCache && payloadCache.key === key && payloadCache.data && payloadCache.expires > now) {
      return payloadCache.data;
    }
    const q = institutionId ? `?institution_id=${encodeURIComponent(institutionId)}` : "";
    const data = await apiGet(`${API}${q}`);
    payloadCache.key = key;
    payloadCache.data = data;
    payloadCache.expires = now + CACHE_MS;
    return data;
  }

  function emptyPayload() {
    return {
      ok: true,
      generatedAt: new Date().toISOString(),
      overview: { learners: {}, staff: {} },
      attendance: { teachers: {}, learners: {}, trends: { week: { labels: [], values: [] } } },
      gradePopulation: [],
      streamPopulation: [],
      hasStreams: false,
      performance: {},
      discipline: {},
      dutyRoster: [],
      staffAnalytics: [],
      timetable: {},
      cbc: {},
      inclusion: { categories: [], grades: [] },
      events: [],
      alerts: { items: [] },
      executiveSummary: []
    };
  }

  function paintPanel(panel, data, options = {}) {
    if (!panel || !data) return;
    panel.hidden = false;
    panel.classList.add("dashboard-analytics-panel--icc", "dashboard-analytics-panel--pro", "dashboard-analytics-panel--light");
    panel.innerHTML = buildHtml(data);
    wireActions(panel);
    const cards = document.getElementById("cards");
    if (cards) cards.innerHTML = "";
    const titleEl = document.getElementById("moduleTitle");
    if (titleEl) titleEl.textContent = "Institution Dashboard";
  }

  async function render(panel, options = {}) {
    if (!panel) return;
    const institutionId = Number(
      options.institutionId ||
        global.dashboardSummaryInstitutionId ||
        global.portalContext?.institution_id ||
        0
    );
    if (options.prefetchedData) {
      paintPanel(panel, options.prefetchedData, options);
      return;
    }
    if (!panel.querySelector(".icc-command-center")) {
      paintPanel(panel, emptyPayload(), options);
    }
    try {
      const data = await fetchPayload(institutionId, Boolean(options.force));
      if (!data.ok) throw new Error(data.error || "Could not load dashboard.");
      paintPanel(panel, data, options);
    } catch (err) {
      panel.innerHTML = `<div class="icc-error"><p>${esc(err.message || "Dashboard failed to load.")}</p><button type="button" class="icc-refresh-btn" id="iccRetryBtn">Retry</button></div>`;
      panel.querySelector("#iccRetryBtn")?.addEventListener("click", () => void render(panel, { force: true, institutionId }));
    }
  }

  global.IMIS_INSTITUTION_COMMAND_CENTER = { render, fetchPayload, paintPanel, emptyPayload, REV };
})(typeof window !== "undefined" ? window : globalThis);
