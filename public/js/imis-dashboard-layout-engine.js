/**
 * IMIS Dashboard Layout Engine — enterprise auto-grid, live lesson attendance, QA (rev270).
 */
(function (global) {
  const REV = "rev281";
  const LIVE_POLL_MS = 30000;
  const WIDGET_PRIORITY = ["alerts", "attendance", "academic", "finance", "discipline", "activities"];

  let livePollTimer = null;
  let liveEventSource = null;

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
      headers: token() ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  }

  function emptyState(title, hint) {
    return `<div class="dash-intel-empty-state dash-intel-empty-state--loading" data-dash-empty>
      <i class="fa-solid fa-chart-line dash-intel-empty-state__icon" aria-hidden="true"></i>
      <strong>${esc(title || "Loading")}</strong>
      <p>${esc(hint || "Loading chart data…")}</p>
    </div>`;
  }

  function dashboardGlobalRefreshBar() {
    return `<div class="dash-intel-global-refresh-bar">
      <button type="button" class="ax-btn ax-btn--refresh ax-btn--sm" data-dash-global-refresh title="Refresh all dashboard widgets">
        <i class="fa-solid fa-rotate" aria-hidden="true"></i> Refresh dashboard
      </button>
    </div>`;
  }

  function autoGrid(inner, extraClass = "") {
    const body = String(inner || "").trim();
    if (!body) return "";
    const cls = extraClass ? ` ${extraClass}` : "";
    return `<div class="dash-intel-auto-grid${cls}" data-dash-auto-grid>${body}</div>`;
  }

  function gridRow(cols, inner) {
    const body = String(inner || "").trim();
    if (!body) return "";
    const n = Math.min(4, Math.max(1, Number(cols) || 1));
    return `<div class="dash-intel-grid-row dash-intel-grid-row--${n}" data-cols="${n}">${body}</div>`;
  }

  function attendanceTone(pct) {
    const p = Number(pct || 0);
    if (p >= 85) return "ok";
    if (p >= 70) return "warn";
    return "crit";
  }

  function horizontalGradeBar(data = {}, stats = {}) {
    const demo = global.IMIS_DASHBOARD_DEMO;
    const scope = String(global.currentDashboardScope || "institution").toLowerCase();
    if (demo?.useDashboardDemoFill?.(stats, data) && scope === "enterprise") {
      data = { ...data, learnersByGrade: demo.demoLearnersByGrade?.() || data.learnersByGrade || [] };
      stats = {
        ...stats,
        totalLearners: Number(stats.totalLearners || 640),
        totalPresent: Number(stats.totalPresent || 538),
        totalTeachers: Number(stats.totalTeachers || 28),
        totalSupportStaff: Number(stats.totalSupportStaff || 12)
      };
    }
    const ladder = Array.isArray(global.INSTITUTION_GRADE_LADDER) && global.INSTITUTION_GRADE_LADDER.length
      ? global.INSTITUTION_GRADE_LADDER
      : ["PG", "PP1", "PP2", "G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8", "G9"];

    const gradeMap = new Map();
    (data.learnersByGrade || []).forEach((r) => {
      const grade = String(r.grade_label || r.grade || "").trim();
      if (!grade) return;
      const key = typeof global.normalizeGradeKey === "function"
        ? global.normalizeGradeKey(grade)
        : grade.toLowerCase().replace(/\s+/g, " ");
      gradeMap.set(key, {
        total: Number(r.total || 0),
        male: Number(r.male || r.boys || 0),
        female: Number(r.female || r.girls || 0),
        present: Number(r.present || 0),
        absent: Number(r.absent || 0)
      });
    });

    const totalLearners = Number(stats.totalLearners || 0);
    const totalPresent = Number(stats.totalPresent || 0);
    const defaultPct = totalLearners ? Math.round((totalPresent / totalLearners) * 100) : 0;

    const cards = ladder.map((grade) => {
      const key = typeof global.normalizeGradeKey === "function"
        ? global.normalizeGradeKey(grade)
        : grade.toLowerCase().replace(/\s+/g, " ");
      const g = gradeMap.get(key) || { total: 0, male: 0, female: 0, present: 0, absent: 0 };
      const total = g.total || g.male + g.female;
      const present = g.present || (total ? Math.round(total * defaultPct / 100) : 0);
      const absent = g.absent || Math.max(0, total - present);
      const pct = total ? Math.round((present / total) * 100) : 0;
      const tone = attendanceTone(pct);
      const short = grade.replace(/^Grade\s*/i, "G").replace(/\s+/g, "");
      return `<button type="button" class="dash-intel-grade-chip dash-intel-grade-chip--${tone}"
        data-grade-drill="${escAttr(grade)}" title="${escAttr(grade)}: ${pct}% attendance">
        <span class="dash-intel-grade-chip__label">${esc(short)}</span>
        <span class="dash-intel-grade-chip__total">${fmtNum(total)}</span>
        <span class="dash-intel-grade-chip__meta">M ${fmtNum(g.male)} · F ${fmtNum(g.female)}</span>
        <span class="dash-intel-grade-chip__att">✓${fmtNum(present)} ✗${fmtNum(absent)} · ${pct}%</span>
      </button>`;
    }).join("");

    return `<section class="dash-intel-chart-card dash-intel-chart-card--full dash-intel-chart-card--grade-bar" data-widget-priority="attendance" data-dash-open-module="admission">
      <header class="dash-intel-chart-card__head">
        <h4><i class="fa-solid fa-users-between-lines" aria-hidden="true"></i> Learners by Grade — Live Summary</h4>
      </header>
      <div class="dash-intel-grade-bar dash-intel-grade-bar--fit">${cards}</div>
    </section>`;
  }

  function liveLessonSummaryCards(summary = {}, compact = false) {
    const s = summary || {};
    const total = s.total ?? s.scheduled ?? ((Number(s.on_time || 0) + Number(s.late || 0) + Number(s.missed || 0)) || 0);
    const items = compact
      ? [
          { id: "total", label: "Total Lessons Today", value: total, tone: "cyan" },
          { id: "on-time", label: "On Time", value: s.on_time ?? s.completed ?? 0, tone: "green" },
          { id: "late", label: "Late", value: s.late ?? 0, tone: "amber" },
          { id: "missed", label: "Missed", value: s.missed ?? 0, tone: "red" }
        ]
      : [
          { id: "sched", label: "Lessons Scheduled", value: s.scheduled ?? total, tone: "cyan" },
          { id: "done", label: "Lessons Completed", value: s.completed ?? 0, tone: "green" },
          { id: "ongoing", label: "Lessons Ongoing", value: s.ongoing ?? 0, tone: "teal" },
          { id: "missed", label: "Lessons Missed", value: s.missed ?? 0, tone: "red" },
          { id: "late", label: "Late Lessons", value: s.late ?? 0, tone: "amber" },
          { id: "compliance", label: "Compliance %", value: `${s.compliance_pct ?? 0}%`, tone: "indigo" }
        ];
    return `<div class="dash-intel-live-summary dash-intel-live-summary--compact" data-live-lesson-summary>
      ${items.map((k) => `<article class="dash-intel-kpi dash-intel-kpi--compact dash-intel-kpi--${escAttr(k.tone)}" data-live-kpi="${escAttr(k.id)}">
        <span class="dash-intel-kpi__label">${esc(k.label)}</span>
        <strong class="dash-intel-kpi__value">${esc(String(k.value))}</strong>
      </article>`).join("")}
    </div>`;
  }

  function fullWidthRow(inner) {
    return String(inner || "").trim();
  }

  function demoLiveLessonsPayload() {
    const lessons = [
      { status_icon: "🟢", status_label: "On Time", status_tone: "green", time: "08:00 – 08:40", grade: "Grade 7", stream: "A", learning_area: "Mathematics", teacher: "Teacher Agnes M.", clock_in: "07:58", clock_out: "—", compliance_pct: 100 },
      { status_icon: "🟡", status_label: "Late", status_tone: "amber", time: "08:40 – 09:20", grade: "Grade 8", stream: "B", learning_area: "English", teacher: "Teacher Brian K.", clock_in: "08:52", clock_out: "—", compliance_pct: 70 },
      { status_icon: "🔴", status_label: "Not Attended", status_tone: "red", time: "09:20 – 10:00", grade: "Grade 9", stream: "—", learning_area: "Kiswahili", teacher: "Teacher Catherine W.", clock_in: "—", clock_out: "—", compliance_pct: 0 },
      { status_icon: "🟢", status_label: "On Time", status_tone: "green", time: "10:00 – 10:40", grade: "Grade 7", stream: "A", learning_area: "Pre-Technical Studies", teacher: "Teacher David O.", clock_in: "09:58", clock_out: "10:38", compliance_pct: 100 },
      { status_icon: "⏳", status_label: "Pending", status_tone: "cyan", time: "10:40 – 11:20", grade: "Grade 8", stream: "A", learning_area: "Science", teacher: "Teacher Elizabeth N.", clock_in: "—", clock_out: "—", compliance_pct: 0 }
    ];
    return {
      demo: true,
      day: "Monday",
      summary: { scheduled: 5, completed: 1, ongoing: 1, missed: 1, late: 1, compliance_pct: 54 },
      lessons
    };
  }

  function liveLessonAttendancePanel() {
    return `<section class="dash-intel-chart-card dash-intel-chart-card--full imis-live-lesson-board dash-intel-live-lessons dash-intel-live-lessons--command" data-chart-id="institution-live-lesson-board" data-widget-priority="attendance" data-live-lesson-panel data-dash-open-module="academic-lesson-clock">
      <header class="dash-intel-chart-card__head">
        <h4><i class="fa-solid fa-satellite-dish" aria-hidden="true"></i> Live Lesson Attendance Board</h4>
        <span class="dash-intel-chip dash-intel-chip--live" data-live-lesson-badge><i class="fa-solid fa-circle" aria-hidden="true"></i> Live</span>
      </header>
      <div data-live-lesson-summary-mount>${liveLessonSummaryCards({}, true)}</div>
      <div class="dash-intel-data-table-wrap dash-intel-data-table-wrap--live">
        <table class="dash-intel-data-table dash-intel-data-table--live">
          <thead><tr>
            <th>Grade</th><th>Stream</th><th>Learning Area</th><th>Teacher</th><th>Lesson Time</th>
            <th>Clock In</th><th>Clock Out</th><th>Status</th>
          </tr></thead>
          <tbody data-live-lesson-tbody>
            <tr><td colspan="8" class="dash-intel-empty-cell">Loading today's lessons…</td></tr>
          </tbody>
        </table>
      </div>
    </section>`;
  }

  function lessonStatusClass(tone) {
    if (tone === "green") return "imis-lesson-status--on-time";
    if (tone === "amber") return "imis-lesson-status--late";
    if (tone === "red") return "imis-lesson-status--missed";
    return "";
  }

  function lessonSortRank(tone) {
    if (tone === "red") return 0;
    if (tone === "amber") return 1;
    if (tone === "green") return 2;
    return 3;
  }

  function renderLiveLessonRow(row) {
    const tone = row.status_tone || "slate";
    const statusCls = lessonStatusClass(tone);
    return `<tr class="dash-intel-live-row dash-intel-live-row--${escAttr(tone)}" data-dash-open-module="management-staff-service">
      <td>${esc(row.grade || "—")}</td>
      <td>${esc(row.stream || "—")}</td>
      <td>${esc(row.learning_area || "—")}</td>
      <td>${esc(row.teacher || "—")}</td>
      <td>${esc(row.time || "—")}</td>
      <td>${esc(row.clock_in || "—")}</td>
      <td>${esc(row.clock_out || "—")}</td>
      <td class="${escAttr(statusCls)}"><span class="dash-intel-live-status">${esc(row.status_icon || "")} ${esc(row.status_label || "—")}</span></td>
    </tr>`;
  }

  function lessonAnalyticsRow() {
    const demo = global.IMIS_DASHBOARD_DEMO;
    const scope = String(global.currentDashboardScope || "institution").toLowerCase();
    const useDemo = scope === "enterprise" && demo?.useDashboardDemoFill?.();
    const heatmapHint = useDemo ? "" : emptyState("Lesson heatmap", "Loading…");
    const teacherHint = useDemo && demo.renderComplianceChips
      ? demo.renderComplianceChips(demo.demoTeacherCompliance?.() || [], true)
      : emptyState("Teacher compliance", "Loading…");
    const laHint = useDemo && demo.renderComplianceChips
      ? demo.renderComplianceChips((demo.demoLaCompliance?.() || []).map((r) => ({
          name: r.name,
          onPct: r.onPct,
          latePct: r.latePct,
          missPct: r.missPct
        })), true)
      : emptyState("Learning area compliance", "Loading…");
    return gridRow(3, `
      <section class="dash-intel-chart-card dash-intel-chart-card--lesson-trio" data-chart-id="inst-lesson-heatmap" data-widget-priority="attendance">
        <header class="dash-intel-chart-card__head"><h4>Lesson Attendance Heatmap</h4></header>
        <div class="dash-intel-chart-wrap dash-intel-chart-wrap--lesson-trio" data-lesson-heatmap-host>${heatmapHint}</div>
      </section>
      <section class="dash-intel-chart-card dash-intel-chart-card--lesson-trio" data-chart-id="inst-teacher-compliance" data-widget-priority="attendance">
        <header class="dash-intel-chart-card__head"><h4>Teacher Compliance Ranking</h4></header>
        <div data-teacher-compliance-host class="dash-intel-compliance-host dash-intel-compliance-host--teachers dash-intel-compliance-host--trio">${teacherHint}</div>
      </section>
      <section class="dash-intel-chart-card dash-intel-chart-card--lesson-trio" data-chart-id="inst-la-compliance" data-widget-priority="academic">
        <header class="dash-intel-chart-card__head"><h4>Learning Area Compliance</h4></header>
        <div data-la-compliance-host class="dash-intel-compliance-host dash-intel-compliance-host--la dash-intel-compliance-host--trio">${laHint}</div>
      </section>
    `);
  }

  function liveLessonAnalyticsRow() {
    return `${liveLessonAttendancePanel()}${lessonAnalyticsRow()}`;
  }

  function wrapChartsSection(inner) {
    return String(inner || "").trim();
  }

  function patchLiveLessonPanel(root, payload = {}) {
    if (!root) return;
    const panel = root.querySelector("[data-live-lesson-panel]");
    if (!panel) return;

    const summaryMount = panel.querySelector("[data-live-lesson-summary-mount]");
    if (summaryMount) summaryMount.innerHTML = liveLessonSummaryCards(payload.summary);

    const tbody = panel.querySelector("[data-live-lesson-tbody]");
    let lessons = Array.isArray(payload.lessons) ? payload.lessons : [];
    if (!lessons.length && global.IMIS_DASHBOARD_DEMO?.useDashboardDemoFill?.()) {
      const demoPayload = global.IMIS_DASHBOARD_DEMO.demoLiveLessonsPayload?.() || demoLiveLessonsPayload();
      lessons = demoPayload.lessons || [];
    }
    lessons = [...lessons].sort((a, b) => lessonSortRank(a.status_tone) - lessonSortRank(b.status_tone));
    if (tbody) {
      tbody.innerHTML = lessons.length
        ? lessons.map((row) => renderLiveLessonRow(row)).join("")
        : `<tr><td colspan="8" class="dash-intel-empty-cell">No lessons scheduled for ${esc(payload.day || "today")}.</td></tr>`;
    }
    if (summaryMount && payload.summary) {
      summaryMount.innerHTML = liveLessonSummaryCards(payload.summary, true);
    }

    patchComplianceLists(root, lessons);
  }

  function patchComplianceLists(root, lessons = []) {
    const byTeacher = new Map();
    const byLa = new Map();
    lessons.forEach((row) => {
      const t = String(row.teacher || "—");
      const la = String(row.learning_area || "—");
      if (!byTeacher.has(t)) byTeacher.set(t, { on: 0, late: 0, miss: 0, n: 0 });
      if (!byLa.has(la)) byLa.set(la, { on: 0, late: 0, miss: 0, n: 0 });
      const tb = byTeacher.get(t);
      const lb = byLa.get(la);
      tb.n += 1;
      lb.n += 1;
      if (row.status_tone === "green") { tb.on += 1; lb.on += 1; }
      else if (row.status_tone === "amber") { tb.late += 1; lb.late += 1; }
      else if (row.status_tone === "red") { tb.miss += 1; lb.miss += 1; }
    });

    const rankHtml = (map, horizontal = false) => {
      const rows = Array.from(map.entries()).map(([name, s]) => {
        const onPct = s.n ? Math.round((s.on / s.n) * 100) : 0;
        return { name, onPct, latePct: s.n ? Math.round((s.late / s.n) * 100) : 0, missPct: s.n ? Math.round((s.miss / s.n) * 100) : 0 };
      }).sort((a, b) => b.onPct - a.onPct);
      if (!rows.length) return emptyState("No data", "No lesson clock data for selected period.");
      const tone = (pct) => (pct >= 85 ? "ok" : pct >= 70 ? "warn" : "crit");
      const cls = horizontal ? "dash-intel-compliance-strip dash-intel-compliance-strip--scroll" : "dash-intel-rank-list__ol";
      if (horizontal) {
        return `<div class="${cls}">${rows.slice(0, 16).map((r) =>
          `<span class="dash-intel-compliance-chip dash-intel-compliance-chip--${tone(r.onPct)}"><strong>${esc(r.name)}</strong><em>On ${r.onPct}% · Late ${r.latePct}% · Miss ${r.missPct}%</em></span>`
        ).join("")}</div>`;
      }
      return `<ol class="${cls}">${rows.slice(0, 12).map((r) =>
        `<li><strong>${esc(r.name)}</strong><span>On ${r.onPct}% · Late ${r.latePct}% · Missed ${r.missPct}%</span></li>`
      ).join("")}</ol>`;
    };

    const tHost = root.querySelector("[data-teacher-compliance-host]");
    const laHost = root.querySelector("[data-la-compliance-host]");
    if (tHost) tHost.innerHTML = rankHtml(byTeacher, true);
    if (laHost) laHost.innerHTML = rankHtml(byLa, true);
  }

  async function fetchLiveLessons(institutionId) {
    const inst = Number(institutionId || global.dashboardSummaryInstitutionId || 0) || "";
    return apiGet(`/api/lesson-clock/today?institution_id=${inst}`);
  }

  function stopLiveLessonStream() {
    if (livePollTimer) {
      clearInterval(livePollTimer);
      livePollTimer = null;
    }
    if (liveEventSource) {
      liveEventSource.close();
      liveEventSource = null;
    }
  }

  function wireLiveLessonStream(root, scope) {
    if (!root?.querySelector("[data-live-lesson-panel]")) return;
    if (!["institution", "principal", "enterprise", "tsc", "teacher"].includes(scope)) return;

    stopLiveLessonStream();
    const inst = Number(global.dashboardSummaryInstitutionId || 0) || "";

    const canDemo = global.IMIS_DASHBOARD_DEMO?.useDashboardDemoFill?.() === true;
    const demoPayload = () => global.IMIS_DASHBOARD_DEMO?.demoLiveLessonsPayload?.() || demoLiveLessonsPayload();

    if (canDemo) patchLiveLessonPanel(root, demoPayload());

    const refresh = () => {
      fetchLiveLessons(inst)
        .then((payload) => {
          const lessons = Array.isArray(payload?.lessons) ? payload.lessons : [];
          if (lessons.length) {
            patchLiveLessonPanel(root, payload);
            return;
          }
          if (canDemo) patchLiveLessonPanel(root, demoPayload());
        })
        .catch(() => {
          if (canDemo) patchLiveLessonPanel(root, demoPayload());
        });
    };

    refresh();

    if (typeof EventSource !== "undefined" && token() && inst) {
      try {
        liveEventSource = new EventSource(`/api/lesson-clock/stream?institution_id=${inst}&token=${encodeURIComponent(token())}`);
        liveEventSource.onmessage = (ev) => {
          try { patchLiveLessonPanel(root, JSON.parse(ev.data)); } catch (_) { /* noop */ }
        };
        liveEventSource.onerror = () => {
          liveEventSource?.close();
          liveEventSource = null;
        };
      } catch (_) { /* stream unavailable */ }
    }
  }

  function applySmartChartSizing(_root) {
    /* rev269: fixed chart heights — no ResizeObserver to prevent enlarge/retract flicker */
  }

  function showEmptyCharts(root) {
    if (global.IMIS_DASHBOARD_DEMO?.useDashboardDemoFill?.()) return;
    root?.querySelectorAll("[data-chart-id] canvas").forEach((canvas) => {
      if (canvas.dataset.intelChartPainted === "1") return;
      const card = canvas.closest("[data-chart-id]");
      const wrap = canvas.closest(".dash-intel-chart-wrap");
      if (!wrap || wrap.querySelector("[data-dash-empty]")) return;
      const title = card?.querySelector("h4")?.textContent || "Chart";
      wrap.innerHTML = emptyState(title, "No data available for selected period.");
    });
  }

  function validateDashboardLayout(root) {
    if (!root) return { ok: true, issues: [] };
    const issues = [];
    const panel = root.querySelector(".dash-intel-command-center") || root;
    const rect = panel.getBoundingClientRect();
    const cards = panel.querySelectorAll(".dash-intel-chart-card, .dash-intel-kpi");

    cards.forEach((card, i) => {
      const r = card.getBoundingClientRect();
      if (r.width < 40 || r.height < 24) issues.push(`Widget ${i + 1} may be hidden or collapsed.`);
      cards.forEach((other, j) => {
        if (j <= i) return;
        const o = other.getBoundingClientRect();
        const overlap = !(r.right <= o.left || r.left >= o.right || r.bottom <= o.top || r.top >= o.bottom);
        if (overlap && Math.abs(r.top - o.top) < 8 && Math.abs(r.left - o.left) < 8) {
          issues.push(`Possible overlap between widgets ${i + 1} and ${j + 1}.`);
        }
      });
    });

    const emptyRatio = 1 - Math.min(1, (cards.length * 120 * 200) / Math.max(1, rect.width * rect.height));
    if (emptyRatio > 0.15 && cards.length < 4) {
      issues.push("Dashboard may have excess unused space (>15%).");
    }

    return { ok: issues.length === 0, issues };
  }

  function wireLayoutEngine(root, scope, intel = {}) {
    if (!root) return;
    root.querySelectorAll("[data-dash-global-refresh]").forEach((btn) => {
      if (btn.dataset.dashGlobalRefreshWired === "1") return;
      btn.dataset.dashGlobalRefreshWired = "1";
      btn.addEventListener("click", () => {
        const activeScope = scope || global.resolveActiveDashboardScope?.() || "institution";
        if (typeof global.loadDashboard === "function") void global.loadDashboard({ scope: activeScope, silent: false });
      });
    });
    root.querySelectorAll("[data-grade-drill]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const grade = btn.getAttribute("data-grade-drill");
        if (typeof global.openModule === "function") void global.openModule("admission", { admissionFocus: "register", gradeFilter: grade });
      });
    });
    wireLiveLessonStream(root, scope);
    const patchIntel = Object.keys(intel || {}).length
      ? intel
      : (global.IMIS_DASHBOARD_DEMO?.useDashboardDemoFill?.()
        ? global.IMIS_DASHBOARD_DEMO.mergeDemoIntel({}, {}, {})
        : {});
    global.IMIS_DASHBOARD_DEMO?.applyDemoPatches?.(root, patchIntel);
    const qa = validateDashboardLayout(root);
    if (!qa.ok && global.console?.debug) console.debug("[IMIS Dashboard QA]", qa.issues);
  }

  function enhancePaintCharts(root, chartMap, paintFn) {
    if (typeof paintFn === "function") {
      paintFn(root, chartMap, {
        onComplete: () => showEmptyCharts(root)
      });
    } else {
      showEmptyCharts(root);
    }
    global.IMIS_DASHBOARD_DEMO?.applyDemoPatches?.(root, chartMap);
  }

  global.IMIS_DASHBOARD_LAYOUT_ENGINE = {
    version: REV,
    REV,
    WIDGET_PRIORITY,
    autoGrid,
    fullWidthRow,
    demoLiveLessonsPayload,
    wrapChartsSection,
    horizontalGradeBar,
    liveLessonAttendancePanel,
    liveLessonAnalyticsRow,
    lessonAnalyticsRow,
    liveLessonSummaryCards,
    dashboardGlobalRefreshBar,
    emptyState,
    patchLiveLessonPanel,
    wireLiveLessonStream,
    stopLiveLessonStream,
    applySmartChartSizing,
    showEmptyCharts,
    validateDashboardLayout,
    wireLayoutEngine,
    enhancePaintCharts,
    fetchLiveLessons
  };
})(typeof window !== "undefined" ? window : globalThis);
