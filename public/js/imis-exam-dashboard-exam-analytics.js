/**
 * IMIS Examination Analytics Dashboard (Rev 305) — exams only, no CA/competency.
 */
(function (global) {
  const REV = "rev305";
  const API = "/api/exam-engine/dashboard/exam-analytics";

  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div");
    d.textContent = String(t ?? "");
    return d.innerHTML;
  }

  function fmtNum(n) {
    const v = Number(n);
    return Number.isNaN(v) ? String(n ?? "—") : v.toLocaleString();
  }

  function ctxQuery() {
    const ctx = global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE?.getContext?.() || {};
    const parts = [];
    const inst = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
    if (inst) parts.push(`institution_id=${inst}`);
    ["academic_year", "term", "grade", "stream", "learning_area"].forEach((k) => {
      if (ctx[k]) parts.push(`${k}=${encodeURIComponent(ctx[k])}`);
    });
    return parts.length ? `?${parts.join("&")}` : "";
  }

  async function fetchData() {
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(`${API}${ctxQuery()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  }

  function tbl(title, cols, rows) {
    return `<section class="ex-d305-section"><h5>${esc(title)}</h5>
      <table class="ex-table ex-d305-table"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
      <tbody>${rows.length ? rows.join("") : `<tr><td colspan="${cols.length}" class="small-note">No data.</td></tr>`}</tbody></table></section>`;
  }

  function render(data) {
    const ep = data.exam_performance || {};
    const gradeRows = (data.grade_analysis || []).map((r) => `<tr><td>${esc(r.grade)}</td><td>${esc(r.mean_score)}%</td><td>${fmtNum(r.scripts)}</td></tr>`);
    const streamRows = (data.stream_analysis || []).map((r) => `<tr><td>${esc(r.stream)}</td><td>${esc(r.mean_score)}%</td><td>${fmtNum(r.scripts)}</td></tr>`);
    const laRows = (data.learning_area_analysis || []).map((r) => `<tr><td>${esc(r.learning_area)}</td><td>${esc(r.mean_score)}%</td><td>${fmtNum(r.scripts)}</td></tr>`);
    const qRows = (data.question_analysis || []).map((r) => `<tr><td>${esc(r.subject)}</td><td>${fmtNum(r.items)}</td></tr>`);
    const tRows = (data.term_trends || []).map((r) => `<tr><td>${esc(r.term)}</td><td>${esc(r.mean_score)}%</td><td>${fmtNum(r.scripts)}</td></tr>`);
    const mk = data.marking || {};
    const sec = data.security || {};

    return `<div class="ex-d305" data-dashboard="exam-analytics">
      <div class="ex-d305-kpi-row">${(data.kpis || []).map((k) =>
        `<article class="ex-d305-kpi"><strong>${esc(typeof k.value === "number" ? fmtNum(k.value) : k.value)}</strong><span>${esc(k.label)}</span></article>`
      ).join("")}</div>
      <section class="ex-d305-section"><h5>Exam Performance</h5>
        <div class="ex-d305-stat-row">
          <article><strong>${esc(ep.mean_score || 0)}%</strong><span>Mean</span></article>
          <article><strong>${fmtNum(ep.total_exams || 0)}</strong><span>Exams</span></article>
          <article><strong>${fmtNum(ep.scripts_marked || 0)}</strong><span>Scripts</span></article>
        </div>
      </section>
      <div class="ex-d305-scroll-row">
        ${tbl("Grade Analysis", ["Grade", "Mean", "Scripts"], gradeRows)}
        ${tbl("Stream Analysis", ["Stream", "Mean", "Scripts"], streamRows)}
        ${tbl("Learning Area", ["LA", "Mean", "Scripts"], laRows)}
      </div>
      <div class="ex-d305-scroll-row">
        ${tbl("Question Bank by Subject", ["Subject", "Items"], qRows)}
        ${tbl("Term Trends", ["Term", "Mean", "Scripts"], tRows)}
        <section class="ex-d305-section"><h5>Marking & Security</h5>
          <div class="ex-d305-stat-row">
            <article><strong>${fmtNum(mk.pct_complete || 0)}%</strong><span>Marked</span></article>
            <article><strong>${fmtNum(mk.pending_moderation || 0)}</strong><span>Moderation</span></article>
            <article class="ex-d305-stat-warn"><strong>${fmtNum(sec.open_incidents || 0)}</strong><span>Security</span></article>
          </div>
        </section>
      </div>
      <div class="ex-d305-action-row">${(data.quick_actions || []).map((a) =>
        `<button type="button" class="ax-btn ax-btn--sm" data-exam-engine-module="${esc(a.module)}">${esc(a.label)}</button>`
      ).join("")}</div>
    </div>`;
  }

  function wire(root) {
    root?.querySelectorAll("[data-exam-engine-module]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (global.IMIS_EXAM_ENGINE?.routeSubmodule) void global.IMIS_EXAM_ENGINE.routeSubmodule(btn.getAttribute("data-exam-engine-module"));
      });
    });
  }

  async function mount(container) {
    if (!container) return;
    container.innerHTML = `<div class="ex-d305-loading">Loading examination analytics…</div>`;
    try {
      const data = await fetchData();
      container.innerHTML = render(data);
      wire(container.firstElementChild);
    } catch (err) {
      container.innerHTML = `<div class="ex-d305-error">${esc(err.message)}</div>`;
    }
  }

  global.IMIS_EXAM_DASHBOARD_EXAM_ANALYTICS = { REV, API, render, wire, mount, fetchData };
})(typeof window !== "undefined" ? window : globalThis);
