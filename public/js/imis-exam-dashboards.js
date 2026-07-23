/**
 * IMIS Exam dashboard renderers — horizontal Rev 300 layout (Phase 1).
 */
(function (global) {
  const REV = "rev300";

  const DASHBOARD_TABS = new Set([
    "dashboard",
    "exam-command-center",
    "command-center",
    "operations-center",
    "dashboard-integration",
    "outcome-engine",
    "cbc-competency-dashboard",
    "examination-analytics-dashboard",
    "analytics-overview",
    "assessment-analytics-dashboard",
    "compliance",
    "compliance-dashboard",
    "lifecycle",
    "lifecycle-dashboard"
  ]);

  const TAB_ALIASES = {
    "command-center": "exam-command-center",
    "analytics-overview": "examination-analytics-dashboard",
    "compliance-dashboard": "compliance",
    "lifecycle-dashboard": "lifecycle"
  };

  function LK() {
    return global.IMIS_EXAM_LAYOUT_KIT || {};
  }

  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  async function apiGet(path) {
    if (typeof request === "function") return request(path);
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  }

  function instQuery() {
    const inst = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
    return inst ? `?institution_id=${inst}` : "";
  }

  async function fetchKpis() {
    try {
      return await apiGet(`/api/exam-engine/dashboard/kpis${instQuery()}`);
    } catch (_) {
      return LK().EXAM_DEMO_STATS || {};
    }
  }

  async function fetchPipeline() {
    try {
      return await apiGet(`/api/exam-engine/dashboard/pipeline${instQuery()}`);
    } catch (_) {
      return { stages: [] };
    }
  }

  async function fetchCommandCenter() {
    try {
      return await apiGet(`/api/exam-engine/dashboard/command-center${instQuery()}`);
    } catch (_) {
      return {};
    }
  }

  function renderPipelineGrid(stages = []) {
    const kit = LK();
    const cols = ["Pipeline Stage", "Count", "Status", "Action"];
    const rows = (stages.length ? stages : [
      { stage: "Exam Registration", count: "142 candidates", status: "✅ Open", action: "Open →" },
      { stage: "Exam Generation", count: "67 exams", status: "🟡 8 pending", action: "Review →" },
      { stage: "Mark Entry", count: "23 batches", status: "🔴 Pending", action: "Enter Marks →" },
      { stage: "Moderation", count: "12 batches", status: "🟡 In progress", action: "Moderate →" },
      { stage: "Verification", count: "6 batches", status: "✅ Verified", action: "Release →" },
      { stage: "Results Released", count: "4 batches", status: "✅ Published", action: "View →" }
    ]).map((s) => [esc(s.stage), esc(s.count), esc(s.status), `<button type="button" class="ex-btn-sm">${esc(s.action)}</button>`]);
    return kit.buildExTable ? kit.buildExTable(cols, rows) : "";
  }

  function renderMainDashboard(stats, pipeline) {
    const kit = LK();
    const s = stats || kit.EXAM_DEMO_STATS || {};
    const kpiStrip = kit.buildExKpiStrip([
      { label: "Total Exams", value: s.totalExams, accent: "#F5A623", delta: `▲ ${s.examsDelta || "12%"} this term` },
      { label: "Pending Approval", value: s.pendingApproval, accent: "#B91C1C", delta: "🔴 Needs action" },
      { label: "Pending Marking", value: s.pendingMarking, accent: "#D97706", delta: "🟡 Urgent" },
      { label: "Released Results", value: s.releasedResults, accent: "#16A34A", delta: `▲ ${s.releasedDelta || "5"}` },
      { label: "CBC Complete", value: `${s.cbcCompletion || 78}%`, accent: "#0891B2", delta: `▲ ${s.cbcDelta || "3"}%` },
      { label: "At-Risk Learners", value: s.atRisk, accent: "#B91C1C", delta: "⚠ Intervention needed" },
      { label: "Upcoming Exams", value: s.upcomingExams, accent: "#7C3AED", delta: "📅 This week" },
      { label: "Verified Today", value: s.verifiedToday, accent: "#16A34A", delta: "✅ Done" }
    ]);
    const chartRow = kit.buildExChartRow([
      { title: "📈 Performance Trend", accent: "#F5A623", canvasId: "ex-dash-trend" },
      { title: "🍩 Exam Status", accent: "#0D5E6E", canvasId: "ex-dash-donut" },
      { title: "📊 CBC Bands", accent: "#0891B2", canvasId: "ex-dash-cbc" },
      { title: "⏱ Pipeline", accent: "#7C3AED", canvasId: null, badge: { text: "Live", cls: "ex-badge-live" } }
    ]);
    const panelRow = `<div class="ex-panel-row">
      <div>${renderPipelineGrid(pipeline?.stages)}</div>
      <div>${kit.buildExApprovalChain ? kit.buildExApprovalChain() : ""}</div>
    </div>`;
    return kit.buildExModuleShell({ kpiStrip, chartRow, panelRow });
  }

  function renderCommandCenter(cc, stats) {
    const kit = LK();
    const s = stats || kit.EXAM_DEMO_STATS || {};
    const data = cc || {};
    const kpiStrip = kit.buildExKpiStrip([
      { label: "HoD Sign-off", value: data.pendingHod ?? 8, accent: "#B45309", delta: "Pending review" },
      { label: "Deputy Sign-off", value: data.pendingDeputy ?? 4, accent: "#D97706", delta: "Awaiting" },
      { label: "Principal Sign-off", value: data.pendingPrincipal ?? 6, accent: "#B91C1C", delta: "Action required" },
      { label: "Exams Today", value: data.examsToday ?? 3, accent: "#0D5E6E", delta: "In progress" },
      { label: "Marks Overdue", value: data.marksOverdue ?? 5, accent: "#B91C1C", delta: "🔴 Overdue" },
      { label: "At-Risk Learners", value: s.atRisk ?? 14, accent: "#7C3AED", delta: "Intervention" }
    ]);
    const actionBar = kit.buildExActionBar([
      { id: "release-results", label: "Release Results" },
      { id: "approve-exams", label: "Approve Exams" },
      { id: "send-sms", label: "Send SMS to Parents" },
      { id: "merit-list", label: "Generate Provisional Merit List" }
    ]);
    const chartRow = kit.buildExChartRow([
      { title: "Approval Queues", accent: "#F5A623" },
      { title: "Exam Status", accent: "#0D5E6E" },
      { title: "Alerts", accent: "#B91C1C" },
      { title: "Quick Actions", accent: "#16A34A" }
    ]);
    return kit.buildExModuleShell({
      kpiStrip,
      approvalChain: kit.buildExApprovalChain(data.approvalChain),
      chartRow,
      actionBar,
      table: renderPipelineGrid(data.queues || [])
    });
  }

  function renderOperationsCenter(data) {
    const kit = LK();
    const d = data || {};
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "Active Sessions", value: d.activeSessions ?? 3, accent: "#0D5E6E" },
        { label: "Open Incidents", value: d.openIncidents ?? 2, accent: "#B91C1C" },
        { label: "Rooms Assigned", value: d.roomsAssigned ?? 12, accent: "#F5A623" },
        { label: "Invigilators On Duty", value: d.invigilatorsOnDuty ?? 8, accent: "#16A34A" },
        { label: "Candidates Seated", value: d.candidatesSeated ?? 142, accent: "#0891B2" },
        { label: "Sessions Completed", value: d.sessionsCompleted ?? 6, accent: "#334155" }
      ]),
      chartRow: kit.buildExChartRow([
        { title: "Session Control", accent: "#0D5E6E" },
        { title: "Room Utilisation", accent: "#F5A623" },
        { title: "Incident Log", accent: "#B91C1C" },
        { title: "Duty Roster", accent: "#16A34A" }
      ]),
      filterRow: kit.buildExFilterRow(),
      table: kit.buildExTable(
        ["Session", "Grade", "Status", "Candidates", "Action"],
        (d.sessions || [
          { session: "End Term T2 G7 Maths", grade: "Grade 7", status: "🟢 In Progress", candidates: "78/78", action: "View" },
          { session: "End Term T2 G8 English", grade: "Grade 8", status: "⏳ Scheduled", candidates: "65/65", action: "Open" }
        ]).map((r) => [esc(r.session), esc(r.grade), esc(r.status), esc(r.candidates), `<button type="button" class="ex-btn-sm">${esc(r.action)}</button>`])
      )
    });
  }

  function renderDashboardIntegration(data) {
    const kit = LK();
    const d = data || {};
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "Widgets Live", value: d.widgetsLive ?? 12, accent: "#16A34A" },
        { label: "API Endpoints", value: d.apiEndpoints ?? 48, accent: "#0D5E6E" },
        { label: "Sync Status", value: d.syncStatus ?? "OK", accent: "#F5A623" },
        { label: "Last Refresh", value: d.lastRefresh ?? "2m ago", accent: "#64748B" },
        { label: "Portal Feeds", value: d.portalFeeds ?? 4, accent: "#0891B2" },
        { label: "Errors", value: d.errors ?? 0, accent: "#B91C1C", delta: d.errors ? "Check logs" : "✅ Clear" }
      ]),
      chartRow: kit.buildExChartRow([
        { title: "Widget Registry", accent: "#F5A623" },
        { title: "API Health", accent: "#16A34A" },
        { title: "Data Sync", accent: "#0D5E6E" },
        { title: "Portal Integration", accent: "#6366F1" }
      ]),
      table: kit.buildExTable(
        ["Widget", "Source", "Status", "Refresh"],
        (d.widgets || [
          { widget: "Exam KPIs", source: "/dashboard/kpis", status: "✅ Live", refresh: "30s" },
          { widget: "Pipeline", source: "/dashboard/pipeline", status: "✅ Live", refresh: "60s" }
        ]).map((w) => [esc(w.widget), esc(w.source), esc(w.status), esc(w.refresh)])
      )
    });
  }

  function renderAnalyticsOverview(stats) {
    const kit = LK();
    const s = stats || kit.EXAM_DEMO_STATS || {};
    const gd = s.gradeDistribution || { A: 12, B: 28, C: 38, D: 16, E: 6 };
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "Mean Score", value: s.meanScore ?? "72.4", accent: "#F5A623", delta: "T2 current" },
        { label: "Grade A", value: `${gd.A}%`, accent: "#16A34A" },
        { label: "Grade B", value: `${gd.B}%`, accent: "#0D5E6E" },
        { label: "Grade C", value: `${gd.C}%`, accent: "#0891B2" },
        { label: "Grade D", value: `${gd.D}%`, accent: "#D97706" },
        { label: "Grade E", value: `${gd.E}%`, accent: "#B91C1C" }
      ]),
      chartRow: kit.buildExChartRow([
        { title: "Mean Score Trend", accent: "#F5A623", canvasId: "ex-analytics-trend" },
        { title: "Grade Distribution", accent: "#0D5E6E", canvasId: "ex-analytics-grade" },
        { title: "Stream Comparison", accent: "#0891B2", canvasId: "ex-analytics-stream" },
        { title: "Term Trend", accent: "#7C3AED", canvasId: "ex-analytics-term" }
      ]),
      filterRow: kit.buildExFilterRow()
    });
  }

  function renderAchievementLevels(stats) {
    const kit = LK();
    const bands = (stats || kit.EXAM_DEMO_STATS || {}).cbcBands || { EE: 16.6, ME: 45.2, AE: 23.7, BE: 11.4, EM: 4.0 };
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "EE — Exceeds", value: "142", accent: "#16A34A", delta: `${bands.EE}% of cohort` },
        { label: "ME — Meets", value: "387", accent: "#0D5E6E", delta: `${bands.ME}% of cohort` },
        { label: "AE — Approaches", value: "203", accent: "#0891B2", delta: `${bands.AE}% of cohort` },
        { label: "BE — Below", value: "98", accent: "#D97706", delta: `${bands.BE}% of cohort` },
        { label: "EM — Emerging", value: "34", accent: "#B91C1C", delta: `${bands.EM}% of cohort` },
        { label: "Configuration", value: "Bands", accent: "#64748B", delta: "No overlaps" }
      ]),
      chartRow: kit.buildExChartRow([
        { title: "Band Distribution", accent: "#16A34A" },
        { title: "Term-on-Term", accent: "#F5A623" },
        { title: "Intervention Queue", accent: "#B91C1C" },
        { title: "Band Config", accent: "#0D5E6E" }
      ]),
      actionBar: kit.buildExActionBar([{ id: "configure-bands", label: "Configure Bands" }])
    });
  }

  function renderCbcCompetency(stats) {
    const kit = LK();
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "Competency Coverage", value: "847 / 1,200", accent: "#0891B2", delta: "70.6% total" },
        { label: "Strands Assessed", value: "143 / 180", accent: "#0D5E6E", delta: "79.4% of strands" },
        { label: "Pending Assessment", value: stats?.pendingAssessment ?? 353, accent: "#D97706", delta: "Needs action" },
        { label: "Mastery Rate", value: "72.4%", accent: "#16A34A", delta: "Grade 7 average" },
        { label: "At-Risk Learners", value: stats?.atRisk ?? 34, accent: "#B91C1C", delta: "Below AE threshold" },
        { label: "Evidence Uploaded", value: "2,841", accent: "#6366F1", delta: "Portfolio evidence" }
      ]),
      chartRow: kit.buildExChartRow([
        { title: "Coverage by LA", accent: "#0891B2" },
        { title: "Strand Heatmap", accent: "#0D5E6E" },
        { title: "Mastery Trend", accent: "#16A34A" },
        { title: "Evidence Vault", accent: "#6366F1" }
      ]),
      filterRow: kit.buildExFilterRow()
    });
  }

  function renderAssessmentAnalytics(stats) {
    const kit = LK();
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "CATs Completed", value: stats?.catsCompleted ?? 48, accent: "#F5A623" },
        { label: "Homework Submitted", value: stats?.homeworkSubmitted ?? 1240, accent: "#0D5E6E" },
        { label: "Projects Due", value: stats?.projectsDue ?? 12, accent: "#D97706" },
        { label: "Oral Assessments", value: stats?.oralAssessments ?? 8, accent: "#6366F1" },
        { label: "CA Mean", value: stats?.caMean ?? "68.2%", accent: "#16A34A" },
        { label: "Pending Entry", value: stats?.pendingCaEntry ?? 23, accent: "#B91C1C", delta: "Teachers action" }
      ]),
      chartRow: kit.buildExChartRow([
        { title: "CAT Trend", accent: "#F5A623" },
        { title: "Homework Completion", accent: "#0D5E6E" },
        { title: "Project Progress", accent: "#0891B2" },
        { title: "CA Weight Matrix", accent: "#7C3AED" }
      ]),
      filterRow: kit.buildExFilterRow()
    });
  }

  function renderComplianceDashboard(data) {
    const kit = LK();
    const d = data || {};
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "Compliance Score", value: d.score ?? "94%", accent: "#16A34A" },
        { label: "Open Issues", value: d.openIssues ?? 3, accent: "#B91C1C" },
        { label: "Audits Passed", value: d.auditsPassed ?? 12, accent: "#0D5E6E" },
        { label: "Policies Active", value: d.policiesActive ?? 18, accent: "#F5A623" },
        { label: "KNEC Alignment", value: d.knecAlignment ?? "✅", accent: "#0891B2" },
        { label: "CBC Alignment", value: d.cbcAlignment ?? "✅", accent: "#6366F1" }
      ]),
      chartRow: kit.buildExChartRow([
        { title: "Compliance Trend", accent: "#16A34A" },
        { title: "Issue Categories", accent: "#B91C1C" },
        { title: "Audit Timeline", accent: "#0D5E6E" },
        { title: "Policy Coverage", accent: "#F5A623" }
      ]),
      filterRow: kit.buildExFilterRow(),
      table: kit.buildExTable(
        ["Check", "Status", "Last Review", "Action"],
        (d.checks || [
          { check: "Mark entry deadlines", status: "✅ Compliant", review: "Jun 2026", action: "View" },
          { check: "Results release gate", status: "🟡 Warning", review: "Jun 2026", action: "Review" }
        ]).map((r) => [esc(r.check), esc(r.status), esc(r.review), esc(r.action)])
      )
    });
  }

  function renderLifecycleDashboard(data) {
    const kit = LK();
    const d = data || {};
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "Draft", value: d.draft ?? 23, accent: "#64748B" },
        { label: "In Review", value: d.inReview ?? 12, accent: "#D97706" },
        { label: "Approved", value: d.approved ?? 45, accent: "#16A34A" },
        { label: "Published", value: d.published ?? 67, accent: "#0D5E6E" },
        { label: "Archived", value: d.archived ?? 8, accent: "#334155" },
        { label: "Avg Cycle Days", value: d.avgCycleDays ?? 4.2, accent: "#F5A623" }
      ]),
      chartRow: kit.buildExChartRow([
        { title: "Lifecycle Funnel", accent: "#0D5E6E" },
        { title: "Stage Duration", accent: "#F5A623" },
        { title: "Bottlenecks", accent: "#B91C1C" },
        { title: "Recovery Queue", accent: "#6366F1" }
      ]),
      filterRow: kit.buildExFilterRow(),
      table: kit.buildExTable(
        ["Record", "Stage", "Owner", "Updated"],
        (d.records || [
          { record: "End Term T2 G7 Maths", stage: "Moderation", owner: "HoD Sciences", updated: "Today" },
          { record: "CAT 3 G8 English", stage: "Draft", owner: "Ms. Wanjiku", updated: "Yesterday" }
        ]).map((r) => [esc(r.record), esc(r.stage), esc(r.owner), esc(r.updated)])
      )
    });
  }

  function normalizeTabKey(tabKey) {
    const raw = String(tabKey || "dashboard").trim().toLowerCase();
    return TAB_ALIASES[raw] || raw;
  }

  async function renderDashboard(container, tabKey) {
    const tab = normalizeTabKey(tabKey);
    const [stats, pipeline, commandCenter] = await Promise.all([
      fetchKpis(),
      fetchPipeline(),
      tab === "exam-command-center" ? fetchCommandCenter() : Promise.resolve({})
    ]);

    const renderers = {
      dashboard: () => renderMainDashboard(stats, pipeline),
      "exam-command-center": () => renderCommandCenter(commandCenter, stats),
      "operations-center": () => renderOperationsCenter(commandCenter.operations || stats),
      "dashboard-integration": () => renderDashboardIntegration(commandCenter.integration || stats),
      "outcome-engine": () => renderAchievementLevels(stats),
      "cbc-competency-dashboard": () => renderCbcCompetency(stats),
      "examination-analytics-dashboard": () => renderAnalyticsOverview(stats),
      "assessment-analytics-dashboard": () => renderAssessmentAnalytics(stats),
      compliance: () => renderComplianceDashboard(stats.compliance || {}),
      lifecycle: () => renderLifecycleDashboard(stats.lifecycle || {})
    };

    const render = renderers[tab] || renderers.dashboard;
    container.innerHTML = render();
  }

  async function wireDashboard(container, tabKey) {
    if (!container) return;
    const tab = normalizeTabKey(tabKey);
    container.innerHTML = `<div class="ex-dash-loading">Loading dashboard…</div>`;
    try {
      await renderDashboard(container, tab);
      container.querySelector("[data-ex-dash-refresh]")?.addEventListener("click", () => {
        void wireDashboard(container, tab);
      });
    } catch (err) {
      container.innerHTML = `<div class="ex-dash-error">${esc(err.message || "Dashboard failed to load")} <button type="button" class="ex-btn-sm" data-ex-dash-refresh">Retry</button></div>`;
      container.querySelector("[data-ex-dash-refresh]")?.addEventListener("click", () => {
        void wireDashboard(container, tab);
      });
    }
  }

  global.IMIS_EXAM_DASHBOARDS = {
    REV,
    DASHBOARD_TABS,
    renderMainDashboard,
    renderCommandCenter,
    renderOperationsCenter,
    renderDashboardIntegration,
    renderAnalyticsOverview,
    renderAchievementLevels,
    renderCbcCompetency,
    renderAssessmentAnalytics,
    renderComplianceDashboard,
    renderLifecycleDashboard,
    renderDashboard,
    wireDashboard,
    normalizeTabKey
  };
})(typeof window !== "undefined" ? window : globalThis);
