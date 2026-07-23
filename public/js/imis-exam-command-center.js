/**
 * IMIS Examination Command Center v2 — 21 horizontal sections (Rev 305).
 */
(function (global) {
  const REV = "rev305";

  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function escAttr(text) {
    return String(text ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;");
  }

  function fmtNum(n) {
    if (typeof formatNumber === "function") return formatNumber(n);
    const v = Number(n);
    if (Number.isNaN(v)) return String(n ?? "—");
    return v.toLocaleString();
  }

  function widgetIcons(sec, sectionKey) {
    const mod = sec?.module || "";
    const api = sec?.api || "";
    return `<div class="ex-cc305-actions" data-section="${escAttr(sectionKey)}">
      <button type="button" class="ex-cc305-act" data-cc-action="view" data-module="${escAttr(mod)}" title="View"><i class="fa-solid fa-eye"></i></button>
      <button type="button" class="ex-cc305-act" data-cc-action="open" data-module="${escAttr(mod)}" title="Open"><i class="fa-solid fa-arrow-up-right-from-square"></i></button>
      <button type="button" class="ex-cc305-act" data-cc-action="export" data-api="${escAttr(api)}" title="Export"><i class="fa-solid fa-file-export"></i></button>
      <button type="button" class="ex-cc305-act" data-cc-action="print" title="Print"><i class="fa-solid fa-print"></i></button>
      <button type="button" class="ex-cc305-act" data-cc-action="refresh" title="Refresh"><i class="fa-solid fa-rotate"></i></button>
      <button type="button" class="ex-cc305-act" data-cc-action="drill" data-module="${escAttr(mod)}" title="Drill"><i class="fa-solid fa-magnifying-glass-chart"></i></button>
    </div>`;
  }

  function sectionWrap(key, title, body, sec) {
    return `<section class="ex-cc305-section" data-cc-section="${escAttr(key)}">
      <header class="ex-cc305-section__head">
        <h5>${esc(title)}</h5>
        ${widgetIcons(sec, key)}
      </header>
      <div class="ex-cc305-section__body">${body}</div>
    </section>`;
  }

  function renderHeader(sec) {
    const h = sec || {};
    return sectionWrap("header", "Command Center Context", `<div class="ex-cc305-header-strip">
      <span><em>Year</em><strong>${esc(h.academic_year || "—")}</strong></span>
      <span><em>Term</em><strong>${esc(h.term || "—")}</strong></span>
      <span><em>Cycle</em><strong>${esc(h.exam_cycle || "—")}</strong></span>
      <span><em>Week</em><strong>${esc(h.week || "—")}</strong></span>
      <span><em>Stage</em><strong>${esc(h.current_stage || "—")}</strong></span>
      <span class="ex-cc305-header-ready"><em>Readiness</em><strong>${fmtNum(h.readiness_pct || 0)}%</strong></span>
    </div>`, h);
  }

  function renderReadinessCircle(sec) {
    const pct = Math.min(100, Math.max(0, Number(sec?.overall || 0)));
    const r = 42;
    const c = 2 * Math.PI * r;
    const off = c - (pct / 100) * c;
    const metrics = sec?.metrics || [];
    return sectionWrap("readiness_circle", "Readiness Index", `<div class="ex-cc305-readiness-row">
      <div class="ex-cc305-circle" style="--cc-pct:${pct}">
        <svg viewBox="0 0 100 100" aria-label="Readiness ${pct}%">
          <circle class="ex-cc305-circle__track" cx="50" cy="50" r="${r}"></circle>
          <circle class="ex-cc305-circle__fill" cx="50" cy="50" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${off}"></circle>
        </svg>
        <strong>${pct}%</strong>
      </div>
      <div class="ex-cc305-readiness-metrics">${metrics.map((m) =>
        `<article class="ex-cc305-mini-metric" data-exam-engine-module="${escAttr(m.source_module || "")}">
          <span>${esc(m.readiness_label || m.metric_label)}</span>
          <strong>${fmtNum(m.score_pct)}%</strong>
          <div class="ex-cc305-bar"><i style="width:${Math.min(100, Number(m.score_pct || 0))}%"></i></div>
        </article>`
      ).join("")}</div>
    </div>`, sec);
  }

  function renderPipeline(sec) {
    const stages = sec?.stages || [];
    return sectionWrap("pipeline", "Live Pipeline", `<div class="ex-cc305-pipeline">
      ${stages.map((s, i) => `${i ? `<span class="ex-cc305-pipe-arrow">→</span>` : ""}
        <button type="button" class="ex-cc305-pipe-stage ex-cc305-pipe-stage--${escAttr(s.status || "pending")}"
          data-exam-engine-module="${escAttr(s.module || "")}">
          <span>${esc(s.label || s.stage || s.key)}</span>
          <strong>${fmtNum(s.count || 0)}</strong>
        </button>`).join("")}
    </div>`, sec);
  }

  function renderKpiRow(sec) {
    const kpis = sec?.kpis || [];
    return sectionWrap("kpi_row", "Key Performance Indicators", `<div class="ex-cc305-kpi-row">
      ${kpis.map((k) => `<article class="ex-cc305-kpi" data-exam-engine-module="${escAttr(k.module || "")}">
        <strong>${esc(typeof k.value === "number" ? fmtNum(k.value) : k.value)}</strong>
        <span>${esc(k.label)}</span>
      </article>`).join("")}
    </div>`, sec);
  }

  function renderTeacherSubmissions(sec) {
    const sub = sec?.submitted || [];
    const pend = sec?.not_submitted || sec?.pending || [];
    const row = (r, ok) => `<tr class="${ok ? "ex-cc305-row--ok" : "ex-cc305-row--warn"}">
      <td>${esc(r.teacher_name)}</td><td>${esc(r.subject)}</td><td>${esc(r.grade)}</td>
      <td>${esc(r.status || (ok ? "Submitted" : "Pending"))}</td></tr>`;
    return sectionWrap("teacher_submissions", "Teacher Submission Monitor", `<div class="ex-cc305-dual">
      <div class="ex-cc305-panel"><h6>Submitted</h6>
        <table class="ex-table ex-cc305-table"><thead><tr><th>Name</th><th>Subject</th><th>Grade</th><th>Status</th></tr></thead>
        <tbody>${sub.length ? sub.map((r) => row(r, true)).join("") : `<tr><td colspan="4" class="small-note">No submissions recorded.</td></tr>`}</tbody></table>
      </div>
      <div class="ex-cc305-panel"><h6>Not Submitted</h6>
        <table class="ex-table ex-cc305-table"><thead><tr><th>Name</th><th>Subject</th><th>Grade</th><th>Status</th></tr></thead>
        <tbody>${pend.length ? pend.map((r) => row(r, false)).join("") : `<tr><td colspan="4" class="small-note">All teachers submitted.</td></tr>`}</tbody></table>
      </div>
    </div>`, sec);
  }

  function renderApproval(sec) {
    const chain = sec?.chain || [];
    return sectionWrap("approval_workflow", "Approval Workflow", `<div class="ex-cc305-approval">
      ${chain.map((c, i) => `${i ? `<span class="ex-cc305-pipe-arrow">→</span>` : ""}
        <article class="ex-cc305-appr ex-cc305-appr--${escAttr(c.status || "pending")}" data-exam-engine-module="${escAttr(c.module || "")}">
          <span class="ex-cc305-appr__role">${esc(c.role)}</span>
          <strong>${fmtNum(c.count || 0)}</strong>
          <em>${esc(c.status)}</em>
        </article>`).join("")}
    </div>
    ${chain.some((c) => c.pending_items?.length) ? `<ul class="ex-cc305-appr-list">${chain.flatMap((c) =>
      (c.pending_items || []).map((p) => `<li>${esc(c.role)}: ${esc(p.entity_label || p.submitted_by || "Item")}</li>`)
    ).join("")}</ul>` : ""}`, sec);
  }

  function renderUpcomingExams(sec) {
    const exams = sec?.exams || [];
    return sectionWrap("upcoming_exams", "Upcoming Exams", `<div class="ex-cc305-chip-row">
      ${exams.length ? exams.map((e) => `<article class="ex-cc305-chip" data-exam-engine-module="assessment-calendar">
        <strong>${esc(e.title)}</strong><span>${esc(e.grade)} · ${esc(e.subject)} · ${esc(e.term || "")}</span>
      </article>`).join("") : `<span class="small-note">No upcoming exams in scope.</span>`}
    </div>`, sec);
  }

  function renderCalendar(sec) {
    const events = sec?.events || [];
    const views = sec?.views || ["month", "week", "day"];
    return sectionWrap("calendar", "Academic Calendar", `<div class="ex-cc305-cal">
      <div class="ex-cc305-cal-toggle">${views.map((v) =>
        `<button type="button" class="ex-cc305-cal-btn${sec.view === v ? " is-active" : ""}" data-cal-view="${escAttr(v)}">${esc(v)}</button>`
      ).join("")}</div>
      <ul class="ex-cc305-cal-events">${events.length ? events.map((e) =>
        `<li>${esc(e.title)} · ${esc(e.event_date || e.date || "")} · ${esc(e.event_type || "")}</li>`
      ).join("") : `<li class="small-note">No calendar events.</li>`}</ul>
    </div>`, sec);
  }

  function renderQuestionBank(sec) {
    return sectionWrap("question_bank_health", "Question Bank Health", `<div class="ex-cc305-stat-row">
      <article><strong>${fmtNum(sec?.total || 0)}</strong><span>Total</span></article>
      <article class="ex-cc305-stat--ok"><strong>${fmtNum(sec?.approved || 0)}</strong><span>Approved</span></article>
      <article class="ex-cc305-stat--warn"><strong>${fmtNum(sec?.draft || 0)}</strong><span>Draft</span></article>
      <article class="ex-cc305-stat--bad"><strong>${fmtNum(sec?.rejected || 0)}</strong><span>Rejected</span></article>
      <article><strong>${fmtNum(sec?.health_pct || 0)}%</strong><span>Health</span></article>
    </div>`, sec);
  }

  function renderSecurity(sec) {
    const logs = sec?.logs || [];
    return sectionWrap("security", "Security Monitor", `<div class="ex-cc305-stat-row">
      <article class="ex-cc305-stat--bad"><strong>${fmtNum(sec?.open_incidents || 0)}</strong><span>Open</span></article>
      ${logs.map((l) => `<article class="ex-cc305-chip ex-cc305-chip--${escAttr(l.severity || "medium")}">
        <strong>${esc(l.incident_type)}</strong><span>${esc(l.description || l.candidate_name || "")}</span>
      </article>`).join("") || `<span class="small-note">No open security logs.</span>`}
    </div>`, sec);
  }

  function renderCandidateReadiness(sec) {
    return sectionWrap("candidate_readiness", "Candidate Readiness", `<div class="ex-cc305-stat-row">
      <article><strong>${fmtNum(sec?.registered || 0)}</strong><span>Registered</span></article>
      <article><strong>${fmtNum(sec?.seated || 0)}</strong><span>Seated</span></article>
      <article><strong>${fmtNum(sec?.readiness_pct || 0)}%</strong><span>Ready</span></article>
    </div>`, sec);
  }

  function renderRoomSeating(sec) {
    return sectionWrap("room_seating", "Room & Seating", `<div class="ex-cc305-stat-row">
      <article><strong>${fmtNum(sec?.rooms || 0)}</strong><span>Rooms</span></article>
      <article><strong>${fmtNum(sec?.seats_assigned || 0)}</strong><span>Seats</span></article>
      <article><strong>${fmtNum(sec?.capacity_pct || 0)}%</strong><span>Capacity</span></article>
    </div>`, sec);
  }

  function renderInvigilation(sec) {
    return sectionWrap("invigilation", "Invigilation", `<div class="ex-cc305-stat-row">
      <article><strong>${fmtNum(sec?.assigned || 0)}</strong><span>Assigned</span></article>
      <article><strong>${fmtNum(sec?.active_sessions || 0)}</strong><span>Sessions</span></article>
      <article><strong>${fmtNum(sec?.coverage_pct || 0)}%</strong><span>Coverage</span></article>
    </div>`, sec);
  }

  function renderLiveMonitor(sec) {
    const sessions = sec?.sessions || [];
    return sectionWrap("live_monitor", "Live Exam Monitor", `<div class="ex-cc305-chip-row">
      ${sessions.length ? sessions.map((s) => `<article class="ex-cc305-chip ex-cc305-chip--live">
        <strong>${esc(s.session_name)}</strong>
        <span>${esc(s.grade || "")} · ${fmtNum(s.candidates_present || 0)}/${fmtNum(s.candidates_expected || 0)} · ${esc(s.status)}</span>
      </article>`).join("") : `<span class="small-note">No active sessions.</span>`}
    </div>`, sec);
  }

  function renderMarkingProgress(sec) {
    const bars = sec?.bars || [];
    return sectionWrap("marking_progress", "Marking Progress", `<div class="ex-cc305-progress-row">
      ${bars.map((b) => `<article class="ex-cc305-progress-item">
        <span>${esc(b.label)} ${fmtNum(b.pct)}%</span>
        <div class="ex-cc305-bar"><i style="width:${Math.min(100, Number(b.pct || 0))}%"></i></div>
      </article>`).join("")}
      <article class="ex-cc305-stat--warn"><strong>${fmtNum(sec?.pending || 0)}</strong><span>Pending</span></article>
    </div>`, sec);
  }

  function renderResultsProcessing(sec) {
    return sectionWrap("results_processing", "Results Processing", `<div class="ex-cc305-stat-row">
      <article class="ex-cc305-stat--ok"><strong>${fmtNum(sec?.released || 0)}</strong><span>Released</span></article>
      <article><strong>${fmtNum(sec?.pending_moderation || 0)}</strong><span>Moderation</span></article>
      <article><strong>${fmtNum(sec?.pending_verification || 0)}</strong><span>Verification</span></article>
      <article class="ex-cc305-stat--warn"><strong>${fmtNum(sec?.pending_release || 0)}</strong><span>Pending Release</span></article>
    </div>`, sec);
  }

  function renderCbcBands(sec) {
    const bands = sec?.bands || [];
    const colors = { EE: "ok", ME: "me", AE: "ae", BE: "warn", EM: "bad" };
    return sectionWrap("cbc_bands", "CBC Achievement Bands", `<div class="ex-cc305-cbc-row">
      ${bands.map((b) => `<article class="ex-cc305-cbc ex-cc305-cbc--${colors[b.band] || ""}">
        <strong>${esc(b.band)}</strong><span>${fmtNum(b.total || 0)}</span>
      </article>`).join("")}
    </div>`, sec);
  }

  function renderPerformance(sec) {
    return sectionWrap("performance_snapshot", "Performance Snapshot", `<div class="ex-cc305-stat-row">
      <article><strong>${esc(sec?.mean_score ?? 0)}%</strong><span>Mean</span></article>
      <article><strong>${fmtNum(sec?.total_marks || 0)}</strong><span>Records</span></article>
      <article><strong>${esc(sec?.top_subject || "—")}</strong><span>Top LA</span></article>
      <article><strong>${esc(sec?.weakest_subject || "—")}</strong><span>Weakest LA</span></article>
    </div>`, sec);
  }

  function renderAlerts(sec) {
    const alerts = sec?.alerts || [];
    return sectionWrap("alerts", `Alerts (${fmtNum(sec?.count || alerts.length)})`, `<div class="ex-cc305-alert-row">
      ${alerts.length ? alerts.map((a) => `<article class="ex-cc305-alert ex-cc305-alert--${escAttr(a.severity || "info")}"
        data-exam-engine-module="${escAttr(a.target_module || "operations-center")}" role="button" tabindex="0">
        <strong>${esc(a.title)}</strong><span>${esc(a.message || "")}</span>
      </article>`).join("") : `<span class="small-note">No open alerts.</span>`}
    </div>`, sec);
  }

  function renderQuickActions(sec) {
    const actions = sec?.actions || [];
    return sectionWrap("quick_actions", "Quick Actions", `<div class="ex-cc305-action-row">
      ${actions.map((a) => `<button type="button" class="ax-btn ax-btn--sm" data-exam-engine-module="${escAttr(a.module || "")}">${esc(a.label)}</button>`).join("")}
    </div>`, sec);
  }

  function renderSummary(sec) {
    const items = sec?.items || [];
    return sectionWrap("summary_row", "Executive Summary", `<div class="ex-cc305-summary-row">
      ${items.map((i) => `<article><strong>${esc(typeof i.value === "number" ? fmtNum(i.value) : i.value)}</strong><span>${esc(i.label)}</span></article>`).join("")}
    </div>`, sec);
  }

  function render(data = {}) {
    const s = data.sections || {};
    return `<div class="ex-cc305" id="examCommandCenterV2">
      <div class="ex-cc305-stack">
        ${renderHeader(s.header)}
        ${renderReadinessCircle(s.readiness_circle)}
        ${renderPipeline(s.pipeline)}
        ${renderKpiRow(s.kpi_row)}
        ${renderTeacherSubmissions(s.teacher_submissions)}
        ${renderApproval(s.approval_workflow)}
        ${renderUpcomingExams(s.upcoming_exams)}
        ${renderCalendar(s.calendar)}
        ${renderQuestionBank(s.question_bank_health)}
        ${renderSecurity(s.security)}
        ${renderCandidateReadiness(s.candidate_readiness)}
        ${renderRoomSeating(s.room_seating)}
        ${renderInvigilation(s.invigilation)}
        ${renderLiveMonitor(s.live_monitor)}
        ${renderMarkingProgress(s.marking_progress)}
        ${renderResultsProcessing(s.results_processing)}
        ${renderCbcBands(s.cbc_bands)}
        ${renderPerformance(s.performance_snapshot)}
        ${renderAlerts(s.alerts)}
        ${renderQuickActions(s.quick_actions)}
        ${renderSummary(s.summary_row)}
      </div>
    </div>`;
  }

  function wire(root, hooks = {}) {
    if (!root) return;
    const openModule = (mod) => {
      if (!mod) return;
      if (global.IMIS_EXAM_ENGINE?.routeSubmodule) void global.IMIS_EXAM_ENGINE.routeSubmodule(mod);
      else if (typeof global.openModule === "function") void global.openModule("system-cbc-editor", { examTab: mod });
    };
    root.querySelectorAll("[data-exam-engine-module]").forEach((el) => {
      if (el.dataset.exCc305Wired === "1") return;
      el.dataset.exCc305Wired = "1";
      const mod = el.getAttribute("data-exam-engine-module");
      if (el.tagName === "BUTTON" || el.getAttribute("role") === "button") {
        el.addEventListener("click", (e) => { e.stopPropagation(); openModule(mod); });
      } else {
        el.addEventListener("click", () => openModule(mod));
        el.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openModule(mod); }
        });
      }
    });
    root.querySelectorAll("[data-cc-action]").forEach((btn) => {
      if (btn.dataset.exCcActWired === "1") return;
      btn.dataset.exCcActWired = "1";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const action = btn.dataset.ccAction;
        const mod = btn.dataset.module;
        const api = btn.dataset.api;
        if (action === "open" || action === "drill" || action === "view") openModule(mod);
        else if (action === "refresh" && typeof hooks.onRefresh === "function") hooks.onRefresh();
        else if (action === "print") window.print();
        else if (action === "export" && api) window.open(`${api}${api.includes("?") ? "&" : "?"}format=csv`, "_blank");
      });
    });
    root.querySelectorAll(".ex-cc305-cal-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        root.querySelectorAll(".ex-cc305-cal-btn").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
      });
    });
  }

  global.IMIS_EXAM_COMMAND_CENTER = {
    version: REV,
    render,
    wire
  };
})(typeof window !== "undefined" ? window : globalThis);
