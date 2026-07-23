/**
 * IMIS Phase 5 — Chart.js hub analytics + MoE county rankings widget.
 */
(function (global) {
  const charts = new Map();

  function destroyChart(key) {
    const c = charts.get(key);
    if (c) {
      c.destroy();
      charts.delete(key);
    }
  }

  function accentColor() {
    return getComputedStyle(document.documentElement).getPropertyValue("--imis-dash-accent").trim() || "#2563eb";
  }

  function mountLineChart(canvas, labels, values, label) {
    if (!canvas || !global.Chart) return;
    const key = canvas.id || String(Math.random());
    destroyChart(key);
    const color = accentColor();
    charts.set(
      key,
      new global.Chart(canvas, {
        type: "line",
        data: {
          labels,
          datasets: [
            {
              label: label || "Trend",
              data: values,
              borderColor: color,
              backgroundColor: "rgba(37, 99, 235, 0.12)",
              tension: 0.35,
              fill: true,
              pointRadius: 2
            }
          ]
        },
        options: {
          responsive: false,
          maintainAspectRatio: false,
          animation: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { font: { size: 8 } } },
            y: { ticks: { font: { size: 8 } }, beginAtZero: true }
          }
        }
      })
    );
  }

  function mountBarChart(canvas, labels, values, label) {
    if (!canvas || !global.Chart) return;
    const key = canvas.id || String(Math.random());
    destroyChart(key);
    const color = accentColor();
    charts.set(
      key,
      new global.Chart(canvas, {
        type: "bar",
        data: {
          labels,
          datasets: [{ label: label || "Count", data: values, backgroundColor: color, borderRadius: 4 }]
        },
        options: {
          responsive: false,
          maintainAspectRatio: false,
          animation: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { font: { size: 7 }, maxRotation: 45 } },
            y: { ticks: { font: { size: 8 } }, beginAtZero: true }
          }
        }
      })
    );
  }

  function chartSectionHtml(id, title) {
    return `<section class="imis-hub-widget imis-hub-widget--chart">
      <h4 class="imis-hub-widget__title">${title}</h4>
      <div class="imis-hub-chart-wrap"><canvas id="${id}" height="120"></canvas></div>
    </section>`;
  }

  function paintHubCharts(hubKey, rootEl, data) {
    if (!rootEl || !global.Chart) return;
    const grid = rootEl.querySelector(".imis-hub-widgets-grid");
    if (!grid) return;

    const chartId = `imis-hub-chart-${hubKey}`;
    if (!grid.querySelector(`#${chartId}`)) {
      const wrap = document.createElement("div");
      wrap.innerHTML = chartSectionHtml(chartId, "Analytics trend");
      grid.prepend(wrap.firstElementChild);
    }

    const canvas = document.getElementById(chartId);
    if (!canvas) return;

    if (hubKey === "finance" || hubKey === "bom") {
      const recent = data?.feeCollectionSummary?.recentPayments || [];
      const labels = recent.slice(0, 8).map((r, i) => `P${i + 1}`);
      const values = recent.slice(0, 8).map((r) => Number(r.amount_paid || r.amount || 0));
      if (values.length) mountBarChart(canvas, labels, values, "Collections");
      return;
    }

    const terms = data?.performanceTrendByTerm || [];
    if (terms.length) {
      mountLineChart(
        canvas,
        terms.map((t) => t.term || "—"),
        terms.map((t) => Number(t.meanScore || 0)),
        "Mean score"
      );
      return;
    }

    const grades = data?.learnersByGrade || [];
    if (grades.length) {
      mountBarChart(
        canvas,
        grades.slice(0, 8).map((g) => g.grade || "—"),
        grades.slice(0, 8).map((g) => Number(g.total || 0)),
        "Learners"
      );
    }
  }

  function paintMoeCountyRankings(panel, data) {
    if (!panel || !global.Chart) return;
    const counties = Array.isArray(data?.institutionsByCounty) ? data.institutionsByCounty : [];
    if (!counties.length) return;

    const ranked = counties
      .map((c) => ({
        county: c.county || "—",
        total: Number(c.P || 0) + Number(c.JS || 0) + Number(c.SS || 0) + Number(c.CMS || 0)
      }))
      .filter((c) => c.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 12);

    if (!ranked.length) return;

    let host = panel.querySelector("[data-imis-moe-county-rank]");
    if (!host) {
      host = document.createElement("section");
      host.className = "imis-moe-county-rank dashboard-analytics-panel--light";
      host.setAttribute("data-imis-moe-county-rank", "1");
      host.innerHTML = `<h3 class="dashboard-scope-title">County institution rankings</h3>
        <div class="imis-hub-chart-wrap imis-hub-chart-wrap--wide"><canvas id="imis-moe-county-chart" height="160"></canvas></div>`;
      const layout = panel.querySelector(".dash-photo-layout");
      if (layout) layout.appendChild(host);
      else panel.appendChild(host);
    }

    const canvas = document.getElementById("imis-moe-county-chart");
    mountBarChart(
      canvas,
      ranked.map((r) => r.county.replace(/ County$/i, "")),
      ranked.map((r) => r.total),
      "Institutions"
    );
  }

  function enhancePrimaryHub(hubKey, rootEl) {
    const data = global.dashboardSummaryCache?.data;
    if (data) paintHubCharts(hubKey, rootEl, data);
  }

  function enhanceDashboardPanel(panel, scope, data) {
    if (!panel) return;
    if (scope === "moe" || scope === "enterprise") paintMoeCountyRankings(panel, data);
  }

  global.IMIS_PHASE5 = {
    paintHubCharts,
    paintMoeCountyRankings,
    enhancePrimaryHub,
    enhanceDashboardPanel,
    destroyChart,
    mountLineChart,
    mountBarChart
  };
})(typeof window !== "undefined" ? window : globalThis);
