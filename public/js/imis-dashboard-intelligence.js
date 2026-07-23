/**
 * IMIS Role-Based Dashboard Intelligence Engine (rev270).
 * Enterprise command centers — MoE, TSC, BoM, Parent, Teacher, Institution, Enterprise, Principal, County, Compliance, Risk.
 */
(function (global) {
  const REV = "rev401";

  function layoutEng() {
    return global.IMIS_DASHBOARD_LAYOUT_ENGINE;
  }
  const FULL_WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const KENYA_COUNTIES_FALLBACK = [
    "Mombasa", "Kwale", "Kilifi", "Tana River", "Lamu", "Taita-Taveta", "Garissa", "Wajir", "Mandera",
    "Marsabit", "Isiolo", "Meru", "Tharaka-Nithi", "Embu", "Kitui", "Machakos", "Makueni", "Nyandarua",
    "Nyeri", "Kirinyaga", "Murang'a", "Kiambu", "Turkana", "West Pokot", "Samburu", "Trans Nzoia",
    "Uasin Gishu", "Elgeyo-Marakwet", "Nandi", "Baringo", "Laikipia", "Nakuru", "Narok", "Kajiado",
    "Kericho", "Bomet", "Kakamega", "Vihiga", "Bungoma", "Busia", "Siaya", "Kisumu", "Homa Bay",
    "Migori", "Kisii", "Nyamira", "Nairobi", "Others"
  ];
  const EXPORT_SCOPES = new Set(["institution", "enterprise"]);
  const EXPORT_DRILL_ROLES = new Set([
    "SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "HEAD_OF_INSTITUTION",
    "ADMIN", "ICT_MANAGER", "SYSTEM_ADMINISTRATOR"
  ]);
  const REFRESH_MS = 30000;
  let buildScope = "institution";

  const SCOPE_META = {
    moe: { title: "Ministry of Education Dashboard", icon: "fa-landmark", audience: "MOD" },
    tsc: { title: "TSC Dashboard", icon: "fa-chalkboard-user", audience: "TSC" },
    bom: { title: "BoM & PA Dashboard", icon: "fa-users-gear", audience: "BOM" },
    parent: { title: "Parent / Guardian Dashboard", icon: "fa-user-group", audience: "PARENT" },
    teacher: { title: "Teacher Dashboard", icon: "fa-chalkboard", audience: "TEACHER" },
    institution: { title: "Institution Dashboard", icon: "fa-school", audience: "HOI" },
    principal: { title: "Institution Dashboard", icon: "fa-user-tie", audience: "HOI" },
    county: { title: "County Education Dashboard", icon: "fa-map-location-dot", audience: "MOD" },
    compliance: { title: "Compliance Dashboard", icon: "fa-shield-halved", audience: "COMPLIANCE" },
    risk: { title: "Risk Dashboard", icon: "fa-triangle-exclamation", audience: "RISK" },
    enterprise: { title: "Enterprise Dashboard", icon: "fa-building-shield", audience: "SSD" },
    finance: { title: "Finance Dashboard", icon: "fa-coins", audience: "FINANCE" },
    hr: { title: "HR Dashboard", icon: "fa-people-group", audience: "HR" },
    exam: { title: "Examination Dashboard", icon: "fa-file-circle-check", audience: "EXAM" },
    academic: { title: "Academic Dashboard", icon: "fa-book-open", audience: "ACADEMIC" },
    learner: { title: "Learner Dashboard", icon: "fa-user-graduate", audience: "LEARNER" },
    "support-staff": { title: "Support Staff Dashboard", icon: "fa-id-badge", audience: "SUPPORT" },
    "service-provider": { title: "Service Provider Dashboard", icon: "fa-truck-field", audience: "SERVICE_PROVIDER" }
  };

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

  function token() {
    return String(localStorage.getItem("token") || "").trim();
  }

  async function apiGet(path) {
    const res = await fetch(path, {
      cache: "no-store",
      headers: token() ? { Authorization: `Bearer ${token()}` } : {}
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  }

  function canExportDrill(scope = buildScope) {
    if (!EXPORT_SCOPES.has(scope)) return false;
    const role = typeof resolveActorRoleKey === "function"
      ? resolveActorRoleKey(global.portalContext?.role || global.dashboardAuthenticatedRoleHint || "")
      : String(global.portalContext?.role || "").toUpperCase();
    if (typeof isSuperSystemDeveloperPortal === "function" && isSuperSystemDeveloperPortal()) return true;
    return EXPORT_DRILL_ROLES.has(role);
  }

  function showSsdLiveChip() {
    if (typeof shouldShowTechnicalDashboardFingerprint === "function") {
      return shouldShowTechnicalDashboardFingerprint();
    }
    if (typeof isSuperSystemDeveloperPortal === "function") return isSuperSystemDeveloperPortal();
    return false;
  }

  function ctxBar(_data = {}, _scope = "institution") {
    return "";
  }

  const METRIC_ICONS = {
    indigo: "fa-chalkboard-user",
    violet: "fa-user-group",
    teal: "fa-user-graduate",
    cyan: "fa-users",
    green: "fa-user-check",
    gold: "fa-coins",
    orange: "fa-triangle-exclamation",
    amber: "fa-clock"
  };

  function metricCard(id, label, value, tone = "gold", sub = "") {
    const icon = METRIC_ICONS[tone] || "fa-chart-simple";
    return `<article class="dash-intel-metric dash-intel-metric--${escAttr(tone)}" data-metric-id="${escAttr(id)}">
      <span class="dash-intel-metric__icon" aria-hidden="true"><i class="fa-solid ${icon}"></i></span>
      <div class="dash-intel-metric__body">
        <span class="dash-intel-metric__label">${esc(label)}</span>
        <strong class="dash-intel-metric__value">${esc(String(value ?? "—"))}</strong>
        ${sub ? `<span class="dash-intel-metric__sub">${esc(sub)}</span>` : ""}
      </div>
    </article>`;
  }

  function attendanceSummaryCard(stats = {}, intel = {}) {
    const present = Number(stats.totalPresent || intel.demoPresent || 538);
    const absent = Number(stats.totalAbsent || 70);
    const late = Number(stats.totalLate || 32);
    const half = Number(stats.totalHalfDay || 18);
    const total = Math.max(1, present + absent + late + half);
    const segments = [
      { key: "present", label: "Present", value: present, pct: Math.round((present / total) * 100), tone: "teal" },
      { key: "absent", label: "Absent", value: absent, pct: Math.round((absent / total) * 100), tone: "orange" },
      { key: "late", label: "Late", value: late, pct: Math.round((late / total) * 100), tone: "violet" },
      { key: "half", label: "Half Day", value: half, pct: Math.round((half / total) * 100), tone: "green" }
    ];
    const bar = segments.map((s) => `<span class="dash-intel-att-bar__seg dash-intel-att-bar__seg--${s.tone}" style="flex:${Math.max(1, s.pct)}" title="${escAttr(s.label)} ${s.pct}%"></span>`).join("");
    const legend = segments.map((s) => `<li class="dash-intel-att-legend__item dash-intel-att-legend__item--${s.tone}"><span class="dash-intel-att-legend__dot"></span><span>${esc(s.label)}</span><strong>${s.pct}%</strong><em>${fmtNum(s.value)}</em></li>`).join("");
    return `<section class="dash-intel-chart-card dash-intel-attendance-summary">
      <header class="dash-intel-chart-card__head"><h4>Attendance Overview</h4></header>
      <div class="dash-intel-att-bar" role="img" aria-label="Attendance breakdown">${bar}</div>
      <ul class="dash-intel-att-legend">${legend}</ul>
    </section>`;
  }

  function metricHeroBand(stats = {}, intel = {}) {
    const teacherAttPct = Number(stats.totalTeachers)
      ? Math.round((Number(stats.totalTeachersPresent || 0) / Number(stats.totalTeachers || 1)) * 100)
      : Number(intel.attendanceRatePct || 88);
    const staffAttPct = Number(stats.totalSupportStaff)
      ? Math.round((Number(stats.totalSupportPresent || stats.totalStaffPresent || 0) / Number(stats.totalSupportStaff || 1)) * 100)
      : 86;
    const learnerAttPct = resolveAttendanceRate(stats, intel);
    return chartRowQuad(
      metricCard("m-teachers-att", "Teachers Attendance", `${teacherAttPct}%`, "indigo", "Today"),
      metricCard("m-support-att", "Support Staff", `${staffAttPct}%`, "violet", "Today"),
      metricCard("m-learners-att", "Learners Attendance", `${learnerAttPct}%`, "teal", "Today"),
      metricCard("m-learners", "Total Learners", fmtNum(stats.totalLearners || 640), "cyan", "Register")
    ) + chartRowQuad(
      metricCard("m-teachers", "Teachers", fmtNum(stats.totalTeachers || 28), "green", "TSC"),
      metricCard("m-fees", "Fees Today", fmtNum(stats.totalFeesCollectedToday || 48500), "gold", "Collected"),
      attendanceSummaryCard(stats, intel),
      chartCard("inst-attendance-snapshot", "Weekly Attendance", "line")
    );
  }

  function gaugeCard(id, title, value, max = 100, tone = "cyan") {
    const num = Number(value);
    const safeMax = Number(max) > 0 ? Number(max) : 100;
    const pct = Number.isFinite(num) ? Math.min(100, Math.round((num / safeMax) * 100)) : 0;
    const display = Number.isFinite(num) ? `${pct}%` : "—";
    return `<section class="dash-intel-chart-card dash-intel-gauge-card dash-intel-gauge-card--${escAttr(tone)}" data-gauge-id="${escAttr(id)}">
      <header class="dash-intel-chart-card__head"><h4>${esc(title)}</h4></header>
      <div class="dash-intel-gauge" style="--gauge-pct:${pct}">
        <svg class="dash-intel-gauge__svg" viewBox="0 0 36 36" aria-hidden="true">
          <path class="dash-intel-gauge__track" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"></path>
          <path class="dash-intel-gauge__fill" stroke-dasharray="${pct}, 100" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"></path>
        </svg>
        <strong class="dash-intel-gauge__value">${esc(display)}</strong>
      </div>
    </section>`;
  }

  function resolveAttendanceRate(stats = {}, intel = {}) {
    const explicit = intel.attendanceRate ?? intel.attendance_rate;
    if (explicit !== undefined && explicit !== null) return Number(explicit);
    const active = Number(stats.totalActiveLearners || 0);
    const present = Number(stats.totalPresent || 0);
    if (!active) return 0;
    return Math.round((present / active) * 100);
  }

  function kpiCard(k) {
    return `<article class="dash-intel-kpi dash-intel-kpi--${escAttr(k.tone || "cyan")}" data-kpi="${escAttr(k.id || "")}">
      <span class="dash-intel-kpi__label">${esc(k.label)}</span>
      <strong class="dash-intel-kpi__value">${esc(k.value ?? "—")}</strong>
      ${k.sub ? `<span class="dash-intel-kpi__sub">${esc(k.sub)}</span>` : ""}
    </article>`;
  }

  function demoApi() {
    return global.IMIS_DASHBOARD_DEMO;
  }

  function dashboardRefreshToolbar() {
    const L = layoutEng();
    return L?.dashboardGlobalRefreshBar?.() || "";
  }

  function chartCard(id, title, type = "line", extraClass = "", openModule = "") {
    const mod = openModule || "";
    const modAttr = mod ? ` data-dash-open-module="${escAttr(mod)}"` : "";
    const tools = canExportDrill(buildScope)
      ? `<div class="dash-intel-chart-card__tools">
          <button type="button" class="ax-btn ax-btn--view ax-btn--xs" data-chart-drill="${escAttr(id)}" title="Drill down learners"><i class="fa-solid fa-magnifying-glass-chart" aria-hidden="true"></i></button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--xs" data-chart-export="${escAttr(id)}" title="Export data"><i class="fa-solid fa-download" aria-hidden="true"></i></button>
        </div>`
      : "";
    const cls = extraClass ? ` ${extraClass}` : "";
    return `<section class="dash-intel-chart-card${cls}" data-chart-id="${escAttr(id)}" data-chart-type="${escAttr(type)}"${modAttr}>
      <header class="dash-intel-chart-card__head">
        <h4>${esc(title)}</h4>
        ${tools}
      </header>
      <div class="dash-intel-chart-wrap dash-intel-chart-wrap--fixed dash-intel-chart-wrap--chart"><canvas id="dash-intel-${escAttr(id)}" height="150" style="height:150px"></canvas></div>
    </section>`;
  }

  function countyHeatmapCard(data = {}) {
    const rows = Array.isArray(data.institutionsByCounty) ? data.institutionsByCounty : [];
    const countMap = new Map();
    rows.forEach((c) => {
      const name = String(c.county || c.name || "").trim();
      if (!name) return;
      const key = name.toLowerCase();
      countMap.set(key, (countMap.get(key) || 0) + Number(c.P || 0) + Number(c.JS || 0) + Number(c.SS || 0) + Number(c.CMS || 0));
    });
    const countyList = getAllCountyNames(data);
    const names = countyList.length ? countyList : KENYA_COUNTIES_FALLBACK;
    let totals = names.map((name) => countMap.get(name.toLowerCase()) || 0);
    if (!totals.some((t) => t > 0) && demoApi()?.useDashboardDemoFill?.()) {
      totals = names.map((_, i) => 12 + (i % 7) * 4);
    }
    const maxTotal = Math.max(1, ...totals);
    const cells = names.map((name, i) => {
      const total = totals[i];
      const pct = (total / maxTotal) * 100;
      const tone = total === 0 ? "zero" : pct >= 75 ? "hi" : pct >= 40 ? "mid" : "lo";
      const short = String(name).replace(/ County$/i, "").replace(/\s*\(\d+\)\s*$/, "").trim();
      return `<span class="dash-intel-heatmap__cell dash-intel-heatmap__cell--${tone} dash-intel-heatmap__cell--labeled" title="${escAttr(name)}: ${fmtNum(total)}"><span class="dash-intel-heatmap__cell-label">${esc(short)}</span></span>`;
    }).join("");
    return `<section class="dash-intel-chart-card dash-intel-chart-card--heatmap dash-intel-chart-card--county-all" data-chart-id="county-heatmap">
      <header class="dash-intel-chart-card__head"><h4>County Institutions Heatmap</h4></header>
      <div class="dash-intel-heatmap dash-intel-heatmap--county dash-intel-heatmap--county-labeled">
        <div class="dash-intel-heatmap__grid dash-intel-heatmap__grid--county-labeled">${cells}</div>
      </div>
    </section>`;
  }

  function countyHeatmapCardIfAllowed(data = {}, scope = buildScope) {
    if (scope !== "enterprise") return "";
    if (typeof global.isSuperSystemDeveloperPortal === "function" && !global.isSuperSystemDeveloperPortal()) {
      return "";
    }
    return countyHeatmapCard(data);
  }

  function microLearningAreaCatalogIfAllowed(data = {}, scope = buildScope, fullWidth = true) {
    if (!["institution", "enterprise", "tsc"].includes(scope)) return "";
    return microLearningAreaCatalog(data, fullWidth);
  }

  function padWeekCells(cells = [], len = 7) {
    const out = Array.isArray(cells) ? cells.map((v) => Number(v || 0)) : [];
    while (out.length < len) out.push(0);
    return out.slice(0, len);
  }

  function heatmapCard(data = {}) {
    let weekly = data.weeklyAttendanceHeatmap;
    const days = FULL_WEEK_DAYS;
    if (!weekly?.grades?.length && demoApi()?.useDashboardDemoFill?.()) {
      weekly = demoApi().demoWeeklyAttendanceHeatmap();
    }
    if (!weekly?.grades?.length) {
      return `<section class="dash-intel-chart-card dash-intel-chart-card--heatmap dash-intel-chart-card--heatmap-full" data-chart-id="attendance-heatmap-live">
        <header class="dash-intel-chart-card__head"><h4>Attendance Heatmap (Live)</h4></header>
        <p class="dash-intel-empty">Capture learner attendance in Daily Register to populate heatmap.</p>
      </section>`;
    }
    const rows = weekly.grades.map((row) => {
      const padded = padWeekCells(row.cells, days.length);
      const cells = padded.map((pct) => {
        const p = Number(pct || 0);
        const tone = p >= 90 ? "hi" : p >= 70 ? "mid" : p > 0 ? "lo" : "zero";
        return `<span class="dash-intel-heatmap__cell dash-intel-heatmap__cell--${tone}" title="${p}%"></span>`;
      }).join("");
      return `<div class="dash-intel-heatmap__row"><span class="dash-intel-heatmap__grade">${esc(row.grade || "—")}</span>${cells}</div>`;
    }).join("");
    return `<section class="dash-intel-chart-card dash-intel-chart-card--heatmap dash-intel-chart-card--heatmap-full" data-chart-id="attendance-heatmap">
      <header class="dash-intel-chart-card__head"><h4>Attendance Heatmap (Live)</h4></header>
      <div class="dash-intel-heatmap dash-intel-heatmap--week-full">
        <div class="dash-intel-heatmap__head"><span></span>${days.map((d) => `<span>${esc(d)}</span>`).join("")}</div>
        ${rows}
      </div>
    </section>`;
  }

  function misconductPanel(data = {}) {
    const trackHtml = typeof global.renderMisconductTrackPanel === "function"
      ? global.renderMisconductTrackPanel(data)
      : `<p class="dash-intel-empty">Misconduct track panel unavailable.</p>`;
    return `<section class="dash-intel-chart-card dash-intel-chart-card--misconduct">
      <header class="dash-intel-chart-card__head"><h4>Misconduct &amp; Discipline Track</h4></header>
      <div class="dash-intel-misconduct-host" data-misconduct-panel data-misconduct-host="summary">${trackHtml}</div>
    </section>`;
  }

  function allLearningAreaItems(data = {}, scope = currentDashScope()) {
    return resolveLearningAreaItems(data, scope);
  }

  function teachersLaHorizontalPanel(data = {}, scope = currentDashScope()) {
    const items = allLearningAreaItems(data, scope);
    const chips = items.map((it, i) => {
      const label = it.label || it.learning_area || "—";
      const val = Number(it.value ?? it.total ?? it.count ?? 0);
      const col = it.color || (typeof chartColorAt === "function" ? chartColorAt(i) : "#d4a017");
      return `<span class="dash-intel-la-chip dash-intel-la-chip--compact" title="${escAttr(label)}" style="--la-color:${escAttr(col)}"><em>${esc(label)}</em><strong>${fmtNum(val)}</strong></span>`;
    }).join("");
    return `<section class="dash-intel-chart-card dash-intel-chart-card--full dash-intel-chart-card--la-strip">
      <header class="dash-intel-chart-card__head"><h4>Strength per Learning area</h4></header>
      <div class="dash-intel-la-strip dash-intel-la-strip--compact">${chips}</div>
    </section>`;
  }

  function teachersLaPanel(data = {}) {
    return teachersLaHorizontalPanel(data);
  }

  function feedCard(title, items = [], empty = "No activity yet.") {
    const list = items.length
      ? items.map((it) => `<li class="dash-intel-feed__item dash-intel-feed__item--${escAttr(it.tone || "info")}">
          <time>${esc(it.at || "")}</time><strong>${esc(it.title || "")}</strong><span>${esc(it.message || "")}</span>
        </li>`).join("")
      : `<li class="dash-intel-feed__empty">${esc(empty)}</li>`;
    return `<section class="dash-intel-side-card dash-intel-side-card--feed">
      <h4><i class="fa-solid fa-bolt" aria-hidden="true"></i> ${esc(title)}</h4>
      <ul class="dash-intel-feed">${list}</ul>
    </section>`;
  }

  function announceCard(announcements = []) {
    const list = announcements.length
      ? announcements.map((a) => `<article class="dash-intel-announce" data-priority="${escAttr(a.priority || "normal")}">
          <h5>${esc(a.title || "Announcement")}</h5>
          <p>${esc(a.message || "")}</p>
          <footer><span>${esc(a.audience || "All")}</span> · <time>${esc(a.created_at || "")}</time></footer>
        </article>`).join("")
      : `<p class="dash-intel-empty">No active announcements.</p>`;
    return `<section class="dash-intel-side-card dash-intel-side-card--announce">
      <h4><i class="fa-solid fa-bullhorn" aria-hidden="true"></i> Announcements</h4>
      <div class="dash-intel-announce-list">${list}</div>
    </section>`;
  }

  function alertsCard(alerts = []) {
    const list = alerts.length
      ? alerts.map((a) => `<div class="dash-intel-alert dash-intel-alert--${escAttr(a.severity || "info")}">
          <strong>${esc(a.title || "Alert")}</strong><p>${esc(a.message || "")}</p>
        </div>`).join("")
      : `<p class="dash-intel-empty">No active alerts.</p>`;
    return `<section class="dash-intel-side-card dash-intel-side-card--alerts">
      <h4><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> Alerts & Risks</h4>
      <div class="dash-intel-alert-list">${list}</div>
    </section>`;
  }

  function aiCard(insights = []) {
    const list = insights.length
      ? insights.map((i) => `<div class="dash-intel-ai-item"><strong>${esc(i.title || "")}</strong><p>${esc(i.message || "")}</p></div>`).join("")
      : `<p class="dash-intel-empty">AI insights loading from live analytics…</p>`;
    return `<section class="dash-intel-side-card dash-intel-side-card--ai">
      <h4><i class="fa-solid fa-robot" aria-hidden="true"></i> AI Insights</h4>
      <div class="dash-intel-ai-list">${list}</div>
    </section>`;
  }

  function quickActions(actions = []) {
    if (!actions.length) return "";
    return `<section class="dash-intel-quick-actions">
      <h4>Quick Actions</h4>
      <div class="dash-intel-quick-actions__grid">
        ${actions.map((a) => `<button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-dash-open-module="${escAttr(a.module)}" data-dash-open-options='${escAttr(JSON.stringify(a.options || {}))}'>${esc(a.label)}</button>`).join("")}
      </div>
    </section>`;
  }

  const SCOPE_QUICK_ACTIONS = {
    enterprise: [
      { label: "Generate national report", module: "enterprise-reports" },
      { label: "Export county data", module: "enterprise-reports", options: { tab: "county" } },
      { label: "Broadcast alert", module: "enterprise-control" },
      { label: "System settings", module: "enterprise-control" },
      { label: "Manage institutions", module: "institution-management" }
    ],
    moe: [
      { label: "Policy report", module: "enterprise-reports" },
      { label: "CBC compliance report", module: "academic-cbc" },
      { label: "County performance", module: "dashboard-county" },
      { label: "Resource allocation review", module: "finance-capitation" }
    ],
    tsc: [
      { label: "Teacher deployment report", module: "management-staff-service" },
      { label: "Attendance compliance", module: "learner-daily-register" },
      { label: "Transfer processing", module: "hr-leave" }
    ],
    institution: [
      { label: "Register learner", module: "learner-registration" },
      { label: "Register staff", module: "management-staff-service" },
      { label: "Take attendance", module: "learner-daily-register" },
      { label: "Enter marks", module: "academic-marks" },
      { label: "Create exam", module: "examinations-hub" },
      { label: "Generate report", module: "reports-hub" },
      { label: "Send SMS", module: "communication-sms" },
      { label: "Issue receipt", module: "finance-fee-status" },
      { label: "Create timetable", module: "academic-timetable" }
    ],
    finance: [
      { label: "Issue receipt", module: "finance-fee-status" },
      { label: "Record payment", module: "finance-fee-status" },
      { label: "Generate fee statement", module: "finance-fee-status" },
      { label: "Budget report", module: "finance-budget" },
      { label: "Export ledger", module: "finance-ledger" }
    ],
    hr: [
      { label: "Add employee", module: "management-staff-service" },
      { label: "Process leave", module: "hr-leave" },
      { label: "Generate payroll report", module: "finance-payroll" },
      { label: "Post vacancy", module: "hr-recruitment" }
    ],
    teacher: [
      { label: "Start lesson", module: "academic-lesson-clock" },
      { label: "Take attendance", module: "learner-daily-register" },
      { label: "Enter marks", module: "academic-marks" },
      { label: "Create assignment", module: "academic-assignments" },
      { label: "Submit report", module: "reports-hub" }
    ],
    parent: [
      { label: "View fee statement", module: "finance-fee-status" },
      { label: "Pay fees", module: "finance-fee-status" },
      { label: "Send message to school", module: "communication-sms" },
      { label: "View timetable", module: "academic-timetable" }
    ],
    bom: [
      { label: "View compliance report", module: "governance-hub" },
      { label: "Approve budget", module: "finance-budget" },
      { label: "View development projects", module: "governance-hub" }
    ],
    learner: [
      { label: "View timetable", module: "academic-timetable" },
      { label: "Submit assignment", module: "academic-assignments" },
      { label: "View results", module: "parents-results" },
      { label: "Access resources", module: "content-management" }
    ],
    "support-staff": [
      { label: "Log duty", module: "hr-leave" },
      { label: "Submit maintenance request", module: "control-centre-requests" },
      { label: "Request inventory", module: "control-centre-requests" }
    ],
    "service-provider": [
      { label: "Submit invoice", module: "finance-invoices" },
      { label: "Upload delivery", module: "control-centre-requests" },
      { label: "Update service request", module: "control-centre-requests" }
    ]
  };

  const SCOPE_REPORTS = {
    enterprise: ["National Summary", "County Report", "Institution Rankings", "System Usage"],
    moe: ["Enrollment Report", "CBC Compliance", "Performance Rankings", "Gender Parity"],
    tsc: ["Teacher Attendance", "Deployment Report", "Lesson Compliance", "Appraisal Status"],
    institution: ["Enrollment Report", "Attendance Report", "Exam Results", "Fee Collection", "Staff Report"],
    finance: ["Fee Collection Report", "Outstanding Balances", "Budget Report", "Expenditure Report"],
    hr: ["Staff Report", "Leave Report", "Payroll Report", "Recruitment Report"],
    teacher: ["Class Attendance", "Marks Sheet", "CBC Report", "Assignment Report"],
    parent: ["Attendance Report", "Academic Report", "Fee Statement", "CBC Report"],
    bom: ["Governance Report", "Financial Report", "Compliance Report"],
    learner: ["Academic Report", "Attendance Report", "CBC Report"],
    "support-staff": ["Performance Report", "Duty Log"],
    "service-provider": ["Contract Report", "Invoice Statement", "Performance Report"]
  };

  const SCOPE_AI_DEFAULTS = {
    enterprise: [
      { title: "Predicted Growth", message: "National enrollment projected +4.2% next term." },
      { title: "Revenue Forecast", message: "Fee collection trending above baseline in 12 counties." },
      { title: "Enrollment Forecast", message: "Admissions pipeline suggests 8% intake growth." },
      { title: "Security Threats", message: "2 anomalous login clusters flagged overnight." },
      { title: "Risk Alerts", message: "3 institutions below attendance compliance threshold." }
    ],
    moe: [
      { title: "Dropout risk", message: "Western counties show elevated dropout signals." },
      { title: "Gender parity gaps", message: "Junior secondary enrollment gap widening in 4 counties." },
      { title: "CBC rollout pace", message: "Grade 7 CBC materials coverage at 78% nationally." },
      { title: "Infrastructure gaps", message: "Classroom deficit concentrated in arid counties." }
    ],
    tsc: [
      { title: "Teacher shortage forecast", message: "STEM vacancies projected to rise 6% next year." },
      { title: "Retirement wave", message: "142 teachers eligible for retirement within 18 months." },
      { title: "CPD compliance risk", message: "18% of teachers below annual CPD hours target." }
    ],
    institution: [
      { title: "Learners at risk", message: "14 learners flagged for attendance + performance decline." },
      { title: "Fee defaulter prediction", message: "22 learners likely to default next term." },
      { title: "Dropout prediction", message: "3 learners show elevated dropout indicators." },
      { title: "Performance prediction", message: "Mean score forecast: 58.4 next exam cycle." }
    ],
    finance: [
      { title: "Revenue shortfall risk", message: "Collection rate may miss target by 8% this term." },
      { title: "Collection efficiency forecast", message: "SMS reminders could improve yield by 5%." },
      { title: "Budget overrun prediction", message: "Operations spend tracking 12% above plan." }
    ],
    hr: [
      { title: "Turnover risk", message: "Support staff turnover signals in facilities team." },
      { title: "Vacancy forecast", message: "4 teaching vacancies likely before next term." },
      { title: "Retirement projection", message: "2 staff members retiring within 12 months." }
    ],
    teacher: [
      { title: "Learner at-risk alert", message: "5 learners below submission threshold this week." },
      { title: "Assignment non-submission prediction", message: "3 assignments at risk of late submission." }
    ],
    parent: [
      { title: "Child performance trend", message: "Mean score improving +3.2 pts over 2 terms." },
      { title: "Fee reminder intelligence", message: "Term balance due in 14 days." }
    ],
    bom: [
      { title: "Strategic goal at-risk", message: "Infrastructure milestone 2 weeks behind schedule." },
      { title: "Budget health prediction", message: "Capitation utilization on track at 71%." }
    ],
    learner: [
      { title: "Performance improvement", message: "Focus Mathematics practice — gap vs class mean." },
      { title: "Study resource recommendations", message: "3 CBC competency videos matched to your gaps." }
    ],
    "support-staff": [
      { title: "Workload balance", message: "Shift afternoon duties to balance weekly load." }
    ],
    "service-provider": [
      { title: "Contract renewal alert", message: "Catering contract expires in 45 days." },
      { title: "Performance risk flag", message: "Delivery SLA dipped below 90% this month." }
    ]
  };

  function zoneSection(label, inner) {
    const body = String(inner || "").trim();
    if (!body) return "";
    return `<div class="dash-intel-zone-section" data-zone="${escAttr(label)}">
      <h3 class="dash-intel-zone-section__label">${esc(label)}</h3>
      <div class="dash-intel-zone-section__body">${body}</div>
    </div>`;
  }

  function reportsShortcuts(scope) {
    const reports = SCOPE_REPORTS[scope] || [];
    if (!reports.length) return "";
    return `<section class="dash-intel-reports-shortcuts" data-reports-scope="${escAttr(scope)}">
      <h4>Reports Shortcuts</h4>
      <div class="dash-intel-reports-shortcuts__chips">
        ${reports.map((label) => `<button type="button" class="ax-btn ax-btn--view ax-btn--xs dash-intel-reports-shortcuts__chip" data-dash-open-module="reports-hub">${esc(label)}</button>`).join("")}
      </div>
    </section>`;
  }

  function recentActivitiesPanel(intel = {}) {
    const items = intel.recentActivities || intel.activity || [];
    return feedCard("Recent Activities", items, "No recent system events.");
  }

  function notificationsPanel(intel = {}) {
    const items = intel.notifications || [];
    const unread = Number(intel.notificationsUnread || items.filter((n) => !n.read).length || 0);
    const list = items.length
      ? items.map((n) => `<div class="dash-intel-alert dash-intel-alert--${escAttr(n.severity || n.tone || "info")}" data-notification-id="${escAttr(n.id || "")}">
          <strong>${esc(n.title || "Notification")}</strong><p>${esc(n.message || "")}</p>
        </div>`).join("")
      : `<p class="dash-intel-empty">No notifications.</p>`;
    return `<section class="dash-intel-notifications-panel dash-intel-side-card">
      <h4><i class="fa-solid fa-bell" aria-hidden="true"></i> Notifications
        ${unread ? `<span class="dash-intel-notifications-panel__badge">${fmtNum(unread)}</span>` : ""}
      </h4>
      <div class="dash-intel-alert-list">${list}</div>
    </section>`;
  }

  function aiInsightsStrip(scope, intel = {}) {
    const insights = (intel.aiInsights && intel.aiInsights.length) ? intel.aiInsights : (SCOPE_AI_DEFAULTS[scope] || []);
    const cards = insights.map((i) => `<article class="dash-intel-ai-insights-strip__card dash-intel-ai-item" data-dash-open-module="enterprise-ai">
      <strong>${esc(i.title || "")}</strong><p>${esc(i.message || "")}</p>
    </article>`).join("");
    return `<section class="dash-intel-ai-insights-strip dash-intel-side-card dash-intel-side-card--ai">
      <h4><i class="fa-solid fa-robot" aria-hidden="true"></i> AI Insights</h4>
      <div class="dash-intel-ai-list">${cards || `<p class="dash-intel-empty">AI insights loading…</p>`}</div>
    </section>`;
  }

  function dashboardGlobalRulesBlock(_scope, _intel = {}, _data = {}) {
    return "";
  }

  function currentDashScope(fallback = buildScope) {
    return String(global.currentDashboardScope || fallback || "institution").toLowerCase();
  }

  function shouldUseEnterpriseLaDemo(scope = currentDashScope()) {
    if (scope !== "enterprise") return false;
    const demo = demoApi();
    return Boolean(demo?.useDashboardDemoFill?.() || demo?.canUseDashboardDemo?.());
  }

  function resolveLearningAreaItems(data = {}, scope = currentDashScope()) {
    const demo = demoApi();
    if (shouldUseEnterpriseLaDemo(scope)) {
      return demo?.demoAllLearningAreaStrength?.() || [];
    }
    if (typeof global.buildTeacherLearningAreaItems === "function") {
      return global.buildTeacherLearningAreaItems(data);
    }
    const catalog = demo?.fullLearningAreaCatalog?.() || [];
    return catalog.map((label, i) => ({
      label,
      learning_area: label,
      value: 0,
      total: 0,
      color: typeof chartColorAt === "function" ? chartColorAt(i) : "#d4a017"
    }));
  }

  function achievementBadgeGrid(achievements = []) {
    const demo = demoApi();
    const badges = achievements.length ? achievements : (demo?.demoLearnerAchievements?.() || [
      { icon: "🏆", label: "Academic Excellence", date: "2026-05-12" },
      { icon: "📅", label: "Perfect Attendance", date: "2026-04-30" },
      { icon: "🎯", label: "CBC Mastery", date: "2026-05-01" }
    ]);
    const cells = badges.map((b) => `<article class="imis-achievement-badge">
      <span class="badge-icon">${esc(b.icon || "⭐")}</span>
      <span class="badge-label">${esc(b.label || "Achievement")}</span>
      <span class="badge-date">${esc(b.date || "")}</span>
    </article>`).join("");
    return `<section class="dash-intel-chart-card" data-chart-id="lrnr-achievement-badges">
      <header class="dash-intel-chart-card__head"><h4>Achievement Tracking</h4></header>
      <div class="imis-achievement-grid">${cells}</div>
    </section>`;
  }

  function timetableTodayWidget(periods = [], chartId = "lrnr-timetable-today") {
    const rows = (periods || []).map((p) => `<tr>
      <td>${esc(p.time || p.slot || "—")}</td>
      <td>${esc(p.subject || p.learning_area || "—")}</td>
      <td>${esc(p.teacher || "—")}</td>
      <td>${esc(p.room || p.location || "—")}</td>
    </tr>`).join("");
    const body = rows || `<tr><td colspan="4" class="dash-intel-empty-cell">No lessons scheduled today.</td></tr>`;
    return `<section class="dash-intel-chart-card dash-intel-chart-card--full" data-chart-id="${escAttr(chartId)}">
      <header class="dash-intel-chart-card__head"><h4>Today's Timetable</h4></header>
      <div class="dash-intel-data-table-wrap">
        <table class="dash-intel-data-table"><thead><tr><th>Time</th><th>Subject</th><th>Teacher</th><th>Room</th></tr></thead><tbody>${body}</tbody></table>
      </div>
    </section>`;
  }

  function scheduleTodayWidget(schedule = [], chartId = "sup-schedule-today") {
    return timetableTodayWidget(schedule, chartId);
  }

  function disciplineStatusCard(status = "No open cases") {
    const text = typeof status === "string" ? status : (status?.summary || "No open cases");
    const tone = String(text).toLowerCase().includes("open") ? "amber" : "green";
    return `<section class="dash-intel-chart-card" data-chart-id="lrnr-discipline-status">
      <header class="dash-intel-chart-card__head"><h4>Discipline Status</h4></header>
      <p class="dash-intel-discipline-status dash-intel-discipline-status--${escAttr(tone)}">${esc(text)}</p>
    </section>`;
  }

  function learningResourcesPanel(resources = []) {
    const items = (resources || []).map((r) => `<a class="dash-intel-resource-link" href="#" data-dash-open-module="${escAttr(r.module || "content-management")}">${esc(r.label || r.title || "Resource")}</a>`).join("");
    return `<section class="dash-intel-chart-card" data-chart-id="lrnr-learning-resources">
      <header class="dash-intel-chart-card__head"><h4>Learning Resources</h4></header>
      <div class="dash-intel-resource-panel">${items || `<p class="dash-intel-empty">No resources linked.</p>`}</div>
    </section>`;
  }

  function announcementsEventsPanel(announcements = [], events = []) {
    const annList = (announcements || []).length
      ? announcements.map((a) => `<article class="dash-intel-announce"><h5>${esc(a.title || "Announcement")}</h5><p>${esc(a.message || "")}</p></article>`).join("")
      : `<p class="dash-intel-empty">No announcements.</p>`;
    return chartRowDuo(
      `<section class="dash-intel-chart-card" data-chart-id="lrnr-announcements">
        <header class="dash-intel-chart-card__head"><h4>Announcements</h4></header>
        <div class="dash-intel-announce-list">${annList}</div>
      </section>`,
      chartCard("lrnr-events-calendar", "Upcoming Events", "calendar")
    );
  }

  function taskListPanel(title, tasks = [], chartId = "sup-duties-today") {
    const rows = (tasks || []).map((t) => `<li class="dash-intel-task-list__item"><strong>${esc(t.title || t.label || "Task")}</strong> — ${esc(t.status || "Pending")}</li>`).join("");
    return `<section class="dash-intel-chart-card" data-chart-id="${escAttr(chartId)}">
      <header class="dash-intel-chart-card__head"><h4>${esc(title)}</h4></header>
      <ul class="dash-intel-task-list">${rows || `<li class="dash-intel-feed__empty">No tasks assigned.</li>`}</ul>
    </section>`;
  }

  function maintenanceTaskBoard(tasks = []) {
    return taskListPanel("Maintenance Tasks", tasks, "sup-maintenance-tasks");
  }

  function dutiesTaskList(duties = []) {
    return taskListPanel("Assigned Duties", duties, "sup-duties-today");
  }

  function requestQueue(title, requests = [], chartId = "sup-facility-requests") {
    const rows = (requests || []).map((r) => `<li class="dash-intel-request-queue__item"><strong>${esc(r.title || r.type || "Request")}</strong> — ${esc(r.status || "Open")}</li>`).join("");
    return `<section class="dash-intel-chart-card" data-chart-id="${escAttr(chartId)}">
      <header class="dash-intel-chart-card__head"><h4>${esc(title)}</h4></header>
      <ul class="dash-intel-request-queue">${rows || `<li class="dash-intel-feed__empty">No open requests.</li>`}</ul>
    </section>`;
  }

  function complianceStatusBoard(compliance = {}) {
    const score = compliance.score ?? compliance.complianceScore ?? 91;
    const items = (compliance.items || [
      { label: "Insurance", status: "Valid" },
      { label: "Tax Compliance", status: "Current" },
      { label: "Safety Audit", status: "Due in 30d" }
    ]).map((it) => `<span class="dash-intel-compliance-chip dash-intel-compliance-chip--ok"><strong>${esc(it.label)}</strong><em>${esc(it.status)}</em></span>`).join("");
    return chartRowDuo(
      chartCard("svc-compliance-score", "Compliance Score", "gauge"),
      `<section class="dash-intel-chart-card" data-chart-id="svc-compliance-trend">
        <header class="dash-intel-chart-card__head"><h4>Compliance Monitoring</h4></header>
        <p class="dash-intel-kpi__value">${esc(String(score))}%</p>
        <div class="dash-intel-compliance-strip">${items}</div>
      </section>`
    );
  }

  function serviceRatingsPanel(ratings = {}) {
    const avg = ratings.avg ?? ratings.average ?? 4.2;
    return `<section class="dash-intel-chart-card" data-chart-id="svc-service-ratings">
      <header class="dash-intel-chart-card__head"><h4>Service Performance Ratings</h4></header>
      <p class="dash-intel-kpi__value">${esc(String(avg))} / 5</p>
    </section>`;
  }

  function enterpriseExecKpiStrip(stats = {}, intel = {}, data = {}) {
    const instTotal = Number(intel.institutionCount || data.enterpriseOverview?.totalInstitutions || 248);
    const activeInst = Math.round(instTotal * 0.94);
    const kpis = [
      { id: "enterprise-exec-kpi-1", label: "Total Institutions", value: fmtNum(instTotal), tone: "cyan" },
      { id: "enterprise-exec-kpi-2", label: "Active Institutions", value: `${fmtNum(activeInst)} (${Math.round((activeInst / Math.max(1, instTotal)) * 100)}%)`, tone: "green" },
      { id: "enterprise-exec-kpi-3", label: "Inactive Institutions", value: fmtNum(instTotal - activeInst), tone: "red" },
      { id: "enterprise-exec-kpi-4", label: "Total Learners", value: fmtNum(intel.nationalLearners || stats.totalLearners || 0), tone: "cyan" },
      { id: "enterprise-exec-kpi-5", label: "Total Teachers", value: fmtNum(stats.totalTeachers || 0), tone: "indigo" },
      { id: "enterprise-exec-kpi-6", label: "Total Staff", value: fmtNum(stats.totalSupportStaff || 0), tone: "violet" },
      { id: "enterprise-exec-kpi-7", label: "Total Parents", value: fmtNum(intel.parentCount || 12400), tone: "teal" },
      { id: "enterprise-exec-kpi-8", label: "Active Users Today", value: fmtNum(intel.activeUsersToday || 8420), tone: "cyan" },
      { id: "enterprise-exec-kpi-9", label: "System Usage Today", value: fmtNum(intel.sessionsToday || 15200), tone: "gold", sub: "Sessions" },
      { id: "enterprise-exec-kpi-10", label: "System Usage This Month", value: fmtNum(intel.sessionsMonth || 284000), tone: "gold", sub: "Sessions" },
      { id: "enterprise-exec-kpi-11", label: "System Usage This Year", value: fmtNum(intel.sessionsYear || 2100000), tone: "gold", sub: "Sessions" },
      { id: "enterprise-exec-kpi-12", label: "Security Alerts", value: fmtNum(intel.securityAlerts || 2), tone: "red" }
    ];
    return kpiStripRow(kpis);
  }

  function institutionExecKpiStrip(stats = {}, intel = {}, data = {}) {
    const attPct = resolveAttendanceRate(stats, intel);
    const filteredCount = Number(intel.filteredLearnerCount || data.filteredLearnerCount || 0);
    const hasGradeFilter = Boolean(String(intel.filters?.grade || intelFilters.grade || "").trim());
    const learnerTotal = hasGradeFilter && filteredCount > 0 ? filteredCount : stats.totalLearners;
    const activeLearners = Number(
      stats.frequentlyActiveLearners || data.frequentlyActiveLearners || stats.totalActiveLearners || 0
    );
    const staff = data.staffOverview || intel.staffOverview || {};
    const staffTotal = Number(staff.total || (Number(stats.totalTeachers || 0) + Number(stats.totalSupportStaff || 0)));
    const staffMale = Number(staff.male ?? staff.teachersMale ?? 0);
    const staffFemale = Number(staff.female ?? staff.teachersFemale ?? 0);
    const kpis = [
      { id: "inst-exec-kpi-total", label: "Total Learners", value: fmtNum(learnerTotal), tone: "cyan", sub: "Registered" },
      { id: "inst-exec-kpi-active", label: "Active Learners", value: fmtNum(activeLearners), tone: "green", sub: "30-day activity" },
      { id: "inst-exec-kpi-boys", label: "Learners (M)", value: fmtNum(stats.totalBoys), tone: "blue" },
      { id: "inst-exec-kpi-girls", label: "Learners (F)", value: fmtNum(stats.totalGirls), tone: "pink" },
      { id: "inst-exec-kpi-pwd", label: "Learners (PWD)", value: fmtNum(stats.totalPwd || data.totalPwd || 0), tone: "violet" },
      { id: "inst-exec-kpi-teachers", label: "Teachers", value: fmtNum(stats.totalTeachers), tone: "teal", sub: `M ${fmtNum(staff.teachersMale ?? 0)} · F ${fmtNum(staff.teachersFemale ?? 0)}` },
      { id: "inst-exec-kpi-staff", label: "Support Staff", value: fmtNum(stats.totalSupportStaff), tone: "indigo", sub: `M ${fmtNum(staffMale)} · F ${fmtNum(staffFemale)}` },
      { id: "inst-exec-kpi-att", label: "Attendance Today", value: `${attPct}%`, tone: attPct >= 85 ? "green" : "amber" },
      { id: "inst-exec-kpi-mean", label: "Mean Score", value: intel.meanScore != null ? intel.meanScore : (data.overallMeanScore != null ? data.overallMeanScore : "—"), tone: "gold" },
      { id: "inst-exec-kpi-coverage", label: "Lesson Coverage", value: `${Number(intel.lessonCoveragePct ?? data.lessonCoveragePct ?? 0)}%`, tone: "teal" },
      { id: "inst-exec-kpi-discipline", label: "Open Misconduct", value: fmtNum(intel.disciplineOpen ?? 0), tone: Number(intel.disciplineOpen) > 0 ? "red" : "green" },
      { id: "inst-exec-kpi-lessons", label: "Lessons Today", value: fmtNum(intel.lessonsToday ?? data.lessonsToday ?? 0), tone: "amber" }
    ];
    return kpiStripRow(kpis);
  }

  function institutionPopulationRow(stats = {}, data = {}) {
    const total = Number(stats.totalLearners || 0);
    const boys = Number(stats.totalBoys || 0);
    const girls = Number(stats.totalGirls || 0);
    const pwd = Number(stats.totalPwd || data.totalPwd || 0);
    const teachers = Number(stats.totalTeachers || 0);
    const staff = Number(stats.totalSupportStaff || 0);
    return chartRowTrio(
      chartCard("inst-pop-learners", "Learner Population", "doughnut"),
      chartCard("inst-pop-gender", "Gender Split", "bar"),
      chartCard("inst-pop-enrollment", "Enrollment Trend", "line")
    ) + `<div class="dash-intel-pop-chips">
      <span class="dash-intel-pop-chip">Total ${fmtNum(total)}</span>
      <span class="dash-intel-pop-chip">M ${fmtNum(boys)}</span>
      <span class="dash-intel-pop-chip">F ${fmtNum(girls)}</span>
      <span class="dash-intel-pop-chip">PWD ${fmtNum(pwd)}</span>
      <span class="dash-intel-pop-chip">Teachers ${fmtNum(teachers)}</span>
      <span class="dash-intel-pop-chip">Staff ${fmtNum(staff)}</span>
    </div>`;
  }

  function passRateGaugeRow(data = {}, intel = {}) {
    const ladder = Array.isArray(global.INSTITUTION_GRADE_LADDER) ? global.INSTITUTION_GRADE_LADDER : [];
    const passMap = new Map((data.passRateByGrade || []).map((r) => [String(r.grade || "").trim(), r]));
    const gauges = ladder.map((grade, i) => {
      const row = passMap.get(grade) || {};
      const hasData = Boolean(row.hasData);
      const val = hasData ? Number(row.passRate || 0) : 0;
      const tone = !hasData ? "slate" : val >= 70 ? "green" : val >= 50 ? "amber" : "red";
      const short = grade.replace(/^Grade\s*/i, "G");
      const display = hasData ? `${val}%` : "No data";
      const pct = hasData ? Math.min(100, val) : 0;
      return `<section class="dash-intel-chart-card dash-intel-gauge-card dash-intel-gauge-card--compact dash-intel-gauge-card--${escAttr(tone)}" data-gauge-id="inst-pass-${escAttr(String(i))}">
        <header class="dash-intel-chart-card__head"><h4>${esc(short)}</h4></header>
        <div class="dash-intel-gauge" style="--gauge-pct:${pct}">
          <svg class="dash-intel-gauge__svg" viewBox="0 0 36 36" aria-hidden="true">
            <path class="dash-intel-gauge__track" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"></path>
            <path class="dash-intel-gauge__fill" stroke-dasharray="${pct}, 100" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"></path>
          </svg>
          <strong class="dash-intel-gauge__value${hasData ? "" : " dash-intel-gauge__value--nodata"}">${esc(display)}</strong>
        </div>
      </section>`;
    }).join("");
    return `<div class="dash-intel-gauge-row dash-intel-gauge-row--pass-rate" data-pass-rate-row>${gauges}</div>`;
  }

  function announceAlertsRow(data = {}) {
    return `<div class="dash-intel-side-row dash-intel-side-row--duo">
      ${announceCard(data.announcements || [])}
      ${alertsCard(data.alerts || [])}
    </div>`;
  }

  function matrixPeriodBar() {
    const today = new Date().toISOString().slice(0, 10);
    const month = today.slice(0, 7);
    const year = today.slice(0, 4);
    return `<div class="dash-intel-matrix-bar" data-dash-matrix-bar>
      <label>Date <input type="date" id="dashIntelMatrixDate" data-matrix-date value="${escAttr(global.dashboardMatrixDate || today)}"></label>
      <label>Month <input type="month" id="dashIntelMatrixMonth" data-matrix-month value="${escAttr(month)}"></label>
      <label>Year <input type="number" id="dashIntelMatrixYear" data-matrix-year min="2020" max="2099" value="${escAttr(year)}"></label>
      <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-dash-matrix-apply>Update matrix</button>
    </div>`;
  }

  function attendanceRegisterStatusClass(status = "") {
    return String(status || "unknown")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "unknown";
  }

  function resolveDailyLearnerRegisterRows(register = {}, _intel = {}, _data = {}) {
    const ladder = Array.isArray(global.INSTITUTION_GRADE_LADDER) ? global.INSTITUTION_GRADE_LADDER : [];
    const source = register.learnersByGrade || register.learners || {};
    const list = Array.isArray(source) ? source : null;
    return ladder.map((grade) => {
      const row = list
        ? (list.find((r) => String(r.grade || r.label || "").toLowerCase() === String(grade).toLowerCase()) || {})
        : (source[grade] || {});
      return {
        grade,
        present: Number(row.present || 0),
        absent: Number(row.absent || 0),
        late: Number(row.late || 0),
        excused: Number(row.excused || row.absentWithPermission || row.absent_with_permission || 0)
      };
    });
  }

  function dailyAttendanceStaffTable(title, rows = []) {
    const list = Array.isArray(rows) ? rows : [];
    const body = list.length
      ? list.map((row) => {
          const status = String(row.status || "—");
          return `<tr>
            <td>${esc(row.name || row.full_name || "—")}</td>
            <td><span class="dash-att-reg__status dash-att-reg__status--${escAttr(attendanceRegisterStatusClass(status))}">${esc(status)}</span></td>
          </tr>`;
        }).join("")
      : `<tr><td colspan="2" class="dash-att-reg__empty">No records today</td></tr>`;
    return `<section class="dash-intel-chart-card dash-att-reg-card">
      <header class="dash-intel-chart-card__head"><h4>${esc(title)}</h4></header>
      <div class="dash-att-reg-table-wrap">
        <table class="dash-att-reg-table">
          <thead><tr><th>Name</th><th>Status</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </section>`;
  }

  function dailyAttendanceLearnersTable(rows = []) {
    const body = rows.map((row) => `<tr>
      <td>${esc(row.grade || "—")}</td>
      <td class="dash-att-reg__num">${fmtNum(row.present || 0)}</td>
      <td class="dash-att-reg__num">${fmtNum(row.absent || 0)}</td>
      <td class="dash-att-reg__num">${fmtNum(row.late || 0)}</td>
      <td class="dash-att-reg__num">${fmtNum(row.excused || 0)}</td>
    </tr>`).join("");
    return `<section class="dash-intel-chart-card dash-att-reg-card">
      <header class="dash-intel-chart-card__head"><h4>Learners</h4></header>
      <div class="dash-att-reg-table-wrap">
        <table class="dash-att-reg-table">
          <thead><tr>
            <th>Grade</th>
            <th>Present</th>
            <th>Absent</th>
            <th>Late</th>
            <th>Absent w/ Permission</th>
          </tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </section>`;
  }

  function dailyAttendanceRegisterPanel(stats = {}, data = {}, intel = {}) {
    const register = intel.dailyAttendanceRegister || data.dailyAttendanceRegister || {};
    const teachers = Array.isArray(register.teachers) ? register.teachers : [];
    const support = Array.isArray(register.supportStaff) ? register.supportStaff : [];
    const learnerRows = resolveDailyLearnerRegisterRows(register, intel, data);
    return chartRowTrio(
      dailyAttendanceStaffTable("Teachers", teachers),
      dailyAttendanceStaffTable("Support Staff", support),
      dailyAttendanceLearnersTable(learnerRows)
    );
  }

  function formatSystemUserSeen(row = {}) {
    if (typeof global.formatUserLastSeenLabel === "function") {
      return global.formatUserLastSeenLabel(row.last_seen_at, Boolean(row.is_online));
    }
    return row.is_online ? "Online now" : "—";
  }

  function renderSystemUserActivityRow(row = {}) {
    const online = Boolean(row.is_online);
    return `<div class="dash-sys-user-row${online ? " is-online" : ""}">
      <strong>${esc(row.full_name || row.username || "—")}</strong>
      <span class="dash-sys-user-row__meta">${esc(formatSystemUserSeen(row))}</span>
    </div>`;
  }

  function systemUsersActivityPanel(intel = {}, _data = {}) {
    const onlineCount = Number(intel.onlineUserCount || intel.activeUsersOnline || 0);
    const activeCount = Number(intel.activeUsersToday || onlineCount || 0);
    return `<section class="dash-intel-chart-card dash-intel-chart-card--full dash-intel-system-users" data-system-users-panel>
      <header class="dash-intel-chart-card__head"><h4>System Users Activity</h4></header>
      <div class="dash-intel-system-users__summary">
        <strong data-system-users-active>${fmtNum(activeCount)}</strong>
        <span>active / <span data-system-users-online>${fmtNum(onlineCount)}</span> online</span>
      </div>
      <div class="dash-intel-system-users__list" data-system-users-list>
        <p class="dash-intel-empty">Loading recent users…</p>
      </div>
    </section>`;
  }

  function hydrateSystemUsersPanel(root, intel = {}) {
    const host = root?.querySelector("[data-system-users-panel]");
    if (!host || host.dataset.usersWired === "1") return;
    host.dataset.usersWired = "1";
    const listEl = host.querySelector("[data-system-users-list]");
    const activeEl = host.querySelector("[data-system-users-active]");
    const onlineEl = host.querySelector("[data-system-users-online]");
    const seedOnline = Array.isArray(intel.systemUsersOnline) ? intel.systemUsersOnline : [];
    const seedRecent = Array.isArray(intel.systemUsersRecent) ? intel.systemUsersRecent : [];
    if (seedOnline.length || seedRecent.length) {
      const merged = [...seedOnline, ...seedRecent].slice(0, 12);
      if (listEl) {
        listEl.innerHTML = merged.length
          ? merged.map((row) => renderSystemUserActivityRow(row)).join("")
          : `<p class="dash-intel-empty">No recent user activity.</p>`;
      }
      if (activeEl) activeEl.textContent = fmtNum(intel.activeUsersToday || seedOnline.length || 0);
      if (onlineEl) onlineEl.textContent = fmtNum(seedOnline.length || intel.onlineUserCount || 0);
      return;
    }
    apiGet("/api/security/users-directory?scope=enterprise")
      .then((payload) => {
        const online = Array.isArray(payload?.online) ? payload.online : [];
        const offline = Array.isArray(payload?.offline) ? payload.offline : [];
        const onlineKeys = new Set(
          online.flatMap((row) => [String(row.id || ""), String(row.username || "").toLowerCase()]).filter(Boolean)
        );
        const recent = [...online, ...offline].slice(0, 12);
        if (activeEl) activeEl.textContent = fmtNum(online.length);
        if (onlineEl) onlineEl.textContent = fmtNum(online.length);
        if (listEl) {
          listEl.innerHTML = recent.length
            ? recent.map((row) => {
                const keyMatch = onlineKeys.has(String(row.id || "")) || onlineKeys.has(String(row.username || "").toLowerCase());
                return renderSystemUserActivityRow({ ...row, is_online: keyMatch || Boolean(row.is_online) });
              }).join("")
            : `<p class="dash-intel-empty">No users found.</p>`;
        }
      })
      .catch(() => {
        if (listEl) listEl.innerHTML = `<p class="dash-intel-empty">Unable to load users directory.</p>`;
      });
  }

  function buildEnterpriseZoneCharts(stats, data, intel) {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return chartsSection(
      zoneSection("National Enrollment Intelligence", chartRowQuad(
        chartCard("enterprise-enroll-by-inst", "Enrollment by Institution", "bar"),
        chartCard("enterprise-enroll-by-grade", "Enrollment by Grade", "bar"),
        chartCard("enterprise-enroll-gender-donut", "Enrollment by Gender", "doughnut"),
        chartCard("enterprise-enroll-trend", "Enrollment Trends", "line")
      ) + chartRowQuad(
        chartCard("enterprise-admission-trend", "Admission Trends", "line"),
        chartCard("enterprise-transfer-trend", "Transfer Trends", "line"),
        chartCard("enterprise-new-inst-year", "New Institutions This Year", "bar"),
        chartCard("enterprise-growth-gauge", "Growth Rate", "gauge")
      )),
      zoneSection("National Academic Intelligence", chartRowQuad(
        chartCard("enterprise-mean-score", "National Mean Scores", "gauge"),
        chartCard("enterprise-perf-trend", "National Performance Trends", "line"),
        chartCard("enterprise-inst-rankings", "Institution Rankings", "bar"),
        chartCard("enterprise-subject-rankings", "Subject Rankings", "bar")
      ) + chartRowDuo(
        chartCard("enterprise-grade-rankings", "Grade Rankings", "heatmap"),
        chartCard("enterprise-perf-dist", "Performance Distribution", "bar")
      )),
      zoneSection("National Attendance Intelligence", chartRowQuad(
        chartCard("enterprise-learner-att-today", "Learner Attendance Today", "gauge"),
        chartCard("enterprise-teacher-att-today", "Teacher Attendance Today", "gauge"),
        chartCard("enterprise-staff-att-today", "Staff Attendance Today", "gauge"),
        chartCard("enterprise-att-trend", "Attendance Trends", "line")
      ) + chartRowSingle(chartCard("enterprise-att-heatmap", "National Attendance Heatmap", "heatmap"))),
      zoneSection("National Finance Intelligence", chartRowQuad(
        chartCard("enterprise-fee-collection-trend", "Fee Collection Trends", "line"),
        chartCard("enterprise-revenue-trend", "Revenue Trends", "line"),
        chartCard("enterprise-expenditure-trend", "Expenditure Trends", "bar"),
        chartCard("enterprise-budget-utilization", "Budget Utilization", "doughnut")
      )),
      zoneSection("National HR Intelligence", chartRowQuad(
        chartCard("enterprise-teacher-population", "Teacher Population", "doughnut"),
        chartCard("enterprise-qualification-analysis", "Qualification Analysis", "bar"),
        chartCard("enterprise-teacher-dist-county", "Teacher Distribution by County", "bar"),
        chartCard("enterprise-staffing-gaps", "Staffing Gaps", "heatmap")
      )),
      zoneSection("National Compliance Intelligence", chartRowQuad(
        chartCard("enterprise-cbc-compliance", "CBC Compliance %", "gauge"),
        chartCard("enterprise-att-compliance", "Attendance Compliance %", "gauge"),
        chartCard("enterprise-lesson-compliance", "Lesson Compliance %", "gauge"),
        chartCard("enterprise-exam-compliance", "Examination Compliance %", "gauge")
      )),
      zoneSection("Predictive Intelligence", chartRowQuad(
        chartCard("enterprise-enroll-forecast", "Enrollment Forecast", "line"),
        chartCard("enterprise-revenue-forecast", "Revenue Forecast", "line"),
        chartCard("enterprise-dropout-forecast", "Dropout Forecast", "heatmap"),
        chartCard("enterprise-staffing-forecast", "Staffing Forecast", "bar")
      )),
      zoneSection("Kenya County Map Analytics", chartRowSingle(chartCard("enterprise-kenya-county-map", "Kenya County Map", "heatmap"))),
      zoneSection("Live National Monitoring", chartRowQuad(
        chartCard("enterprise-live-inst-activity", "Live Institution Activity", "line"),
        chartCard("enterprise-live-lesson-att", "Live Lesson Attendance", "gauge"),
        chartCard("enterprise-live-att-feed", "Live Attendance Feed", "line"),
        chartCard("enterprise-live-alerts", "Live Alerts", "bar")
      ) + chartRowSingle(chartCard("enterprise-live-notifications", "Live Notifications", "line")))
    );
  }

  function buildInstitutionZoneCharts(stats, data, intel) {
    const L = layoutEng();
    return chartsSection(
      zoneSection("Executive Summary", institutionExecKpiStrip(stats, intel)),
      zoneSection("Live Lesson Attendance Board", L?.liveLessonAttendancePanel ? L.liveLessonAttendancePanel() : ""),
      zoneSection("Attendance Command Center", chartRowSingle(
        `<div class="dash-intel-zone-panel dash-intel-zone-panel--att-register">
          <h4 class="dash-intel-zone-panel__title">Daily Attendance Register</h4>
          ${dailyAttendanceRegisterPanel(stats, data, intel)}
        </div>`
      ) + chartRowQuad(
        chartCard("inst-att-present", "Present Today", "bar"),
        chartCard("inst-att-absent", "Absent Today", "bar"),
        chartCard("inst-att-late", "Late Today", "bar"),
        chartCard("inst-att-excused", "Excused", "bar")
      ) + chartRowQuad(
        chartCard("inst-att-sick", "Sick", "bar"),
        chartCard("inst-att-daily-trend", "Daily Attendance Trend", "line"),
        chartCard("inst-att-weekly-trend", "Weekly Attendance Trend", "line"),
        chartCard("inst-att-grade-heatmap", "Grade Attendance Heatmap", "heatmap")
      )),
      zoneSection("Academic Intelligence Center", chartRowQuad(
        chartCard("inst-mean-score", "Mean Score", "gauge"),
        chartCard("inst-perf-trend", "Performance Trend", "line"),
        chartCard("inst-top-stream", "Top Stream", "bar"),
        chartCard("inst-subject-perf", "Subject Performance", "bar")
      ) + chartRowDuo(
        chartCard("inst-grade-rankings", "Grade Rankings", "bar"),
        chartCard("inst-teacher-perf", "Teacher Performance", "bar")
      )),
      zoneSection("Examination Monitoring Center", chartRowQuad(
        chartCard("inst-exam-schedule", "Exam Schedule", "bar"),
        chartCard("inst-exam-completion", "Exam Completion", "gauge"),
        chartCard("inst-cbc-coverage", "CBC Coverage", "doughnut"),
        chartCard("inst-cbc-competency", "CBC Competency", "radar")
      )),
      zoneSection("CBC Monitoring Center", chartRowSingle(chartCard("inst-cbc-strands", "CBC Strands", "bar"))),
      zoneSection("Finance Intelligence Center", chartRowQuad(
        chartCard("inst-fee-collected", "Fees Collected", "bar"),
        chartCard("inst-fee-outstanding", "Outstanding Fees", "bar"),
        chartCard("inst-fee-trend", "Fee Collection Trend", "line"),
        chartCard("inst-defaulters", "Defaulters", "bar")
      )),
      zoneSection("HR Intelligence Center", chartRowQuad(
        chartCard("inst-staff-dist", "Staff Distribution", "doughnut"),
        chartCard("inst-staff-att", "Staff Attendance", "line"),
        chartCard("inst-leave-summary", "Leave Summary", "bar"),
        chartCard("inst-enrollment-trend", "Enrollment Trend", "line")
      )),
      zoneSection("Learner Population Analytics", chartRowDuo(
        chartCard("inst-grade-dist", "Grade Distribution", "bar"),
        chartCard("inst-gender-dist", "Gender Distribution", "doughnut")
      )),
      zoneSection("Discipline Intelligence Center", chartRowDuo(
        chartCard("inst-discipline-open", "Open Cases", "bar"),
        chartCard("inst-discipline-trend", "Discipline Trend", "line")
      )),
      zoneSection("Health Intelligence Center", chartRowDuo(
        chartCard("inst-health-cases", "Health Cases", "bar"),
        chartCard("inst-health-trend", "Health Trend", "line")
      )),
      zoneSection("Communication Center", chartRowSingle(chartCard("inst-communications", "School Communications", "line"))),
      zoneSection("Events and Calendar Center", chartRowSingle(chartCard("inst-events", "Events Calendar", "calendar"))),
      zoneSection("Resource Utilization Center", chartRowSingle(chartCard("inst-resource-util", "Resource Utilization", "bar"))),
      zoneSection("Security and Compliance Center", chartRowDuo(
        chartCard("inst-compliance-score", "Compliance Score", "gauge"),
        chartCard("inst-risk-heatmap", "Risk Heatmap", "heatmap")
      )),
      zoneSection("Predictive Analytics Center", chartRowDuo(
        chartCard("inst-dropout-prediction", "Dropout Prediction", "line"),
        chartCard("inst-fee-defaulter-prediction", "Fee Defaulter Prediction", "line")
      )),
      zoneSection("Workflow Center", chartRowSingle(`<div data-enterprise-workflow-panel></div>`))
    );
  }

  function inlineFeedChip(title, items = [], empty = "—") {
    const list = Array.isArray(items) ? items : [];
    const preview = list.length
      ? list.slice(0, 2).map((it) => String(it.title || it.message || it.name || "").trim()).filter(Boolean).join(" · ") || empty
      : empty;
    return `<div class="dash-intel-inline-rail__chip">
      <span class="dash-intel-inline-rail__label">${esc(title)}</span>
      <span class="dash-intel-inline-rail__val">${esc(preview)}</span>
    </div>`;
  }

  function inlineRail(chips = []) {
    const body = chips.filter(Boolean).join("");
    if (!body) return "";
    return `<div class="dash-intel-inline-rail" aria-label="Live feeds">${body}</div>`;
  }

  function defaultInlineRail(_intel = {}, _data = {}) {
    return "";
  }

  function parentInlineRail(intel = {}, data = {}) {
    return inlineRail([
      inlineFeedChip("Results Feed", intel.resultsFeed, "No activity yet"),
      inlineFeedChip("Assignment Feed", intel.assignmentFeed, "No activity yet"),
      inlineFeedChip("Discipline Feed", intel.disciplineFeed, "No activity yet"),
      inlineFeedChip("Announcements", data.announcements, "No active announcements")
    ]);
  }

  function chartRowSmart(...cards) {
    const list = cards.filter(Boolean);
    if (!list.length) return "";
    const cols = Math.min(4, Math.max(1, list.length));
    const body = list.join("");
    return `<div class="dash-intel-grid-row dash-intel-grid-row--${cols}" data-cols="${cols}">${body}</div>`;
  }

  function chartRowSingle(card) {
    return chartRowSmart(card);
  }

  function chartRowDuo(...cards) {
    return chartRowSmart(...cards);
  }

  function chartRowTrio(...cards) {
    return chartRowSmart(...cards);
  }

  function chartRowQuad(...cards) {
    return chartRowSmart(...cards);
  }

  function attendanceCoverageBlock(prefix, data = {}) {
    return attendanceCoverageRows(prefix, data);
  }

  function attendanceCoverageRows(prefix, data = {}) {
    return chartRowQuad(
      chartCard(`${prefix}-lesson-attendance`, "Lesson Attendance", "line"),
      chartCard(`${prefix}-class-attendance`, "Class Attendance", "line"),
      chartCard(`${prefix}-lesson-coverage`, "Lesson Coverage", "doughnut"),
      chartCard(`${prefix}-coverage-trend`, "Coverage Trend", "line")
    ) + chartRowSingle(heatmapCard(data));
  }

  function lessonCoverageTeacherList(intel = {}, scope = currentDashScope()) {
    const demo = demoApi();
    const rows = intel.lessonCoverageByTeacher?.length
      ? intel.lessonCoverageByTeacher
      : (shouldUseEnterpriseLaDemo(scope) ? demo.demoLessonCoverageByTeacher?.() || [] : []);
    const items = rows.map((r) => `<span class="dash-intel-teacher-list__item" title="${escAttr(r.learning_area || "")}">
      <strong>${esc(r.name || "—")}</strong>
      <span class="dash-intel-teacher-list__la">${esc(r.learning_area || "—")}</span>
      <em>${Number(r.pct || 0)}%</em>
    </span>`).join("");
    const body = items || `<p class="dash-intel-empty">No teacher coverage recorded yet.</p>`;
    return `<section class="dash-intel-chart-card dash-intel-chart-card--full">
      <header class="dash-intel-chart-card__head"><h4>Lesson Coverage by Teacher</h4></header>
      <div class="dash-intel-teacher-list dash-intel-teacher-list--coverage">${body}</div>
    </section>`;
  }

  function complianceScoreList(intel = {}, scope = currentDashScope()) {
    const demo = demoApi();
    const scores = intel.complianceScores || (shouldUseEnterpriseLaDemo(scope) ? demo.demoComplianceScores?.() : null);
    const teachers = (scores?.teachers || []).map((r) => `<span class="dash-intel-teacher-list__item">
      <strong>${esc(r.name || "—")}</strong><span class="dash-intel-teacher-list__la">${esc(r.learning_area || "—")}</span><em>${Number(r.pct || 0)}%</em>
    </span>`).join("");
    const support = (scores?.support || []).map((r) => `<span class="dash-intel-teacher-list__item dash-intel-teacher-list__item--support">
      <strong>${esc(r.name || "—")}</strong><span class="dash-intel-teacher-list__la">${esc(r.learning_area || "—")}</span><em>${Number(r.pct || 0)}%</em>
    </span>`).join("");
    return `<section class="dash-intel-chart-card dash-intel-chart-card--full">
      <header class="dash-intel-chart-card__head"><h4>Compliance Score</h4></header>
      <div class="dash-intel-teacher-list dash-intel-teacher-list--compliance dash-intel-teacher-list--horizontal">
        <div class="dash-intel-teacher-list__group"><span class="dash-intel-teacher-list__label">Teachers</span>${teachers}</div>
        <div class="dash-intel-teacher-list__group"><span class="dash-intel-teacher-list__label">Support Staff</span>${support}</div>
      </div>
    </section>`;
  }

  function governanceHubRow(prefix = "inst") {
    return chartRowQuad(
      chartCard(`${prefix}-hub-bom-enrollment`, "Enrollment Trend", "line"),
      chartCard(`${prefix}-hub-bom-governance`, "Governance", "bar"),
      chartCard(`${prefix}-hub-bom-finance`, "Financial Overview", "bar"),
      chartCard(`${prefix}-hub-bom-risk`, "Risk Heatmap", "heatmap")
    );
  }

  function learnersByGradeTable(data = {}) {
    const gradeRows = buildFullGradeRows(data);
    const genderMap = new Map();
    (data.learnersByGrade || []).forEach((r) => {
      const grade = String(r.grade_label || r.grade || "").trim();
      if (!grade) return;
      genderMap.set(grade, {
        male: Number(r.male || r.boys || 0),
        female: Number(r.female || r.girls || 0),
        total: Number(r.total || 0)
      });
    });
    const body = gradeRows.map((r) => {
      const grade = r.grade_label || r.grade || "—";
      const g = genderMap.get(grade) || { male: 0, female: 0, total: Number(r.total || 0) };
      const total = g.total || g.male + g.female || Number(r.total || 0);
      return `<tr><td>${esc(grade)}</td><td>${fmtNum(total)}</td><td>${fmtNum(g.male)}</td><td>${fmtNum(g.female)}</td></tr>`;
    }).join("");
    return `<section class="dash-intel-chart-card dash-intel-chart-card--span-2 dash-intel-chart-card--grade-tall">
      <header class="dash-intel-chart-card__head"><h4>Learners by Grade</h4></header>
      <div class="dash-intel-data-table-wrap">
        <table class="dash-intel-data-table">
          <thead><tr><th>Grade</th><th>Total</th><th>Male</th><th>Female</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </section>`;
  }

  function tenderInlineRow(prefix) {
    return chartRowQuad(
      chartCard(`${prefix}-tender-pipeline`, "Tender Pipeline", "bar", "dash-intel-chart-card--tender-inline"),
      chartCard(`${prefix}-tender-active`, "Active Tenders", "doughnut", "dash-intel-chart-card--tender-inline"),
      chartCard(`${prefix}-tender-apps`, "Tender Applications", "line", "dash-intel-chart-card--tender-inline"),
      chartCard(`${prefix}-tender-past`, "Past Tenders", "bar", "dash-intel-chart-card--tender-inline")
    );
  }

  function teachersLaPanelWide(data = {}) {
    const panel = teachersLaPanel(data);
    return panel.replace("dash-intel-chart-card--la-catalog", "dash-intel-chart-card--la-catalog dash-intel-chart-card--full");
  }

  function compactHubSection(label, inner) {
    const body = String(inner || "").trim();
    if (!body) return "";
    return `<div class="dash-intel-hub-section dash-intel-hub-section--edudash">
      <h3 class="dash-intel-hub-section__label">${esc(label)}</h3>
      <div class="dash-intel-hub-section__body">${body}</div>
    </div>`;
  }

  function getAllCountyNames(data = {}) {
    const fromMeta = (global.meta?.kenyaCountyOptions || []).map((s) =>
      String(s).replace(/\s*\(\d+\)\s*$/, "").trim()
    );
    const fromData = (data.institutionsByCounty || []).map((c) => c.county || c.name).filter(Boolean);
    const seen = new Set();
    const out = [];
    [...KENYA_COUNTIES_FALLBACK, ...fromMeta, ...fromData].forEach((name) => {
      const key = String(name || "").trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(String(name).trim());
    });
    return out.sort((a, b) => a.localeCompare(b));
  }

  function getCountyCatalogItems(data = {}, intel = {}) {
    const countMap = new Map();
    [...(data.teachersByCounty || []), ...(intel.teachersByCounty || [])].forEach((row) => {
      const name = String(row.county || row.name || "").trim();
      if (!name) return;
      countMap.set(name, (countMap.get(name) || 0) + Number(row.total || row.count || 0));
    });
    (data.institutionsByCounty || []).forEach((row) => {
      const name = String(row.county || row.name || "").trim();
      if (!name) return;
      if (!countMap.has(name)) countMap.set(name, Number(row.P || 0) + Number(row.JS || 0) + Number(row.SS || 0) + Number(row.CMS || 0));
    });
    const names = getAllCountyNames(data);
    return names.map((label) => ({ label, value: countMap.get(label) || 0 }));
  }

  function getLearningAreaCatalogItems(data = {}, scope = currentDashScope()) {
    return resolveLearningAreaItems(data, scope).map((it) => ({
      label: it.label || it.learning_area || "—",
      value: Number(it.value ?? it.total ?? 0)
    }));
  }

  function microCatalogCard(title, items = [], id = "catalog", fullWidth = false) {
    const rows = (items || []).map((it) => {
      const label = it.label || it.learning_area || it.county || "—";
      const val = Number(it.value ?? it.total ?? 0);
      return `<span class="dash-intel-micro-item" title="${escAttr(label)}"><b>${fmtNum(val)}</b> <span class="dash-intel-micro-item__label">${esc(label)}</span></span>`;
    }).join("");
    const wide = fullWidth ? " dash-intel-chart-card--catalog-full" : " dash-intel-chart-card--micro-catalog-modest";
    return `<section class="dash-intel-chart-card dash-intel-chart-card--micro-catalog${wide}" data-catalog-id="${escAttr(id)}">
      <header class="dash-intel-chart-card__head"><h4>${esc(title)}</h4></header>
      <div class="dash-intel-micro-catalog dash-intel-micro-catalog--modest">${rows || `<span class="dash-intel-micro-item"><b>0</b> <span class="dash-intel-micro-item__label">—</span></span>`}</div>
    </section>`;
  }

  function microLearningAreaCatalog(data = {}, fullWidth = false, scope = currentDashScope()) {
    return microCatalogCard("Teachers by Learning Area", getLearningAreaCatalogItems(data, scope), "teachers-la-catalog", fullWidth);
  }

  function microCountyCatalog(data = {}, intel = {}, fullWidth = true) {
    return microCatalogCard("Teachers by County", getCountyCatalogItems(data, intel), "teachers-county-catalog", fullWidth);
  }

  function moduleFilterBar(scope = "institution", data = {}) {
    if (scope !== "institution" && scope !== "parent" && scope !== "teacher" && scope !== "learner") return "";
    const grades = Array.isArray(global.INSTITUTION_GRADE_LADDER) ? global.INSTITUTION_GRADE_LADDER : [];
    const streams = Array.isArray(data.institutionStreams) && data.institutionStreams.length
      ? data.institutionStreams
      : ["Blue", "Orange", "Violet", "Yellow"];
    const terms = ["Term 1", "Term 2", "Term 3", "Head Start"];
    const examTypes = Array.isArray(data.examTypes) ? data.examTypes : [];
    const academicYears = [];
    const currentYear = typeof global.getCurrentAcademicYear === "function" ? global.getCurrentAcademicYear() : "";
    if (currentYear) academicYears.push(currentYear);
    if (data.selectedAcademicYear && !academicYears.includes(data.selectedAcademicYear)) {
      academicYears.push(data.selectedAcademicYear);
    }
    if (data.financeSessionSync?.academic_year && !academicYears.includes(data.financeSessionSync.academic_year)) {
      academicYears.push(data.financeSessionSync.academic_year);
    }
    const f = {
      grade: data.filters?.grade || intelFilters.grade || "",
      stream: data.filters?.stream || intelFilters.stream || "",
      term: data.filters?.term || intelFilters.term || "",
      exam_type: data.filters?.exam_type || intelFilters.exam_type || "",
      academic_year: data.filters?.academic_year || intelFilters.academic_year || academicYears[0] || ""
    };
    const gradeOpts = `<option value="">All grades</option>${grades.map((g) => `<option value="${escAttr(g)}"${f.grade === g ? " selected" : ""}>${esc(g)}</option>`).join("")}`;
    const streamOpts = `<option value="">All streams</option>${streams.map((s) => `<option value="${escAttr(s)}"${f.stream === s ? " selected" : ""}>${esc(s)}</option>`).join("")}`;
    const termOpts = `<option value="">All terms</option>${terms.map((t) => `<option value="${escAttr(t)}"${f.term === t ? " selected" : ""}>${esc(t)}</option>`).join("")}`;
    const yearOpts = `<option value="">All years</option>${academicYears.map((y) => `<option value="${escAttr(y)}"${f.academic_year === y ? " selected" : ""}>${esc(y)}</option>`).join("")}`;
    const examOpts = `<option value="">All exams</option>${examTypes.map((e) => `<option value="${escAttr(e)}"${f.exam_type === e ? " selected" : ""}>${esc(e)}</option>`).join("")}`;
    const matrixBar = scope === "institution" ? matrixPeriodBar() : "";
    return `<div class="dash-intel-filter-bar dash-intel-filter-bar--extended" data-dash-intel-filter-bar>
      <div class="dash-intel-filter-bar__primary">
        <label>Academic Year <select id="dashIntelYearFilter" data-dash-intel-year>${yearOpts}</select></label>
        <label>Grade <select id="dashIntelGradeFilter" data-dash-intel-grade>${gradeOpts}</select></label>
        <label>Stream <select id="dashIntelStreamFilter" data-dash-intel-stream>${streamOpts}</select></label>
        <label>Term <select id="dashIntelTermFilter" data-dash-intel-term>${termOpts}</select></label>
        <label>Exam <select id="dashIntelExamFilter" data-dash-intel-exam>${examOpts}</select></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-dash-intel-apply-filters>Apply</button>
      </div>
      ${matrixBar}
    </div>`;
  }

  function teacherTimetablePanel() {
    return `<section class="dash-intel-chart-card dash-intel-chart-card--full dash-intel-timetable-card" data-timetable-panel>
      <header class="dash-intel-chart-card__head"><h4><i class="fa-solid fa-calendar-day" aria-hidden="true"></i> Today&apos;s Timetable</h4></header>
      <div class="dash-intel-data-table-wrap">
        <table class="dash-intel-data-table dash-intel-data-table--timetable">
          <thead><tr><th>Time</th><th>Day</th><th>Grade</th><th>Stream</th><th>Learning Area</th></tr></thead>
          <tbody data-timetable-tbody><tr><td colspan="5" class="dash-intel-empty-cell">Loading timetable…</td></tr></tbody>
        </table>
      </div>
    </section>`;
  }

  async function paintTimetablePanel(root) {
    const tbody = root?.querySelector("[data-timetable-tbody]");
    if (!tbody) return;
    try {
      const payload = await apiGet("/api/staff/teacher-timetable");
      const rows = Array.isArray(payload.rows) ? payload.rows : [];
      const today = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date().getDay()];
      const todayRows = rows.filter((r) => String(r.day_of_week || "").toLowerCase() === today.toLowerCase());
      const list = todayRows.length ? todayRows : rows.slice(0, 12);
      tbody.innerHTML = list.length
        ? list.map((r) => `<tr>
            <td>${esc(r.start_time || "—")}${r.end_time ? ` – ${esc(r.end_time)}` : ""}</td>
            <td>${esc(r.day_of_week || "—")}</td>
            <td>${esc(r.grade || "—")}</td>
            <td>${esc(r.stream || "—")}</td>
            <td>${esc(r.learning_area || "—")}</td>
          </tr>`).join("")
        : `<tr><td colspan="5" class="dash-intel-empty-cell">No timetable entries for today.</td></tr>`;
    } catch (_) {
      tbody.innerHTML = `<tr><td colspan="5" class="dash-intel-empty-cell">Timetable unavailable.</td></tr>`;
    }
  }

  function kpiStripRow(kpis = []) {
    return `<div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2 dash-intel-kpi-strip--single-line">${kpis.map(kpiCard).join("")}</div>`;
  }

  function tenderStripRow(prefix = "ent") {
    return tenderInlineRow(prefix);
  }

  function institutionPickerBar(data = {}, scope = buildScope) {
    if (!["moe", "tsc", "enterprise"].includes(scope)) return "";
    if (typeof global.renderDashboardInstitutionPicker === "function") {
      return global.renderDashboardInstitutionPicker(data, scope);
    }
    return "";
  }

  function chartsBodyOnly(inner) {
    return String(inner || "").trim();
  }

  function chartsSection(...rows) {
    return rows.filter(Boolean).join("");
  }

  function buildMoeLayout(stats, data, intel) {
    const kpis = [
      { id: "learners", label: "Total Learners", value: fmtNum(intel.nationalLearners || stats.totalLearners), tone: "cyan", sub: "National register" },
      { id: "active", label: "Active Learners", value: fmtNum(stats.totalActiveLearners), tone: "green" },
      { id: "boys", label: "Male Learners", value: fmtNum(stats.totalBoys), tone: "indigo" },
      { id: "girls", label: "Female Learners", value: fmtNum(stats.totalGirls), tone: "pink" },
      { id: "present", label: "Present Today", value: fmtNum(stats.totalPresent), tone: "teal" },
      { id: "absent", label: "Absent Today", value: fmtNum(stats.totalAbsent), tone: "amber" },
      { id: "dropout", label: "Dropouts", value: fmtNum(intel.dropoutCount || stats.totalDropOut), tone: "red" },
      { id: "completion", label: "Completions", value: fmtNum(stats.totalCompletion), tone: "green" },
      { id: "institutions", label: "Institutions", value: fmtNum(intel.institutionCount || data.enterpriseOverview?.totalInstitutions || 0), tone: "violet" },
      { id: "counties", label: "Counties", value: fmtNum(intel.countyCount || 0), tone: "cyan" },
      { id: "capitation", label: "Capitation (YTD)", value: fmtNum(intel.capitationTotal || 0), tone: "gold" },
      { id: "welfare", label: "Welfare Cases", value: fmtNum(intel.welfareCases || 0), tone: "amber" },
      { id: "support", label: "Support Staff", value: fmtNum(intel.supportStaffCount || stats.totalSupportStaff || 0), tone: "indigo" },
      { id: "bom", label: "BoM Members", value: fmtNum(intel.bomMemberCount || 0), tone: "violet" }
    ];
    const attendanceRate = resolveAttendanceRate(stats, intel);
    const completionRate = Number(stats.totalLearners)
      ? Math.min(100, Math.round((Number(stats.totalCompletion || 0) / Number(stats.totalLearners || 1)) * 100))
      : 0;
    const capitationPct = Number(intel.capitationUtilPct || 68);
    return `${ctxBar(data, "moe")}
      <div class="dash-intel-v2">
      ${institutionPickerBar(data, "moe")}
      ${moduleFilterBar("moe")}
      ${defaultInlineRail(intel, data)}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">${kpis.map(kpiCard).join("")}</div>
      <div class="dash-intel-gauge-row">
        ${gaugeCard("moe-attendance-gauge", "National Attendance", attendanceRate, 100, "green")}
        ${gaugeCard("moe-completion-gauge", "Completion Rate", completionRate, 100, "teal")}
        ${gaugeCard("moe-capitation-gauge", "Capitation Utilization", capitationPct, 100, "violet")}
      </div>
      ${chartsSection(
        layoutEng()?.horizontalGradeBar ? layoutEng().horizontalGradeBar(data, stats) : "",
        chartRowQuad(
          chartCard("moe-grade", "Learners per Grade", "bar", "dash-intel-chart-card--span-2 dash-intel-chart-card--grade-tall"),
          chartCard("moe-gender", "Learners per Gender", "doughnut"),
          chartCard("moe-enrollment", "Enrollment Trend", "line"),
          chartCard("moe-admission", "Admission Trend", "line")
        ),
        chartRowQuad(
          chartCard("moe-completion", "Completion Trend", "line"),
          chartCard("moe-transition", "Transition Trend", "line"),
          chartCard("moe-infra-growth", "Infrastructure Growth", "line"),
          chartCard("moe-welfare", "Learners Welfare", "bar")
        ),
        chartRowQuad(
          chartCard("moe-infrastructure", "Infrastructure Status", "stacked"),
          chartCard("moe-distribution", "Population Distribution", "doughnut"),
          chartCard("moe-performance", "Performance Trend", "line"),
          chartCard("moe-capitation-county", "Capitation by County", "bar")
        ),
        chartRowQuad(
          chartCard("moe-capitation-inst", "Capitation by Institution", "bar"),
          chartCard("moe-discipline", "Discipline by Grade", "bar"),
          chartCard("moe-capitation-term", "Capitation by Term", "doughnut"),
          chartCard("moe-capitation-year", "Capitation by Year", "doughnut")
        ),
        chartRowQuad(
          chartCard("moe-admission-live", "Live Admission", "line"),
          chartCard("moe-enrollment-live", "Live Enrollment", "line"),
          chartCard("moe-capitation-live", "Live Capitation", "line"),
          chartCard("moe-attendance-live", "Live Attendance", "line")
        ),
        chartRowQuad(
          chartCard("moe-enrollment-by-county", "Enrollment by County", "bar"),
          chartCard("moe-enrollment-trend", "Enrollment Trend", "line"),
          chartCard("moe-gender-parity-donut", "Gender Parity", "doughnut"),
          chartCard("moe-gender-parity-trend", "Gender Parity Trend", "line")
        ),
        chartRowQuad(
          chartCard("moe-cbc-compliance-gauge", "CBC Compliance", "gauge"),
          chartCard("moe-cbc-coverage-by-grade", "CBC Coverage by Grade", "bar"),
          chartCard("moe-exam-completion", "Exam Completion", "gauge"),
          chartCard("moe-national-mean-trend", "National Mean Trend", "line")
        ),
        chartRowQuad(
          chartCard("moe-subject-performance", "Subject Performance", "bar"),
          chartCard("moe-attendance-national", "National Attendance", "line"),
          chartCard("moe-quality-indicators", "Education Quality Indicators", "bar"),
          chartCard("moe-infrastructure-status", "Infrastructure Status", "stacked")
        ),
        chartRowSingle(chartCard("moe-attendance-heatmap", "National Attendance Heatmap", "heatmap")),
        chartRowQuad(
          chartCard("moe-resource-allocation", "Resource Allocation", "bar"),
          chartCard("moe-performance-rankings", "School Performance Rankings", "bar"),
          chartCard("moe-strategic-goals", "Strategic Goal Tracking", "bar"),
          chartCard("moe-policy-monitor", "Policy Implementation", "bar")
        ),
        chartRowDuo(
          chartCard("moe-county-heatmap", "National Education Heatmap", "heatmap"),
          chartCard("moe-dropout-trend", "Dropout Trend", "line")
        ),
        chartCard("moe-bursary-analysis", "Bursary Analysis", "bar", "dash-intel-chart-card--discipline-wide"),
        dashboardGlobalRulesBlock("moe", intel, data)
      )}
      </div>`;
  }

  function buildTscLayout(stats, data, intel) {
    const kpis = [
      { id: "teachers", label: "TSC Teachers", value: fmtNum(stats.totalTeachers), tone: "cyan" },
      { id: "present", label: "Present Today", value: fmtNum(stats.totalTeachersPresent), tone: "green" },
      { id: "leave", label: "On Leave", value: fmtNum(stats.totalTeachersOfficialLeave), tone: "amber" },
      { id: "absent-apol", label: "Absent (Apology)", value: fmtNum(stats.totalTeachersAbsentWithApology), tone: "orange" },
      { id: "absent-no", label: "Absent (No Apology)", value: fmtNum(stats.totalTeachersAbsentWithoutApology), tone: "red" },
      { id: "deserter", label: "Deserters", value: fmtNum(stats.totalTeachersDeserter), tone: "red" },
      { id: "suspended", label: "Suspended", value: fmtNum(stats.totalTeachersSuspended), tone: "amber" },
      { id: "retired", label: "Retired", value: fmtNum(stats.totalTeachersRetired), tone: "indigo" },
      { id: "plans-sub", label: "Lesson Plans Submitted", value: fmtNum(intel.lessonPlansSubmitted || 0), tone: "teal" },
      { id: "plans-appr", label: "Plans Approved", value: fmtNum(intel.lessonPlansApproved || 0), tone: "green" },
      { id: "coverage", label: "Lesson Coverage %", value: `${intel.lessonCoveragePct || 0}%`, tone: "violet" },
      { id: "cpd", label: "CPD Activities", value: fmtNum(intel.cpdActivities || 0), tone: "gold" }
    ];
    const coveragePct = Number(intel.lessonCoveragePct || 0);
    const presentPct = Number(stats.totalTeachers)
      ? Math.round((Number(stats.totalTeachersPresent || 0) / Number(stats.totalTeachers || 1)) * 100)
      : 0;
    return `${ctxBar(data, "tsc")}
      <div class="dash-intel-v2">
      ${institutionPickerBar(data, "tsc")}
      ${moduleFilterBar("tsc")}
      ${defaultInlineRail(intel, data)}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2 dash-intel-kpi-strip--compact">${kpis.map(kpiCard).join("")}</div>
      <div class="dash-intel-gauge-row">
        ${gaugeCard("tsc-present-gauge", "Teachers Present", presentPct, 100, "green")}
        ${gaugeCard("tsc-coverage-gauge", "Lesson Coverage", coveragePct, 100, "violet")}
        ${gaugeCard("tsc-cpd-gauge", "CPD Participation", Math.min(100, Number(intel.cpdActivities || 0) * 4), 100, "cyan")}
      </div>
      ${chartsSection(
        chartRowQuad(
          chartCard("tsc-learning-area", "Teachers by Learning Area", "bar"),
          chartCard("tsc-qualification", "Teachers by Qualification", "doughnut"),
          chartCard("tsc-gender", "Teachers by Gender", "doughnut"),
          chartCard("tsc-county", "Teachers by County", "bar")
        ),
        chartRowQuad(
          chartCard("tsc-att-daily", "Daily Attendance", "line"),
          chartCard("tsc-att-weekly", "Weekly Attendance", "line"),
          chartCard("tsc-att-monthly", "Monthly Attendance", "line"),
          chartCard("tsc-att-status", "Attendance Status", "doughnut")
        ),
        attendanceCoverageBlock("tsc", data),
        chartRowQuad(
          chartCard("tsc-lesson-planned", "Lessons Planned vs Taught", "stacked"),
          chartCard("tsc-coverage-trend", "Coverage Trend", "line"),
          chartCard("tsc-plans-status", "Lesson Plan Status", "doughnut"),
          chartCard("tsc-cpd", "CPD Participation", "bar")
        ),
        chartRowQuad(
          chartCard("tsc-workload", "Workload Distribution", "bar"),
          chartCard("tsc-leave-trend", "Leave Trend", "line"),
          chartCard("tsc-absent-trend", "Absenteeism Trend", "line"),
          chartCard("tsc-retired-trend", "Retirements Trend", "line")
        ),
        chartRowQuad(
          chartCard("tsc-teacher-population", "Teacher Population", "bar"),
          chartCard("tsc-qualification-breakdown", "Qualification Breakdown", "doughnut"),
          chartCard("tsc-gender-dist", "Gender Distribution", "doughnut"),
          chartCard("tsc-county-dist", "County Distribution", "bar")
        ),
        chartRowSingle(chartCard("tsc-att-heatmap", "Teacher Attendance Heatmap", "heatmap")),
        chartRowQuad(
          chartCard("tsc-lessons-planned-vs-taught", "Lessons Planned vs Taught", "stacked"),
          chartCard("tsc-coverage-trend", "Coverage Trend", "line"),
          chartCard("tsc-plan-status", "Lesson Plan Status", "doughnut"),
          chartCard("tsc-cpd-hours", "CPD Hours", "bar")
        ),
        chartRowQuad(
          chartCard("tsc-workload-dist", "Workload Distribution", "bar"),
          chartCard("tsc-leave-analysis", "Leave Analysis", "line"),
          chartCard("tsc-absenteeism-trend", "Absenteeism Trend", "line"),
          chartCard("tsc-retirements", "Retirements", "line")
        ),
        chartRowQuad(
          chartCard("tsc-appraisal-status", "Appraisal Status", "doughnut"),
          chartCard("tsc-promotion-pipeline", "Promotion Pipeline", "bar"),
          chartCard("tsc-transfer-flow", "Transfer Flow", "line"),
          chartCard("tsc-discipline-cases", "Discipline Cases", "bar")
        ),
        chartRowSingle(chartCard("tsc-risk-indicators", "Risk Indicators", "bar")),
        microLearningAreaCatalogIfAllowed(data, "tsc"),
        microCountyCatalog(data, intel),
        dashboardGlobalRulesBlock("tsc", intel, data)
      )}
      </div>`;
  }

  function buildTeacherLayout(stats, data, intel) {
    const meanScore = Number(intel.meanScore || 0);
    const assignPct = Number(intel.assignmentCompletionPct || 0);
    const submissionPct = Number(intel.submissionRatePct || 0);
    const coveragePct = Number(intel.lessonCoveragePct ?? data.lessonCoveragePct ?? 0);
    const meanDisplay = meanScore > 0 ? meanScore.toFixed(2) : "0.00";
    const kpis = [
      { id: "classes", label: "My Classes", value: fmtNum(intel.classCount || 0), tone: "cyan" },
      { id: "learners", label: "My Learners", value: fmtNum(intel.learnerCount || 0), tone: "green" },
      { id: "mean-trend", label: "Mean Score", value: meanDisplay, tone: "gold" },
      { id: "coverage", label: "Lesson Coverage", value: `${coveragePct}%`, tone: "teal" },
      { id: "assess-pending", label: "Pending Marking", value: fmtNum(intel.assessmentsPending || 0), tone: "amber" },
      { id: "assign-complete", label: "Assignment Completion", value: `${assignPct || 0}%`, tone: "green" },
      { id: "submission", label: "Submission Rate", value: `${submissionPct || 0}%`, tone: "violet" },
      { id: "missing-marks", label: "Missing Marks", value: fmtNum(intel.missingMarks || 0), tone: "red" },
      { id: "risk", label: "At-Risk Learners", value: fmtNum(intel.atRiskLearners || 0), tone: "red" }
    ];
    const L = layoutEng();
    return `${ctxBar(data, "teacher")}
      <div class="dash-intel-v2 dash-intel-v2--teacher dash-intel-v2--overhaul">
      ${moduleFilterBar("teacher", data)}
      ${defaultInlineRail(intel, data)}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2 dash-intel-kpi-strip--single-line">${kpis.map(kpiCard).join("")}</div>
      ${teacherTimetablePanel()}
      <div class="dash-intel-gauge-row dash-intel-gauge-row--triple">
        ${gaugeCard("teacher-mean-gauge", "Mean Score", meanScore > 0 ? (meanScore > 10 ? Math.min(100, meanScore) : meanScore * 10) : 0, 100, "indigo")}
        ${gaugeCard("teacher-assign-gauge", "Assignment Completion", assignPct || 0, 100, "green")}
        ${gaugeCard("teacher-submit-gauge", "Submission Rate", submissionPct || 0, 100, "teal")}
      </div>
      ${chartsSection(
        L?.liveLessonAttendancePanel ? L.liveLessonAttendancePanel() : "",
        chartRowDuo(
          chartCard("teacher-mean", "Mean Score Trend per Term", "line"),
          chartCard("teacher-la", "Learning Area Performance", "bar", "dash-intel-chart-card--span-2")
        ),
        chartRowDuo(
          chartCard("teacher-grade", "Grade Performance", "bar", "dash-intel-chart-card--grade-tall"),
          chartCard("teacher-assess", "Assessment Completion", "line")
        ),
        chartRowDuo(
          chartCard("teacher-attendance", "Attendance Trend", "line"),
          chartCard("tchr-lesson-compliance", "Lesson Compliance", "gauge")
        ),
        `<div class="dash-intel-chart-row dash-intel-chart-row--full">${misconductPanel(data).replace("dash-intel-chart-card--misconduct", "dash-intel-chart-card--misconduct dash-intel-chart-card--full")}</div>`,
        announceAlertsRow(data),
        chartRowDuo(
          chartCard("teacher-mean-stream", "Mean by Stream", "bar"),
          chartCard("teacher-mean-grade-detail", "Mean per Grade", "bar")
        )
      )}
      </div>`;
  }

  function buildParentLayout(stats, data, intel) {
    const learners = intel.linkedLearners || [];
    const selector = learners.length > 1
      ? `<label class="dash-intel-learner-select">Select Learner
          <select id="dashIntelLearnerSelect" data-parent-learner-select>
            ${learners.map((l) => `<option value="${escAttr(l.id)}" ${l.id === intel.selectedLearnerId ? "selected" : ""}>${esc(l.name)} — ${esc(l.grade || "")} ${esc(l.stream || "")}</option>`).join("")}
          </select>
        </label>`
      : learners.length === 1
        ? `<p class="dash-intel-learner-single"><strong>Learner:</strong> ${esc(learners[0].name)} · ${esc(learners[0].grade || "")} ${esc(learners[0].stream || "")}</p>`
        : `<p class="dash-intel-empty">No linked learners found for this account.</p>`;
    const kpis = [
      { id: "attendance", label: "Attendance Rate", value: `${intel.attendanceRatePct || 0}%`, tone: "green" },
      { id: "mean", label: "Mean Score", value: intel.meanScore || "—", tone: "cyan" },
      { id: "assign-total", label: "Assignments", value: fmtNum(intel.assignmentsTotal || 0), tone: "indigo" },
      { id: "assign-done", label: "Completed", value: fmtNum(intel.assignmentsCompleted || 0), tone: "teal" },
      { id: "assign-pend", label: "Pending", value: fmtNum(intel.assignmentsPending || 0), tone: "amber" },
      { id: "assign-over", label: "Overdue", value: fmtNum(intel.assignmentsOverdue || 0), tone: "red" },
      { id: "discipline", label: "Discipline Cases", value: fmtNum(intel.disciplineCases || 0), tone: "orange" },
      { id: "capitation", label: "Capitation (Term)", value: fmtNum(intel.capitationAmount || 0), tone: "gold" }
    ];
    return `${ctxBar(data, "parent")}
      <div class="dash-intel-v2 dash-intel-v2--streamlined">
      ${selector}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">${kpis.map(kpiCard).join("")}</div>
      ${chartRowQuad(
        chartCard("parent-mean", "Mean Score by Term", "line"),
        chartCard("parent-la", "Learning Area Performance", "doughnut"),
        chartCard("parent-term", "Term Comparison", "bar"),
        chartCard("parent-attendance", "Attendance Trend", "line")
      )}
      ${chartRowDuo(
        chartCard("parent-year", "Year Comparison", "bar"),
        chartCard("parent-assign-status", "Assignments", "doughnut")
      )}
      </div>`;
  }

  function buildLearnerLayout(stats, data, intel) {
    const kpis = [
      { id: "mean", label: "Mean Score", value: intel.meanScore || "—", tone: "cyan" },
      { id: "assign-total", label: "Assignments", value: fmtNum(intel.assignmentsTotal || 0), tone: "indigo" },
      { id: "assign-done", label: "Completed", value: fmtNum(intel.assignmentsCompleted || 0), tone: "teal" },
      { id: "assign-pend", label: "Pending", value: fmtNum(intel.assignmentsPending || 0), tone: "amber" },
      { id: "assign-over", label: "Overdue", value: fmtNum(intel.assignmentsOverdue || 0), tone: "red" },
      { id: "discipline", label: "Discipline Cases", value: fmtNum(intel.disciplineCases || 0), tone: "orange" }
    ];
    return `${ctxBar(data, "learner")}
      <div class="dash-intel-v2 dash-intel-v2--streamlined">
      ${kpiStripRow(kpis)}
      ${chartRowQuad(
        chartCard("learner-mean", "Mean by Term", "line"),
        chartCard("learner-la", "Learning Areas", "doughnut"),
        chartCard("learner-term", "Term Performance", "bar"),
        chartCard("learner-assign-status", "Assignments", "doughnut")
      )}
      </div>`;
  }

  function buildSupportStaffLayout(stats, data, intel) {
    const scopeData = data.supportScope || data;
    const kpis = [
      { id: "attendance", label: "Attendance %", value: `${intel.attendanceRatePct || 97}%`, tone: "green" },
      { id: "tasks-done", label: "Tasks Completed Today", value: fmtNum(intel.tasksCompleted || 8), tone: "teal" },
      { id: "tasks-pend", label: "Tasks Pending", value: fmtNum(intel.tasksPending || 3), tone: "amber" },
      { id: "maint", label: "Maintenance Open", value: fmtNum(intel.maintenanceOpen || 2), tone: "orange" },
      { id: "inventory", label: "Inventory Pending", value: fmtNum(intel.inventoryPending || 1), tone: "violet" },
      { id: "score", label: "Performance Score", value: `${intel.performanceScore || 85}/100`, tone: "gold" }
    ];
    return `${ctxBar(data, "support-staff")}
      <div class="dash-intel-v2">
      ${moduleFilterBar("support-staff")}
      ${kpiStripRow(kpis)}
      ${chartsSection(
        scheduleTodayWidget(scopeData.schedule || data.schedule),
        dutiesTaskList(scopeData.duties || data.duties),
        chartRowDuo(
          chartCard("sup-performance-trend", "Performance Trend", "line"),
          chartCard("sup-att-trend", "Attendance Trend", "line")
        ),
        chartRowDuo(
          chartCard("sup-performance-score", "Performance Score", "gauge"),
          chartCard("sup-attendance-summary", "Attendance Summary", "doughnut")
        ),
        maintenanceTaskBoard(scopeData.maintenanceTasks || data.maintenanceTasks),
        requestQueue("Facility Requests", scopeData.facilityRequests || data.facilityRequests, "sup-facility-requests"),
        requestQueue("Inventory Requests", scopeData.inventoryRequests || data.inventoryRequests, "sup-inventory-requests"),
        chartCard("support-leave", "Leave Balance & Status", "doughnut"),
        chartCard("support-attendance", "Attendance Trend", "line"),
        chartCard("support-payslip", "Payslip Summary", "bar"),
        chartCard("support-leave-trend", "Leave Trend", "line"),
      )}
      </div>`;
  }

  function buildServiceProviderLayout(stats, data, intel) {
    const scopeData = data.serviceScope || data;
    const kpis = [
      { id: "contracts", label: "Active Contracts", value: fmtNum(intel.activeContracts || 3), tone: "cyan" },
      { id: "expiring", label: "Expiring Soon", value: fmtNum(intel.expiringContracts || 1), tone: "amber" },
      { id: "requests", label: "Service Requests", value: fmtNum(intel.serviceRequests || 5), tone: "indigo" },
      { id: "pos", label: "POs Pending", value: fmtNum(intel.posPending || 2), tone: "violet" },
      { id: "deliveries", label: "Deliveries Pending", value: fmtNum(intel.deliveriesPending || 1), tone: "teal" },
      { id: "invoices", label: "Invoices Outstanding", value: fmtNum(intel.invoicesOutstanding || 4), tone: "orange" },
      { id: "rating", label: "Avg Rating", value: `${intel.avgRating || 4.2}/5`, tone: "gold" },
      { id: "compliance", label: "Compliance Score", value: `${intel.complianceScore || 91}%`, tone: "green" }
    ];
    return `${ctxBar(data, "service-provider")}
      <div class="dash-intel-v2">
      ${moduleFilterBar("service-provider")}
      ${kpiStripRow(kpis)}
      ${chartsSection(
        chartRowQuad(
          chartCard("svc-active-contracts", "Active Contracts", "bar"),
          chartCard("svc-contract-timeline", "Contract Timeline", "bar"),
          chartCard("svc-service-requests", "Service Requests", "bar"),
          chartCard("svc-request-trend", "Request Trend", "line")
        ),
        chartRowSingle(requestQueue("Service Requests Board", scopeData.serviceRequests || data.serviceRequests, "svc-service-requests")),
        chartRowQuad(
          chartCard("svc-purchase-orders", "Purchase Orders", "bar"),
          chartCard("svc-po-status-donut", "PO Status", "doughnut"),
          chartCard("svc-invoices-table", "Invoices", "table"),
          chartCard("svc-payment-status", "Payment Status", "bar")
        ),
        chartRowDuo(
          chartCard("svc-deliveries", "Deliveries", "bar"),
          chartCard("svc-delivery-trend", "Delivery Trend", "line")
        ),
        chartRowDuo(
          chartCard("svc-contract-performance", "Contract Performance", "line"),
          chartCard("svc-payment-trend", "Payment Trend", "line")
        ),
        serviceRatingsPanel(scopeData.ratings || data.ratings),
        complianceStatusBoard(scopeData.compliance || data.compliance),
        chartCard("sp-tender-pipeline", "Tender Pipeline", "bar"),
        chartCard("sp-app-status", "Application Status", "doughnut"),
        chartCard("sp-tenders-active", "Active Tenders", "line"),
        chartCard("sp-tenders-past", "Past Tenders", "bar"),
      )}
      </div>`;
  }

  function tenderWidgetsSection(prefix, intel = {}) {
    return chartRowQuad(
      chartCard(`${prefix}-tender-active`, "Active Tenders", "doughnut"),
      chartCard(`${prefix}-tender-pipeline`, "Tender Pipeline", "bar"),
      chartCard(`${prefix}-tender-apps`, "Tender Applications", "line"),
      chartCard(`${prefix}-tender-past`, "Past Tenders", "bar")
    );
  }

  function buildBomLayout(stats, data, intel) {
    const kpis = [
      { id: "learners", label: "Enrollment", value: fmtNum(stats.totalLearners), tone: "cyan" },
      { id: "present", label: "Attendance Today", value: fmtNum(stats.totalPresent), tone: "green" },
      { id: "teachers", label: "Teachers Present", value: fmtNum(stats.totalTeachersPresent), tone: "indigo" },
      { id: "fees", label: "Fees Collected", value: fmtNum(stats.totalFeesCollectedToday), tone: "gold" },
      { id: "capitation", label: "Capitation", value: fmtNum(intel.capitationTotal || 0), tone: "teal" },
      { id: "infra", label: "Infrastructure Score", value: `${intel.infrastructureScore || 0}%`, tone: "violet" },
      { id: "bom-meet", label: "BoM Meetings", value: fmtNum(intel.bomMeetings || 0), tone: "amber" },
      { id: "compliance", label: "Compliance", value: `${intel.compliancePct || 0}%`, tone: "green" },
      { id: "disc-risk", label: "Discipline Risk", value: fmtNum(intel.disciplineRisk || 0), tone: "red" },
      { id: "fin-risk", label: "Financial Risk", value: fmtNum(intel.financialRisk || 0), tone: "orange" }
    ];
    return `${ctxBar(data, "bom")}
      <div class="dash-intel-v2">
      ${moduleFilterBar("bom")}
      ${defaultInlineRail(intel, data)}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">${kpis.map(kpiCard).join("")}</div>
      ${chartsBodyOnly(`
          ${chartCard("bom-enrollment", "Enrollment Trend", "line")}
          ${chartCard("bom-attendance", "Learner Attendance", "line")}
          ${chartCard("bom-performance", "Performance", "bar")}
          ${chartCard("bom-teacher-att", "Teacher Attendance", "line")}
          ${chartCard("bom-workload", "Teacher Workload", "bar")}
          ${chartCard("bom-infra", "Infrastructure", "stacked")}
          ${chartCard("bom-finance", "Financial Overview", "bar")}
          ${chartCard("bom-governance", "Governance", "bar")}
          ${chartCard("bom-risk", "Risk Heatmap", "heatmap")}
      `)}
      ${chartRowQuad(
        chartCard("bom-inst-performance", "Institutional Performance", "bar"),
        chartCard("bom-strategic-goals", "Strategic Plans", "bar"),
        chartCard("bom-infra-projects", "Infrastructure Projects", "bar"),
        chartCard("bom-budget-summary", "Budget Summary", "bar")
      )}
      ${chartRowQuad(
        chartCard("bom-financial-oversight", "Financial Oversight", "bar"),
        chartCard("bom-compliance-report", "Compliance Reports", "bar"),
        chartCard("bom-risk-matrix", "Risk Matrix", "heatmap"),
        chartCard("bom-growth-trend", "School Growth Trends", "line")
      )}
      ${chartRowSingle(chartCard("bom-dev-pipeline", "Development Projects", "table"))}
      ${chartRowSingle(chartCard("bom-governance-workflow", "Governance Workflow", "bar"))}
      ${dashboardGlobalRulesBlock("bom", intel, data)}
      </div>`;
  }

  function buildPrincipalLayout(stats, data, intel) {
    const kpis = [
      { id: "learners", label: "Enrollment", value: fmtNum(stats.totalLearners), tone: "cyan" },
      { id: "attendance", label: "Attendance (30d)", value: `${intel.attendanceRatePct || 0}%`, tone: "green" },
      { id: "discipline", label: "Open Discipline", value: fmtNum(intel.disciplineOpen || 0), tone: "orange" },
      { id: "fees", label: "Fees Collected", value: fmtNum(intel.feesCollected || stats.totalFeesCollectedToday), tone: "gold" },
      { id: "capitation", label: "Capitation", value: fmtNum(intel.capitationTotal || 0), tone: "teal" },
      { id: "teachers", label: "Teachers", value: fmtNum(intel.teacherCount || stats.totalTeachers), tone: "indigo" },
      { id: "infra", label: "Infrastructure", value: `${intel.infrastructureScore || 0}%`, tone: "violet" },
      { id: "compliance", label: "Compliance Gap", value: fmtNum(intel.openViolations || 0), tone: "amber" },
      { id: "risk", label: "Risk Items", value: fmtNum(intel.openViolations || 0), tone: "red" }
    ];
    return `${ctxBar(data, "principal")}
      <div class="dash-intel-v2">
      ${defaultInlineRail(intel, data)}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">${kpis.map(kpiCard).join("")}</div>
      ${chartsBodyOnly(`
          ${chartCard("principal-academic", "Academic Performance", "line")}
          ${chartCard("principal-attendance", "Attendance Trend", "line")}
          ${chartCard("principal-discipline", "Discipline by Grade", "bar")}
          ${chartCard("principal-finance", "Finance Overview", "bar")}
          ${chartCard("principal-infra", "Infrastructure Status", "stacked")}
          ${chartCard("principal-teachers", "Teacher Coverage", "bar")}
          ${chartCard("principal-risk", "Risk Heatmap", "heatmap")}
          ${heatmapCard(data)}
          ${misconductPanel(data)}
          <div data-enterprise-workflow-panel></div>
      `)}
      </div>`;
  }

  function buildCountyLayout(stats, data, intel) {
    const county = intel.countyName || data.scopedCountyName || "County";
    return `${ctxBar({ ...data, scopedInstitutionName: county }, "county")}
      <div class="dash-intel-v2">
      ${moduleFilterBar("county")}
      ${defaultInlineRail(intel, data)}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">
        ${kpiCard({ id: "inst", label: "Institutions", value: fmtNum(intel.institutionCount || 0), tone: "cyan" })}
        ${kpiCard({ id: "learners", label: "Learners", value: fmtNum(intel.nationalLearners || stats.totalLearners), tone: "green" })}
        ${kpiCard({ id: "dropout", label: "Dropout Rate", value: `${intel.dropoutRate || 0}%`, tone: "red" })}
        ${kpiCard({ id: "capitation", label: "Capitation (YTD)", value: fmtNum(intel.capitationTotal || 0), tone: "gold" })}
      </div>
      ${chartsBodyOnly(`
          ${chartCard("county-enrollment", "County Enrollment", "line")}
          ${chartCard("county-infra", "Infrastructure", "stacked")}
          ${chartCard("county-capitation", "Capitation by Institution", "bar")}
          ${microCountyCatalog(data, intel)}
      `)}
      </div>`;
  }

  function buildComplianceLayout(stats, data, intel) {
    return `${ctxBar(data, "compliance")}
      <div class="dash-intel-v2">
      ${defaultInlineRail(intel, data)}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">
        ${kpiCard({ id: "score", label: "Compliance Score", value: `${intel.complianceScore || 0}%`, tone: "green" })}
        ${kpiCard({ id: "violations", label: "Open Violations", value: fmtNum(intel.openViolations || 0), tone: "red" })}
        ${kpiCard({ id: "learners", label: "Learners", value: fmtNum(stats.totalLearners), tone: "cyan" })}
      </div>
      ${chartsBodyOnly(`
          ${chartCard("compliance-trend", "Compliance Trend", "line")}
          ${chartCard("compliance-violations", "Violations by Category", "bar")}
          ${chartCard("compliance-remediation", "Remediation Status", "doughnut")}
      `)}
      </div>`;
  }

  function buildRiskLayout(stats, data, intel) {
    return `${ctxBar(data, "risk")}
      <div class="dash-intel-v2">
      ${defaultInlineRail(intel, data)}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">
        ${kpiCard({ id: "high", label: "High/Critical Risks", value: fmtNum(intel.highRiskCount || 0), tone: "red" })}
        ${kpiCard({ id: "score", label: "Risk Posture", value: intel.riskScore || "—", tone: "amber" })}
        ${kpiCard({ id: "discipline", label: "Discipline Exposure", value: fmtNum(intel.openViolations || 0), tone: "orange" })}
      </div>
      ${chartsBodyOnly(`
          ${chartCard("risk-heatmap", "Risk Heatmap", "heatmap")}
          ${chartCard("risk-trend", "Risk Trend", "line")}
          ${chartCard("risk-mitigation", "Mitigation Progress", "bar")}
      `)}
      </div>`;
  }

  function buildInstitutionLayout(stats, data, intel) {
    const L = layoutEng();
    const insight = (intel.aiInsights || [])[0];
    const insightHtml = insight
      ? `<p class="dash-intel-insight">${esc(insight.message || insight.title || "")}</p>`
      : "";
    return `<div class="dash-intel-canvas dash-intel-v2 dash-intel-v2--institution dash-intel-v2--streamlined dash-intel-v2--overhaul">
        ${institutionExecKpiStrip(stats, intel, data)}
        ${insightHtml}
        ${moduleFilterBar("institution", { ...intel, ...data, institutionStreams: data.institutionStreams || intel.institutionStreams, examTypes: data.examTypes || intel.examTypes, selectedAcademicYear: data.selectedAcademicYear || intel.selectedAcademicYear, financeSessionSync: data.financeSessionSync })}
        <section class="dash-intel-hub-section">
          <h3 class="dash-intel-hub-section__label">Learner Population</h3>
          ${institutionPopulationRow(stats, data)}
        </section>
        <section class="dash-intel-hub-section dash-intel-hub-section--pass-rate">
          <h3 class="dash-intel-hub-section__label">Pass Rate per Grade</h3>
          ${passRateGaugeRow(data, intel)}
        </section>
        ${chartRowQuad(
          chartCard("inst-mean-score", "Overall Mean", "gauge"),
          chartCard("inst-subject-perf", "Mean per Learning Area", "doughnut", "dash-intel-chart-card--la-donut"),
          chartCard("teacher-mean-stream", "Mean by Stream", "bar"),
          chartCard("teacher-mean-grade-detail", "Mean by Grade", "bar")
        )}
        ${chartRowDuo(
          chartCard("inst-hub-parent-mean", "Mean Score Trend per Term", "line"),
          chartCard("inst-performance", "Assessment Matrix", "matrix", "dash-intel-chart-card--matrix")
        )}
        ${L?.liveLessonAttendancePanel ? L.liveLessonAttendancePanel() : ""}
        ${chartRowDuo(
          lessonCoverageTeacherList(intel, "institution"),
          chartCard("inst-hub-tsc-coverage", "Lesson Coverage", "doughnut")
        )}
        ${L?.horizontalGradeBar ? L.horizontalGradeBar(data, stats) : learnersByGradeTable(data)}
        ${heatmapCard(data)}
        ${teachersLaPanelWide(data)}
        ${misconductPanel(data).replace("dash-intel-chart-card--misconduct", "dash-intel-chart-card--misconduct dash-intel-chart-card--full")}
        ${chartRowDuo(
          chartCard("inst-attendance", "Attendance Trend", "line"),
          chartCard("inst-hub-fin-fees", "Fee Collection", "line")
        )}
        ${dashboardGlobalRulesBlock("institution", intel, data)}
        ${announceAlertsRow(data)}
      </div>`;
  }

  function buildFinanceLayout(stats, data, intel) {
    const fin = data.financeSessionSync || {};
    const kpis = [
      { id: "fees-today", label: "Fees Collected Today", value: fmtNum(stats.totalFeesCollectedToday), tone: "gold" },
      { id: "capitation", label: "Capitation Received", value: fmtNum(fin.capitation_received || intel.capitationTotal || 0), tone: "teal" },
      { id: "fee-paid", label: "Fees Paid (Term)", value: fmtNum(fin.fee_paid || 0), tone: "green" },
      { id: "balance", label: "Available Balance", value: fmtNum(fin.available_balance || 0), tone: "cyan" },
      { id: "pending", label: "Fee Pending", value: fmtNum(fin.fee_pending || intel.feePending || 0), tone: "amber" },
      { id: "grant", label: "Grants & Other", value: fmtNum(fin.grant_other || 0), tone: "indigo" },
      { id: "expense", label: "Expenses (YTD)", value: fmtNum(fin.expenses_ytd || intel.expensesYtd || 0), tone: "red" },
      { id: "collection", label: "Collection Rate", value: `${intel.collectionRatePct || fin.collection_rate || 0}%`, tone: "violet" }
    ];
    const collectionRate = Number(intel.collectionRatePct || fin.collection_rate || 0);
    const capitationUtil = Number(intel.capitationUtilPct || 72);
    return `${ctxBar(data, "finance")}
      <div class="dash-intel-v2">
        ${moduleFilterBar("finance")}
        ${inlineRail([inlineFeedChip("Finance Activity", intel.activity, "No activity yet"), inlineFeedChip("Alerts", data.alerts, "No active alerts")])}
        <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">${kpis.map(kpiCard).join("")}</div>
        <div class="dash-intel-gauge-row">
          ${gaugeCard("fin-collection-gauge", "Collection Rate", collectionRate, 100, "gold")}
          ${gaugeCard("fin-capitation-gauge", "Capitation Utilization", capitationUtil, 100, "teal")}
          ${gaugeCard("fin-balance-gauge", "Budget Utilization", Number(fin.budget_util_pct || 65), 100, "cyan")}
        </div>
        ${chartRowQuad(
          chartCard("fin-capitation", "Capitation Breakdown", "doughnut"),
          chartCard("fin-fees-trend", "Fees Collection Trend", "line"),
          chartCard("fin-term", "Fees by Term", "bar"),
          chartCard("fin-expense", "Expense Breakdown", "bar")
        )}
        ${chartsBodyOnly(`
            ${chartCard("fin-capitation-county", "Capitation by County", "bar")}
            ${chartCard("fin-capitation-inst", "Capitation by Institution", "bar")}
            ${chartCard("fin-receipts", "Receipts vs Invoices", "stacked")}
            ${chartCard("fin-ledger", "Ledger Activity", "line")}
        `)}
        ${chartRowQuad(
          chartCard("fin-fee-collection-trend", "Fee Collection Trend", "line"),
          chartCard("fin-revenue-trend", "Revenue Trend", "line"),
          chartCard("fin-expenditure-trend", "Expenditure Trend", "bar"),
          chartCard("fin-budget-utilization", "Budget Utilization", "doughnut")
        )}
        ${chartRowQuad(
          chartCard("fin-outstanding-balances", "Outstanding Balances", "bar"),
          chartCard("fin-debtors-analysis", "Debtors Analysis", "bar"),
          chartCard("fin-creditors-analysis", "Creditors Analysis", "bar"),
          chartCard("fin-collection-efficiency", "Collection Efficiency", "gauge")
        )}
        ${chartRowDuo(
          chartCard("fin-cash-flow", "Cash Flow", "line"),
          chartCard("fin-income-trend", "Income Trend", "line")
        )}
        ${chartRowQuad(
          chartCard("fin-forecast", "Financial Forecast", "line"),
          chartCard("fin-payment-methods", "Payment Methods", "doughnut"),
          chartCard("fin-risk-matrix", "Financial Risks", "heatmap"),
          chartCard("fin-capitation-breakdown", "Capitation Breakdown", "doughnut")
        )}
        ${chartRowSingle(chartCard("fin-term-analysis", "Term Analysis", "bar"))}
        ${chartRowSingle(chartCard("fin-pending-invoices-table", "Pending Invoices", "table"))}
        ${chartRowSingle(chartCard("fin-pending-payments-table", "Pending Payments", "table"))}
        ${chartRowSingle(chartCard("fin-approvals-queue", "Financial Approvals Queue", "bar"))}
        ${dashboardGlobalRulesBlock("finance", intel, data)}
      </div>`;
  }

  function buildHrLayout(stats, data, intel) {
    const coverage = intel.lessonCoveragePct ?? data.lessonCoveragePct ?? 0;
    const kpis = [
      { id: "teachers", label: "Teachers", value: fmtNum(stats.totalTeachers), tone: "cyan" },
      { id: "staff", label: "Support Staff", value: fmtNum(stats.totalSupportStaff), tone: "indigo" },
      { id: "present", label: "Teachers Present", value: fmtNum(stats.totalTeachersPresent), tone: "green" },
      { id: "leave", label: "On Leave", value: fmtNum(stats.totalTeachersOfficialLeave), tone: "amber" },
      { id: "absent", label: "Absent", value: fmtNum((stats.totalTeachersAbsentWithApology || 0) + (stats.totalTeachersAbsentWithoutApology || 0)), tone: "red" },
      { id: "deserter", label: "Deserters", value: fmtNum(stats.totalTeachersDeserter), tone: "orange" },
      { id: "retired", label: "Retired", value: fmtNum(stats.totalTeachersRetired), tone: "violet" },
      { id: "plans", label: "Lesson Plans", value: fmtNum(intel.lessonPlansSubmitted || 0), tone: "teal" },
      { id: "coverage", label: "Lesson Coverage", value: `${coverage}%`, tone: "gold" }
    ];
    const presentPct = Number(stats.totalTeachers)
      ? Math.round((Number(stats.totalTeachersPresent || 0) / Number(stats.totalTeachers || 1)) * 100)
      : 0;
    return `${ctxBar(data, "hr")}
      <div class="dash-intel-v2">
        ${moduleFilterBar("hr")}
        ${inlineRail([inlineFeedChip("HR Activity", intel.activity, "No activity yet"), inlineFeedChip("Staff Alerts", data.alerts, "No active alerts")])}
        <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">${kpis.map(kpiCard).join("")}</div>
        <div class="dash-intel-gauge-row">
          ${gaugeCard("hr-present-gauge", "Staff Attendance", presentPct, 100, "green")}
          ${gaugeCard("hr-coverage-gauge", "Lesson Coverage", Number(coverage) || 0, 100, "violet")}
          ${gaugeCard("hr-cpd-gauge", "CPD Participation", Math.min(100, Number(intel.cpdActivities || 0) * 4), 100, "cyan")}
        </div>
        ${chartRowQuad(
          chartCard("hr-attendance", "Staff Attendance Trend", "line"),
          chartCard("hr-qualification", "Qualification Mix", "doughnut"),
          chartCard("hr-gender", "Gender Distribution", "doughnut"),
          chartCard("hr-workload", "Workload Distribution", "bar")
        )}
        ${chartsBodyOnly(`
            ${attendanceCoverageBlock("hr", data)}
            ${chartCard("hr-lesson-planned", "Lessons Planned vs Taught", "stacked")}
            ${chartCard("hr-cpd", "CPD Participation", "bar")}
            ${microLearningAreaCatalog(data)}
            ${microCountyCatalog(data, intel)}
        `)}
        ${chartRowQuad(
          chartCard("hr-staff-population", "Staff Population", "bar"),
          chartCard("hr-staff-att-daily", "Staff Attendance Daily", "line"),
          chartCard("hr-staff-att-trend", "Staff Attendance Trend", "line"),
          chartCard("hr-qualification-breakdown", "Qualification Breakdown", "doughnut")
        )}
        ${chartRowQuad(
          chartCard("hr-gender-dist", "Gender Distribution", "doughnut"),
          chartCard("hr-age-distribution", "Age Distribution", "bar"),
          chartCard("hr-leave-types", "Leave Types", "doughnut"),
          chartCard("hr-leave-trend", "Leave Trend", "line")
        )}
        ${chartRowQuad(
          chartCard("hr-leave-balance", "Leave Balance", "bar"),
          chartCard("hr-recruitment-pipeline", "Recruitment Pipeline", "bar"),
          chartCard("hr-appraisal-status", "Appraisal Status", "doughnut"),
          chartCard("hr-promotion-trend", "Promotion Trend", "line")
        )}
        ${chartRowQuad(
          chartCard("hr-workload-dist", "Workload Distribution", "bar"),
          chartCard("hr-cpd-progress", "CPD Progress", "line"),
          chartCard("hr-workforce-plan", "Workforce Planning", "bar"),
          chartCard("hr-turnover-rate", "Turnover Rate", "line")
        )}
        ${chartRowDuo(
          chartCard("hr-la-catalog", "Learning Area Catalog", "bar"),
          chartCard("hr-county-catalog", "County Catalog", "bar")
        )}
        ${chartRowSingle(chartCard("hr-contract-tracking", "Contract Tracking", "table"))}
        ${chartRowSingle(chartCard("hr-retirement-forecast", "Retirement Forecast", "line"))}
        ${dashboardGlobalRulesBlock("hr", intel, data)}
      </div>`;
  }

  function buildEnterpriseLayout(stats, data, intel) {
    const L = layoutEng();
    return `<div class="dash-intel-canvas dash-intel-v2 dash-intel-v2--enterprise">
        ${dashboardRefreshToolbar()}
        ${institutionPickerBar(data, "enterprise")}
        ${buildEnterpriseZoneCharts(stats, data, intel)}
        ${metricHeroBand(stats, intel)}
        ${teachersLaHorizontalPanel(data, "enterprise")}
        ${chartRowQuad(
          chartCard("teacher-live-mean", "Live Mean Score", "line"),
          chartCard("teacher-live-att", "Live Attendance", "line"),
          chartCard("teacher-mean-stream", "Mean by Stream", "bar"),
          chartCard("teacher-mean-grade-detail", "Mean per Grade", "bar")
        )}
        ${L?.horizontalGradeBar ? L.horizontalGradeBar(data, stats) : learnersByGradeTable(data)}
        ${L?.liveLessonAttendancePanel ? L.liveLessonAttendancePanel() : ""}
        ${L?.lessonAnalyticsRow ? L.lessonAnalyticsRow() : ""}
        ${chartRowDuo(
          chartCard("ent-performance", "Performance Trend", "matrix", "dash-intel-chart-card--perf-matrix"),
          chartCard("ent-attendance", "Attendance Trend by Grade", "line")
        )}
        ${attendanceCoverageRows("ent", data)}
        ${chartRowDuo(lessonCoverageTeacherList(intel, "enterprise"), complianceScoreList(intel, "enterprise"))}
        ${misconductPanel(data).replace("dash-intel-chart-card--misconduct", "dash-intel-chart-card--misconduct dash-intel-chart-card--full")}
        ${tenderStripRow("ent")}
        ${governanceHubRow("ent")}
        ${chartRowDuo(countyHeatmapCardIfAllowed(data, "enterprise"), chartCard("ent-enrollment", "Enrollment Trend", "line"))}
        ${chartRowQuad(
          chartCard("ent-population", "Population by Level", "doughnut"),
          chartCard("ent-institutions", "Institutions by County", "bar"),
          chartCard("ent-capitation", "Capitation Breakdown", "doughnut"),
          chartCard("ent-providers", "Service Providers", "doughnut")
        )}
        ${microLearningAreaCatalogIfAllowed(data, "enterprise")}
        ${dashboardGlobalRulesBlock("enterprise", intel, data)}
      </div>`;
  }

  const BUILDERS = {
    moe: buildMoeLayout,
    county: buildCountyLayout,
    tsc: buildTscLayout,
    teacher: buildTeacherLayout,
    parent: buildParentLayout,
    bom: buildBomLayout,
    principal: buildPrincipalLayout,
    compliance: buildComplianceLayout,
    risk: buildRiskLayout,
    institution: buildInstitutionLayout,
    enterprise: buildEnterpriseLayout,
    finance: buildFinanceLayout,
    hr: buildHrLayout,
    learner: buildLearnerLayout,
    "support-staff": buildSupportStaffLayout,
    "service-provider": buildServiceProviderLayout
  };

  const NATIONAL_ENGINE_FILTERS = {
    moe: ["learner-lifecycle", "academic", "examination", "finance", "capitation", "enterprise"],
    county: ["learner-lifecycle", "academic", "attendance-intelligence", "finance", "capitation"],
    tsc: ["teacher-performance", "attendance-intelligence", "lesson-coverage", "academic"],
    bom: ["finance", "capitation", "academic", "attendance-intelligence", "lesson-coverage"],
    parent: ["learner-lifecycle", "attendance-intelligence"],
    teacher: ["lesson-coverage", "attendance-intelligence", "academic", "examination"],
    compliance: ["finance", "capitation"],
    risk: ["finance", "capitation"],
    finance: ["finance", "capitation"],
    hr: ["teacher-performance", "lesson-coverage", "attendance-intelligence"]
  };

  function dashboardCommsFooter(data = {}, scope = "institution") {
    if (typeof global.renderDashboardAnnouncementComposer === "function") {
      return global.renderDashboardAnnouncementComposer(data, scope);
    }
    return "";
  }

  function buildHtml(stats, data, scope, intel) {
    buildScope = scope;
    const platform = global.IMIS_ANALYTICS_PLATFORM;
    const platformBuilder = platform?.active && platform?.getBuilder ? platform.getBuilder(scope) : null;
    const builder = platformBuilder || BUILDERS[scope] || buildInstitutionLayout;
    const announceScope = scope === "tsc" ? "moe" : scope;
    const platformClass = platformBuilder ? " iap-active" : "";
    return `<div class="dash-intel-command-center dash-intel-command-center--v2 dash-intel-command-center--enterprise dash-intel-command-center--${escAttr(scope)}${platformClass}" data-dash-intel-scope="${escAttr(scope)}">
      ${builder(stats, data, intel)}
      <div class="dash-intel-comms-footer">${dashboardCommsFooter(data, announceScope)}</div>
    </div>`;
  }

  function mergeLaRows(intel, data) {
    const raw = [...(intel.teachersByLearningArea || []), ...(data.teachersByLearningArea || [])];
    const seen = new Map();
    raw.forEach((row) => {
      const label = row.learning_area || row.label || row.subject || "—";
      const val = Number(row.total || row.count || row.value || 0);
      seen.set(label, (seen.get(label) || 0) + val);
    });
    return Array.from(seen.entries()).map(([label, total]) => ({ learning_area: label, total }));
  }

  function buildFullGradeRows(data = {}) {
    const countMap = new Map();
    (data.learnersByGrade || []).forEach((r) => {
      const label = String(r.grade_label || r.grade || "").trim() || "—";
      const key = normalizeGradeKey(label);
      const total = Number(r.total || r.male || 0) + Number(r.female || 0) || Number(r.total || 0);
      countMap.set(key, (countMap.get(key) || 0) + total);
    });
    const ladder = Array.isArray(global.INSTITUTION_GRADE_LADDER) ? global.INSTITUTION_GRADE_LADDER : [];
    if (ladder.length) {
      return ladder.map((grade) => ({ grade, total: countMap.get(normalizeGradeKey(grade)) || 0 }));
    }
    const fromData = data.learnersByGrade || [];
    return fromData.length ? fromData.map((r) => ({ grade: r.grade_label || r.grade || "—", total: Number(r.total || 0) })) : [{ grade: "Grade 1", total: 0 }];
  }

  function gradeFilterHasNoMarks(intel = {}) {
    const term = String(intel.filters?.term || intelFilters.term || "").trim();
    return Boolean(term) && (intel.meanScore == null || intel.meanScore === undefined);
  }

  function resolvePerformanceMetrics(intel = {}, data = {}, stats = {}) {
    const pickRows = (...sources) => {
      for (const src of sources) {
        if (Array.isArray(src) && src.length) return src;
      }
      return [];
    };

    const instMeanByLearningArea = pickRows(
      intel.instMeanByLearningArea,
      data.instMeanByLearningArea,
      (data.performanceByLearningArea || []).map((r) => ({
        label: r.learning_area || r.subject || r.label,
        value: Number(r.meanScore ?? r.value ?? 0)
      })),
      (data.performanceByExam || []).map((r) => ({
        label: r.learning_area || r.subject,
        value: Number(r.meanScore ?? 0)
      })),
      (data.examEngineLearningAreas || []).map((r) => ({
        label: r.learning_area || r.label || r.band,
        value: Number(r.avg ?? r.mean ?? r.value ?? 0)
      }))
    );

    const instMeanByStream = pickRows(
      intel.instMeanByStream,
      data.instMeanByStream,
      (data.performanceByClass || []).map((r) => ({
        label: r.stream || r.label || "Unassigned",
        value: Number(r.meanScore ?? r.mean_score ?? 0)
      }))
    );

    const instMeanByGrade = pickRows(
      intel.instMeanByGrade,
      data.instMeanByGrade,
      (data.gradeExamPerformance?.grades || []).map((r) => ({
        label: r.grade || r.label,
        value: Number(r.currentMeanScore ?? r.meanScore ?? r.value ?? 0)
      })),
      (data.performanceByClass || []).map((r) => ({
        label: r.grade || r.label,
        value: Number(r.meanScore ?? r.mean_score ?? 0)
      }))
    );

    let meanScore = intel.meanScore ?? data.overallMeanScore ?? stats.examEngineMeanPercentage;
    if (meanScore == null || meanScore === "—") {
      const engineMean = data.examEngineOverview?.kpis?.mean_percentage;
      if (engineMean != null) meanScore = engineMean;
    }
    if (meanScore == null && instMeanByGrade.length) {
      const total = instMeanByGrade.reduce((sum, r) => sum + Number(r.value || 0), 0);
      meanScore = Math.round((total / instMeanByGrade.length) * 10) / 10;
    }
    if (meanScore != null && meanScore !== "—") meanScore = Number(meanScore);

    const perfRows = pickRows(data.performanceTrendByTerm, intel.performanceTrendByTerm);
    const perfChart = perfRows.length
      ? {
          type: "line",
          labels: perfRows.map((r) => r.term || r.term_label || "—"),
          values: perfRows.map((r) => Number(r.meanScore ?? r.mean_score ?? 0)),
          label: "Mean Score"
        }
      : null;

    return { instMeanByLearningArea, instMeanByStream, instMeanByGrade, meanScore, perfChart };
  }

  function genderChartValues(stats = {}, intel = {}, data = {}) {
    const grade = String(intel.filters?.grade || intelFilters.grade || "").trim();
    const rows = data.learnersByGrade || intel.learnersByGrade || [];
    if (grade && rows.length) {
      const row = rows.find((r) => String(r.grade || r.grade_label || "").trim() === grade);
      if (row) {
        return [Number(row.male || 0), Number(row.female || 0)];
      }
    }
    return [Number(stats.totalBoys || 0), Number(stats.totalGirls || 0)];
  }

  function chartPayload(scope, intel, stats, data) {
    const demo = demoApi();
    if (demo?.useDashboardDemoFill?.(stats, data)) {
      intel = demo.mergeDemoIntel(intel, stats, data);
      data = demo.mergeDemoData(data, stats);
      if (data._demoStats) {
        stats = { ...stats, ...data._demoStats };
        delete data._demoStats;
      }
    }
    const gradeRows = buildFullGradeRows(data);
    const gradeLabels = gradeRows.map((r) => r.grade_label || r.grade || "—");
    const gradeValues = gradeRows.map((r) => Number(r.total || 0));
    const charts = {};

    const genderChart = {
      type: "doughnut",
      labels: ["Male", "Female"],
      values: genderChartValues(stats, intel, data),
      label: "Gender"
    };

    const perfRows = data.performanceTrendByTerm || intel.performanceTrendByTerm || [];
    const perfMetrics = resolvePerformanceMetrics(intel, data, stats);
    const perfChart = perfMetrics.perfChart || (perfRows.length
      ? {
          type: "line",
          labels: perfRows.map((r) => r.term || r.term_label || "—"),
          values: perfRows.map((r) => Number(r.meanScore ?? r.mean_score ?? 0)),
          label: "Mean Score"
        }
      : null);

    const mis = data.gradeMisconductSummary || {};
    const misGrades = mis.grades?.length
      ? mis.grades
      : (global.INSTITUTION_GRADE_LADDER || []).map((grade) => ({ grade, total: 0 }));
    const disciplineChart = misGrades.length
      ? {
          type: "bar",
          labels: misGrades.map((g) => g.grade || "—"),
          values: misGrades.map((g) => Number(g.total || g.incidents || 0)),
          label: "Incidents"
        }
      : null;

    const laRows = mergeLaRows(intel, data);
    const laChart = laRows.length
      ? {
          type: "bar",
          labels: laRows.map((a) => a.learning_area || "—"),
          values: laRows.map((a) => Number(a.total || 0)),
          label: "Teachers"
        }
      : null;

    const fin = data.financeSessionSync || {};
    const capitationChart = {
      type: "doughnut",
      labels: ["Capitation", "Fees Paid", "Grant/Other", "Balance"],
      values: [
        Number(fin.capitation_received || 0),
        Number(fin.fee_paid || 0),
        Number(fin.grant_other || 0),
        Number(fin.available_balance || 0)
      ],
      label: "Finance"
    };

    const pop = data.population_by_level || {};
    const popChart = {
      type: "doughnut",
      labels: ["Primary", "Junior Secondary", "Senior Secondary", "Comprehensive"],
      values: [
        Number(pop.primary || 0),
        Number(pop.junior_secondary || 0),
        Number(pop.senior_secondary || 0),
        Number(pop.comprehensive || 0)
      ],
      label: "Population"
    };

    const counties = data.institutionsByCounty || [];
    const countyChart = counties.length
      ? {
          type: "bar",
          labels: counties.map((c) => String(c.county || c.name || "—").replace(/ County$/i, "")),
          values: counties.map((c) => Number(c.P || 0) + Number(c.JS || 0) + Number(c.SS || 0) + Number(c.CMS || 0)),
          label: "Institutions"
        }
      : null;

    const sp = data.serviceProvidersBreakdown || {};
    const spKeys = Object.keys(sp);
    const spChart = spKeys.length
      ? {
          type: "doughnut",
          labels: spKeys,
          values: spKeys.map((k) => Number(sp[k] || 0)),
          label: "Providers"
        }
      : null;

    const enrollLabels = intel.trendLabels?.length
      ? intel.trendLabels
      : perfRows.length
        ? perfRows.map((r) => r.term || "—")
        : ["T1", "T2", "T3"];
    const enrollValues = intel.enrollmentTrend?.length
      ? intel.enrollmentTrend
      : perfRows.length
        ? perfRows.map((r) => Number(r.totalEntries ?? r.total_entries ?? 0))
        : [Math.round(Number(stats.totalLearners || 0))];
    const enrollChart = { type: "line", labels: enrollLabels, values: enrollValues, label: "Enrollment" };
    const attLabels = intel.attendanceLabels?.length >= 7
      ? intel.attendanceLabels
      : FULL_WEEK_DAYS;
    const coveragePct = Number(intel.lessonCoveragePct ?? data.lessonCoveragePct ?? 0);

    if (scope === "moe" || scope === "institution" || scope === "enterprise") {
      const gradeBar = { type: "bar", labels: gradeLabels, values: gradeValues, label: "Learners" };
      charts["moe-grade"] = charts["inst-grade"] = charts["inst-grade-dist"] = gradeBar;
      charts["moe-gender"] = charts["inst-gender"] = charts["inst-gender-dist"] = genderChart;
      charts["moe-enrollment"] = charts["inst-attendance"] = charts["ent-enrollment"] = enrollChart;
      charts["moe-admission"] = {
        type: "line",
        labels: enrollLabels,
        values: intel.admissionTrend || enrollValues.map((v) => Math.round(Number(v) * 0.12)),
        label: "Admissions"
      };
      charts["moe-completion"] = {
        type: "line",
        labels: enrollLabels,
        values: intel.completionTrend || enrollValues.map((v) => Math.round(Number(v) * 0.04)),
        label: "Completions"
      };
      charts["moe-transition"] = {
        type: "line",
        labels: enrollLabels,
        values: intel.transitionTrend || enrollValues.map((v) => Math.round(Number(v) * 0.09)),
        label: "Transitions"
      };
      charts["moe-infrastructure"] = {
        type: "stacked",
        labels: ["Classrooms", "Labs", "Libraries", "Other"],
        values: [
          Number(intel.classrooms || 42),
          Number(intel.labs || 18),
          Number(intel.libraries || 12),
          Number(intel.otherInfra || 8)
        ],
        label: "Infrastructure"
      };
      charts["moe-infra-growth"] = {
        type: "line",
        labels: enrollLabels,
        values: intel.infraGrowthTrend || enrollValues.map((v) => Math.round(Number(v) * 0.02)),
        label: "Infra Growth"
      };
      charts["moe-capitation-inst"] = capitationChart;
      if (countyChart) charts["moe-capitation-county"] = countyChart;
      charts["moe-capitation-term"] = capitationChart;
      charts["moe-capitation-year"] = capitationChart;
      charts["moe-admission-live"] = {
        type: "line",
        labels: attLabels,
        values: intel.admissionTrend || attLabels.map(() => Math.round(Number(stats.totalLearners || 0) * 0.01)),
        label: "Live Admissions"
      };
      charts["moe-enrollment-live"] = {
        type: "line",
        labels: attLabels,
        values: intel.enrollmentTrend || attLabels.map(() => Number(stats.totalLearners || 0)),
        label: "Live Enrollment"
      };
      charts["moe-capitation-live"] = {
        type: "line",
        labels: attLabels,
        values: attLabels.map(() => Number(fin.capitation_received || intel.capitationTotal || 0)),
        label: "Live Capitation"
      };
      charts["moe-attendance-live"] = {
        type: "line",
        labels: attLabels,
        values: intel.attendanceDaily || attLabels.map(() => Number(stats.totalPresent || 0)),
        label: "Live Attendance"
      };
      charts["moe-welfare"] = {
        type: "bar",
        labels: ["Nutrition", "Health", "Counselling", "Other"],
        values: [
          Number(intel.welfareNutrition || 12),
          Number(intel.welfareHealth || 8),
          Number(intel.welfareCounselling || 5),
          Number(intel.welfareOther || 3)
        ],
        label: "Welfare"
      };
      charts["moe-distribution"] = popChart;
      charts["inst-attendance-live"] = {
        type: "line",
        labels: attLabels,
        values: intel.attendanceDaily || attLabels.map(() => Number(stats.totalPresent || 0)),
        label: "Live Attendance"
      };
      charts["inst-fees-trend"] = enrollChart;
      if (perfChart) {
        charts["moe-performance"] = charts["inst-performance"] = charts["ent-performance"] = perfChart;
      }
      const perfMatrix = data.performanceMatrix || intel.performanceMatrix;
      if (perfMatrix?.grades?.length) {
        charts["inst-performance"] = { type: "matrix", matrix: perfMatrix, label: "Assessment Matrix" };
      }
      if (disciplineChart) {
        charts["moe-discipline"] = charts["inst-discipline"] = charts["ent-discipline"] = disciplineChart;
      }
      if (countyChart) {
        charts["moe-capitation-county"] = charts["ent-institutions"] = countyChart;
      }
      charts["moe-capitation-term"] = charts["inst-capitation"] = charts["ent-capitation"] = capitationChart;
      charts["ent-population"] = popChart;
      if (laChart) {
        charts["inst-teachers-la"] = charts["ent-teachers-la"] = laChart;
      }
      if (spChart) charts["ent-providers"] = spChart;
      charts["inst-staff"] = {
        type: "stacked",
        labels: ["Teachers", "Support"],
        values: [Number(stats.totalTeachers || 0), Number(stats.totalSupportStaff || 0)],
        label: "Staff"
      };
      charts["inst-hub-fin-capitation"] = capitationChart;
      charts["inst-hub-fin-fees"] = enrollChart;
      charts["inst-hub-fin-term"] = {
        type: "bar",
        labels: ["Term 1", "Term 2", "Term 3"],
        values: [
          Number(fin.fee_paid || 0) * 0.35,
          Number(fin.fee_paid || 0) * 0.33,
          Number(fin.fee_paid || 0) * 0.32
        ],
        label: "Fees"
      };
      charts["inst-hub-fin-expense"] = {
        type: "bar",
        labels: ["Payroll", "Operations", "CapEx", "Other"],
        values: [
          Number(fin.payroll || 0),
          Number(fin.operations || 0),
          Number(fin.capex || 0),
          Number(fin.grant_other || 0)
        ],
        label: "Expense"
      };
      charts["inst-hub-hr-attendance"] = {
        type: "line",
        labels: attLabels,
        values: intel.attendanceDaily || attLabels.map(() => Number(stats.totalTeachersPresent || 0)),
        label: "Attendance"
      };
      charts["inst-hub-hr-qualification"] = {
        type: "doughnut",
        labels: ["Degree", "Diploma", "Certificate", "Other"],
        values: [40, 35, 20, 5],
        label: "Qualification"
      };
      if (laChart) charts["inst-hub-hr-workload"] = laChart;
      charts["inst-hub-hr-lesson"] = {
        type: "stacked",
        labels: ["Planned", "Taught"],
        values: [Number(intel.lessonPlansSubmitted || 0), Number(intel.lessonPlansApproved || 0)],
        label: "Lessons"
      };
      if (laChart) charts["inst-hub-tsc-la"] = laChart;
      charts["inst-hub-tsc-att"] = {
        type: "line",
        labels: attLabels,
        values: intel.attendanceDaily || attLabels.map(() => Number(stats.totalTeachersPresent || 0)),
        label: "Present"
      };
      charts["inst-hub-tsc-coverage"] = {
        type: "doughnut",
        labels: ["Covered", "Gap"],
        values: [coveragePct, Math.max(0, 100 - coveragePct)],
        label: "Coverage"
      };
      charts["inst-hub-tsc-cpd"] = {
        type: "bar",
        labels: ["CPD"],
        values: [Number(intel.cpdActivities || 0)],
        label: "CPD"
      };
      if (perfChart) charts["inst-hub-parent-mean"] = perfChart;
      const laMeans = perfMetrics.instMeanByLearningArea || [];
      if (laMeans.length) {
        charts["inst-subject-perf"] = {
          type: "doughnut",
          labels: laMeans.map((r) => r.label),
          values: laMeans.map((r) => Number(r.value || 0)),
          label: "Mean %"
        };
        charts["inst-hub-parent-la"] = {
          type: "bar",
          labels: laMeans.map((r) => r.label),
          values: laMeans.map((r) => Number(r.value || 0)),
          label: "Mean %"
        };
      } else if (laChart) {
        charts["inst-hub-parent-la"] = laChart;
      }
      const streamMeans = perfMetrics.instMeanByStream || [];
      if (streamMeans.length) {
        charts["teacher-mean-stream"] = {
          type: "bar",
          labels: streamMeans.map((r) => r.label || r.stream || "—"),
          values: streamMeans.map((r) => Number(r.value || 0)),
          label: "Mean %"
        };
      }
      const gradeMeans = perfMetrics.instMeanByGrade || [];
      if (gradeMeans.length) {
        charts["teacher-mean-grade-detail"] = {
          type: "bar",
          labels: gradeMeans.map((r) => r.label || r.grade || "—"),
          values: gradeMeans.map((r) => Number(r.value || 0)),
          label: "Mean %"
        };
      }
      if (perfMetrics.meanScore != null && Number.isFinite(Number(perfMetrics.meanScore))) {
        const meanVal = Number(perfMetrics.meanScore);
        charts["inst-mean-score"] = {
          type: "gauge",
          labels: ["Mean"],
          values: [meanVal],
          label: "Mean %"
        };
      } else if (gradeFilterHasNoMarks(intel)) {
        charts["inst-mean-score"] = {
          type: "gauge",
          labels: ["Mean"],
          values: [0],
          label: "No marks for filter"
        };
      }
      charts["inst-hub-parent-term"] = perfChart || enrollChart;
      charts["inst-hub-parent-attendance"] = enrollChart;
      charts["inst-hub-bom-enrollment"] = enrollChart;
      charts["inst-hub-bom-governance"] = {
        type: "bar",
        labels: ["Infrastructure", "Compliance"],
        values: [Number(intel.infrastructureScore || 72), Number(intel.compliancePct || 88)],
        label: "Governance"
      };
      charts["inst-hub-bom-finance"] = capitationChart;
    }
    if (scope === "tsc") {
      const areas = laRows.length ? laRows : (intel.teachersByLearningArea || []);
      const present = Number(stats.totalTeachersPresent || 0);
      charts["tsc-learning-area"] = {
        type: "bar",
        labels: areas.map((a) => a.learning_area || a.label || "—"),
        values: areas.map((a) => Number(a.total || a.value || 0)),
        label: "Teachers"
      };
      charts["tsc-att-daily"] = {
        type: "line",
        labels: attLabels,
        values: intel.attendanceDaily || attLabels.map(() => present),
        label: "Present"
      };
      charts["tsc-att-weekly"] = {
        type: "line",
        labels: ["W1", "W2", "W3", "W4", "W5", "W6", "W7"],
        values: intel.attendanceWeekly || [present, present, present, present, present, present, present],
        label: "Weekly"
      };
      charts["tsc-att-monthly"] = {
        type: "line",
        labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul"],
        values: intel.attendanceMonthly || attLabels.map(() => present),
        label: "Monthly"
      };
      charts["tsc-att-status"] = {
        type: "doughnut",
        labels: ["Present", "Leave", "Absent"],
        values: [
          stats.totalTeachersPresent,
          stats.totalTeachersOfficialLeave,
          stats.totalTeachersAbsentWithoutApology + stats.totalTeachersAbsentWithApology
        ],
        label: "Status"
      };
      charts["tsc-qualification"] = {
        type: "doughnut",
        labels: ["Degree", "Diploma", "Certificate", "Other"],
        values: [40, 35, 20, 5],
        label: "Qualification"
      };
      charts["tsc-gender"] = genderChart;
      if (countyChart) charts["tsc-county"] = countyChart;
      charts["tsc-lesson-planned"] = {
        type: "stacked",
        labels: ["Planned", "Taught"],
        values: [Number(intel.lessonPlansSubmitted || 0), Number(intel.lessonPlansApproved || 0)],
        label: "Lessons"
      };
      charts["tsc-coverage-trend"] = {
        type: "line",
        labels: intel.coverageLabels || ["W1", "W2", "W3", "W4"],
        values: intel.coverageTrend || [coveragePct, coveragePct, coveragePct, coveragePct],
        label: "Coverage"
      };
      charts["tsc-plans-status"] = {
        type: "doughnut",
        labels: ["Approved", "Pending", "Rejected"],
        values: [
          Number(intel.lessonPlansApproved || 0),
          Math.max(0, Number(intel.lessonPlansSubmitted || 0) - Number(intel.lessonPlansApproved || 0)),
          0
        ],
        label: "Plans"
      };
      charts["tsc-cpd"] = {
        type: "bar",
        labels: ["CPD"],
        values: [Number(intel.cpdActivities || 0)],
        label: "CPD"
      };
      if (laChart) charts["tsc-workload"] = laChart;
      charts["tsc-leave-trend"] = {
        type: "line",
        labels: attLabels,
        values: attLabels.map(() => Number(stats.totalTeachersOfficialLeave || 0)),
        label: "Leave"
      };
      charts["tsc-absent-trend"] = {
        type: "line",
        labels: attLabels,
        values: attLabels.map(() => Number(stats.totalTeachersAbsentWithApology || 0) + Number(stats.totalTeachersAbsentWithoutApology || 0)),
        label: "Absent"
      };
      charts["tsc-retired-trend"] = {
        type: "line",
        labels: attLabels,
        values: attLabels.map(() => Number(stats.totalTeachersRetired || 0)),
        label: "Retired"
      };
    }
    if (scope === "teacher" || scope === "parent") {
      const teacherPerf = resolvePerformanceMetrics(intel, data, stats);
      const meanChart = perfChart || teacherPerf.perfChart || {
        type: "line",
        labels: intel.performanceLabels || ["T1", "T2", "T3", "T4"],
        values: intel.performanceTrend || [intel.meanScore || 0, intel.meanScore || 0, intel.meanScore || 0, intel.meanScore || 0],
        label: "Mean"
      };
      const present = Number(stats.totalPresent || intel.learnerCount || 0);
      charts["teacher-mean"] = charts["parent-mean"] = meanChart;
      if (laChart) charts["teacher-la"] = charts["parent-la"] = laChart;
      if (disciplineChart) charts["teacher-discipline"] = charts["parent-discipline"] = disciplineChart;
      charts["teacher-grade"] = {
        type: "bar",
        labels: gradeLabels.length ? gradeLabels : ["Grade 1", "Grade 2", "Grade 3", "Grade 4"],
        values: gradeValues.length ? gradeValues : [present, present, present, present],
        label: "Grade"
      };
      charts["teacher-stream"] = {
        type: "bar",
        labels: ["Stream A", "Stream B", "Stream C", "Stream D"],
        values: [present, Math.round(present * 0.9), Math.round(present * 0.85), Math.round(present * 0.8)],
        label: "Stream"
      };
      charts["teacher-assess"] = {
        type: "line",
        labels: ["Created", "Marked", "Pending", "Overdue"],
        values: [
          Number(intel.assessmentsCreated || 0),
          Number(intel.assessmentsMarked || 0),
          Number(intel.assessmentsPending || 0),
          Number(intel.missingMarks || 0)
        ],
        label: "Assessments"
      };
      charts["teacher-assign"] = {
        type: "doughnut",
        labels: ["Completed", "Pending", "Overdue"],
        values: [
          Number(intel.assignmentsCompleted || intel.assignmentCompletionPct || 0),
          Number(intel.assignmentsPending || 0),
          Number(intel.assignmentsOverdue || 0)
        ],
        label: "Assignments"
      };
      charts["teacher-growth"] = {
        type: "line",
        labels: enrollLabels,
        values: intel.learnerGrowthTrend || enrollValues.map((v) => Math.round(Number(v) * 0.15)),
        label: "Growth"
      };
      charts["teacher-attendance"] = {
        type: "line",
        labels: attLabels,
        values: intel.attendanceDaily || attLabels.map(() => present),
        label: "Attendance"
      };
      charts["teacher-submission"] = {
        type: "line",
        labels: attLabels,
        values: attLabels.map(() => Number(intel.submissionRatePct || 0)),
        label: "Submission"
      };
      charts["teacher-intervention"] = {
        type: "line",
        labels: enrollLabels,
        values: enrollLabels.map(() => Number(intel.interventionCount || 0)),
        label: "Interventions"
      };
      charts["teacher-risk"] = {
        type: "line",
        labels: enrollLabels,
        values: enrollLabels.map(() => Number(intel.atRiskLearners || 0)),
        label: "At-Risk"
      };
      charts["teacher-competency"] = {
        type: "line",
        labels: enrollLabels,
        values: intel.competencyTrend || enrollValues.map((v) => Math.round(Number(v) * 0.05)),
        label: "Competency"
      };
      charts["teacher-term"] = {
        type: "bar",
        labels: ["Term 1", "Term 2", "Term 3", "Term 4"],
        values: [
          Number(intel.meanScore || 0),
          Number(intel.meanScore || 0) * 0.98,
          Number(intel.meanScore || 0) * 1.02,
          Number(intel.meanScore || 0) * 1.01
        ],
        label: "Term"
      };
      charts["teacher-live-mean"] = {
        type: "line",
        labels: attLabels,
        values: attLabels.map(() => Number(intel.meanScore || 0)),
        label: "Live Mean"
      };
      charts["teacher-live-att"] = {
        type: "line",
        labels: attLabels,
        values: intel.attendanceDaily || attLabels.map(() => Number(intel.learnerCount || stats.totalPresent || 0)),
        label: "Live Attendance"
      };
      charts["teacher-mean-inst-la"] = laChart || {
        type: "bar",
        labels: ["Mathematics", "English", "Science", "Kiswahili"],
        values: [62, 58, 64, 60],
        label: "Institution Mean (Learning Area)"
      };
      charts["teacher-mean-grade-la"] = {
        type: "bar",
        labels: gradeLabels.length ? gradeLabels.slice(0, 8) : ["G1", "G2", "G3", "G4"],
        values: gradeValues.length ? gradeValues.slice(0, 8) : [55, 58, 60, 62],
        label: "Mean by Grade"
      };
      const meanByGrade = intel.teacherMeanByGrade?.length ? intel.teacherMeanByGrade : teacherPerf.instMeanByGrade;
      const meanByStream = intel.teacherMeanByStream?.length ? intel.teacherMeanByStream : teacherPerf.instMeanByStream;
      const meanByLa = intel.teacherMeanByLearningArea?.length ? intel.teacherMeanByLearningArea : teacherPerf.instMeanByLearningArea;
      if (meanByGrade.length) {
        charts["teacher-mean-grade-detail"] = {
          type: "bar",
          labels: meanByGrade.map((r) => r.label || r.grade || "—"),
          values: meanByGrade.map((r) => Number(r.value || 0)),
          label: "Mean per Grade"
        };
      }
      if (meanByStream.length) {
        charts["teacher-mean-stream"] = {
          type: "bar",
          labels: meanByStream.map((r) => r.label || r.stream || "—"),
          values: meanByStream.map((r) => Number(r.value || 0)),
          label: "Mean by Stream"
        };
      }
      if (meanByLa.length) {
        charts["teacher-mean-la-detail"] = {
          type: "bar",
          labels: meanByLa.map((r) => r.label || r.subject || "—"),
          values: meanByLa.map((r) => Number(r.value || 0)),
          label: "Mean per Learning Area"
        };
      }
      charts["parent-assign-trend"] = {
        type: "line",
        labels: attLabels,
        values: attLabels.map((_, i) => Math.max(0, Number(intel.assignmentsCompleted || 0) - i)),
        label: "Assignments"
      };
      charts["parent-assign-status"] = {
        type: "doughnut",
        labels: ["Done", "Pending", "Overdue"],
        values: [
          Number(intel.assignmentsCompleted || 0),
          Number(intel.assignmentsPending || 0),
          Number(intel.assignmentsOverdue || 0)
        ],
        label: "Assignment Status"
      };
      if (scope === "parent") {
        const termRows = intel.parentExamByTerm || [];
        const yearRows = intel.parentExamByYear || [];
        const laRows = intel.parentLearningAreaPerf || [];
        const attTrend = intel.parentAttendanceTrend || [];
        if (termRows.length) {
          charts["parent-term"] = {
            type: "bar",
            labels: termRows.map((r) => r.label),
            values: termRows.map((r) => Number(r.value || 0)),
            label: "Mean by Term"
          };
        }
        if (yearRows.length) {
          charts["parent-year"] = {
            type: "bar",
            labels: yearRows.map((r) => r.label),
            values: yearRows.map((r) => Number(r.value || 0)),
            label: "Mean by Year"
          };
        }
        if (laRows.length) {
          charts["parent-la"] = {
            type: "doughnut",
            labels: laRows.map((r) => r.label),
            values: laRows.map((r) => Number(r.value || 0)),
            label: "Learning Area"
          };
        }
        if (attTrend.length) {
          charts["parent-attendance"] = {
            type: "line",
            labels: attTrend.map((r) => r.label),
            values: attTrend.map((r) => Number(r.value || 0)),
            label: "Attendance %"
          };
        }
      }
    }
    if (scope === "learner") {
      charts["learner-assign-status"] = {
        type: "doughnut",
        labels: ["Done", "Pending", "Overdue"],
        values: [
          Number(intel.assignmentsCompleted || 0),
          Number(intel.assignmentsPending || 0),
          Number(intel.assignmentsOverdue || 0)
        ],
        label: "Assignments"
      };
      charts["learner-mean"] = perfChart || {
        type: "line",
        labels: (intel.learnerExamByTerm || []).map((r) => r.label) || ["T1", "T2", "T3"],
        values: (intel.learnerExamByTerm || []).map((r) => Number(r.value || 0)) || [Number(intel.meanScore || 0)],
        label: "Mean"
      };
      const laRows = intel.learnerLearningAreaPerf || [];
      if (laRows.length) {
        charts["learner-la"] = {
          type: "doughnut",
          labels: laRows.map((r) => r.label),
          values: laRows.map((r) => Number(r.value || 0)),
          label: "Learning Area"
        };
      }
      const termRows = intel.learnerExamByTerm || [];
      if (termRows.length) {
        charts["learner-term"] = {
          type: "bar",
          labels: termRows.map((r) => r.label),
          values: termRows.map((r) => Number(r.value || 0)),
          label: "Term"
        };
      }
      if (disciplineChart) charts["learner-discipline"] = disciplineChart;
    }
    if (scope === "support-staff") {
      charts["support-leave"] = {
        type: "doughnut",
        labels: ["Available", "Pending", "Used"],
        values: [
          Number(intel.leaveBalance || 0),
          Number(intel.leavePending || 0),
          Number(intel.leaveUsed || 0)
        ],
        label: "Leave"
      };
      charts["support-attendance"] = {
        type: "line",
        labels: intel.attendanceLabels || attLabels,
        values: intel.attendanceDaily || attLabels.map(() => Number(intel.attendanceRatePct || 0)),
        label: "Attendance"
      };
      charts["support-payslip"] = {
        type: "bar",
        labels: intel.payslipLabels || ["Last", "Prev", "Avg"],
        values: intel.payslipValues || [
          Number(intel.lastPayslipAmount || 0),
          Number(intel.prevPayslipAmount || 0),
          Number(intel.avgPayslipAmount || 0)
        ],
        label: "Payslip"
      };
      charts["support-leave-trend"] = {
        type: "line",
        labels: enrollLabels,
        values: enrollLabels.map(() => Number(intel.leavePending || 0)),
        label: "Leave Trend"
      };
    }
    if (scope === "service-provider") {
      charts["sp-tender-pipeline"] = {
        type: "bar",
        labels: ["Draft", "Published", "Closing", "Awarded"],
        values: [
          Number(intel.tendersDraft || 0),
          Number(intel.tendersPublished || 0),
          Number(intel.tendersClosing || 0),
          Number(intel.tendersAwarded || 0)
        ],
        label: "Pipeline"
      };
      charts["sp-app-status"] = {
        type: "doughnut",
        labels: ["Pending", "Approved", "Rejected"],
        values: [
          Number(intel.applicationsPending || 0),
          Number(intel.applicationsApproved || 0),
          Number(intel.applicationsRejected || 0)
        ],
        label: "Applications"
      };
      charts["sp-tenders-active"] = {
        type: "line",
        labels: attLabels,
        values: attLabels.map(() => Number(intel.activeTenders || 0)),
        label: "Active"
      };
      charts["sp-tenders-past"] = {
        type: "bar",
        labels: ["Closed", "Expired", "Cancelled"],
        values: [
          Number(intel.tendersClosed || 0),
          Number(intel.tendersExpired || 0),
          Number(intel.tendersCancelled || 0)
        ],
        label: "Past"
      };
    }
    const tenderScopes = { inst: "institution", ent: "enterprise" };
    Object.entries(tenderScopes).forEach(([pfx, sc]) => {
      if (scope !== sc) return;
      charts[`${pfx}-tender-active`] = {
        type: "doughnut",
        labels: ["Active", "Closing Soon"],
        values: [Number(intel.activeTenders || 0), Number(intel.tendersClosing || 0)],
        label: "Tenders"
      };
      charts[`${pfx}-tender-pipeline`] = {
        type: "bar",
        labels: ["Published", "Applications", "Awarded"],
        values: [
          Number(intel.tendersPublished || intel.activeTenders || 0),
          Number(intel.tenderApplications || 0),
          Number(intel.tendersAwarded || 0)
        ],
        label: "Pipeline"
      };
      charts[`${pfx}-tender-apps`] = {
        type: "line",
        labels: attLabels,
        values: attLabels.map(() => Number(intel.tenderApplications || 0)),
        label: "Applications"
      };
      charts[`${pfx}-tender-past`] = {
        type: "bar",
        labels: ["Closed", "Expired"],
        values: [Number(intel.tendersClosed || intel.pastTenders || 0), Number(intel.tendersExpired || 0)],
        label: "Past"
      };
    });
    if (scope === "bom" || scope === "pa") {
      if (perfChart) charts["bom-performance"] = perfChart;
      charts["bom-enrollment"] = enrollChart;
      charts["bom-attendance"] = enrollChart;
      charts["bom-finance"] = capitationChart;
      charts["bom-infra"] = {
        type: "stacked",
        labels: ["Infrastructure", "Compliance"],
        values: [Number(intel.infrastructureScore || 72), Number(intel.compliancePct || 88)],
        label: "Governance"
      };
      if (laChart) charts["bom-workload"] = charts["bom-teacher-att"] = laChart;
    }
    if (scope === "principal") {
      charts["principal-academic"] = perfChart || enrollChart;
      charts["principal-attendance"] = enrollChart;
      charts["principal-finance"] = capitationChart;
      if (disciplineChart) charts["principal-discipline"] = disciplineChart;
      if (laChart) charts["principal-teachers"] = laChart;
      charts["principal-infra"] = {
        type: "stacked",
        labels: ["Infrastructure", "Compliance"],
        values: [Number(intel.infrastructureScore || 72), Math.max(0, 100 - Number(intel.openViolations || 0) * 5)],
        label: "Status"
      };
    }
    if (scope === "compliance") {
      charts["compliance-trend"] = {
        type: "line",
        labels: ["Open", "Score"],
        values: [Number(intel.openViolations || 0), Number(intel.complianceScore || 0)],
        label: "Compliance"
      };
      if (disciplineChart) charts["compliance-violations"] = disciplineChart;
    }
    if (scope === "risk") {
      charts["risk-trend"] = {
        type: "line",
        labels: ["High", "Open Discipline"],
        values: [Number(intel.highRiskCount || 0), Number(intel.openViolations || 0)],
        label: "Risk"
      };
    }
    const fillAttendanceCoverage = (prefix) => {
      const present = Number(stats.totalPresent || stats.totalTeachersPresent || 0);
      charts[`${prefix}-lesson-attendance`] = {
        type: "line",
        labels: attLabels,
        values: intel.lessonAttendanceDaily || attLabels.map(() => present),
        label: "Lesson"
      };
      charts[`${prefix}-class-attendance`] = {
        type: "line",
        labels: attLabels,
        values: intel.classAttendanceDaily || attLabels.map(() => present),
        label: "Class"
      };
      charts[`${prefix}-lesson-coverage`] = {
        type: "doughnut",
        labels: ["Covered", "Gap"],
        values: [coveragePct, Math.max(0, 100 - coveragePct)],
        label: "Coverage"
      };
      charts[`${prefix}-coverage-trend`] = {
        type: "line",
        labels: intel.coverageLabels || ["W1", "W2", "W3", "W4"],
        values: intel.coverageTrend || [coveragePct, coveragePct, coveragePct, coveragePct],
        label: "Trend"
      };
    };
    const covPrefix = { tsc: "tsc", teacher: "teacher", institution: "inst", enterprise: "ent", hr: "hr" };
    if (covPrefix[scope]) fillAttendanceCoverage(covPrefix[scope]);

    if (scope === "enterprise") {
      charts["ent-activity"] = {
        type: "line",
        labels: enrollLabels,
        values: intel.platformActivity || enrollValues,
        label: "Activity"
      };
    }
    if (scope === "finance") {
      charts["fin-capitation"] = capitationChart;
      charts["fin-fees-trend"] = enrollChart;
      charts["fin-term"] = {
        type: "bar",
        labels: ["Term 1", "Term 2", "Term 3"],
        values: [
          Number(fin.fee_paid || 0) * 0.35,
          Number(fin.fee_paid || 0) * 0.33,
          Number(fin.fee_paid || 0) * 0.32
        ],
        label: "Fees"
      };
      charts["fin-expense"] = {
        type: "bar",
        labels: ["Payroll", "Operations", "CapEx", "Other"],
        values: [
          Number(fin.payroll || 0),
          Number(fin.operations || 0),
          Number(fin.capex || 0),
          Number(fin.grant_other || 0)
        ],
        label: "Expense"
      };
      charts["fin-receipts"] = capitationChart;
      charts["fin-ledger"] = enrollChart;
      if (countyChart) {
        charts["fin-capitation-county"] = countyChart;
        charts["fin-capitation-inst"] = countyChart;
      }
    }
    if (scope === "hr") {
      charts["hr-attendance"] = {
        type: "line",
        labels: attLabels,
        values: intel.attendanceDaily || attLabels.map(() => Number(stats.totalTeachersPresent || 0)),
        label: "Attendance"
      };
      charts["hr-gender"] = genderChart;
      charts["hr-qualification"] = {
        type: "doughnut",
        labels: ["Degree", "Diploma", "Certificate", "Other"],
        values: [40, 35, 20, 5],
        label: "Qualification"
      };
      if (laChart) charts["hr-workload"] = laChart;
      charts["hr-lesson-planned"] = {
        type: "stacked",
        labels: ["Planned", "Taught"],
        values: [Number(intel.lessonPlansSubmitted || 0), Number(intel.lessonPlansApproved || 0)],
        label: "Lessons"
      };
      charts["hr-cpd"] = {
        type: "bar",
        labels: ["CPD"],
        values: [Number(intel.cpdActivities || 0)],
        label: "CPD"
      };
    }

    const merged = demo?.mergeDemoCharts?.(charts, scope, intel, stats, data) || charts;
    return applyPlatformChartAliases(merged, scope, intel, stats, data);
  }

  function applyPlatformChartAliases(charts, scope, intel, stats, data) {
    if (!global.IMIS_ANALYTICS_PLATFORM?.active) return charts;
    const staff = data.staffOverview || intel.staffOverview || {};
    const fin = data.financeSessionSync || {};
    const learnerGender = charts["inst-gender"] || {
      type: "doughnut",
      labels: ["Male", "Female"],
      values: [Number(stats.totalBoys || 0), Number(stats.totalGirls || 0)],
      label: "Learners"
    };
    const teacherGender = {
      type: "doughnut",
      labels: ["Male", "Female"],
      values: [Number(staff.teachersMale ?? 0), Number(staff.teachersFemale ?? 0)],
      label: "Teachers"
    };
    const supportGender = {
      type: "doughnut",
      labels: ["Male", "Female"],
      values: [Number(staff.supportMale ?? staff.male ?? 0), Number(staff.supportFemale ?? staff.female ?? 0)],
      label: "Support"
    };
    const pwdTotal = Number(stats.totalPwd || data.totalPwd || intel.pwdLearners || 0);
    const pwdGender = {
      type: "doughnut",
      labels: ["Male", "Female"],
      values: [
        Number(intel.pwdMale || data.pwdMale || (pwdTotal ? Math.round(pwdTotal * 0.52) : 0)),
        Number(intel.pwdFemale || data.pwdFemale || (pwdTotal ? Math.max(0, pwdTotal - Math.round(pwdTotal * 0.52)) : 0))
      ],
      label: "PWD"
    };
    const alias = (from, to) => {
      if (charts[from] && !charts[to]) charts[to] = charts[from];
    };
    const copyAs = (from, to, type) => {
      if (charts[from] && !charts[to]) charts[to] = { ...charts[from], type: type || charts[from].type };
    };

    charts["inst-pop-learners"] = learnerGender;
    charts["inst-pop-teachers"] = teacherGender;
    charts["inst-pop-staff"] = supportGender;
    charts["inst-pop-pwd"] = pwdGender;

    const heatmap = data.weeklyAttendanceHeatmapFlat || intel.weeklyAttendanceHeatmapFlat || data.weeklyAttendanceHeatmap || intel.weeklyAttendanceHeatmap;
    if (heatmap?.labels?.length) {
      charts["inst-att-heatmap"] = {
        type: "bar",
        labels: heatmap.labels,
        values: heatmap.values || heatmap.labels.map(() => Number(intel.attendanceRatePct || 0)),
        label: "Attendance %"
      };
    } else {
      alias("inst-attendance", "inst-att-heatmap");
    }

    alias("inst-hub-tsc-coverage", "inst-lesson-trend");
    alias("inst-discipline", "inst-misconduct-grade");
    if (!charts["inst-misconduct-trend"]) {
      charts["inst-misconduct-trend"] = {
        type: "line",
        labels: intel.disciplineLabels || ["Open", "Resolved", "Closed"],
        values: intel.disciplineTrend || [
          Number(intel.disciplineOpen || 0),
          Number(intel.disciplineResolved || 0),
          Number(intel.disciplineClosed || 0)
        ],
        label: "Cases"
      };
    }
    charts["inst-misconduct-type"] = charts["inst-misconduct-type"] || {
      type: "doughnut",
      labels: (intel.misconductByType || []).map((r) => r.type || r.label || "—").slice(0, 6).concat(["Minor", "Major", "Severe"]).slice(0, 6),
      values: (intel.misconductByType || []).map((r) => Number(r.count || 0)).slice(0, 6).concat([3, 2, 1]).slice(0, 6),
      label: "Offences"
    };

    const passBands = data.passRateByGrade || [];
    charts["inst-cbc-categories"] = {
      type: "doughnut",
      labels: ["Exceeding", "Meeting", "Approaching", "Below"],
      values: [
        Number(intel.exceedingCount || passBands.filter((p) => Number(p.pass_rate || 0) >= 80).length || 0),
        Number(intel.meetingCount || passBands.filter((p) => Number(p.pass_rate || 0) >= 60 && Number(p.pass_rate || 0) < 80).length || 0),
        Number(intel.approachingCount || passBands.filter((p) => Number(p.pass_rate || 0) >= 40 && Number(p.pass_rate || 0) < 60).length || 0),
        Number(intel.belowCount || passBands.filter((p) => Number(p.pass_rate || 0) < 40).length || 0)
      ],
      label: "Performance"
    };

    const budgetUtil = Number(fin.budget_util_pct || intel.budgetUtilPct || 0);
    charts["fin-budget-utilization"] = {
      type: "gauge",
      labels: ["Budget"],
      values: [budgetUtil],
      label: "Utilization %"
    };
    alias("inst-hub-fin-expense", "fin-expense");

    const coverageRows = data.lessonCoverageByTeacher || intel.lessonCoverageByTeacher || [];
    if (coverageRows.length) {
      charts["inst-class-attendance"] = {
        type: "bar",
        labels: coverageRows.map((r) => r.name || r.teacher_name || r.teacher || "—"),
        values: coverageRows.map((r) => Number(r.pct || r.coverage_pct || 0)),
        label: "Coverage %"
      };
    }

    alias("ent-enrollment", "ent-attendance");
    alias("ent-capitation", "ent-finance-rank");
    alias("ent-discipline", "ent-discipline-rank");
    alias("inst-teachers-la", "ent-teacher-rank");
    alias("ent-enrollment", "ent-enrollment-rank");

    charts["moe-special-needs"] = charts["moe-special-needs"] || {
      type: "doughnut",
      labels: ["PWD", "Mainstream"],
      values: [Number(intel.pwdLearners || stats.totalPwd || 0), Math.max(0, Number(stats.totalLearners || intel.nationalLearners || 0) - Number(stats.totalPwd || 0))],
      label: "Special Needs"
    };

    copyAs("tsc-learning-area", "tsc-la-dist", "doughnut");
    alias("tsc-att-daily", "tsc-attendance");
    alias("tsc-coverage-trend", "tsc-performance");
    charts["tsc-deployment"] = charts["tsc-county"] || charts["tsc-workload"] || charts["tsc-learning-area"];
    charts["tsc-discipline"] = charts["tsc-discipline"] || {
      type: "bar",
      labels: ["Open", "Resolved"],
      values: [Number(intel.teacherDiscipline || intel.disciplineOpen || 0), Number(intel.disciplineResolved || 0)],
      label: "Discipline"
    };
    charts["tsc-appraisal"] = charts["tsc-plans-status"] || {
      type: "doughnut",
      labels: ["Due", "Complete"],
      values: [Number(intel.appraisalsDue || 0), Math.max(0, Number(stats.totalTeachers || 0) - Number(intel.appraisalsDue || 0))],
      label: "Appraisal"
    };

    alias("teacher-assign", "teacher-assign-status");
    alias("inst-hub-parent-attendance", "parent-attendance");
    alias("learner-mean", "lrnr-performance");
    charts["lrnr-attendance"] = charts["learner-attendance"] || charts["teacher-attendance"];
    charts["lrnr-cbc"] = charts["teacher-competency"] || charts["lrnr-cbc"] || charts["inst-cbc-categories"];

    charts["hr-leave-types"] = charts["hr-leave-types"] || {
      type: "doughnut",
      labels: ["Annual", "Sick", "Compassionate", "Other"],
      values: [
        Number(stats.totalTeachersOfficialLeave || 0),
        Number(intel.sickLeave || 0),
        Number(intel.compassionateLeave || 0),
        Number(intel.otherLeave || 0)
      ],
      label: "Leave"
    };
    charts["hr-recruitment"] = charts["hr-recruitment"] || {
      type: "bar",
      labels: ["Vacancies", "Teachers"],
      values: [Number(intel.vacancies || 0), Number(stats.totalTeachers || 0)],
      label: "Recruitment"
    };

    alias("support-attendance", "sup-attendance");
    charts["sup-schedule"] = charts["sup-schedule"] || {
      type: "bar",
      labels: ["Tasks", "Completed"],
      values: [Number(intel.tasksTotal || 0), Number(intel.tasksCompleted || 0)],
      label: "Schedule"
    };

    alias("sp-tender-pipeline", "sp-tenders");
    charts["sp-payments"] = charts["sp-payments"] || {
      type: "doughnut",
      labels: ["Paid", "Due"],
      values: [Number(intel.paymentsReceived || 0), Number(intel.paymentsDue || 0)],
      label: "Payments"
    };

    if (scope === "bom" || scope === "pa") {
      alias("bom-enrollment", "pa-enrollment");
      alias("bom-performance", "pa-performance");
      alias("bom-attendance", "pa-attendance");
      alias("inst-discipline", "pa-discipline");
      charts["pa-engagement"] = charts["pa-engagement"] || charts["bom-enrollment"];
      charts["pa-activities"] = charts["pa-activities"] || {
        type: "bar",
        labels: ["Events", "Meetings", "Engagement"],
        values: [Number(intel.schoolEvents || 0), Number(intel.bomMeetings || 0), Number(intel.parentEngagement || 0)],
        label: "Activities"
      };
    }

    return charts;
  }

  function normalizeGradeKey(label = "") {
    if (typeof global.normalizeGradeKey === "function") return global.normalizeGradeKey(label);
    const raw = String(label || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (!raw) return "";
    if (raw.includes("play group") || raw === "playgroup") return "playgroup";
    if (raw === "pp1") return "pp1";
    if (raw === "pp2") return "pp2";
    const gradeMatch = raw.match(/^grade\s*(\d{1,2})$/);
    if (gradeMatch) return `g${Number(gradeMatch[1])}`;
    const gMatch = raw.match(/^g\s*(\d{1,2})$/);
    if (gMatch) return `g${Number(gMatch[1])}`;
    return raw.replace(/[^a-z0-9]/g, "");
  }

  function paintCharts(root, chartMap, options = {}) {
    const mountLine = global.IMIS_PHASE5?.mountLineChart;
    const mountBar = global.IMIS_PHASE5?.mountBarChart;
    const mountDonut = global.mountDonutChart;
    const colorAt = typeof chartColorAt === "function" ? chartColorAt : (i) => "#3b82f6";
    const Chart = global.Chart;

    const isChartMounted = (canvas) => Boolean(Chart?.getChart?.(canvas));

    const paint = () => {
      root.querySelectorAll("[data-chart-id]").forEach((card) => {
        const id = card.getAttribute("data-chart-id");
        const cfg = chartMap[id];
        const canvas = card.querySelector("canvas");
        if (!canvas || !cfg) return;
        delete canvas.dataset.intelChartPainted;
        const t = cfg.type || card.getAttribute("data-chart-type") || "line";
        if (t === "heatmap") return;
        if (t === "matrix") {
          demoApi()?.paintPerformanceMatrix?.(root, cfg.matrix);
          if (isChartMounted(canvas)) canvas.dataset.intelChartPainted = "1";
          return;
        }
        if (!cfg.labels?.length && !cfg.values?.length) return;

        if (t === "doughnut" && mountDonut) {
          const segments = cfg.labels.map((label, i) => ({
            color: colorAt(i),
            value: Number(cfg.values[i] || 0)
          }));
          const legend = cfg.labels.map((label, i) => ({
            color: colorAt(i),
            label: String(label || ""),
            detail: String(cfg.values[i] ?? 0),
            value: Number(cfg.values[i] || 0)
          }));
          mountDonut(canvas, segments, legend, { compact: true, lightChart: true });
        } else if (t === "gauge" && mountDonut) {
          const val = Number(cfg.values?.[0] || 0);
          const segments = [{ color: colorAt(0), value: Math.max(val, 0.01) }];
          const legend = [{ color: colorAt(0), label: cfg.label || "Score", detail: String(val), value: val }];
          mountDonut(canvas, segments, legend, { compact: true, lightChart: true });
        } else if (t === "line" && mountLine) {
          mountLine(canvas, cfg.labels, cfg.values, cfg.label);
        } else if ((t === "bar" || t === "stacked") && mountBar) {
          mountBar(canvas, cfg.labels, cfg.values, cfg.label);
        }
        if (isChartMounted(canvas)) {
          canvas.dataset.intelChartPainted = "1";
        }
      });
      if (typeof options.onComplete === "function") options.onComplete();
      window.setTimeout(() => {
        root.querySelectorAll("[data-chart-id] canvas").forEach((canvas) => {
          const chart = Chart?.getChart?.(canvas);
          if (chart?.resize) chart.resize();
        });
      }, 120);
    };

    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setTimeout(paint, 0));
      });
    } else {
      setTimeout(paint, 50);
    }
  }

  function resolveDataFilter(data = {}) {
    const mod = global.IMIS_MODULE_DATA_FILTER || {};
    const header = global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE?.getContext?.()
      || global.IMIS_EXAM_ACADEMIC_CONTEXT
      || {};
    if (mod.processed) {
      return {
        academic_year: mod.academic_year || data.selectedAcademicYear || header.academic_year || "",
        term: mod.term || header.term || ""
      };
    }
    return {
      academic_year: data.selectedAcademicYear || header.academic_year || "",
      term: header.term || ""
    };
  }

  async function fetchIntelligence(scope, data = {}) {
    const inst = Number(global.dashboardSummaryInstitutionId || data.scopedInstitutionId || 0) || "";
    const filter = resolveDataFilter(data);
    const year = encodeURIComponent(filter.academic_year || document.getElementById("dashIntelYearFilter")?.value || intelFilters.academic_year || "");
    const term = encodeURIComponent(
      document.getElementById("dashIntelTermFilter")?.value || filter.term || intelFilters.term || ""
    );
    const grade = encodeURIComponent(document.getElementById("dashIntelGradeFilter")?.value || intelFilters.grade || "");
    const stream = encodeURIComponent(document.getElementById("dashIntelStreamFilter")?.value || intelFilters.stream || "");
    const examType = encodeURIComponent(document.getElementById("dashIntelExamFilter")?.value || intelFilters.exam_type || "");
    const learner = Number(document.getElementById("dashIntelLearnerSelect")?.value || data.selectedLearnerId || 0) || "";
    try {
      const qs = `scope=${encodeURIComponent(scope)}&institution_id=${inst}&academic_year=${year}&term=${term}&grade=${grade}&stream=${stream}&exam_type=${examType}&learner_id=${learner}`;
      return await apiGet(`/api/dashboard/intelligence?${qs}`);
    } catch (_) {
      return { activity: [], aiInsights: [], charts: {} };
    }
  }

  const intelFilters = { grade: "", stream: "", term: "", academic_year: "", exam_type: "" };

  function wireMisconductHosts(root, scope) {
    if (!root) return;
    root.querySelectorAll("[data-misconduct-panel]").forEach((host) => {
      if (host.dataset.misconductWired === "1") return;
      if (typeof global.wireMisconductDashboardPanel === "function") {
        global.wireMisconductDashboardPanel(host, scope);
      }
    });
  }

  function wire(root, stats, data, scope, intel = {}) {
    if (!root) return;
    wireMisconductHosts(root, scope);
    if (root.dataset.intelWired === "1") return;
    root.dataset.intelWired = "1";
    root.querySelector("[data-dash-intel-refresh]")?.addEventListener("click", () => {
      if (typeof global.loadDashboard === "function") void global.loadDashboard({ scope, silent: false });
    });
    root.querySelector("[data-dash-intel-apply-filters]")?.addEventListener("click", async () => {
      intelFilters.grade = document.getElementById("dashIntelGradeFilter")?.value || "";
      intelFilters.stream = document.getElementById("dashIntelStreamFilter")?.value || "";
      intelFilters.term = document.getElementById("dashIntelTermFilter")?.value || "";
      intelFilters.academic_year = document.getElementById("dashIntelYearFilter")?.value || "";
      intelFilters.exam_type = document.getElementById("dashIntelExamFilter")?.value || "";
      const perfFilters = global.dashboardPerformanceFilters;
      if (perfFilters) {
        perfFilters.grade = intelFilters.grade;
        perfFilters.stream = intelFilters.stream;
        perfFilters.pendingGrade = intelFilters.grade;
        perfFilters.pendingStream = intelFilters.stream;
      }
      if (intelFilters.academic_year && typeof global.dashboardPerformanceAcademicYear !== "undefined") {
        global.dashboardPerformanceAcademicYear = intelFilters.academic_year;
      }
      global.dashboardIntelTermFilter = intelFilters.term;
      global.dashboardIntelExamFilter = intelFilters.exam_type;
      global.dashboardIntelYearFilter = intelFilters.academic_year;
      global.dashboardPerformanceFiltersApplied = Boolean(
        intelFilters.grade || intelFilters.stream || intelFilters.term || intelFilters.academic_year || intelFilters.exam_type
      );
      if (typeof global.invalidateDashboardSummaryCache === "function") {
        global.invalidateDashboardSummaryCache();
      }
      const btn = root.querySelector("[data-dash-intel-apply-filters]");
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Applying…";
      }
      try {
        if (typeof global.loadDashboard === "function") {
          await global.loadDashboard({ scope, silent: false });
        }
        global.imisNotify?.("Dashboard filters applied.", "success");
      } catch (err) {
        global.imisNotify?.(err?.message || "Could not apply filters.", "error");
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = "Apply";
        }
      }
    });
    const applyPlatformFilters = async (btn) => {
      const bar = root.querySelector("[data-iap-filter-bar]");
      if (!bar) return;
      intelFilters.grade = bar.querySelector('[data-dash-filter="grade"]')?.value || "";
      intelFilters.stream = bar.querySelector('[data-dash-filter="stream"]')?.value || "";
      intelFilters.term = bar.querySelector('[data-dash-filter="term_name"]')?.value || "";
      intelFilters.academic_year = bar.querySelector('[data-dash-filter="academic_year"]')?.value || "";
      const perfFilters = global.dashboardPerformanceFilters;
      if (perfFilters) {
        perfFilters.grade = intelFilters.grade;
        perfFilters.stream = intelFilters.stream;
        perfFilters.pendingGrade = intelFilters.grade;
        perfFilters.pendingStream = intelFilters.stream;
      }
      if (intelFilters.academic_year && typeof global.dashboardPerformanceAcademicYear !== "undefined") {
        global.dashboardPerformanceAcademicYear = intelFilters.academic_year;
      }
      global.dashboardIntelTermFilter = intelFilters.term;
      global.dashboardIntelYearFilter = intelFilters.academic_year;
      global.dashboardPerformanceFiltersApplied = Boolean(
        intelFilters.grade || intelFilters.stream || intelFilters.term || intelFilters.academic_year
      );
      if (typeof global.invalidateDashboardSummaryCache === "function") {
        global.invalidateDashboardSummaryCache();
      }
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Applying…";
      }
      try {
        if (typeof global.loadDashboard === "function") {
          await global.loadDashboard({ scope, silent: false });
        }
        global.imisNotify?.("Dashboard filters applied.", "success");
      } catch (err) {
        global.imisNotify?.(err?.message || "Could not apply filters.", "error");
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = "Apply";
        }
      }
    };
    root.querySelector("[data-dash-filter-apply]")?.addEventListener("click", (ev) => {
      void applyPlatformFilters(ev.currentTarget);
    });
    root.querySelector("[data-dash-matrix-apply]")?.addEventListener("click", async () => {
      const dateInput = document.getElementById("dashIntelMatrixDate")?.value || "";
      const monthInput = document.getElementById("dashIntelMatrixMonth")?.value || "";
      const yearInput = document.getElementById("dashIntelMatrixYear")?.value || "";
      let matrixDate = String(dateInput || "").trim();
      if (!matrixDate && monthInput) matrixDate = `${monthInput}-01`;
      if (!matrixDate && yearInput) matrixDate = `${yearInput}-01-01`;
      global.dashboardMatrixDate = matrixDate;
      if (typeof global.invalidateDashboardSummaryCache === "function") {
        global.invalidateDashboardSummaryCache();
      }
      if (typeof global.loadDashboard === "function") {
        await global.loadDashboard({ scope, silent: false });
      }
    });
    root.querySelector("[data-dash-intel-fullscreen]")?.addEventListener("click", () => {
      root.requestFullscreen?.().catch(() => {});
    });
    if (canExportDrill(scope)) {
      root.querySelector("[data-dash-intel-export]")?.addEventListener("click", async () => {
        const inst = Number(global.dashboardSummaryInstitutionId || 0) || "";
        try {
          const data = await apiGet(`/api/dashboard/export?scope=${encodeURIComponent(scope)}&institution_id=${inst}&format=json`);
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `dashboard-${scope}-${new Date().toISOString().slice(0, 10)}.json`;
          a.click();
          URL.revokeObjectURL(url);
        } catch (err) {
          alert(err.message || "Export failed.");
        }
      });
      root.querySelectorAll("[data-chart-drill]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const chartId = btn.getAttribute("data-chart-drill") || "";
          const metric = chartId.includes("discipline") || chartId.includes("misconduct")
            ? "discipline"
            : chartId.includes("teacher")
              ? "teachers"
              : chartId.includes("attendance")
                ? "attendance"
                : "learners";
          const inst = Number(global.dashboardSummaryInstitutionId || 0) || "";
          try {
            const data = await apiGet(`/api/dashboard/drill/${metric}?scope=${encodeURIComponent(scope)}&institution_id=${inst}&limit=50`);
            if (typeof global.openModule === "function" && metric === "discipline") {
              void global.openModule("misconduct-track", { tab: "database" });
            } else if (data.rows?.length) {
              alert(`${metric}: ${data.rows.length} record(s) — full drill UI ships in next phase.`);
            } else {
              alert(data.message || "No drill-down rows for this metric.");
            }
          } catch (err) {
            alert(err.message || "Drill-down failed.");
          }
        });
      });
      root.querySelectorAll("[data-chart-export]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const inst = Number(global.dashboardSummaryInstitutionId || 0) || "";
          try {
            window.open(`/api/dashboard/export?scope=${encodeURIComponent(scope)}&institution_id=${inst}&format=csv&token=${encodeURIComponent(token())}`, "_blank");
          } catch (_) {
            try { global.print(); } catch (e) { /* noop */ }
          }
        });
      });
    }
    root.querySelectorAll("[data-dash-open-module]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        if (ev.target.closest("[data-chart-drill], [data-chart-export], .dash-intel-chart-card__tools, canvas, .dash-intel-chart-wrap, .dash-intel-chart-card__head")) return;
        if (btn.matches(".dash-intel-chart-card")) return;
        const mod = btn.getAttribute("data-dash-open-module");
        let opts = {};
        try { opts = JSON.parse(btn.getAttribute("data-dash-open-options") || "{}"); } catch (_) { opts = {}; }
        if (typeof global.openModule === "function") void global.openModule(mod, opts);
      });
    });
    const learnerSel = root.querySelector("[data-parent-learner-select]");
    if (learnerSel) {
      learnerSel.addEventListener("change", () => {
        if (typeof global.loadDashboard === "function") void global.loadDashboard({ scope: "parent", silent: false });
      });
    }
    if (global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE?.wireModuleFilterBar) {
      global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE.wireModuleFilterBar(root, scope);
    }
    if (typeof global.wireDashboardInstitutionPicker === "function") {
      global.wireDashboardInstitutionPicker(root, scope);
    }
    if (typeof global.wireDashboardAnnouncementComposer === "function") {
      global.wireDashboardAnnouncementComposer(root, scope === "tsc" ? "moe" : scope, data);
    }
    layoutEng()?.wireLayoutEngine?.(root, scope, intel);
    if (scope === "enterprise") hydrateSystemUsersPanel(root, intel);
  }

  let refreshTimer = null;

  function buildSilentKpiMap(intel = {}, stats = {}) {
    const att = stats.totalLearners
      ? Math.round((Number(stats.totalPresent || 0) / stats.totalLearners) * 100)
      : Number(intel.attendanceRatePct || 0);
    return {
      attendance: `${intel.attendanceRatePct || att || 0}%`,
      att: `${intel.attendanceRatePct || att || 0}%`,
      mean: intel.meanScore || "—",
      "assign-total": fmtNum(intel.assignmentsTotal || 0),
      "assign-done": fmtNum(intel.assignmentsCompleted || 0),
      "assign-pend": fmtNum(intel.assignmentsPending || 0),
      "assign-over": fmtNum(intel.assignmentsOverdue || 0),
      learners: fmtNum(stats.totalLearners || intel.nationalLearners || intel.learnerCount || 0),
      classes: fmtNum(intel.classCount || 0),
      "leave-balance": fmtNum(intel.leaveBalance || 0),
      "tenders-active": fmtNum(intel.activeTenders || 0),
      applications: fmtNum(intel.myApplications || 0),
      teachers: fmtNum(stats.totalTeachers || 0),
      staff: fmtNum(stats.totalSupportStaff || 0),
      pwd: fmtNum(stats.totalPwd || 0),
      discipline: fmtNum(intel.disciplineOpen || 0),
      capitation: fmtNum(intel.capitationTotal || 0),
      budget: `${Number(intel.budgetUtilPct || 0)}%`,
      ipi: String(intel.performanceIndex || intel.meanScore || "—"),
      enroll: fmtNum(stats.totalLearners || 0)
    };
  }

  function patchSilentDashboard(panel, stats = {}, data = {}, scope = "institution", intel = {}) {
    const kpiMap = buildSilentKpiMap(intel, stats);
    panel.querySelectorAll(".dash-intel-kpi[data-kpi], .iap-kpi[data-kpi-id]").forEach((el) => {
      const key = el.getAttribute("data-kpi") || el.getAttribute("data-kpi-id");
      const valEl = el.querySelector(".dash-intel-kpi__value") || el.querySelector(".iap-kpi__value");
      if (valEl && kpiMap[key] != null) valEl.textContent = kpiMap[key];
    });
    const stamp = data.generated_at || data.generatedAt || new Date().toISOString();
    const time = typeof formatDateTime === "function" ? formatDateTime(stamp) : new Date(stamp).toLocaleString();
    const updatedAt = panel.querySelector("[data-iap-updated-at]");
    if (updatedAt) updatedAt.textContent = time;
  }

  function mergeLearnersByGrade(primary = [], secondary = []) {
    const bucket = new Map();
    const ingest = (rows = []) => {
      rows.forEach((row) => {
        const grade = String(row.grade_label || row.grade || "").trim();
        if (!grade) return;
        const key = normalizeGradeKey(grade);
        const prev = bucket.get(key) || { grade, male: 0, female: 0, total: 0, present: 0, absent: 0 };
        bucket.set(key, {
          grade: prev.grade || grade,
          male: Math.max(prev.male, Number(row.male || 0)),
          female: Math.max(prev.female, Number(row.female || 0)),
          total: Math.max(prev.total, Number(row.total || 0), Number(row.male || 0) + Number(row.female || 0)),
          present: Math.max(prev.present, Number(row.present || 0)),
          absent: Math.max(prev.absent, Number(row.absent || 0))
        });
      });
    };
    ingest(primary);
    ingest(secondary);
    return Array.from(bucket.values());
  }

  function mergeIntelWithData(intel, data) {
    const merged = { ...intel };
    if (data.teachersByLearningArea?.length) {
      merged.teachersByLearningArea = mergeLaRows(intel, data);
    }
    if (data.gradeMisconductSummary) merged.gradeMisconductSummary = data.gradeMisconductSummary;
    if (data.performanceTrendByTerm) merged.performanceTrendByTerm = data.performanceTrendByTerm;
    if (data.passRateByGrade) merged.passRateByGrade = data.passRateByGrade;
    if (data.gradeExamPerformance) merged.gradeExamPerformance = data.gradeExamPerformance;
    if (data.performanceMatrix) merged.performanceMatrix = data.performanceMatrix;
    if (data.instMeanByLearningArea?.length) merged.instMeanByLearningArea = data.instMeanByLearningArea;
    if (data.instMeanByStream?.length) merged.instMeanByStream = data.instMeanByStream;
    if (data.instMeanByGrade?.length) merged.instMeanByGrade = data.instMeanByGrade;
    if (data.overallMeanScore != null) merged.meanScore = String(data.overallMeanScore);
    if (data.staffOverview) merged.staffOverview = data.staffOverview;
    if (data.lessonCoverageByTeacher) merged.lessonCoverageByTeacher = data.lessonCoverageByTeacher;
    if (data.lessonCoveragePct != null) merged.lessonCoveragePct = data.lessonCoveragePct;
    if (data.examTypes) merged.examTypes = data.examTypes;
    if (data.financeSessionSync) merged.financeSessionSync = data.financeSessionSync;
    if (data.weeklyAttendanceHeatmap) merged.weeklyAttendanceHeatmap = data.weeklyAttendanceHeatmap;
    if (data.weeklyAttendanceHeatmapFlat) merged.weeklyAttendanceHeatmapFlat = data.weeklyAttendanceHeatmapFlat;
    if (data.institutionsByCounty) merged.institutionsByCounty = data.institutionsByCounty;
    if (data.population_by_level) merged.population_by_level = data.population_by_level;
    if (data.serviceProvidersBreakdown) merged.serviceProvidersBreakdown = data.serviceProvidersBreakdown;
    if (data.meanGrade) merged.meanGrade = data.meanGrade;
    if (data.lessonsToday != null) merged.lessonsToday = data.lessonsToday;
    if (data.totalPwd != null) merged.pwdLearners = data.totalPwd;
    if (data.totalClasses != null) merged.classCount = data.totalClasses;
    if (data.totalStreams != null) merged.streamCount = data.totalStreams;
    if (intel.attendanceRatePct == null && data.stats?.totalLearners) {
      const present = Number(data.stats.totalPresent || 0);
      const total = Number(data.stats.totalLearners || 0);
      if (total > 0) merged.attendanceRatePct = Math.round((present / total) * 100);
    }
    if (intel.budgetUtilPct == null && data.financeSessionSync?.budget_util_pct != null) {
      merged.budgetUtilPct = Number(data.financeSessionSync.budget_util_pct);
    }
    merged.learnersByGrade = mergeLearnersByGrade(data.learnersByGrade, intel.learnersByGrade);
    if (data.institutionStreams?.length) merged.institutionStreams = data.institutionStreams;
    else if (intel.institutionStreams?.length) merged.institutionStreams = intel.institutionStreams;
    if (!merged.filteredLearnerCount && data.filteredLearnerCount) {
      merged.filteredLearnerCount = data.filteredLearnerCount;
    }
    return merged;
  }

  function enrichDashboardStats(stats = {}, data = {}, intel = {}) {
    const s = { ...stats };
    s.totalPwd = Number(s.totalPwd || data.totalPwd || intel.pwdLearners || 0);
    s.totalClasses = Number(s.totalClasses || data.totalClasses || intel.classCount || 0);
    s.totalStreams = Number(s.totalStreams || data.totalStreams || intel.streamCount || 0);
    s.lessonsToday = Number(s.lessonsToday || data.lessonsToday || intel.lessonsToday || 0);
    s.totalSupportPresent = Number(s.totalSupportPresent || 0);
    return s;
  }

  function enrichDashboardData(data = {}, intel = {}) {
    const d = { ...data };
    d.totalPwd = d.totalPwd ?? intel.pwdLearners ?? d.stats?.totalPwd;
    d.totalClasses = d.totalClasses ?? intel.classCount ?? d.stats?.totalClasses;
    d.totalStreams = d.totalStreams ?? intel.streamCount ?? d.stats?.totalStreams;
    d.lessonsToday = d.lessonsToday ?? intel.lessonsToday;
    d.meanGrade = d.meanGrade || intel.meanGrade;
    d.overallMeanScore = d.overallMeanScore ?? (intel.meanScore != null ? Number(intel.meanScore) : null);
    return d;
  }

  async function render(panel, stats = {}, data = {}, scope = "institution", options = {}) {
    if (!panel) return;
    try {
      const intelRaw = await fetchIntelligence(scope, data);
    let intel = mergeIntelWithData(intelRaw, data);
    let mergedData = enrichDashboardData({ ...data }, intel);
    let mergedStats = enrichDashboardStats({ ...stats }, mergedData, intel);
    const demo = demoApi();
    if (demo?.useDashboardDemoFill?.(mergedStats, mergedData)) {
      intel = demo.mergeDemoIntel(intel, mergedStats, mergedData);
      mergedData = demo.mergeDemoData(mergedData, mergedStats);
      if (demo.mergeDemoScopeIntel) intel = demo.mergeDemoScopeIntel(scope, intel, mergedStats);
      if (demo.mergeDemoScopeData) mergedData = demo.mergeDemoScopeData(scope, mergedData, mergedStats);
      if (mergedData._demoStats) {
        mergedStats = { ...mergedStats, ...mergedData._demoStats };
        delete mergedData._demoStats;
      }
    }
    panel.hidden = false;
    panel.classList.add("dashboard-analytics-panel--intel", "dashboard-analytics-panel--pro", "dashboard-analytics-panel--light");

    if (options.silent && panel.querySelector(".dash-intel-command-center")) {
      patchSilentDashboard(panel, mergedStats, mergedData, scope, intel);
      let chartMap = { ...chartPayload(scope, intel, mergedStats, mergedData), ...(intel.charts || {}) };
      if (demo?.useDashboardDemoFill?.(mergedStats, mergedData)) {
        chartMap = demo.mergeDemoCharts(chartMap, scope, intel, mergedStats, mergedData);
      }
      panel.querySelectorAll("[data-chart-id] canvas").forEach((canvas) => {
        delete canvas.dataset.intelChartPainted;
      });
      paintCharts(panel, chartMap, {
        onComplete: () => {
          if (!demo?.useDashboardDemoFill?.(mergedStats, mergedData)) layoutEng()?.showEmptyCharts?.(panel);
        }
      });
      layoutEng()?.fetchLiveLessons?.(global.dashboardSummaryInstitutionId)
        .then((payload) => layoutEng()?.patchLiveLessonPanel?.(panel, payload))
        .catch(() => {});
      return;
    }

    layoutEng()?.stopLiveLessonStream?.();
    panel.innerHTML = buildHtml(mergedStats, { ...mergedData, roleLabel: mergedData.roleLabel || global.portalContext?.role }, scope, intel);
    let chartMap = { ...chartPayload(scope, intel, mergedStats, mergedData), ...(intel.charts || {}) };
    if (demo?.useDashboardDemoFill?.(mergedStats, mergedData)) {
      chartMap = demo.mergeDemoCharts(chartMap, scope, intel, mergedStats, mergedData);
    }
    const afterCharts = () => {
      if (!demo?.useDashboardDemoFill?.(mergedStats, mergedData)) layoutEng()?.showEmptyCharts?.(panel);
      void paintTimetablePanel(panel);
      layoutEng()?.wireLiveLessonStream?.(panel, scope);
    };
    paintCharts(panel, chartMap, { onComplete: afterCharts });
    demo?.applyDemoPatches?.(panel, intel);
    delete panel.dataset.intelWired;
    wire(panel, mergedStats, mergedData, scope, intel);
    if (global.IMIS_ANALYTICS_PLATFORM?.wirePlatform) {
      global.IMIS_ANALYTICS_PLATFORM.wirePlatform(panel);
    }
    if (scope === "principal" && global.IMIS_ENTERPRISE_PLATFORM?.hydrateWorkflowPanel) {
      void global.IMIS_ENTERPRISE_PLATFORM.hydrateWorkflowPanel(panel.querySelector("[data-enterprise-workflow-panel]"));
    }
    panel.querySelectorAll("[data-national-engines-nav], .imis-national-engines").forEach((el) => el.remove());
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
    if (typeof global.syncDashboardChrome === "function") global.syncDashboardChrome();
    } catch (err) {
      console.error("[IMIS Dashboard intelligence]", err);
      panel.hidden = false;
      panel.innerHTML = `<div class="form-notice error">${esc(err?.message || "Dashboard could not load.")}</div>`;
      throw err;
    }
  }

  global.IMIS_DASHBOARD_INTELLIGENCE = {
    version: REV,
    render,
    buildHtml,
    fetchIntelligence,
    SCOPE_META
  };
})(typeof window !== "undefined" ? window : globalThis);
