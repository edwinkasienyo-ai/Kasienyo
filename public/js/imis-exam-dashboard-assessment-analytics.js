/**
 * IMIS Assessment Analytics Dashboard (Rev 305) — continuous assessment only.
 */
(function (global) {
  const REV = "rev305";
  const API = "/api/exam-engine/dashboard/assessment-analytics";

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

  function teacherTable(title, rows, warn) {
    return `<section class="ex-d305-section"><h5>${esc(title)}</h5>
      <table class="ex-table ex-d305-table"><thead><tr><th>Teacher</th><th>Subject</th><th>Grade</th><th>Due</th></tr></thead>
      <tbody>${rows.length ? rows.map((r) =>
        `<tr class="${warn ? "ex-d305-row-warn" : "ex-d305-row-ok"}"><td>${esc(r.teacher_name)}</td><td>${esc(r.subject)}</td><td>${esc(r.grade)}</td><td>${esc(r.due_date || r.submitted_at || "—")}</td></tr>`
      ).join("") : `<tr><td colspan="4" class="small-note">None.</td></tr>`}</tbody></table></section>`;
  }

  function render(data) {
    const submitted = data.teachers_submitted || [];
    const pending = data.teachers_pending || [];
    const overdue = data.overdue_center || [];
    const analysis = data.teacher_analysis || [];

    return `<div class="ex-d305" data-dashboard="assessment-analytics">
      <div class="ex-d305-kpi-row">${(data.kpis || []).map((k) =>
        `<article class="ex-d305-kpi"><strong>${esc(typeof k.value === "number" ? fmtNum(k.value) : k.value)}</strong><span>${esc(k.label)}</span></article>`
      ).join("")}</div>
      <div class="ex-d305-scroll-row">
        ${teacherTable("Submitted Teachers", submitted, false)}
        ${teacherTable("Not Submitted", pending, true)}
        ${teacherTable("Overdue Center", overdue, true)}
      </div>
      <section class="ex-d305-section"><h5>Teacher Analysis</h5>
        <table class="ex-table ex-d305-table"><thead><tr><th>Teacher</th><th>Submitted</th><th>Pending</th></tr></thead>
        <tbody>${analysis.map((r) =>
          `<tr><td>${esc(r.teacher_name)}</td><td class="ex-d305-row-ok">${fmtNum(r.submitted)}</td><td class="ex-d305-row-warn">${fmtNum(r.pending)}</td></tr>`
        ).join("") || `<tr><td colspan="3" class="small-note">No teacher data.</td></tr>`}</tbody></table>
      </section>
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
    container.innerHTML = `<div class="ex-d305-loading">Loading assessment analytics…</div>`;
    try {
      const data = await fetchData();
      container.innerHTML = render(data);
      wire(container.firstElementChild);
    } catch (err) {
      container.innerHTML = `<div class="ex-d305-error">${esc(err.message)}</div>`;
    }
  }

  global.IMIS_EXAM_DASHBOARD_ASSESSMENT_ANALYTICS = { REV, API, render, wire, mount, fetchData };
})(typeof window !== "undefined" ? window : globalThis);
