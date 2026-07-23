/**
 * IMIS CBC Competency Dashboard (Rev 305) — competency only, no exam means.
 */
(function (global) {
  const REV = "rev305";
  const API = "/api/exam-engine/dashboard/cbc-competency";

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

  function render(data) {
    const strands = data.strands || [];
    const subStrands = data.sub_strands || [];
    const heat = data.heat_map || [];
    const risk = data.risk_learners || [];
    const interventions = data.intervention_tracker || [];

    return `<div class="ex-d305" data-dashboard="cbc-competency">
      <div class="ex-d305-kpi-row">${(data.kpis || []).map((k) =>
        `<article class="ex-d305-kpi"><strong>${fmtNum(k.value)}</strong><span>${esc(k.label)}</span></article>`
      ).join("")}</div>
      <div class="ex-d305-scroll-row">
        <section class="ex-d305-section"><h5>Strands</h5>
          <div class="ex-d305-chip-row">${strands.map((s) =>
            `<article class="ex-d305-chip"><strong>${esc(s.strand)}</strong><span>${fmtNum(s.assessed)} · ${esc(s.mastery)}%</span></article>`
          ).join("") || `<span class="small-note">No strand data.</span>`}</div>
        </section>
        <section class="ex-d305-section"><h5>Sub-Strands</h5>
          <div class="ex-d305-chip-row">${subStrands.map((s) =>
            `<article class="ex-d305-chip"><strong>${esc(s.sub_strand)}</strong><span>${fmtNum(s.assessed)} · ${esc(s.mastery)}%</span></article>`
          ).join("") || `<span class="small-note">No sub-strand data.</span>`}</div>
        </section>
      </div>
      <section class="ex-d305-section"><h5>Competency Heat Map</h5>
        <div class="ex-d305-heat-row">${heat.map((h) =>
          `<article class="ex-d305-heat ex-d305-heat--${esc(String(h.band).toLowerCase())}">
            <span>${esc(h.learning_area)}</span><strong>${esc(h.band)}</strong><em>${fmtNum(h.total)}</em>
          </article>`
        ).join("") || `<span class="small-note">No heat map cells.</span>`}</div>
      </section>
      <div class="ex-d305-scroll-row">
        <section class="ex-d305-section"><h5>At-Risk Learners</h5>
          <table class="ex-table ex-d305-table"><thead><tr><th>Learner</th><th>Grade</th><th>LA</th><th>Band</th></tr></thead>
          <tbody>${risk.map((r) => `<tr><td>${esc(r.learner_name)}</td><td>${esc(r.grade)}</td><td>${esc(r.subject)}</td><td>${esc(r.cbc_grade_band)}</td></tr>`).join("") || `<tr><td colspan="4" class="small-note">None flagged.</td></tr>`}</tbody></table>
        </section>
        <section class="ex-d305-section"><h5>Intervention Tracker</h5>
          <table class="ex-table ex-d305-table"><thead><tr><th>Learner</th><th>Grade</th><th>LA</th><th>Action</th></tr></thead>
          <tbody>${interventions.map((i) => `<tr><td>${esc(i.learner_name)}</td><td>${esc(i.grade)}</td><td>${esc(i.learning_area)}</td><td>${esc(i.action)}</td></tr>`).join("") || `<tr><td colspan="4" class="small-note">No interventions.</td></tr>`}</tbody></table>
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
    container.innerHTML = `<div class="ex-d305-loading">Loading CBC competency dashboard…</div>`;
    try {
      const data = await fetchData();
      container.innerHTML = render(data);
      wire(container.firstElementChild);
    } catch (err) {
      container.innerHTML = `<div class="ex-d305-error">${esc(err.message)}</div>`;
    }
  }

  global.IMIS_EXAM_DASHBOARD_CBC = { REV, API, render, wire, mount, fetchData };
})(typeof window !== "undefined" ? window : globalThis);
