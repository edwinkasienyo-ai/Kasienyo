/**
 * IMIS Exam Charts — lazy Chart.js init + progressive loading (Rev 300)
 */
(function (global) {
  const REV = "rev300";
  const observers = new WeakMap();

  function whenVisible(canvas, initFn) {
    if (!canvas || typeof initFn !== "function") return;
    if (!("IntersectionObserver" in global)) {
      setTimeout(initFn, 100);
      return;
    }
    if (observers.has(canvas)) return;
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          initFn();
          obs.disconnect();
          observers.delete(canvas);
        }
      });
    }, { rootMargin: "40px" });
    obs.observe(canvas);
    observers.set(canvas, obs);
  }

  function demoChart(canvas, type, label) {
    if (!canvas || !global.Chart) return null;
    const ctx = canvas.getContext("2d");
    const data = type === "doughnut"
      ? { labels: ["A", "B", "C", "D", "E"], datasets: [{ data: [12, 28, 38, 16, 6], backgroundColor: ["#16A34A", "#0891B2", "#F5A623", "#D97706", "#B91C1C"] }] }
      : { labels: ["T1", "T2", "T3", "T4"], datasets: [{ label: label || "Mean", data: [68, 70, 72, 74], borderColor: "#F5A623", tension: 0.3 }] };
    return new global.Chart(ctx, { type: type || "line", data, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: type === "doughnut" } } } });
  }

  function initChartRow(root, charts) {
    if (!root) return;
    (charts || []).forEach((cfg) => {
      const canvas = root.querySelector(`#${cfg.id}`) || root.querySelector(cfg.selector);
      if (!canvas) return;
      whenVisible(canvas, () => demoChart(canvas, cfg.type, cfg.label));
    });
  }

  function progressiveLoad(root, kpiSelector, chartSelector, delayMs) {
    if (!root) return;
    const kpis = root.querySelector(kpiSelector || ".ex-kpi-strip");
    const charts = root.querySelector(chartSelector || ".ex-chart-row");
    if (kpis) kpis.classList.remove("ex-loading");
    if (charts) {
      charts.classList.add("ex-loading");
      setTimeout(() => charts.classList.remove("ex-loading"), delayMs || 400);
    }
  }

  global.IMIS_EXAM_CHARTS = {
    REV,
    whenVisible,
    demoChart,
    initChartRow,
    progressiveLoad
  };
})(typeof window !== "undefined" ? window : globalThis);
