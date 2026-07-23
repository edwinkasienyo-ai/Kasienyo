/**
 * IMIS Achievement Level Dashboard (Rev 305) — outcome engine analytics only.
 */
(function (global) {
  const REV = "rev305";
  const API = "/api/exam-engine/dashboard/achievement-level";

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

  function kpiRow(kpis) {
    return `<div class="ex-d305-kpi-row">${(kpis || []).map((k) =>
      `<article class="ex-d305-kpi"><strong>${esc(typeof k.value === "number" ? fmtNum(k.value) : k.value)}</strong><span>${esc(k.label)}</span></article>`
    ).join("")}</div>`;
  }

  function table(cols, rows) {
    return `<table class="ex-table ex-d305-table"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
      <tbody>${rows.length ? rows.join("") : `<tr><td colspan="${cols.length}" class="small-note">No data.</td></tr>`}</tbody></table>`;
  }

  function render(data) {
    const bands = data.band_distribution || [];
    const gradeRows = (data.grade_analysis || []).map((r) =>
      `<tr><td>${esc(r.grade)}</td><td>${esc(r.band)}</td><td>${fmtNum(r.total)}</td></tr>`
    );
    const streamRows = (data.stream_analysis || []).map((r) =>
      `<tr><td>${esc(r.stream)}</td><td>${esc(r.mean_score)}%</td><td>${fmtNum(r.learners)}</td></tr>`
    );
    const laRows = (data.learning_area_analysis || []).map((r) =>
      `<tr><td>${esc(r.learning_area)}</td><td>${esc(r.mean_score)}%</td><td>${fmtNum(r.learners)}</td></tr>`
    );
    const topRows = (data.top_performers || []).map((r) =>
      `<tr><td>${esc(r.learner_name)}</td><td>${esc(r.grade)}</td><td>${esc(r.percentage)}%</td><td>${esc(r.cbc_grade_band)}</td></tr>`
    );
    const supportRows = (data.support_list || []).map((r) =>
      `<tr class="ex-d305-row-warn"><td>${esc(r.learner_name)}</td><td>${esc(r.grade)}</td><td>${esc(r.percentage)}%</td><td>${esc(r.cbc_grade_band)}</td></tr>`
    );
    const pr = data.promotion_readiness || {};
    const actions = (data.quick_actions || []).map((a) =>
      `<button type="button" class="ax-btn ax-btn--sm" data-exam-engine-module="${esc(a.module)}">${esc(a.label)}</button>`
    ).join("");

    return `<div class="ex-d305" data-dashboard="achievement-level">
      ${kpiRow(data.kpis)}
      <section class="ex-d305-section"><h5>EE–EM Distribution</h5>
        <div class="ex-d305-band-row">${bands.map((b) =>
          `<article class="ex-d305-band ex-d305-band--${esc(String(b.band).toLowerCase())}"><strong>${esc(b.band)}</strong><span>${fmtNum(b.total)}</span></article>`
        ).join("")}</div>
      </section>
      <div class="ex-d305-scroll-row">
        <section class="ex-d305-section">${table(["Grade", "Band", "Count"], gradeRows)}</section>
        <section class="ex-d305-section">${table(["Stream", "Mean", "Learners"], streamRows)}</section>
        <section class="ex-d305-section">${table(["Learning Area", "Mean", "Learners"], laRows)}</section>
      </div>
      <div class="ex-d305-scroll-row">
        <section class="ex-d305-section"><h5>Top Performers</h5>${table(["Learner", "Grade", "Score", "Band"], topRows)}</section>
        <section class="ex-d305-section"><h5>Support List</h5>${table(["Learner", "Grade", "Score", "Band"], supportRows)}</section>
        <section class="ex-d305-section"><h5>Promotion Readiness</h5>
          <p><strong>${fmtNum(pr.ready || 0)}</strong> / ${fmtNum(pr.total || 0)} (${fmtNum(pr.pct || 0)}%)</p>
        </section>
      </div>
      <div class="ex-d305-action-row">${actions}</div>
    </div>`;
  }

  function wire(root, hooks) {
    if (!root) return;
    root.querySelectorAll("[data-exam-engine-module]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mod = btn.getAttribute("data-exam-engine-module");
        if (global.IMIS_EXAM_ENGINE?.routeSubmodule) void global.IMIS_EXAM_ENGINE.routeSubmodule(mod);
      });
    });
    root.querySelector("[data-d305-refresh]")?.addEventListener("click", () => hooks?.onRefresh?.());
  }

  async function mount(container, hooks = {}) {
    if (!container) return;
    container.innerHTML = `<div class="ex-d305-loading">Loading achievement dashboard…</div>`;
    try {
      const data = await fetchData();
      container.innerHTML = render(data);
      wire(container.firstElementChild, hooks);
    } catch (err) {
      container.innerHTML = `<div class="ex-d305-error">${esc(err.message)} <button type="button" data-d305-refresh>Retry</button></div>`;
      container.querySelector("[data-d305-refresh]")?.addEventListener("click", () => mount(container, hooks));
    }
  }

  global.IMIS_EXAM_DASHBOARD_ACHIEVEMENT = { REV, API, render, wire, mount, fetchData };
})(typeof window !== "undefined" ? window : globalThis);
