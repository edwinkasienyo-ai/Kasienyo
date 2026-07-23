/**
 * IMIS Biometric Attendance Dashboard widgets (rev355).
 */
(function (global) {
  const API = "/api/biometric";

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  async function bioApi(path) {
    if (typeof request === "function") return request(`${API}${path}`);
    const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
    const res = await fetch(`${API}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    return res.json();
  }

  const KPI_KEYS = [
    { key: "enrolled", label: "Enrolled staff" },
    { key: "pending_enrollment", label: "Pending enrollment" },
    { key: "clocked_in", label: "Today's clock-ins" },
    { key: "clocked_out", label: "Today's clock-outs" },
    { key: "late_arrivals", label: "Late arrivals" },
    { key: "absent_staff", label: "Absent staff" },
    { key: "biometric_failures", label: "Biometric failures" },
    { key: "duplicate_attempts", label: "Duplicate attempts" },
    { key: "twin_alerts", label: "Twin alerts" },
    { key: "gps_violations", label: "GPS violations" },
    { key: "unknown_devices", label: "Unknown devices" },
    { key: "present", label: "Present" }
  ];

  function kpiGrid(stats) {
    return `<div class="imis-vacancies-kpi-grid imis-bio-dash-kpi">${KPI_KEYS.map((k) =>
      `<div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${esc(stats[k.key] ?? 0)}</span><span class="imis-vacancies-kpi__label">${esc(k.label)}</span></div>`
    ).join("")}</div>`;
  }

  function trendBars(trends) {
    if (!trends?.length) return `<p class="small-note">No monthly trend data yet.</p>`;
    const max = Math.max(...trends.map((t) => Number(t.total || 0)), 1);
    return `<div class="imis-hub-trend-bars">${trends
      .map((t) => {
        const val = Number(t.total || 0);
        const pct = Math.max(4, Math.round((val / max) * 100));
        return `<div class="imis-hub-trend-bars__row"><span class="imis-hub-trend-bars__label">${esc(t.d || t.date)}</span><span class="imis-hub-trend-bars__track"><span class="imis-hub-trend-bars__fill" style="width:${pct}%"></span></span><span class="imis-hub-trend-bars__val">${esc(val)}</span></div>`;
      })
      .join("")}</div>`;
  }

  async function renderDashboard(host, options = {}) {
    const date = options.date || new Date().toISOString().slice(0, 10);
    host.innerHTML = `<div class="imis-bio-dash"><p class="small-note">Loading attendance dashboard…</p></div>`;
    const data = await bioApi(`/dashboard?date=${encodeURIComponent(date)}`).catch(() => ({
      demo: true,
      stats: { present: 0, absent: 0, late: 0, early_departures: 0, clocked_in: 0, clocked_out: 0, pending_verification: 0, enrolled: 0 },
      by_department: [],
      trends: []
    }));
    const stats = data.stats || {};
    host.innerHTML = `
      <section class="imis-bio-dash submodule-section-gold">
        <h4>Enterprise Biometric Attendance Dashboard</h4>
        ${data.demo ? '<p class="small-note">Demo/live fallback metrics.</p>' : ""}
        <p class="small-note">Date: ${esc(data.date || date)}</p>
        ${kpiGrid(stats)}
        <h5>By department</h5>
        <table class="dashboard-table"><thead><tr><th>Department</th><th>Count</th></tr></thead><tbody>${(data.by_department || [])
          .map((r) => `<tr><td>${esc(r.department || "—")}</td><td>${esc(r.total || 0)}</td></tr>`)
          .join("") || "<tr><td colspan='2'>No data</td></tr>"}</tbody></table>
        <h5>30-day trends</h5>
        ${trendBars(data.trends)}
      </section>`;
  }

  global.IMIS_BIOMETRIC_DASHBOARD = { renderDashboard, kpiGrid };
})(typeof window !== "undefined" ? window : globalThis);
