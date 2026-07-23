/**
 * IMIS Examination Registration — 7-tab enterprise module (Rev 306)
 */
(function (global) {
  const REV = "rev324";
  const WF_TABS = new Set(["exam-registration", "session-setup-database", "exam-learners-registration", "exam-nominal-roll"]);

  const TABS = [
    { key: "registration-sessions", label: "Sessions" },
    { key: "candidate-registration", label: "Candidates" },
    { key: "learning-area-registration", label: "Learning Areas" },
    { key: "eligibility-verification", label: "Eligibility" },
    { key: "candidate-numbers", label: "Numbers & QR" },
    { key: "registration-reports", label: "Reports" },
    { key: "registration-analytics", label: "Analytics" }
  ];

  let activeTab = TABS[0].key;
  let state = { sessions: [], learners: [], candidates: [], subjects: [], eligibility: [], numbers: [], analytics: null, demo: false };

  function LK() { return global.IMIS_EXAM_LAYOUT_KIT || {}; }
  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div"); d.textContent = String(t ?? ""); return d.innerHTML;
  }
  function instQ(extra) {
    const i = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
    const base = i ? `institution_id=${i}` : "";
    if (!extra) return base ? `?${base}` : "";
    return base ? `?${base}&${extra}` : `?${extra}`;
  }
  async function api(path, opts) {
    if (typeof request === "function") return request(path, opts);
    const res = await fetch(path, { ...opts, headers: { "Content-Type": "application/json", ...(opts?.headers || {}) } });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  }

  function ctxFilters() {
    const ctx = global.IMIS_EXAM_ACADEMIC_CONTEXT || {};
    return {
      session_id: state.selectedSessionId || "",
      grade: ctx.grade || "",
      stream: ctx.stream || ""
    };
  }

  function buildSubNav() {
    return `<nav class="ex-sub-nav imis-exam-reg-subnav" aria-label="Registration tabs">
      ${TABS.map((t) =>
        `<button type="button" class="ex-sub-nav__btn${activeTab === t.key ? " is-active" : ""}" data-reg-tab="${esc(t.key)}">${esc(t.label)}</button>`
      ).join("")}
    </nav>`;
  }

  function filterRow(extra) {
    const f = { ...ctxFilters(), ...extra };
    const sessOpts = state.sessions.map((s) =>
      `<option value="${esc(String(s.id))}"${String(f.session_id) === String(s.id) ? " selected" : ""}>${esc(s.examination_name || s.session_name)} (${esc(s.status)})</option>`
    ).join("");
    return `<div class="ex-filter-row imis-exam-reg-filters">
      <select data-reg-filter="session_id" aria-label="Examination session"><option value="">Select session</option>${sessOpts}</select>
      <select data-reg-filter="grade" aria-label="Grade"><option value="">All grades</option>${(f.grades || []).map((g) => `<option value="${esc(g)}"${f.grade === g ? " selected" : ""}>${esc(g)}</option>`).join("")}</select>
      <select data-reg-filter="stream" aria-label="Stream"><option value="">All streams</option>${(f.streams || []).map((s) => `<option value="${esc(s)}"${f.stream === s ? " selected" : ""}>${esc(s)}</option>`).join("")}</select>
      <input class="ex-search" type="search" data-reg-search placeholder="Search learner…" />
    </div>`;
  }

  function kpiRow(cards) {
    return LK().buildExKpiStrip(cards);
  }

  function renderSessionsTab() {
    const rows = state.sessions.map((s) => [
      esc(s.examination_name || s.session_name),
      esc(s.academic_year),
      esc(s.term),
      esc(s.status),
      esc(s.registration_status || "Closed"),
      `<button type="button" class="ex-btn-sm" data-reg-action="open" data-session-id="${esc(String(s.id))}">Open</button>
       <button type="button" class="ex-btn-sm" data-reg-action="publish" data-session-id="${esc(String(s.id))}">Publish</button>
       <button type="button" class="ex-btn-sm" data-reg-action="close" data-session-id="${esc(String(s.id))}">Close</button>`
    ]);
    return `${kpiRow([
      { label: "Approved Sessions", value: state.sessions.length, accent: "#0D5E6E" },
      { label: "Open Registration", value: state.sessions.filter((s) => s.registration_status === "Open").length, accent: "#16A34A" },
      { label: "Published", value: state.sessions.filter((s) => s.registration_status === "Published").length, accent: "#F5A623" },
      { label: "Context", value: global.IMIS_EXAM_ACADEMIC_CONTEXT?.academic_year || "—", accent: "#0891B2", delta: global.IMIS_EXAM_ACADEMIC_CONTEXT?.term || "" }
    ])}
    ${filterRow()}
    ${state.demo ? `<p class="small-note">No approved planning sessions in database — showing empty state. Create and approve sessions in Examination Planning.</p>` : ""}
    ${LK().buildExTable(["Examination", "Year", "Term", "Status", "Registration", "Actions"], rows)}`;
  }

  function renderCandidatesTab() {
    const roster = state.learners.length ? state.learners : state.candidates;
    const rows = roster.map((r) => {
      const lid = r.learner_id || r.id;
      const registered = state.candidates.some((c) => Number(c.learner_id) === Number(lid));
      return [
        `<input type="checkbox" data-reg-learner="${esc(String(lid))}"${registered ? " checked disabled" : ""} />`,
        esc(r.learner_name || r.full_name),
        esc(r.admission_number),
        esc(r.grade),
        esc(r.stream),
        registered ? `<span class="ex-badge ex-badge-live">Registered</span>` : `<span class="ex-badge">Pending</span>`
      ];
    });
    return `${kpiRow([
      { label: "Learners", value: roster.length, accent: "#0D5E6E" },
      { label: "Registered", value: state.candidates.length, accent: "#16A34A" },
      { label: "Pending", value: Math.max(0, roster.length - state.candidates.length), accent: "#F5A623" },
      { label: "Session", value: state.selectedSessionId || "—", accent: "#0891B2" }
    ])}
    ${filterRow()}
    <div class="ex-action-bar">
      <button type="button" class="ex-btn-sm" data-reg-register="single">Register selected</button>
      <button type="button" class="ex-btn-sm" data-reg-register="bulk">Bulk register (grade)</button>
      <button type="button" class="ex-btn-sm" data-reg-register="stream">Register stream</button>
    </div>
    ${LK().buildExTable(["", "Learner", "Admission #", "Grade", "Stream", "Status"], rows)}`;
  }

  function renderLearningAreasTab() {
    const rows = state.subjects.map((s) => [
      esc(s.learner_name),
      esc(s.grade),
      esc(s.learning_area),
      esc(s.status),
      s.validation_message ? `<span class="small-note" style="color:#B91C1C">${esc(s.validation_message)}</span>` : "—"
    ]);
    const las = state.currentSession?.learning_areas || [];
    return `${kpiRow([
      { label: "Assignments", value: state.subjects.length, accent: "#0D5E6E" },
      { label: "Session LAs", value: las.length, accent: "#F5A623" },
      { label: "Invalid", value: state.subjects.filter((s) => s.status === "invalid").length, accent: "#B91C1C" },
      { label: "Registered", value: state.candidates.length, accent: "#16A34A" }
    ])}
    ${filterRow({ grades: state.currentSession?.grades, streams: state.currentSession?.streams })}
    <div class="ex-action-bar">
      <select data-reg-la-select>${las.map((la) => `<option value="${esc(la)}">${esc(la)}</option>`).join("")}</select>
      <button type="button" class="ex-btn-sm" data-reg-assign-la>Assign to registered</button>
    </div>
    ${LK().buildExTable(["Learner", "Grade", "Learning Area", "Status", "Validation"], rows)}`;
  }

  function renderEligibilityTab() {
    const rows = state.eligibility.map((e) => [
      esc(e.learner_name),
      esc(e.grade),
      esc(e.stream),
      `<span class="ex-badge ${e.eligibility_status === "Eligible" ? "ex-badge-live" : ""}">${esc(e.eligibility_status)}</span>`,
      esc((e.reasons || []).join("; ") || "—")
    ]);
    const counts = state.eligibilityCounts || {};
    return `${kpiRow([
      { label: "Eligible", value: counts.Eligible || 0, accent: "#16A34A" },
      { label: "Provisional", value: counts["Provisionally Eligible"] || 0, accent: "#F5A623" },
      { label: "Not Eligible", value: counts["Not Eligible"] || 0, accent: "#B91C1C" },
      { label: "Verified", value: state.eligibility.length, accent: "#0D5E6E" }
    ])}
    ${filterRow()}
    <div class="ex-action-bar"><button type="button" class="ex-btn-sm" data-reg-verify-eligibility>Run eligibility verification</button></div>
    ${LK().buildExTable(["Learner", "Grade", "Stream", "Status", "Reasons"], rows)}`;
  }

  function renderNumbersTab() {
    const rows = state.numbers.map((n) => [
      esc(n.learner_name),
      esc(n.candidate_number),
      esc(n.grade),
      esc(n.stream),
      n.qr_payload ? `<code class="small-note">${esc(String(n.qr_payload).slice(0, 24))}…</code>` : "—",
      `<button type="button" class="ex-btn-sm" data-reg-print-card data-learner-id="${esc(String(n.learner_id))}">Card</button>`
    ]);
    return `${kpiRow([
      { label: "Numbers issued", value: state.numbers.length, accent: "#0D5E6E" },
      { label: "Registered", value: state.candidates.length, accent: "#16A34A" },
      { label: "Eligible", value: (state.eligibilityCounts?.Eligible || 0), accent: "#F5A623" },
      { label: "QR codes", value: state.numbers.filter((n) => n.qr_payload).length, accent: "#0891B2" }
    ])}
    ${filterRow()}
    <div class="ex-action-bar"><button type="button" class="ex-btn-sm" data-reg-gen-numbers>Generate candidate numbers & QR</button></div>
    ${LK().buildExTable(["Learner", "Candidate #", "Grade", "Stream", "QR", "Actions"], rows)}`;
  }

  function renderReportsTab() {
    return `${kpiRow([
      { label: "Reports", value: 4, accent: "#0D5E6E" },
      { label: "Candidates", value: state.candidates.length, accent: "#16A34A" },
      { label: "Subjects", value: state.subjects.length, accent: "#F5A623" },
      { label: "Numbers", value: state.numbers.length, accent: "#0891B2" }
    ])}
    ${filterRow()}
    <div class="ex-action-bar imis-exam-reg-reports">
      <button type="button" class="ex-btn-sm" data-reg-report="candidates" data-format="pdf">Candidates PDF</button>
      <button type="button" class="ex-btn-sm" data-reg-report="candidates" data-format="excel">Candidates Excel</button>
      <button type="button" class="ex-btn-sm" data-reg-report="eligibility" data-format="csv">Eligibility CSV</button>
      <button type="button" class="ex-btn-sm" data-reg-report="numbers" data-format="pdf">Numbers PDF</button>
    </div>
    <p class="small-note">Reports pull live registration data for the selected examination session. Export uses institution report engine when available.</p>`;
  }

  function renderAnalyticsTab() {
    const k = state.analytics?.kpis || {};
    const elig = k.eligibility || {};
    return `${kpiRow([
      { label: "Registered", value: k.registered ?? "—", accent: "#0D5E6E" },
      { label: "Subjects", value: k.subjects_assigned ?? "—", accent: "#F5A623" },
      { label: "Numbers", value: k.candidate_numbers ?? "—", accent: "#16A34A" },
      { label: "Institution learners", value: k.institution_learners ?? "—", accent: "#0891B2" }
    ])}
    <div class="ex-chart-row">
      ${LK().buildExChartCard("Eligibility mix", "#16A34A", "regEligChart", { text: "Live", cls: "ex-badge-live" })}
      ${LK().buildExChartCard("Registration progress", "#0D5E6E", "regProgressChart", { text: "Session", cls: "ex-badge" })}
    </div>
    <p class="small-note">Eligible: ${elig.Eligible || 0} · Provisional: ${elig["Provisionally Eligible"] || 0} · Not eligible: ${elig["Not Eligible"] || 0}</p>`;
  }

  const TAB_RENDERERS = {
    "registration-sessions": renderSessionsTab,
    "candidate-registration": renderCandidatesTab,
    "learning-area-registration": renderLearningAreasTab,
    "eligibility-verification": renderEligibilityTab,
    "candidate-numbers": renderNumbersTab,
    "registration-reports": renderReportsTab,
    "registration-analytics": renderAnalyticsTab
  };

  function renderShell() {
    const body = (TAB_RENDERERS[activeTab] || renderSessionsTab)();
    return `<div class="imis-exam-registration imis-exam-reg-horizontal">
      ${buildSubNav()}
      <div class="imis-exam-reg-body" data-reg-body>${body}</div>
    </div>`;
  }

  async function loadSessions() {
    try {
      const data = await api(`/api/exam-engine/registration/sessions${instQ()}`);
      state.sessions = data.items || [];
      state.demo = !state.sessions.length;
    } catch (_) {
      state.sessions = [];
      state.demo = true;
    }
  }

  async function loadTabData() {
    const sid = state.selectedSessionId;
    if (!sid && activeTab !== "registration-sessions") return;
    try {
      if (activeTab === "candidate-registration" || activeTab === "registration-sessions") {
        const [learners, candidates] = await Promise.all([
          api(`/api/exam-engine/registration/learners${instQ(sid ? `session_id=${sid}` : "")}`).catch(() => ({ items: [] })),
          sid ? api(`/api/exam-engine/registration/candidates${instQ(`session_id=${sid}`)}`).catch(() => ({ items: [] })) : Promise.resolve({ items: [] })
        ]);
        state.learners = learners.items || [];
        state.candidates = candidates.items || [];
      }
      if (sid && ["learning-area-registration", "eligibility-verification", "candidate-numbers", "registration-reports"].includes(activeTab)) {
        const subs = await api(`/api/exam-engine/registration/candidates/subjects${instQ(`session_id=${sid}`)}`).catch(() => ({ items: [] }));
        state.subjects = subs.items || [];
      }
      if (sid && activeTab === "eligibility-verification") {
        const rep = await api(`/api/exam-engine/registration/reports/eligibility${instQ(`session_id=${sid}`)}`).catch(() => ({ items: [] }));
        state.eligibility = (rep.items || []).map((e) => ({
          learner_name: e.learner_name,
          grade: e.grade,
          stream: e.stream,
          eligibility_status: e.eligibility_status,
          reasons: typeof e.reasons_json === "string" ? JSON.parse(e.reasons_json) : (e.reasons_json || [])
        }));
        state.eligibilityCounts = state.eligibility.reduce((acc, e) => {
          acc[e.eligibility_status] = (acc[e.eligibility_status] || 0) + 1;
          return acc;
        }, {});
      }
      if (sid && activeTab === "candidate-numbers") {
        const rep = await api(`/api/exam-engine/registration/reports/numbers${instQ(`session_id=${sid}`)}`).catch(() => ({ items: [] }));
        state.numbers = rep.items || [];
      }
      if (activeTab === "registration-analytics") {
        const an = await api(`/api/exam-engine/registration/analytics${instQ(sid ? `session_id=${sid}` : "")}`);
        state.analytics = an;
      }
      state.currentSession = state.sessions.find((s) => String(s.id) === String(sid)) || null;
    } catch (_) { /* structured empty */ }
  }

  function renderNominalRollModule() {
    const roster = state.numbers.length ? state.numbers : state.candidates;
    const rows = roster.map((r, idx) => [
      esc(String(idx + 1)),
      esc(r.candidate_number || r.index_number || "—"),
      esc(r.learner_name || r.full_name),
      esc(r.gender || "—"),
      esc(r.grade),
      esc(r.stream),
      esc((r.learning_areas || r.learning_area || "—"))
    ]);
    return `<div class="imis-exam-nominal-roll">
      ${kpiRow([
        { label: "Candidates on roll", value: roster.length, accent: "#0D5E6E" },
        { label: "Session", value: state.selectedSessionId || "—", accent: "#F5A623" },
        { label: "Numbers issued", value: state.numbers.length, accent: "#16A34A" },
        { label: "Year / Term", value: global.IMIS_EXAM_ACADEMIC_CONTEXT?.academic_year || "—", accent: "#0891B2", delta: global.IMIS_EXAM_ACADEMIC_CONTEXT?.term || "" }
      ])}
      ${filterRow()}
      <div class="ex-action-bar">
        <button type="button" class="ex-btn-sm" data-reg-report="candidates" data-format="pdf">Print nominal roll (PDF)</button>
        <button type="button" class="ex-btn-sm" data-reg-report="candidates" data-format="excel">Export Excel</button>
      </div>
      ${LK().buildExTable(["#", "Index / Candidate #", "Name", "Gender", "Grade", "Stream", "Learning area(s)"], rows.length ? rows : [["—", "—", "Select session", "—", "—", "—", "—"]])}
    </div>`;
  }

  function render(tab) {
    if (WF_TABS.has(tab) && global.IMIS_EXAM_WORKFLOW?.render) {
      return global.IMIS_EXAM_WORKFLOW.render(tab);
    }
    if (tab === "exam-nominal-roll") return renderNominalRollModule();
    if (tab === "exam-registration") tab = "registration-sessions";
    if (tab && TABS.some((t) => t.key === tab)) activeTab = tab;
    return renderShell();
  }

  async function refreshBody(root) {
    await loadSessions();
    await loadTabData();
    const body = root.querySelector("[data-reg-body]");
    if (body) body.innerHTML = (TAB_RENDERERS[activeTab] || renderSessionsTab)();
    wireBody(root);
    global.IMIS_EXAM_CHARTS?.progressiveLoad?.(root);
  }

  function wireBody(root) {
    root.querySelectorAll("[data-reg-filter]").forEach((el) => {
      el.addEventListener("change", async () => {
        if (el.dataset.regFilter === "session_id") state.selectedSessionId = el.value || null;
        await refreshBody(root);
      });
    });

    root.querySelectorAll("[data-reg-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const sessionId = btn.dataset.sessionId;
        const action = btn.dataset.regAction;
        try {
          await api(`/api/exam-engine/registration/sessions/${sessionId}/window${instQ()}`, {
            method: "POST",
            body: JSON.stringify({ action })
          });
          await refreshBody(root);
        } catch (e) { alert(e.message || "Action failed."); }
      });
    });

    root.querySelectorAll("[data-reg-register]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const mode = btn.dataset.regRegister;
        const sid = state.selectedSessionId;
        if (!sid) return alert("Select session first.");
        const grade = root.querySelector('[data-reg-filter="grade"]')?.value;
        const stream = root.querySelector('[data-reg-filter="stream"]')?.value;
        const body = { session_id: sid, mode, grade, stream };
        if (mode === "single") {
          const ids = [...root.querySelectorAll("[data-reg-learner]:checked:not(:disabled)")].map((cb) => Number(cb.dataset.regLearner));
          if (!ids.length) return alert("Select learners to register.");
          body.learners = ids.map((id) => ({ learner_id: id }));
          body.mode = "bulk";
        } else if (mode === "bulk" && !grade) {
          return alert("Select grade for bulk registration.");
        }
        try {
          await api(`/api/exam-engine/registration/candidates/register${instQ()}`, { method: "POST", body: JSON.stringify(body) });
          await refreshBody(root);
        } catch (e) { alert(e.message || "Registration failed."); }
      });
    });

    root.querySelector("[data-reg-assign-la]")?.addEventListener("click", async () => {
      const sid = state.selectedSessionId;
      const la = root.querySelector("[data-reg-la-select]")?.value;
      if (!sid || !la) return alert("Select session and learning area.");
      try {
        await api(`/api/exam-engine/registration/candidates/subjects${instQ()}`, {
          method: "POST",
          body: JSON.stringify({ session_id: sid, learning_area: la })
        });
        await refreshBody(root);
      } catch (e) { alert(e.message || "Assignment failed."); }
    });

    root.querySelector("[data-reg-verify-eligibility]")?.addEventListener("click", async () => {
      const sid = state.selectedSessionId;
      if (!sid) return alert("Select session first.");
      try {
        const data = await api(`/api/exam-engine/registration/eligibility/verify${instQ()}`, {
          method: "POST",
          body: JSON.stringify({ session_id: sid })
        });
        state.eligibility = data.items || [];
        state.eligibilityCounts = data.counts || {};
        await refreshBody(root);
      } catch (e) { alert(e.message || "Verification failed."); }
    });

    root.querySelector("[data-reg-gen-numbers]")?.addEventListener("click", async () => {
      const sid = state.selectedSessionId;
      if (!sid) return alert("Select session first.");
      try {
        await api(`/api/exam-engine/registration/candidate-numbers/generate${instQ()}`, {
          method: "POST",
          body: JSON.stringify({ session_id: sid })
        });
        await refreshBody(root);
      } catch (e) { alert(e.message || "Generation failed."); }
    });

    root.querySelectorAll("[data-reg-report]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const sid = state.selectedSessionId;
        if (!sid) return alert("Select session first.");
        const type = btn.dataset.regReport;
        const format = btn.dataset.format || "json";
        try {
          const data = await api(`/api/exam-engine/registration/reports/${type}${instQ(`session_id=${sid}&format=${format}`)}`);
          alert(`Report "${type}" (${format}): ${(data.items || []).length} records ready for export.`);
        } catch (e) { alert(e.message || "Report failed."); }
      });
    });
  }

  async function wire(root, tab) {
    if (!root) return;
    if (WF_TABS.has(tab) && global.IMIS_EXAM_WORKFLOW?.wire) {
      return global.IMIS_EXAM_WORKFLOW.wire(root, tab);
    }
    if (tab === "exam-nominal-roll") {
      await loadSessions();
      await loadTabData();
      wireBody(root);
      return;
    }
    if (tab === "exam-registration") tab = "registration-sessions";
    if (tab && TABS.some((t) => t.key === tab)) activeTab = tab;
    root.querySelectorAll("[data-reg-tab]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        activeTab = btn.dataset.regTab;
        root.querySelectorAll(".ex-sub-nav__btn").forEach((b) => b.classList.toggle("is-active", b.dataset.regTab === activeTab));
        await refreshBody(root);
      });
    });
    await refreshBody(root);
  }

  global.IMIS_EXAM_REGISTRATION = {
    REV,
    TABS: new Set(TABS.map((t) => t.key).concat(["exam-registration", "exam-nominal-roll"])),
    render,
    wire,
    hasTab: (t) => (WF_TABS.has(t) && global.IMIS_EXAM_WORKFLOW?.hasTab?.(t)) || TABS.some((x) => x.key === t)
  };
})(typeof window !== "undefined" ? window : globalThis);
