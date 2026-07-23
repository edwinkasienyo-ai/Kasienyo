/**
 * IMIS DASHBOARD CHARTS
 * All Chart.js instances are created here.
 * Chart.js 4.4.0 is already loaded via CDN in dashboard.html.
 * Call initCharts(role, data) after dashboard data loads.
 */

const IMIS_CHARTS = (() => {

  if (typeof Chart !== 'undefined') {
    Chart.defaults.font.family = "'Rajdhani', 'Inter', sans-serif";
    Chart.defaults.font.size = 11;
    Chart.defaults.color = '#8ab4cc';
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
    Chart.defaults.plugins.tooltip.backgroundColor = 'rgba(10,16,32,0.95)';
    Chart.defaults.plugins.tooltip.borderColor = 'rgba(212,175,55,0.4)';
    Chart.defaults.plugins.tooltip.borderWidth = 1;
    Chart.defaults.plugins.tooltip.titleColor = '#f5d060';
    Chart.defaults.plugins.tooltip.bodyColor = '#c8d8e8';
    Chart.defaults.scale.grid.color = 'rgba(255,255,255,0.06)';
    Chart.defaults.scale.ticks.color = '#8ab4cc';
  }

  // Destroy existing chart on canvas before re-drawing
  const destroyChart = (canvasId) => {
    if (typeof Chart === 'undefined') return;
    const existing = Chart.getChart(canvasId);
    if (existing) existing.destroy();
  };

  // ── Attendance trend line chart ──────────────────────────
  // Used by: Institution, Teacher, TSC dashboards
  const drawAttendanceTrend = (canvasId, labels, learnerData, staffData = null) => {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    const datasets = [
      {
        label: 'Learner Attendance %',
        data: learnerData,
        borderColor: '#5db87a',
        backgroundColor: 'rgba(93,184,122,0.08)',
        fill: true,
        tension: 0.4,
        borderWidth: 2,
        pointRadius: 3,
        pointBackgroundColor: '#5db87a'
      }
    ];
    if (staffData) {
      datasets.push({
        label: 'Staff Attendance %',
        data: staffData,
        borderColor: '#5b8fc9',
        backgroundColor: 'rgba(91,143,201,0.05)',
        fill: false,
        tension: 0.4,
        borderWidth: 1.5,
        borderDash: [4,3],
        pointRadius: 3,
        pointBackgroundColor: '#5b8fc9'
      });
    }
    new Chart(ctx, {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: !!staffData, labels: { color: '#8ab0cc', font: { size: 10 } } } },
        scales: {
          x: { ticks: { color: '#8ab0cc', font: { size: 9 } }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { min: 50, max: 100, ticks: { color: '#8ab0cc', font: { size: 9 }, callback: v => v + '%' }, grid: { color: 'rgba(255,255,255,0.05)' } }
        }
      }
    });
  };

  // ── Learner gender donut chart ───────────────────────────
  // Used by: Institution dashboard
  const drawGenderDonut = (canvasId, male, female) => {
    if (typeof Chart === 'undefined') return;
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    const m = Number(male) || 0;
    const f = Number(female) || 0;
    if (m + f === 0) return;
    new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: [`Male (${m})`, `Female (${f})`],
        datasets: [{
          data: [m, f],
          backgroundColor: ['#5b8fc9', '#e07b8a'],
          borderWidth: 0,
          hoverOffset: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: { color: '#8ab0cc', font: { size: 9 }, padding: 8, boxWidth: 10 }
          }
        }
      }
    });
  };

  // ── Grade performance bar chart ──────────────────────────
  // Used by: Institution, MoE, BoM dashboards
  const drawGradePerformance = (canvasId, labels, data, bgColor = '#185FA5') => {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Mean Score',
          data,
          backgroundColor: labels.map((_, i) => i % 2 === 0 ? bgColor : '#d4af37'),
          borderRadius: 3,
          borderSkipped: false
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: ctx => ctx.parsed.y.toFixed(1) + '%' } }
        },
        scales: {
          x: { ticks: { color: '#8ab0cc', font: { size: 9 } }, grid: { display: false } },
          y: { min: 0, max: 100, ticks: { color: '#8ab0cc', font: { size: 9 }, callback: v => v + '%' }, grid: { color: 'rgba(255,255,255,0.05)' } }
        }
      }
    });
  };

  // ── Fee collection doughnut ──────────────────────────────
  // Used by: Finance dashboard
  const drawFeeDonut = (canvasId, collected, outstanding) => {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Collected', 'Outstanding'],
        datasets: [{
          data: [collected, outstanding],
          backgroundColor: ['#5db87a', '#e05555'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '70%',
        plugins: {
          legend: { display: true, position: 'bottom', labels: { color: '#7ab87a', font: { size: 9 }, boxWidth: 10 } }
        }
      }
    });
  };

  // ── Staff category donut ─────────────────────────────────
  // Used by: HR dashboard
  const drawStaffCategoryDonut = (canvasId, categories) => {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: categories.map(c => c.label),
        datasets: [{
          data: categories.map(c => c.count),
          backgroundColor: ['#9B59B6','#5b8fc9','#5db87a','#d4af37','#e07b8a'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: { display: true, position: 'bottom', labels: { color: '#b89ac8', font: { size: 9 }, boxWidth: 10 } }
        }
      }
    });
  };

  // ── Subject scores horizontal bar (learner / parent) ─────
  const drawSubjectBars = (canvasId, labels, scores) => {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Score',
          data: scores,
          backgroundColor: scores.map(s => s >= 75 ? '#5db87a' : s >= 50 ? '#5b8fc9' : '#e05555'),
          borderRadius: 3
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { min: 0, max: 100, ticks: { color: '#7ab8cc', font: { size: 9 } }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#7ab8cc', font: { size: 9 } }, grid: { display: false } }
        }
      }
    });
  };

  // ── Marks entry progress horizontal bar ──────────────────
  const drawMarksEntryProgress = (canvasId, labels, pctData) => {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Entry %',
          data: pctData,
          backgroundColor: pctData.map(p => p >= 90 ? '#5db87a' : p >= 60 ? '#d4af37' : '#e05555'),
          borderRadius: 3
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { min: 0, max: 100, ticks: { color: '#8ab0cc', font: { size: 9 }, callback: v => v + '%' } },
          y: { ticks: { color: '#8ab0cc', font: { size: 9 } }, grid: { display: false } }
        }
      }
    });
  };

  // ── National enrollment donut (MoE) ──────────────────────
  const drawEnrollmentDonut = (canvasId, levels) => {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: levels.map(l => l.level),
        datasets: [{
          data: levels.map(l => l.count),
          backgroundColor: ['#4ecdc4','#5b8fc9','#185FA5','#ffa500','#9B59B6'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '60%',
        plugins: {
          legend: { display: true, position: 'right', labels: { color: '#8a9cc8', font: { size: 9 }, boxWidth: 10 } }
        }
      }
    });
  };

  const drawRiskRadar = (canvasId, dimensions) => {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx || !dimensions) return;
    new Chart(ctx, {
      type: 'radar',
      data: {
        labels: dimensions.labels || [],
        datasets: [{
          label: 'Risk Score',
          data: dimensions.values || [],
          borderColor: '#d4a8ff',
          backgroundColor: 'rgba(139,92,246,0.15)',
          borderWidth: 2,
          pointBackgroundColor: '#d4a8ff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          r: {
            min: 0, max: 100,
            ticks: { color: '#8ab4cc', backdropColor: 'transparent' },
            grid: { color: 'rgba(255,255,255,0.08)' },
            pointLabels: { color: '#c8d8e8', font: { size: 9 } }
          }
        },
        plugins: { legend: { display: false } }
      }
    });
  };

  const drawSimpleLine = (canvasId, labels, data, color = '#f5d060') => {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          data,
          borderColor: color,
          backgroundColor: 'rgba(245,208,96,0.08)',
          fill: true,
          tension: 0.4,
          borderWidth: 2.5,
          pointRadius: 3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: '#8ab4cc', font: { size: 9 } }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#8ab4cc', font: { size: 9 } }, grid: { color: 'rgba(255,255,255,0.05)' } }
        }
      }
    });
  };

  const drawSimpleBar = (canvasId, labels, data, color = '#5b8fc9') => {
    destroyChart(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{ data, backgroundColor: color, borderRadius: 4, barPercentage: 0.65 }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: '#8ab4cc', font: { size: 9 } }, grid: { display: false } },
          y: { ticks: { color: '#8ab4cc', font: { size: 9 } }, grid: { color: 'rgba(255,255,255,0.05)' } }
        }
      }
    });
  };

  return {
    drawAttendanceTrend,
    drawGenderDonut,
    drawGradePerformance,
    drawFeeDonut,
    drawStaffCategoryDonut,
    drawSubjectBars,
    drawMarksEntryProgress,
    drawEnrollmentDonut,
    drawRiskRadar,
    drawSimpleLine,
    drawSimpleBar
  };

})();
