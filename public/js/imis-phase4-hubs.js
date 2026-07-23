/**
 * IMIS Phase 4 — Primary dashboard hub depth (Finance, HR, Teacher, Parent, BOM).
 * National Scale spec: entities feed widgets into primary dashboards only.
 */
(function (global) {
  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function fmtNum(n) {
    if (typeof formatNumber === "function") return formatNumber(n);
    const v = Number(n);
    if (Number.isNaN(v)) return String(n ?? "—");
    return v.toLocaleString();
  }

  async function apiGet(path) {
    if (typeof request === "function") return request(path);
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) throw new Error("Request failed");
    return res.json();
  }

  async function fetchHubSummary(hubKey = "") {
    if (global.dashboardSummaryCache?.data) return global.dashboardSummaryCache.data;
    try {
      const inst = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
      const scope = String(hubKey || global.currentDashboardScope || "institution").trim() || "institution";
      const params = new URLSearchParams({ scope });
      if (inst) params.set("institution_id", String(inst));
      return await apiGet(`/api/dashboard/summary?${params.toString()}`);
    } catch (_) {
      return null;
    }
  }

  function meanScoreFromData(data) {
    const grades = data?.gradeExamPerformance?.grades || [];
    const scores = grades.map((g) => Number(g.currentMeanScore || g.meanScore || 0)).filter((v) => v > 0);
    if (!scores.length) return null;
    return (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1);
  }

  function buildHubKpis(hubKey, data) {
    const stats = data?.stats || {};
    const fee = data?.feeCollectionSummary || {};
    const fin = data?.financeSessionSync || {};
    const mean = meanScoreFromData(data);

    if (hubKey === "finance") {
      return [
        { tone: "green", label: "Expected (year)", value: fmtNum(fee.yearExpected || fin.outstanding_balance || "—"), sub: "Fee structures" },
        { tone: "cyan", label: "Collected (year)", value: fmtNum(fee.yearTotal || fin.fee_paid || "—"), sub: `${fmtNum(fee.yearPaymentsCount || 0)} payments` },
        { tone: "amber", label: "Outstanding", value: fmtNum(fee.outstandingBalanceTotal || fin.outstanding_balance || "—"), sub: `${fmtNum(fee.learnersWithOutstandingBalance || 0)} learners` },
        { tone: "red", label: "Defaulters", value: fmtNum(fee.learnersWithOutstandingBalance || 0), sub: "Learners with balance" },
        { tone: "green", label: "Today", value: fmtNum(fee.todayTotal || stats.totalFeesCollectedToday || "—"), sub: "Collections today" },
        { tone: "violet", label: "Month", value: fmtNum(fee.monthTotal || "—"), sub: `${fmtNum(fee.monthPaymentsCount || 0)} payments` }
      ];
    }

    if (hubKey === "hr") {
      const onLeave = Number(stats.totalTeachersOfficialLeave || 0);
      return [
        { tone: "indigo", label: "Teachers", value: fmtNum(stats.totalTeachers || 0), sub: "Institution staff" },
        { tone: "cyan", label: "Support staff", value: fmtNum(stats.totalSupportStaff || 0), sub: "Non-teaching" },
        { tone: "amber", label: "On leave", value: fmtNum(onLeave), sub: "Official leave today" },
        { tone: "green", label: "Present", value: fmtNum(stats.totalTeachersPresent || 0), sub: "Teachers present" },
        { tone: "red", label: "Vacancies", value: "—", sub: "Open HR → Recruitment" }
      ];
    }

    if (hubKey === "teacher") {
      const grades = Array.isArray(data?.learnersByGrade) ? data.learnersByGrade.length : 0;
      const engineKpis = data?.examEngineOverview?.kpis || {};
      const engineMean = engineKpis.mean_percentage != null ? `${engineKpis.mean_percentage}%` : null;
      const assessmentCount = Number(data?.performanceMarksCount || engineKpis.marks_records || 0);
      return [
        { tone: "green", label: "Classes / grades", value: fmtNum(grades), sub: "Grade levels" },
        { tone: "cyan", label: "Learners", value: fmtNum(stats.totalActiveLearners || stats.totalLearners || 0), sub: "Active learners" },
        { tone: "amber", label: "Attendance", value: fmtNum(stats.totalPresent || 0), sub: `${fmtNum(stats.totalAbsent || 0)} absent today` },
        { tone: "indigo", label: "Assessments", value: fmtNum(assessmentCount), sub: "Exam engine mark entries" },
        { tone: "green", label: "Mean score", value: engineMean || mean || "—", sub: engineMean ? "Exam engine average" : "Institution average" }
      ];
    }

    if (hubKey === "parent") {
      const engineKpis = data?.examEngineOverview?.kpis || {};
      const resultsVal =
        engineKpis.mean_percentage != null ? `${engineKpis.mean_percentage}%` : mean || "—";
      return [
        { tone: "orange", label: "Attendance", value: fmtNum(stats.totalPresent || 0), sub: `${fmtNum(stats.totalAbsent || 0)} absent` },
        { tone: "cyan", label: "Results", value: resultsVal, sub: "Exam engine mean" },
        { tone: "green", label: "Fees (year)", value: fmtNum(fee.yearTotal || "—"), sub: "Institution collections" },
        { tone: "amber", label: "Outstanding", value: fmtNum(fee.outstandingBalanceTotal || "—"), sub: "Fee balances" },
        { tone: "indigo", label: "Discipline", value: fmtNum(stats.totalSuspended || 0), sub: "Suspensions (learners)" }
      ];
    }

    if (hubKey === "bom") {
      const engineKpis = data?.examEngineOverview?.kpis || {};
      const perfVal =
        engineKpis.mean_percentage != null ? `${engineKpis.mean_percentage}%` : mean || "—";
      return [
        { tone: "maroon", label: "Enrollment", value: fmtNum(stats.totalActiveLearners || stats.totalLearners || 0), sub: "Active learners" },
        { tone: "cyan", label: "Staff", value: fmtNum((Number(stats.totalTeachers || 0) + Number(stats.totalSupportStaff || 0))), sub: "Teachers + support" },
        { tone: "green", label: "Revenue (year)", value: fmtNum(fee.yearTotal || fin.fee_paid || "—"), sub: "Fee collections" },
        { tone: "amber", label: "Assessments", value: fmtNum(engineKpis.marks_records || 0), sub: "Marks records" },
        { tone: "indigo", label: "Performance", value: perfVal, sub: "Exam engine mean" }
      ];
    }

    return [];
  }

  function renderTrendBars(title, rows, valueKey, labelKey) {
    const items = (rows || []).slice(0, 8);
    if (!items.length) {
      return `<section class="imis-hub-widget imis-hub-widget--trend">
        <h4 class="imis-hub-widget__title">${esc(title)}</h4>
        <p class="imis-hub-widget__empty">Trend data appears when collections or assessments are recorded.</p>
      </section>`;
    }
    const max = Math.max(...items.map((r) => Number(r[valueKey] || 0)), 1);
    return `<section class="imis-hub-widget imis-hub-widget--trend">
      <h4 class="imis-hub-widget__title">${esc(title)}</h4>
      <div class="imis-hub-trend-bars" role="list">
        ${items
          .map((r) => {
            const val = Number(r[valueKey] || 0);
            const pct = Math.max(4, Math.round((val / max) * 100));
            const label = r[labelKey] || r.term || r.grade || "—";
            return `<div class="imis-hub-trend-bars__row" role="listitem">
              <span class="imis-hub-trend-bars__label">${esc(label)}</span>
              <span class="imis-hub-trend-bars__track"><span class="imis-hub-trend-bars__fill" style="width:${pct}%"></span></span>
              <span class="imis-hub-trend-bars__val">${esc(fmtNum(val))}</span>
            </div>`;
          })
          .join("")}
      </div>
    </section>`;
  }

  function renderActivityFeed(data) {
    const feed = Array.isArray(data?.dashboard_feed) ? data.dashboard_feed : [];
    const items = feed.slice(0, 6);
    if (!items.length) {
      return `<section class="imis-hub-widget imis-hub-widget--feed">
        <h4 class="imis-hub-widget__title">Recent activities</h4>
        <p class="imis-hub-widget__empty">Audit and system events will appear here.</p>
      </section>`;
    }
    return `<section class="imis-hub-widget imis-hub-widget--feed">
      <h4 class="imis-hub-widget__title">Recent activities</h4>
      <ul class="imis-hub-feed" role="list">
        ${items
          .map(
            (row) => `<li class="imis-hub-feed__item" role="listitem">
              <strong>${esc(row.title || row.message || "Activity")}</strong>
              <span>${esc(String(row.message || row.body || "").slice(0, 80))}</span>
            </li>`
          )
          .join("")}
      </ul>
    </section>`;
  }

  function renderEntityLinks(hubKey) {
    const links = {
      finance: [
        { label: "Fee payments", module: "finance-fee-payments" },
        { label: "Procurement", module: "finance-fee-status", options: { financeFocus: "procurement" } },
        { label: "Payroll", module: "finance-fee-status", options: { financeFocus: "payroll" } }
      ],
      hr: [
        { label: "Leave management", module: "hr-leave", options: { hrFocus: "leave" } },
        { label: "Recruitment", module: "hr-leave", options: { hrFocus: "recruitment" } },
        { label: "Staff profiles", module: "management-staff-service" }
      ],
      teacher: [
        { label: "Daily register", module: "learner-daily-register" },
        { label: "Exam entry", module: "system-cbc-editor", options: { examTab: "entry" } },
        { label: "Timetable", module: "timetable-hub" }
      ],
      parent: [
        { label: "Results", module: "parents-results" },
        { label: "Messages", module: "communication-messages" },
        { label: "Fee status", module: "finance-fee-status" }
      ],
      bom: [
        { label: "Governance", module: "governance-hub" },
        { label: "Finance hub", module: "dashboard-finance" },
        { label: "Exam reports", module: "system-cbc-editor", options: { examTab: "reports" } }
      ]
    };
    const rows = links[hubKey] || [];
    if (!rows.length) return "";
    return `<section class="imis-hub-widget imis-hub-widget--entities">
      <h4 class="imis-hub-widget__title">Entity modules</h4>
      <div class="imis-hub-entity-links">
        ${rows
          .map(
            (l) => `<button type="button" class="imis-hub-entity-links__btn" data-imis-hub-module="${esc(l.module)}" data-imis-hub-options='${esc(JSON.stringify(l.options || {}))}'>${esc(l.label)}</button>`
          )
          .join("")}
      </div>
    </section>`;
  }

  function wireEntityLinks(root) {
    root?.querySelectorAll("[data-imis-hub-module]").forEach((btn) => {
      if (btn.dataset.imisHubWired === "1") return;
      btn.dataset.imisHubWired = "1";
      btn.addEventListener("click", () => {
        const mod = btn.getAttribute("data-imis-hub-module");
        let opts = {};
        try {
          opts = JSON.parse(btn.getAttribute("data-imis-hub-options") || "{}");
        } catch (_) {
          opts = {};
        }
        if (mod && typeof global.openModule === "function") global.openModule(mod, opts);
      });
    });
  }

  function trendsForHub(hubKey, data) {
    if (hubKey === "finance" || hubKey === "bom") {
      const recent = data?.feeCollectionSummary?.recentPayments || [];
      return renderTrendBars(
        "Recent collections",
        recent.map((r) => ({ label: r.paid_at || r.created_at || "Payment", value: r.amount_paid || r.amount || 0 })),
        "value",
        "label"
      );
    }
    if (hubKey === "teacher" || hubKey === "parent") {
      return renderTrendBars("Performance by term", data?.performanceTrendByTerm || [], "meanScore", "term");
    }
    if (hubKey === "hr") {
      return renderTrendBars(
        "Staff present vs leave",
        [
          { term: "Present", meanScore: Number(data?.stats?.totalTeachersPresent || 0) },
          { term: "On leave", meanScore: Number(data?.stats?.totalTeachersOfficialLeave || 0) },
          { term: "Teachers", meanScore: Number(data?.stats?.totalTeachers || 0) }
        ],
        "meanScore",
        "term"
      );
    }
    return renderTrendBars("Performance by term", data?.performanceTrendByTerm || [], "meanScore", "term");
  }

  async function hydratePrimaryHub(hubKey, rootEl) {
    if (!rootEl || !hubKey) return;
    const data = await fetchHubSummary(hubKey);
    const inh = global.IMIS_MODULE_INHERITANCE;
    let kpis = buildHubKpis(hubKey, data || {});

    if (hubKey === "finance" && inh?.fetchFinanceKpis) {
      try {
        const live = await inh.fetchFinanceKpis();
        if (live?.length) kpis = live;
      } catch (_) {
        /* use summary kpis */
      }
    }

    if (inh?.renderModuleKpiStrip && kpis.length) {
      const strip = rootEl.querySelector(".imis-module-kpi-strip");
      if (strip) strip.outerHTML = inh.renderModuleKpiStrip(kpis);
    }

    let widgetsHost = rootEl.querySelector(".imis-primary-dashboard-hub__widgets");
    if (!widgetsHost) {
      widgetsHost = document.createElement("section");
      widgetsHost.className = "imis-primary-dashboard-hub__widgets";
      const entities = rootEl.querySelector(".imis-primary-dashboard-hub__entities");
      if (entities) entities.before(widgetsHost);
      else rootEl.appendChild(widgetsHost);
    }

    widgetsHost.innerHTML = `
      <div class="imis-hub-widgets-grid">
        ${trendsForHub(hubKey, data || {})}
        ${renderActivityFeed(data || {})}
        ${renderEntityLinks(hubKey)}
      </div>`;
    wireEntityLinks(widgetsHost);
    if (inh?.wireQuickActions) inh.wireQuickActions(rootEl);
    if (global.IMIS_PHASE5?.enhancePrimaryHub) global.IMIS_PHASE5.enhancePrimaryHub(hubKey, rootEl);
  }

  function renderLearnerHub(rootEl) {
    if (!rootEl) return;
    rootEl.innerHTML = `<section class="imis-primary-dashboard-hub imis-primary-dashboard-hub--learner">
      <h3 class="imis-primary-dashboard-hub__title">Learner Dashboard Hub</h3>
      <p class="imis-hub-widget__hint">Timetable, assignments, CBC progress, and achievements feed the learner command center.</p>
      <div class="imis-primary-dashboard-hub__widgets"></div>
    </section>`;
    hydratePrimaryHub("learner", rootEl);
  }

  function renderSupportStaffHub(rootEl) {
    if (!rootEl) return;
    rootEl.innerHTML = `<section class="imis-primary-dashboard-hub imis-primary-dashboard-hub--support">
      <h3 class="imis-primary-dashboard-hub__title">Support Staff Dashboard Hub</h3>
      <p class="imis-hub-widget__hint">Duties, maintenance tasks, and facility requests feed the support staff command center.</p>
      <div class="imis-primary-dashboard-hub__widgets"></div>
    </section>`;
    hydratePrimaryHub("support-staff", rootEl);
  }

  function renderServiceProviderHub(rootEl) {
    if (!rootEl) return;
    rootEl.innerHTML = `<section class="imis-primary-dashboard-hub imis-primary-dashboard-hub--service">
      <h3 class="imis-primary-dashboard-hub__title">Service Provider Dashboard Hub</h3>
      <p class="imis-hub-widget__hint">Contracts, purchase orders, deliveries, and invoices feed the service provider command center.</p>
      <div class="imis-primary-dashboard-hub__widgets"></div>
    </section>`;
    hydratePrimaryHub("service-provider", rootEl);
  }

  global.IMIS_PHASE4_HUBS = {
    hydratePrimaryHub,
    fetchHubSummary,
    buildHubKpis,
    renderLearnerHub,
    renderSupportStaffHub,
    renderServiceProviderHub
  };
})(typeof window !== "undefined" ? window : globalThis);
