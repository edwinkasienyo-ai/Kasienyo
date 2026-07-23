/**
 * Shared factory for IMIS Lesson Attendance & Teaching Compliance Management (rev346).
 */
(function (global) {
  const API = "/api/lesson-attendance-compliance";
  const LESSON_STATUSES = [
    "Scheduled", "Pending", "Teacher Arrived", "Started", "Ongoing", "Completed",
    "Started Late", "Ended Early", "Missed", "Recovered", "Cancelled", "Substituted"
  ];
  const VERIFY_METHODS = ["fingerprint", "face", "QR", "RFID", "manual"];

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  async function api(path, options = {}) {
    if (typeof request === "function") return request(path, options);
    const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
    const res = await fetch(path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    return data;
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function panelHeader(title, subtitle) {
    return `<div class="section-card-header hub-section-title submodule-section-gold imis-latc-panel-header"><h3>${esc(title)}</h3><p class="small-note">${esc(subtitle || "")}</p></div>`;
  }

  function kpiGrid(stats, keys) {
    return `<div class="imis-vacancies-kpi-grid imis-standalone-kpi-grid imis-latc-kpi-grid">${keys
      .map(
        (k) =>
          `<div class="imis-vacancies-kpi imis-latc-kpi"><span class="imis-vacancies-kpi__value">${esc(stats[k.key] ?? k.fallback ?? 0)}${esc(k.suffix || "")}</span><span class="imis-vacancies-kpi__label">${esc(k.label)}</span></div>`
      )
      .join("")}</div>`;
  }

  function tableHtml(columns, rows, rowFn) {
    return `<div class="imis-standalone-table-wrap imis-latc-table-wrap imis-latc-readable imis-readable-panel"><table class="dashboard-table"><thead><tr>${columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.map((r, i) => rowFn(r, i)).join("") : `<tr><td colspan="${columns.length}">No records.</td></tr>`}</tbody></table></div>`;
  }

  function statusBadge(status) {
    const s = String(status || "").toLowerCase();
    const tone = s.includes("completed") || s.includes("present") || s.includes("recovered")
      ? "green"
      : s.includes("late") || s.includes("pending") || s.includes("scheduled")
        ? "amber"
        : s.includes("missed") || s.includes("cancelled") || s.includes("absent")
          ? "red"
          : "cyan";
    return `<span class="imis-latc-badge imis-latc-badge--${tone}">${esc(status || "—")}</span>`;
  }

  function outputBarHtml(prefix = "latcOut") {
    return `<div class="imis-toolbar-row imis-latc-output-bar" data-keep-button-style="1">
      <button type="button" class="ax-btn ax-btn--print ax-btn--sm" id="${prefix}Print"><i class="fa-solid fa-print"></i> Print</button>
      <button type="button" class="ax-btn ax-btn--save ax-btn--sm" id="${prefix}Csv"><i class="fa-solid fa-file-csv"></i> CSV</button>
      <button type="button" class="ax-btn ax-btn--save ax-btn--sm" id="${prefix}Pdf"><i class="fa-solid fa-file-pdf"></i> PDF</button>
    </div>`;
  }

  function wireOutputBar(host, prefix, query = "") {
    host.querySelector(`#${prefix}Print`)?.addEventListener("click", () => window.print());
    host.querySelector(`#${prefix}Csv`)?.addEventListener("click", () => window.open(`${API}/reports/csv?${query}`, "_blank"));
    host.querySelector(`#${prefix}Pdf`)?.addEventListener("click", () => window.open(`${API}/reports/pdf?${query}`, "_blank"));
  }

  async function renderDashboard(host) {
    host.innerHTML = `${panelHeader("Lesson Attendance Dashboard", "Live compliance KPIs, reminder policy, and integration visibility.")}
      <div class="imis-toolbar-row imis-latc-toolbar">
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="latcSeedDemoBtn"><i class="fa-solid fa-database"></i> Load demo data (1000 lessons)</button>
        <span id="latcSeedStatus" class="small-note"></span>
      </div>
      <div id="latcDashMount"><p class="small-note">Loading…</p></div>`;
    const mount = host.querySelector("#latcDashMount");
    host.querySelector("#latcSeedDemoBtn")?.addEventListener("click", async () => {
      const statusEl = host.querySelector("#latcSeedStatus");
      try {
        statusEl.textContent = "Seeding…";
        const result = await api(`${API}/seed-demo`, { method: "POST", body: JSON.stringify({}) });
        statusEl.textContent = result.seeded ? `Seeded ${result.inserted || 0} lessons.` : (result.reason || "Already seeded.");
        const stats = await api(`${API}/dashboard`);
        mount.innerHTML = buildDashboardStatsHtml(stats);
      } catch (err) {
        statusEl.textContent = err.message || "Seed failed.";
      }
    });
    const stats = await api(`${API}/dashboard`);
    mount.innerHTML = buildDashboardStatsHtml(stats);
  }

  function buildDashboardStatsHtml(stats) {
    return `
      ${stats.demo ? '<p class="small-note imis-latc-demo-badge">Demo dataset — KPIs and registers use sample lesson attendance records.</p>' : ""}
      ${kpiGrid(stats, [
        { key: "total_lessons_today", label: "Lessons today" },
        { key: "lessons_completed", label: "Completed" },
        { key: "lessons_missed", label: "Missed" },
        { key: "lessons_late_start", label: "Late starts" },
        { key: "substitutions_today", label: "Substitutions" },
        { key: "recoveries_pending", label: "Recoveries pending" },
        { key: "compliance_rate", label: "Compliance", suffix: "%" },
        { key: "teacher_presence_rate", label: "Teacher presence", suffix: "%" },
        { key: "learner_presence_rate", label: "Learner presence", suffix: "%" }
      ])}
      <section class="dashboard-section imis-latc-section">
        <h4>Integrations</h4>
        <p class="small-note">Timetable: ${stats.integrations?.timetable_linked ? "Linked" : "Not linked"} | Leave: ${stats.integrations?.leave_linked ? "Linked" : "Not linked"} | Recovery: ${stats.integrations?.recovery_linked ? "Linked" : "Not linked"}</p>
        <p class="small-note">Reminder Schedule: ${esc(stats.reminders_config?.schedule || "30/15/5 min")} (${esc(stats.reminders_config?.start_time_reference || "start time")})</p>
      </section>`;
  }

  async function renderLessonRegister(host) {
    host.innerHTML = `
      ${panelHeader("Lesson Register", "Lesson timetable execution register by date, class, and status.")}
      <div class="imis-latc-filters">
        <label>Date <input type="date" id="latcRegDate" value="${todayIso()}" /></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="latcRegRefresh"><i class="fa-solid fa-rotate"></i> Refresh</button>
      </div>
      ${outputBarHtml("latcReg")}
      <div id="latcRegTable"><p class="small-note">Loading…</p></div>`;
    async function load() {
      const date = host.querySelector("#latcRegDate")?.value || todayIso();
      const data = await api(`${API}/lesson-register?date=${encodeURIComponent(date)}`);
      host.querySelector("#latcRegTable").innerHTML = tableHtml(
        ["Ref", "Date", "Time", "Grade", "Stream", "Subject", "Teacher", "Status", "Expected", "Present", "Absent"],
        data.rows || [],
        (r) => `<tr><td>${esc(r.lesson_ref)}</td><td>${esc(r.lesson_date)}</td><td>${esc(r.lesson_time || "—")}</td><td>${esc(r.grade || "—")}</td><td>${esc(r.stream || "—")}</td><td>${esc(r.subject || "—")}</td><td>${esc(r.teacher_name || "—")}</td><td>${statusBadge(r.status)}</td><td>${esc(r.expected_learners || 0)}</td><td>${esc(r.present_learners || 0)}</td><td>${esc(r.absent_learners || 0)}</td></tr>`
      );
      wireOutputBar(host, "latcReg", `date=${encodeURIComponent(date)}`);
    }
    host.querySelector("#latcRegRefresh")?.addEventListener("click", load);
    await load();
  }

  async function renderTeacherAttendance(host) {
    host.innerHTML = `${panelHeader("Teacher Lesson Attendance", "Teacher lesson-by-lesson attendance and punctuality.")}<div id="latcTeacherMount"><p class="small-note">Loading…</p></div>`;
    const data = await api(`${API}/teacher-lesson-attendance?date=${encodeURIComponent(todayIso())}`);
    host.querySelector("#latcTeacherMount").innerHTML = tableHtml(
      ["Date", "Time", "Teacher", "Staff ID", "Status", "Clock In", "Delay"],
      data.rows || [],
      (r) => `<tr><td>${esc(r.attendance_date)}</td><td>${esc(r.lesson_time || "—")}</td><td>${esc(r.teacher_name)}</td><td>${esc(r.teacher_staff_id || "—")}</td><td>${statusBadge(r.status)}</td><td>${esc(r.clock_in_time || "—")}</td><td>${esc(r.delay_minutes || 0)} min</td></tr>`
    );
  }

  async function renderLearnerAttendance(host) {
    host.innerHTML = `${panelHeader("Learner Lesson Attendance", "Learner lesson attendance records by class and lesson.")}<div id="latcLearnerMount"><p class="small-note">Loading…</p></div>`;
    const data = await api(`${API}/learner-lesson-attendance?date=${encodeURIComponent(todayIso())}`);
    host.querySelector("#latcLearnerMount").innerHTML = tableHtml(
      ["Date", "Learner", "LSIN", "Grade", "Stream", "Status"],
      data.rows || [],
      (r) => `<tr><td>${esc(r.attendance_date)}</td><td>${esc(r.learner_name)}</td><td>${esc(r.lsin || "—")}</td><td>${esc(r.grade || "—")}</td><td>${esc(r.stream || "—")}</td><td>${statusBadge(r.status)}</td></tr>`
    );
  }

  async function renderMonitoring(host) {
    host.innerHTML = `${panelHeader("Lesson Monitoring Centre", "Live at-risk lessons and in-day monitoring queue.")}<div id="latcMonMount"><p class="small-note">Loading…</p></div>`;
    const data = await api(`${API}/lesson-monitoring`);
    host.querySelector("#latcMonMount").innerHTML = `
      <p class="small-note">Live Clock: ${esc(data.live_clock)} | Tracked: ${esc(data.total_tracked)} | At-risk: ${esc(data.at_risk_count)}</p>
      ${tableHtml(
        ["Ref", "Time", "Class", "Subject", "Teacher", "Status"],
        data.at_risk_lessons || [],
        (r) => `<tr><td>${esc(r.lesson_ref || "—")}</td><td>${esc(r.lesson_time || "—")}</td><td>${esc(`${r.grade || ""} ${r.stream || ""}`.trim())}</td><td>${esc(r.subject || "—")}</td><td>${esc(r.teacher_name || "—")}</td><td>${statusBadge(r.status)}</td></tr>`
      )}`;
  }

  async function renderRecovery(host) {
    host.innerHTML = `${panelHeader("Lesson Recovery Centre", "Missed lesson recovery planning and completion tracking.")}<div id="latcRecMount"><p class="small-note">Loading…</p></div>`;
    const data = await api(`${API}/lesson-recovery`);
    host.querySelector("#latcRecMount").innerHTML = `
      <p class="small-note">Pending: ${esc(data.pending || 0)} | Completed: ${esc(data.completed || 0)}</p>
      ${tableHtml(
        ["Ref", "Reason", "Planned Date", "Planned Time", "Recovered Date", "Status", "Owner"],
        data.rows || [],
        (r) => `<tr><td>${esc(r.lesson_ref || "—")}</td><td>${esc(r.reason || "—")}</td><td>${esc(r.planned_date || "—")}</td><td>${esc(r.planned_time || "—")}</td><td>${esc(r.recovered_date || "—")}</td><td>${statusBadge(r.status)}</td><td>${esc(r.owner_name || "—")}</td></tr>`
      )}`;
  }

  async function renderCompliance(host) {
    host.innerHTML = `${panelHeader("Teaching Compliance Centre", "Teacher lesson delivery compliance and exception control.")}<div id="latcCompMount"><p class="small-note">Loading…</p></div>`;
    const data = await api(`${API}/teaching-compliance`);
    host.querySelector("#latcCompMount").innerHTML = `
      ${kpiGrid(data, [
        { key: "total_teacher_lesson_records", label: "Teacher lesson records" },
        { key: "present_or_covered", label: "Present / Covered" },
        { key: "absent_uncovered", label: "Absent uncovered" },
        { key: "late_records", label: "Late records" },
        { key: "compliance_rate", label: "Compliance rate", suffix: "%" }
      ])}
      ${tableHtml(["Teacher", "Staff ID", "Date", "Time", "Status", "Delay"], data.rows || [], (r) =>
        `<tr><td>${esc(r.teacher_name)}</td><td>${esc(r.teacher_staff_id || "—")}</td><td>${esc(r.attendance_date)}</td><td>${esc(r.lesson_time || "—")}</td><td>${statusBadge(r.status)}</td><td>${esc(r.delay_minutes || 0)} min</td></tr>`
      )}`;
  }

  async function renderAnalytics(host) {
    host.innerHTML = `${panelHeader("Lesson Analytics & Reports", "Status and subject trend insights, with export actions.")}${outputBarHtml("latcAn")}<div id="latcAnMount"><p class="small-note">Loading…</p></div>`;
    const data = await api(`${API}/lesson-analytics`);
    host.querySelector("#latcAnMount").innerHTML = `
      <p class="small-note">Total Lessons: ${esc(data.total_lessons || 0)}</p>
      <section class="dashboard-section imis-latc-section"><h4>By Status</h4>${tableHtml(["Status", "Count"], data.by_status || [], (r) => `<tr><td>${statusBadge(r.label)}</td><td>${esc(r.value)}</td></tr>`)}</section>
      <section class="dashboard-section imis-latc-section"><h4>By Subject</h4>${tableHtml(["Subject", "Count"], data.by_subject || [], (r) => `<tr><td>${esc(r.label)}</td><td>${esc(r.value)}</td></tr>`)}</section>`;
    wireOutputBar(host, "latcAn", `date=${encodeURIComponent(todayIso())}`);
  }

  async function renderAudit(host) {
    host.innerHTML = `${panelHeader("Lesson Audit Centre", "Immutable audit trail for LATC actions.")}<div id="latcAuditMount"><p class="small-note">Loading…</p></div>`;
    const data = await api(`${API}/lesson-audit`);
    host.querySelector("#latcAuditMount").innerHTML = tableHtml(
      ["Action", "Entity", "Summary", "User", "When"],
      data.rows || [],
      (r) => `<tr><td>${esc(r.action_code)}</td><td>${esc(r.entity_type || "—")}</td><td>${esc(r.summary || "—")}</td><td>${esc(r.user_name || "—")}</td><td>${esc(r.created_at || "—")}</td></tr>`
    );
  }

  const RENDERERS = {
    "latc-dashboard": renderDashboard,
    "lesson-register": renderLessonRegister,
    "teacher-lesson-attendance": renderTeacherAttendance,
    "learner-lesson-attendance": renderLearnerAttendance,
    "lesson-monitoring": renderMonitoring,
    "lesson-recovery": renderRecovery,
    "teaching-compliance": renderCompliance,
    "lesson-analytics": renderAnalytics,
    "lesson-audit": renderAudit
  };

  function createLessonAttendanceHub(config) {
    const SUBMODULES = config.submodules;

    function resolveFocus(options = {}) {
      const raw = String(options?.[config.focusKey] || options?.focus || "latc-dashboard").toLowerCase();
      return SUBMODULES[raw] ? raw : "latc-dashboard";
    }

    async function renderHub(options = {}) {
      const focus = resolveFocus(options);
      global.currentModule = config.moduleId;
      if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton(config.moduleId);
      const titleEl = document.getElementById("moduleTitle");
      if (titleEl) titleEl.textContent = config.title;
      const cards = document.getElementById("cards");
      if (cards) {
        cards.innerHTML = `
          <div class="card stats-card metric-emphasis imis-latc-card"><h4>${esc(config.title)}</h4><p>${esc(SUBMODULES[focus]?.title || focus)}</p></div>
          <div class="card stats-card imis-latc-card"><h4>Section</h4><p>${esc(SUBMODULES[focus]?.subtitle || focus)}</p></div>`;
      }

      const host = document.getElementById("formArea");
      if (!host) return;
      host.classList.add("imis-latc-workspace", "imis-readable-panel", "submodule-hub-workspace");
      host.querySelector(".submodule-tab-bar")?.remove();
      if (typeof global.resetDataTable === "function") global.resetDataTable("");
      const tableArea = document.querySelector(".main-content .table-area");
      if (tableArea) tableArea.style.display = "none";

      if (global.IMIS_HUB_MOUNT?.prepareHubMount) {
        global.IMIS_HUB_MOUNT.prepareHubMount({
          moduleId: config.moduleId,
          host,
          title: config.title,
          subtitle: SUBMODULES[focus]?.subtitle || ""
        });
      }

      try {
        const renderer = RENDERERS[focus];
        if (renderer) await renderer(host);
        else host.innerHTML = `<p class="small-note">Submodule "${esc(focus)}" not configured.</p>`;
      } catch (err) {
        host.innerHTML = `<p class="small-note" style="color:#b91c1c;">Unable to load this section: ${esc(err.message || err)}</p>`;
      }

      const subId = options?.submoduleId || options?.latcSubId || focus;
      if (typeof global.injectHorizontalSubmoduleTabs === "function") global.injectHorizontalSubmoduleTabs(config.moduleId, subId);
      if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(host);
    }

    return { renderHub, resolveFocus, SUBMODULES, RENDERERS };
  }

  global.IMIS_LESSON_ATTENDANCE_FACTORY = {
    createLessonAttendanceHub,
    RENDERERS,
    VERIFY_METHODS
  };
})(typeof window !== "undefined" ? window : globalThis);
