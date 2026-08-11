/**
 * IMIS Role-Based Dashboard Intelligence Engine (rev270).
 * Enterprise command centers — MoE, TSC, BoM, Parent, Teacher, Institution, Enterprise, Principal, County, Compliance, Risk.
 */
(function (global) {
  const REV = "rev279";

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
  const REFRESH_MS = 0;
  let buildScope = "institution";

  const SCOPE_META = {
    moe: { title: "Ministry of Education Command Center", icon: "fa-landmark", audience: "MOD" },
    tsc: { title: "TSC Teacher Intelligence Command Center", icon: "fa-chalkboard-user", audience: "TSC" },
    bom: { title: "Board of Management Command Center", icon: "fa-users-gear", audience: "BOM" },
    parent: { title: "Parent & Guardian Command Center", icon: "fa-user-group", audience: "PARENT" },
    teacher: { title: "Teacher Operational Command Center", icon: "fa-chalkboard", audience: "TEACHER" },
    institution: { title: "Institution Executive Command Center", icon: "fa-school", audience: "HOI" },
    principal: { title: "Principal Command Center", icon: "fa-user-tie", audience: "HOI" },
    county: { title: "County Education Command Center", icon: "fa-map-location-dot", audience: "MOD" },
    compliance: { title: "Compliance Intelligence Command Center", icon: "fa-shield-halved", audience: "COMPLIANCE" },
    risk: { title: "Risk Intelligence Command Center", icon: "fa-triangle-exclamation", audience: "RISK" },
    enterprise: { title: "Enterprise Intelligence Command Center", icon: "fa-building-shield", audience: "SSD" },
    finance: { title: "Finance Intelligence Command Center", icon: "fa-coins", audience: "FINANCE" },
    hr: { title: "HR Intelligence Command Center", icon: "fa-people-group", audience: "HR" },
    exam: { title: "Examination Intelligence Command Center", icon: "fa-file-circle-check", audience: "EXAM" },
    academic: { title: "Academic Intelligence Command Center", icon: "fa-book-open", audience: "ACADEMIC" },
    learner: { title: "Learner Command Center", icon: "fa-user-graduate", audience: "LEARNER" },
    "support-staff": { title: "Support Staff HR Command Center", icon: "fa-id-badge", audience: "SUPPORT" },
    "service-provider": { title: "Service Provider Command Center", icon: "fa-truck-field", audience: "SERVICE_PROVIDER" }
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

  function allLearningAreaItems(data = {}) {
    const demo = demoApi();
    if (demo?.useDashboardDemoFill?.()) {
      return demo.demoAllLearningAreaStrength?.() || [];
    }
    const fromData = typeof global.buildTeacherLearningAreaItems === "function"
      ? global.buildTeacherLearningAreaItems(data)
      : (data.teachersByLearningArea || []).map((row) => ({
          label: row.learning_area || row.label || "—",
          value: Number(row.total || row.count || row.value || 0)
        }));
    if (fromData.length && fromData.some((r) => Number(r.value ?? r.total ?? 0) > 0)) return fromData;
    if (demo?.demoAllLearningAreaStrength) return demo.demoAllLearningAreaStrength();
    const catalog = typeof global.getLessonAllocationLearningAreas === "function"
      ? global.getLessonAllocationLearningAreas()
      : ["Mathematics", "English", "Kiswahili", "Science", "Social Studies", "Pre-Technical Studies", "CRE"];
    return catalog.map((label, i) => ({ label, value: 2 + (i % 4) }));
  }

  function teachersLaHorizontalPanel(data = {}) {
    const items = allLearningAreaItems(data);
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

  function lessonCoverageTeacherList(intel = {}) {
    const demo = demoApi();
    const rows = intel.lessonCoverageByTeacher?.length
      ? intel.lessonCoverageByTeacher
      : (demo?.useDashboardDemoFill?.() ? demo.demoLessonCoverageByTeacher?.() || [] : []);
    const items = (rows.length ? rows : [
      { name: "Teacher Agnes M.", learning_area: "Mathematics", pct: 0 },
      { name: "Teacher Brian K.", learning_area: "English", pct: 0 }
    ]).map((r) => `<span class="dash-intel-teacher-list__item" title="${escAttr(r.learning_area || "")}">
      <strong>${esc(r.name || "—")}</strong>
      <span class="dash-intel-teacher-list__la">${esc(r.learning_area || "—")}</span>
      <em>${Number(r.pct || 0)}%</em>
    </span>`).join("");
    return `<section class="dash-intel-chart-card dash-intel-chart-card--full">
      <header class="dash-intel-chart-card__head"><h4>Lesson Coverage by Teacher</h4></header>
      <div class="dash-intel-teacher-list dash-intel-teacher-list--coverage">${items}</div>
    </section>`;
  }

  function complianceScoreList(intel = {}) {
    const demo = demoApi();
    const scores = intel.complianceScores || (demo?.useDashboardDemoFill?.() ? demo.demoComplianceScores?.() : null);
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

  function getLearningAreaCatalogItems(data = {}) {
    if (typeof global.buildTeacherLearningAreaItems === "function") {
      return global.buildTeacherLearningAreaItems(data);
    }
    const rows = mergeLaRows({}, data);
    if (rows.length) {
      return rows.map((r) => ({ label: r.learning_area, value: Number(r.total || 0) }));
    }
    return [{ label: "General", value: 0 }];
  }

  function microCatalogCard(title, items = [], id = "catalog", fullWidth = false) {
    const rows = (items || []).map((it) => {
      const label = it.label || it.learning_area || it.county || "—";
      const val = Number(it.value ?? it.total ?? 0);
      return `<span class="dash-intel-micro-item" title="${escAttr(label)}"><b>${fmtNum(val)}</b> ${esc(label)}</span>`;
    }).join("");
    const wide = fullWidth ? " dash-intel-chart-card--catalog-full" : "";
    return `<section class="dash-intel-chart-card dash-intel-chart-card--micro-catalog${wide}" data-catalog-id="${escAttr(id)}">
      <header class="dash-intel-chart-card__head"><h4>${esc(title)}</h4></header>
      <div class="dash-intel-micro-catalog">${rows || `<span class="dash-intel-micro-item"><b>0</b> —</span>`}</div>
    </section>`;
  }

  function microLearningAreaCatalog(data = {}, fullWidth = true) {
    return microCatalogCard("Teachers by Learning Area", getLearningAreaCatalogItems(data), "teachers-la-catalog", fullWidth);
  }

  function microCountyCatalog(data = {}, intel = {}, fullWidth = true) {
    return microCatalogCard("Teachers by County", getCountyCatalogItems(data, intel), "teachers-county-catalog", fullWidth);
  }

  function moduleFilterBar(_scope = "institution") {
    return "";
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
        )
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
        microLearningAreaCatalogIfAllowed(data, "tsc"),
        microCountyCatalog(data, intel)
      )}
      </div>`;
  }

  function buildTeacherLayout(stats, data, intel) {
    const meanScore = Number(intel.meanScore || 0);
    const assignPct = Number(intel.assignmentCompletionPct || 0);
    const submissionPct = Number(intel.submissionRatePct || 0);
    const meanDisplay = meanScore > 0 ? meanScore.toFixed(2) : "0.00";
    const kpis = [
      { id: "classes", label: "My Classes", value: fmtNum(intel.classCount || 0), tone: "cyan" },
      { id: "learners", label: "My Learners", value: fmtNum(intel.learnerCount || 0), tone: "green" },
      { id: "assess-created", label: "Assessments Created", value: fmtNum(intel.assessmentsCreated || 0), tone: "indigo" },
      { id: "assess-marked", label: "Assessments Marked", value: fmtNum(intel.assessmentsMarked || 0), tone: "teal" },
      { id: "assess-pending", label: "Pending Marking", value: fmtNum(intel.assessmentsPending || 0), tone: "amber" },
      { id: "assign-complete", label: "Assignment Completion", value: `${assignPct || 0}%`, tone: "green" },
      { id: "submission", label: "Submission Rate", value: `${submissionPct || 0}%`, tone: "violet" },
      { id: "intervention", label: "Interventions", value: fmtNum(intel.interventionCount || 0), tone: "orange" },
      { id: "mean-trend", label: "Mean Score", value: meanDisplay, tone: "gold" },
      { id: "missing-marks", label: "Missing Marks", value: fmtNum(intel.missingMarks || 0), tone: "red" },
      { id: "missing-att", label: "Missing Attendance", value: fmtNum(intel.missingAttendance || 0), tone: "red" },
      { id: "risk", label: "At-Risk Learners", value: fmtNum(intel.atRiskLearners || 0), tone: "red" }
    ];
    return `${ctxBar(data, "teacher")}
      <div class="dash-intel-v2">
      ${moduleFilterBar("teacher")}
      ${defaultInlineRail(intel, data)}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">${kpis.map(kpiCard).join("")}</div>
      <div class="dash-intel-gauge-row dash-intel-gauge-row--triple">
        ${gaugeCard("teacher-mean-gauge", "Mean Score", meanScore > 0 ? (meanScore > 10 ? Math.min(100, meanScore) : meanScore * 10) : 0, 100, "indigo")}
        ${gaugeCard("teacher-assign-gauge", "Assignment Completion", assignPct || 0, 100, "green")}
        ${gaugeCard("teacher-submit-gauge", "Submission Rate", submissionPct || 0, 100, "teal")}
      </div>
      ${chartsSection(
        layoutEng()?.liveLessonAttendancePanel && ["teacher", "institution"].includes(buildScope) ? layoutEng().liveLessonAttendancePanel() : "",
        chartRowQuad(
          chartCard("teacher-mean", "Mean Score Trend (Institution)", "line"),
          chartCard("teacher-la", "Learning Area Performance (Grade)", "bar", "dash-intel-chart-card--span-2"),
          chartCard("teacher-grade", "Grade Performance (All Grades)", "bar", "dash-intel-chart-card--grade-tall"),
          chartCard("teacher-mean-la-detail", "Mean per Learning Area", "bar")
        ),
        chartRowQuad(
          chartCard("teacher-mean-inst-la", "Institution Mean by Learning Area", "bar", "dash-intel-chart-card--span-2"),
          chartCard("teacher-mean-grade-la", "Mean by Grade & Learning Area", "bar", "dash-intel-chart-card--grade-tall"),
          chartCard("teacher-assess", "Assessment Completion", "line"),
          chartCard("teacher-assign", "Assignment Completion", "doughnut")
        ),
        chartRowQuad(
          chartCard("teacher-growth", "Learner Growth", "line"),
          chartCard("teacher-discipline", "Discipline Trend", "line"),
          chartCard("teacher-attendance", "Attendance Trend", "line"),
          chartCard("teacher-submission", "Submission Rate Trend", "line")
        ),
        chartRowQuad(
          chartCard("teacher-intervention", "Intervention Trend", "line"),
          chartCard("teacher-risk", "At-Risk Learners Trend", "line"),
          chartCard("teacher-competency", "Competency Trend", "line"),
          chartCard("teacher-term", "Term Comparison", "bar")
        ),
        attendanceCoverageRows("teacher", data),
        `<div class="dash-intel-chart-row dash-intel-chart-row--full">${misconductPanel(data).replace("dash-intel-chart-card--misconduct", "dash-intel-chart-card--misconduct dash-intel-chart-card--full")}</div>`,
        chartRowQuad(
          chartCard("teacher-live-mean", "Live Mean Score", "line"),
          chartCard("teacher-live-att", "Live Attendance", "line"),
          chartCard("teacher-mean-stream", "Mean by Stream", "bar"),
          chartCard("teacher-mean-grade-detail", "Mean per Grade", "bar", "dash-intel-chart-card--grade-tall")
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
      <div class="dash-intel-v2">
      ${moduleFilterBar("parent")}
      ${selector}
      ${parentInlineRail(intel, data)}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">${kpis.map(kpiCard).join("")}</div>
      ${chartsBodyOnly(`
          ${chartCard("parent-assign-trend", "Assignment Trend", "line")}
          ${chartCard("parent-assign-status", "Assignments Done / Pending", "doughnut")}
          ${chartCard("parent-mean", "Mean Score Trend", "line")}
          ${chartCard("parent-la", "Learning Area Performance", "bar")}
          ${chartCard("parent-term", "Exam Performance by Term", "bar")}
          ${chartCard("parent-year", "Exam Performance by Year", "bar")}
          ${chartCard("parent-competency", "Competency Trend", "line")}
          ${chartCard("parent-attendance", "Attendance Trend", "line")}
          ${chartCard("parent-discipline", "Discipline Trend", "line")}
          ${chartCard("parent-capitation", "Capitation Trend", "line")}
      `)}
      </div>`;
  }

  function buildLearnerLayout(stats, data, intel) {
    const kpis = [
      { id: "assign-total", label: "Assignments", value: fmtNum(intel.assignmentsTotal || 0), tone: "indigo" },
      { id: "assign-done", label: "Completed", value: fmtNum(intel.assignmentsCompleted || 0), tone: "teal" },
      { id: "assign-pend", label: "Pending", value: fmtNum(intel.assignmentsPending || 0), tone: "amber" },
      { id: "assign-over", label: "Overdue", value: fmtNum(intel.assignmentsOverdue || 0), tone: "red" },
      { id: "mean", label: "Mean Score", value: intel.meanScore || "—", tone: "cyan" },
      { id: "discipline", label: "Discipline Cases", value: fmtNum(intel.disciplineCases || 0), tone: "orange" }
    ];
    return `${ctxBar(data, "learner")}
      <div class="dash-intel-v2">
      ${moduleFilterBar("learner")}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">${kpis.map(kpiCard).join("")}</div>
      ${chartsSection(
        chartRowQuad(
          chartCard("learner-assign-status", "Assignments Done / Pending", "doughnut"),
          chartCard("learner-mean", "Mean Score Trend", "line"),
          chartCard("learner-la", "Performance by Learning Area", "bar"),
          chartCard("learner-term", "Performance by Term", "bar")
        ),
        chartCard("learner-discipline", "Discipline Records", "bar", "dash-intel-chart-card--discipline-wide")
      )}
      </div>`;
  }

  function buildSupportStaffLayout(stats, data, intel) {
    const kpis = [
      { id: "leave-balance", label: "Leave Balance", value: fmtNum(intel.leaveBalance || 0), tone: "cyan" },
      { id: "leave-pending", label: "Leave Pending", value: fmtNum(intel.leavePending || 0), tone: "amber" },
      { id: "attendance", label: "Attendance Rate", value: `${intel.attendanceRatePct || 0}%`, tone: "green" },
      { id: "payslip", label: "Last Payslip", value: intel.lastPayslipAmount || "—", tone: "gold" },
      { id: "present", label: "Days Present", value: fmtNum(intel.daysPresent || 0), tone: "teal" },
      { id: "absent", label: "Days Absent", value: fmtNum(intel.daysAbsent || 0), tone: "red" }
    ];
    return `${ctxBar(data, "support-staff")}
      <div class="dash-intel-v2">
      ${moduleFilterBar("support-staff")}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">${kpis.map(kpiCard).join("")}</div>
      ${chartsSection(
        chartRowQuad(
          chartCard("support-leave", "Leave Balance & Status", "doughnut"),
          chartCard("support-attendance", "Attendance Trend", "line"),
          chartCard("support-payslip", "Payslip Summary", "bar"),
          chartCard("support-leave-trend", "Leave Trend", "line")
        )
      )}
      </div>`;
  }

  function buildServiceProviderLayout(stats, data, intel) {
    const kpis = [
      { id: "tenders-active", label: "Active Tenders", value: fmtNum(intel.activeTenders || 0), tone: "cyan" },
      { id: "applications", label: "My Applications", value: fmtNum(intel.myApplications || 0), tone: "indigo" },
      { id: "tenders-past", label: "Past Tenders", value: fmtNum(intel.pastTenders || 0), tone: "violet" },
      { id: "apps-pending", label: "Pending Review", value: fmtNum(intel.applicationsPending || 0), tone: "amber" },
      { id: "apps-approved", label: "Approved", value: fmtNum(intel.applicationsApproved || 0), tone: "green" },
      { id: "apps-rejected", label: "Rejected", value: fmtNum(intel.applicationsRejected || 0), tone: "red" }
    ];
    return `${ctxBar(data, "service-provider")}
      <div class="dash-intel-v2">
      ${moduleFilterBar("service-provider")}
      <div class="dash-intel-kpi-strip dash-intel-kpi-strip--v2">${kpis.map(kpiCard).join("")}</div>
      ${chartsSection(
        chartRowQuad(
          chartCard("sp-tender-pipeline", "Tender Pipeline", "bar"),
          chartCard("sp-app-status", "Application Status", "doughnut"),
          chartCard("sp-tenders-active", "Active Tenders", "line"),
          chartCard("sp-tenders-past", "Past Tenders", "bar")
        )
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
    return `<div class="dash-intel-canvas dash-intel-v2 dash-intel-v2--institution">
        ${dashboardRefreshToolbar()}
        ${demoApi()?.renderDemoBanner?.() || ""}
        ${metricHeroBand(stats, intel)}
        ${teachersLaHorizontalPanel(data)}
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
          chartCard("inst-performance", "Performance Trend", "matrix", "dash-intel-chart-card--perf-matrix"),
          chartCard("inst-attendance", "Attendance Trend by Grade", "line")
        )}
        ${attendanceCoverageRows("inst", data)}
        ${chartRowDuo(lessonCoverageTeacherList(intel), complianceScoreList(intel))}
        ${misconductPanel(data).replace("dash-intel-chart-card--misconduct", "dash-intel-chart-card--misconduct dash-intel-chart-card--full")}
        ${tenderStripRow("inst")}
        ${governanceHubRow("inst")}
        ${compactHubSection("Finance", chartRowQuad(
              chartCard("inst-hub-fin-capitation", "Capitation Breakdown", "doughnut"),
              chartCard("inst-hub-fin-fees", "Fees Collection Trend", "line"),
              chartCard("inst-hub-fin-term", "Fees by Term", "bar"),
              chartCard("inst-hub-fin-expense", "Expense Breakdown", "bar")
            ))}
            ${compactHubSection("Human Resources", chartRowQuad(
              chartCard("inst-hub-hr-attendance", "Staff Attendance Trend", "line"),
              chartCard("inst-hub-hr-qualification", "Qualification Mix", "doughnut"),
              chartCard("inst-hub-hr-workload", "Workload Distribution", "bar"),
              chartCard("inst-hub-hr-lesson", "Lessons Planned vs Taught", "stacked")
            ))}
            ${compactHubSection("TSC Teachers", chartRowQuad(
              chartCard("inst-hub-tsc-la", "Teachers by Learning Area", "bar"),
              chartCard("inst-hub-tsc-att", "Daily Attendance", "line"),
              chartCard("inst-hub-tsc-coverage", "Lesson Coverage", "doughnut"),
              chartCard("inst-hub-tsc-cpd", "CPD Participation", "bar")
            ))}
        ${compactHubSection("Learner Performance", chartRowQuad(
          chartCard("inst-hub-parent-mean", "Mean Score Trend", "line"),
          chartCard("inst-hub-parent-la", "Learning Area Performance", "bar"),
          chartCard("inst-hub-parent-term", "Term Comparison", "bar"),
          chartCard("inst-hub-parent-attendance", "Attendance Trend", "line")
        ))}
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
      </div>`;
  }

  function buildEnterpriseLayout(stats, data, intel) {
    const L = layoutEng();
    return `<div class="dash-intel-canvas dash-intel-v2 dash-intel-v2--enterprise">
        ${dashboardRefreshToolbar()}
        ${demoApi()?.renderDemoBanner?.() || ""}
        ${institutionPickerBar(data, "enterprise")}
        ${metricHeroBand(stats, intel)}
        ${teachersLaHorizontalPanel(data)}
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
        ${chartRowDuo(lessonCoverageTeacherList(intel), complianceScoreList(intel))}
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
    const builder = BUILDERS[scope] || buildInstitutionLayout;
    const announceScope = scope === "tsc" ? "moe" : scope;
    return `<div class="dash-intel-command-center dash-intel-command-center--v2 dash-intel-command-center--enterprise dash-intel-command-center--${escAttr(scope)}" data-dash-intel-scope="${escAttr(scope)}">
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
      countMap.set(label, (countMap.get(label) || 0) + Number(r.total || 0));
    });
    const ladder = Array.isArray(global.INSTITUTION_GRADE_LADDER) ? global.INSTITUTION_GRADE_LADDER : [];
    if (ladder.length) {
      return ladder.map((grade) => ({ grade, total: countMap.get(grade) || 0 }));
    }
    const fromData = data.learnersByGrade || [];
    return fromData.length ? fromData.map((r) => ({ grade: r.grade_label || r.grade || "—", total: Number(r.total || 0) })) : [{ grade: "Grade 1", total: 0 }];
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
      values: [Number(stats.totalBoys || 0), Number(stats.totalGirls || 0)],
      label: "Gender"
    };

    const perfRows = data.performanceTrendByTerm || [];
    const perfChart = perfRows.length
      ? {
          type: "line",
          labels: perfRows.map((r) => r.term || r.term_label || "—"),
          values: perfRows.map((r) => Number(r.meanScore ?? r.mean_score ?? 0)),
          label: "Mean Score"
        }
      : null;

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
      charts["moe-grade"] = charts["inst-grade"] = { type: "bar", labels: gradeLabels, values: gradeValues, label: "Learners" };
      charts["moe-gender"] = charts["inst-gender"] = genderChart;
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
      if (laChart) charts["inst-hub-parent-la"] = laChart;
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
      const meanChart = perfChart || {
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
      const meanByGrade = intel.teacherMeanByGrade || [];
      const meanByStream = intel.teacherMeanByStream || [];
      const meanByLa = intel.teacherMeanByLearningArea || [];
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
            type: "bar",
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
          type: "bar",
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
    if (scope === "bom") {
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
    return demo?.mergeDemoCharts?.(charts, scope, intel, stats, data) || charts;
  }

  function paintCharts(root, chartMap) {
    const mountLine = global.IMIS_PHASE5?.mountLineChart;
    const mountBar = global.IMIS_PHASE5?.mountBarChart;
    const mountDonut = global.mountDonutChart;
    const colorAt = typeof chartColorAt === "function" ? chartColorAt : (i) => "#3b82f6";

    const paint = () => {
      root.querySelectorAll("[data-chart-id]").forEach((card) => {
        const id = card.getAttribute("data-chart-id");
        const cfg = chartMap[id];
        const canvas = card.querySelector("canvas");
        if (!canvas || !cfg) return;
        if (canvas.dataset.intelChartPainted === "1") return;
        const t = cfg.type || card.getAttribute("data-chart-type") || "line";
        if (t === "heatmap") return;
        if (t === "matrix") {
          demoApi()?.paintPerformanceMatrix?.(root, cfg.matrix);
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
        } else if (t === "line" && mountLine) {
          mountLine(canvas, cfg.labels, cfg.values, cfg.label);
        } else if ((t === "bar" || t === "stacked") && mountBar) {
          mountBar(canvas, cfg.labels, cfg.values, cfg.label);
        }
        canvas.dataset.intelChartPainted = "1";
      });
    };

    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => setTimeout(paint, 0));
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
    const year = encodeURIComponent(filter.academic_year || "");
    const term = encodeURIComponent(filter.term || "");
    const learner = Number(document.getElementById("dashIntelLearnerSelect")?.value || data.selectedLearnerId || 0) || "";
    try {
      const qs = `scope=${encodeURIComponent(scope)}&institution_id=${inst}&academic_year=${year}&term=${term}&learner_id=${learner}`;
      return await apiGet(`/api/dashboard/intelligence?${qs}`);
    } catch (_) {
      return { activity: [], aiInsights: [], charts: {} };
    }
  }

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
  }

  let refreshTimer = null;

  function buildSilentKpiMap(intel = {}, stats = {}) {
    return {
      attendance: `${intel.attendanceRatePct || 0}%`,
      mean: intel.meanScore || "—",
      "assign-total": fmtNum(intel.assignmentsTotal || 0),
      "assign-done": fmtNum(intel.assignmentsCompleted || 0),
      "assign-pend": fmtNum(intel.assignmentsPending || 0),
      "assign-over": fmtNum(intel.assignmentsOverdue || 0),
      learners: fmtNum(stats.totalLearners || intel.nationalLearners || intel.learnerCount || 0),
      classes: fmtNum(intel.classCount || 0),
      "leave-balance": fmtNum(intel.leaveBalance || 0),
      "tenders-active": fmtNum(intel.activeTenders || 0),
      applications: fmtNum(intel.myApplications || 0)
    };
  }

  function patchSilentDashboard(panel, stats = {}, data = {}, scope = "institution", intel = {}) {
    const kpiMap = buildSilentKpiMap(intel, stats);
    panel.querySelectorAll(".dash-intel-kpi[data-kpi]").forEach((el) => {
      const key = el.getAttribute("data-kpi");
      const valEl = el.querySelector(".dash-intel-kpi__value");
      if (valEl && kpiMap[key] != null) valEl.textContent = kpiMap[key];
    });
  }

  function mergeIntelWithData(intel, data) {
    const merged = { ...intel };
    if (data.teachersByLearningArea?.length) {
      merged.teachersByLearningArea = mergeLaRows(intel, data);
    }
    if (data.gradeMisconductSummary) merged.gradeMisconductSummary = data.gradeMisconductSummary;
    if (data.performanceTrendByTerm) merged.performanceTrendByTerm = data.performanceTrendByTerm;
    if (data.financeSessionSync) merged.financeSessionSync = data.financeSessionSync;
    if (data.weeklyAttendanceHeatmap) merged.weeklyAttendanceHeatmap = data.weeklyAttendanceHeatmap;
    if (data.institutionsByCounty) merged.institutionsByCounty = data.institutionsByCounty;
    if (data.population_by_level) merged.population_by_level = data.population_by_level;
    if (data.serviceProvidersBreakdown) merged.serviceProvidersBreakdown = data.serviceProvidersBreakdown;
    if (data.learnersByGrade) merged.learnersByGrade = data.learnersByGrade;
    return merged;
  }

  async function render(panel, stats = {}, data = {}, scope = "institution", options = {}) {
    if (!panel) return;
    const intelRaw = await fetchIntelligence(scope, data);
    let intel = mergeIntelWithData(intelRaw, data);
    let mergedData = { ...data };
    let mergedStats = { ...stats };
    const demo = demoApi();
    if (demo?.useDashboardDemoFill?.(mergedStats, mergedData)) {
      intel = demo.mergeDemoIntel(intel, mergedStats, mergedData);
      mergedData = demo.mergeDemoData(mergedData, mergedStats);
      if (mergedData._demoStats) {
        mergedStats = { ...mergedStats, ...mergedData._demoStats };
        delete mergedData._demoStats;
      }
    }
    panel.hidden = false;
    panel.classList.add("dashboard-analytics-panel--intel", "dashboard-analytics-panel--pro", "dashboard-analytics-panel--light");

    if (options.silent && panel.querySelector(".dash-intel-command-center")) {
      patchSilentDashboard(panel, mergedStats, mergedData, scope, intel);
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
    paintCharts(panel, chartMap);
    if (!demo?.useDashboardDemoFill?.(mergedStats, mergedData)) layoutEng()?.showEmptyCharts?.(panel);
    demo?.applyDemoPatches?.(panel, intel);
    delete panel.dataset.intelWired;
    wire(panel, mergedStats, mergedData, scope, intel);
    if (scope === "principal" && global.IMIS_ENTERPRISE_PLATFORM?.hydrateWorkflowPanel) {
      void global.IMIS_ENTERPRISE_PLATFORM.hydrateWorkflowPanel(panel.querySelector("[data-enterprise-workflow-panel]"));
    }
    panel.querySelectorAll("[data-national-engines-nav], .imis-national-engines").forEach((el) => el.remove());
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
    if (typeof global.syncDashboardChrome === "function") global.syncDashboardChrome();
  }

  global.IMIS_DASHBOARD_INTELLIGENCE = {
    version: REV,
    render,
    buildHtml,
    fetchIntelligence,
    SCOPE_META
  };
})(typeof window !== "undefined" ? window : globalThis);
