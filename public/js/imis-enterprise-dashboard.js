/**
 * IMIS Enterprise Dashboard — compact horizontal layout with live module health (rev340).
 */
(function (global) {
  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function fmt(n) {
    if (typeof formatNumber === "function") return formatNumber(n);
    return Number(n || 0).toLocaleString();
  }

  async function fetchJson(path) {
    try {
      if (typeof request === "function") return await request(path);
      const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
      const res = await fetch(path, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (_e) {
      return null;
    }
  }

  const DEMO = {
    institutions: 128,
    users: 18420,
    learners: 94200,
    attendancePct: 93.4,
    revenue: 2480000,
    pendingApprovals: 17,
    moduleHealthPct: 78,
    population: [
      { label: "Primary", value: 42000, color: "#0ea5e9" },
      { label: "Junior", value: 31000, color: "#22c55e" },
      { label: "Senior", value: 21200, color: "#f59e0b" }
    ],
    usersMix: [
      { label: "Teachers", value: 6200, color: "#6366f1" },
      { label: "Support", value: 2800, color: "#14b8a6" },
      { label: "Admin", value: 940, color: "#f97316" }
    ],
    attendanceCompliance: [
      { label: "Compliant", value: 112, color: "#22c55e" },
      { label: "At risk", value: 11, color: "#f59e0b" },
      { label: "Critical", value: 5, color: "#ef4444" }
    ],
    financeCollections: [
      { label: "Collected", value: 72, color: "#10b981" },
      { label: "Outstanding", value: 28, color: "#94a3b8" }
    ],
    trendAttendance: [88, 91, 90, 93, 92, 94, 93],
    trendEnrollments: [12, 18, 9, 22, 15, 11, 19],
    trendExams: [4, 6, 8, 5, 9, 7, 10],
    alerts: [
      { level: "warn", text: "5 institutions below 85% attendance compliance." },
      { level: "info", text: "17 procurement approvals pending enterprise review." },
      { level: "ok", text: "Module health at 78% — 4 placeholders remain." }
    ]
  };

  const useDemo = !global.IMIS_DISABLE_ALL_DEMOS;

  function kpiStrip(stats = {}, data = {}, health = null) {
    const overview = data.enterpriseOverview || {};
    const items = [
      { label: "Institutions", value: fmt(overview.totalInstitutions || (useDemo ? DEMO.institutions : 0)), tone: "cyan" },
      { label: "Users", value: fmt(overview.totalUsers || (useDemo ? DEMO.users : 0)), tone: "indigo" },
      { label: "Learners", value: fmt(stats.totalLearners || data.nationalLearners || (useDemo ? DEMO.learners : 0)), tone: "green" },
      { label: "Attendance %", value: `${Number(stats.attendanceRatePct || (useDemo ? DEMO.attendancePct : 0)).toFixed(1)}%`, tone: "amber" },
      { label: "Revenue", value: `KES ${fmt(data.feeCollectionTotal || (useDemo ? DEMO.revenue : 0))}`, tone: "emerald" },
      { label: "Pending Approvals", value: fmt(data.pendingApprovals || (useDemo ? DEMO.pendingApprovals : 0)), tone: "rose" },
      {
        label: "Module Health",
        value: `${health?.hubCoveragePct ?? (useDemo ? DEMO.moduleHealthPct : 0)}%`,
        tone: health?.healthy ? "green" : "amber"
      }
    ];
    return `<div class="imis-ent-kpi-strip" role="group" aria-label="Enterprise KPIs">${items
      .map(
        (item) =>
          `<div class="imis-ent-kpi imis-ent-kpi--${item.tone}"><span>${esc(item.label)}</span><strong>${esc(item.value)}</strong></div>`
      )
      .join("")}</div>`;
  }

  function healthWidget(health) {
    const h = health || {
      modulesWithHub: 24,
      modulesWithPlaceholder: 4,
      hubCoveragePct: DEMO.moduleHealthPct,
      parentCount: 48
    };
    return `<section class="imis-ent-panel imis-ent-panel--health">
      <h4>Module Health</h4>
      <div class="imis-ent-health-bars">
        <div class="imis-ent-health-row"><span>With hub</span><div class="imis-ent-bar"><i style="width:${h.hubCoveragePct || 0}%"></i></div><em>${fmt(h.modulesWithHub || 0)}</em></div>
        <div class="imis-ent-health-row"><span>Placeholder</span><div class="imis-ent-bar imis-ent-bar--warn"><i style="width:${Math.min(100, (h.modulesWithPlaceholder || 0) * 4)}%"></i></div><em>${fmt(h.modulesWithPlaceholder || 0)}</em></div>
      </div>
      <p class="small-note">${fmt(h.parentCount || 0)} parent modules · ${h.hubCoveragePct || 0}% hub coverage</p>
    </section>`;
  }

  function donutCard(title, items, hostKey) {
    return `<section class="imis-ent-panel imis-ent-panel--donut">
      <h4>${esc(title)}</h4>
      <div class="imis-ent-donut-host" data-ent-donut="${esc(hostKey)}"></div>
      <ul class="imis-ent-legend">${items
        .map(
          (item) =>
            `<li><i style="background:${esc(item.color)}"></i><span>${esc(item.label)}</span><strong>${esc(fmt(item.value))}</strong></li>`
        )
        .join("")}</ul>
    </section>`;
  }

  function trendCard(title, values, color) {
    const max = Math.max(...values, 1);
    const bars = values
      .map((v, i) => {
        const h = Math.round((v / max) * 100);
        return `<div class="imis-ent-trend-bar" title="Day ${i + 1}: ${v}"><i style="height:${h}%;background:${color}"></i><span>D${i + 1}</span></div>`;
      })
      .join("");
    return `<section class="imis-ent-panel imis-ent-panel--trend">
      <h4>${esc(title)}</h4>
      <div class="imis-ent-trend-bars">${bars}</div>
    </section>`;
  }

  function quickLinks() {
    const links = [
      { label: "Admission", module: "admission", options: { admissionFocus: "register" } },
      { label: "Attendance", module: "learner-attendance-management", options: { lamFocus: "lam-dashboard" } },
      { label: "Finance", module: "finance-fee-status" },
      { label: "Exams", module: "system-cbc-editor", options: { examTab: "dashboard" } },
      { label: "HR", module: "hr-staff-hub", options: { hrStaffFocus: "dashboard" } },
      { label: "Security", module: "enterprise-security", options: { securityFocus: "soc" } }
    ];
    return `<section class="imis-ent-panel imis-ent-panel--links">
      <h4>Quick Links</h4>
      <div class="imis-ent-quick-links">${links
        .map(
          (l) =>
            `<button type="button" class="ax-btn ax-btn--sm ax-btn--process imis-ent-quick-link" data-ent-module="${esc(l.module)}" data-ent-options="${esc(JSON.stringify(l.options || {}))}">${esc(l.label)}</button>`
        )
        .join("")}</div>
    </section>`;
  }

  function alertsFeed(alerts) {
    const rows = (alerts || DEMO.alerts)
      .map(
        (a) =>
          `<li class="imis-ent-alert imis-ent-alert--${esc(a.level || "info")}">${esc(a.text || a.message || "")}</li>`
      )
      .join("");
    return `<section class="imis-ent-panel imis-ent-panel--alerts">
      <h4>Alerts Feed</h4>
      <ul class="imis-ent-alerts">${rows}</ul>
    </section>`;
  }

  function paintDonut(host, segments) {
    if (!host) return;
    const total = segments.reduce((n, s) => n + Number(s.value || 0), 0) || 1;
    let acc = 0;
    const stops = segments
      .map((s) => {
        const pct = (Number(s.value || 0) / total) * 100;
        const start = acc;
        acc += pct;
        return `${s.color} ${start}% ${acc}%`;
      })
      .join(", ");
    host.style.background = `conic-gradient(${stops})`;
  }

  function wireQuickLinks(root) {
    root.querySelectorAll("[data-ent-module]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mod = btn.getAttribute("data-ent-module");
        let opts = {};
        try {
          opts = JSON.parse(btn.getAttribute("data-ent-options") || "{}");
        } catch (_e) {
          opts = {};
        }
        if (typeof global.openModule === "function") global.openModule(mod, opts);
      });
    });
  }

  function wireDonuts(root, payload) {
    const map = {
      population: payload.population,
      users: payload.usersMix,
      attendance: payload.attendanceCompliance,
      finance: payload.financeCollections
    };
    Object.entries(map).forEach(([key, items]) => {
      const host = root.querySelector(`[data-ent-donut="${key}"]`);
      if (host) paintDonut(host, items || []);
    });
  }

  function buildHtml(stats = {}, data = {}, health = null) {
    const payload = useDemo
      ? {
          population: DEMO.population,
          usersMix: DEMO.usersMix,
          attendanceCompliance: DEMO.attendanceCompliance,
          financeCollections: DEMO.financeCollections,
          trendAttendance: DEMO.trendAttendance,
          trendEnrollments: DEMO.trendEnrollments,
          trendExams: DEMO.trendExams,
          alerts: DEMO.alerts
        }
      : {
          population: [],
          usersMix: [],
          attendanceCompliance: [],
          financeCollections: [],
          trendAttendance: [],
          trendEnrollments: [],
          trendExams: [],
          alerts: []
        };

    const html = `
      <div class="imis-enterprise-dashboard imis-enterprise-dashboard--compact">
        ${kpiStrip(stats, data, health)}
        <div class="imis-ent-row imis-ent-row--health-links">
          ${healthWidget(health)}
          ${quickLinks()}
          ${alertsFeed(payload.alerts)}
        </div>
        <div class="imis-ent-row imis-ent-row--donuts">
          ${donutCard("Population Mix", payload.population, "population")}
          ${donutCard("Users Mix", payload.usersMix, "users")}
          ${donutCard("Attendance Compliance", payload.attendanceCompliance, "attendance")}
          ${donutCard("Finance Collections", payload.financeCollections, "finance")}
        </div>
        <div class="imis-ent-row imis-ent-row--trends">
          ${trendCard("7-Day Attendance", payload.trendAttendance, "#0ea5e9")}
          ${trendCard("7-Day Enrollments", payload.trendEnrollments, "#22c55e")}
          ${trendCard("7-Day Exam Activity", payload.trendExams, "#8b5cf6")}
        </div>
      </div>`;

    return html;
  }

  function wirePanel(root, payload) {
    if (!root) return;
    wireQuickLinks(root);
    wireDonuts(root, payload);
  }

  const defaultPayload = () => ({
    population: DEMO.population,
    usersMix: DEMO.usersMix,
    attendanceCompliance: DEMO.attendanceCompliance,
    financeCollections: DEMO.financeCollections,
    trendAttendance: DEMO.trendAttendance,
    trendEnrollments: DEMO.trendEnrollments,
    trendExams: DEMO.trendExams,
    alerts: DEMO.alerts
  });

  async function enhance(panel, stats = {}, data = {}) {
    const root = panel?.querySelector(".imis-enterprise-dashboard");
    if (!root) return;
    const health = (await fetchJson("/api/imis-audit/health")) || null;
    const healthSection = root.querySelector(".imis-ent-panel--health");
    if (healthSection && health) {
      healthSection.outerHTML = healthWidget(health);
    }
    wirePanel(root, defaultPayload());
  }

  async function render(stats = {}, data = {}) {
    const health = (await fetchJson("/api/imis-audit/health")) || null;
    const html = buildHtml(stats, data, health);
    const panel = document.createElement("div");
    panel.innerHTML = html;
    const root = panel.firstElementChild;
    wirePanel(root, defaultPayload());
    return root.outerHTML;
  }

  global.IMIS_ENTERPRISE_DASHBOARD = { buildHtml, enhance, render };
})(typeof window !== "undefined" ? window : globalThis);
