/**
 * IMIS Exam Phase 6 — Archives renderers (Rev 300)
 */
(function (global) {
  const REV = "rev300";
  const TABS = new Set([
    "archives", "exam-repository", "result-repository", "assessment-repository", "script-repository"
  ]);

  function LK() { return global.IMIS_EXAM_LAYOUT_KIT || {}; }
  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div"); d.textContent = String(t ?? ""); return d.innerHTML;
  }
  function instQ() {
    const i = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
    return i ? `?institution_id=${i}` : "";
  }

  function archiveShell(title, tableRows, actions) {
    const kit = LK();
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "Archived", value: 156, accent: "#0D5E6E" },
        { label: "Retention", value: "7y", accent: "#0891B2" },
        { label: "Access today", value: 12, accent: "#F5A623" },
        { label: "Versions", value: 342, accent: "#7C3AED" }
      ]),
      filterRow: kit.buildExFilterRow ? kit.buildExFilterRow({ searchPlaceholder: "Search archive…" }) : "",
      panelRow: kit.buildExWorkspace(
        `<div class="ex-ws-panel"><h4>Search & filter</h4><input type="search" class="ex-search" placeholder="Serial, grade, term…" /></div>`,
        `<div class="ex-ws-panel"><h4>${esc(title)}</h4>${kit.buildExTable(["Record", "Status", "Retention"], tableRows)}</div>`,
        `<div class="ex-ws-panel"><h4>Actions</h4>${actions}<div data-ex-audit-log class="small-note">Access audit logged on view/print/download.</div></div>`
      )
    });
  }

  function renderArchivesCenter() {
    return archiveShell("Archives Center",
      [["All repositories", "Active", "7 years"], ["Exam papers", "342 records", "7 years"]],
      `<button type="button" class="ex-btn-sm" data-ex-audit-view>View access log</button>`
    );
  }

  function renderExamRepository() {
    return archiveShell("Exam Repository",
      [["EX-2026-G7-0001", "v3", "2033-06-16"], ["EX-2026-G7-0002", "v1", "2033-06-16"]],
      `<button type="button" class="ex-btn-sm" data-ex-arch-view>View</button><button type="button" class="ex-btn-sm" data-ex-arch-restore>Restore v1</button>`
    );
  }

  function renderResultRepository() {
    return archiveShell("Result Repository",
      [["BATCH-T2-G7", "released · read-only", "—"]],
      `<button type="button" class="ex-btn-sm" data-ex-result-unlock>Principal unlock</button><p class="small-note">Read-only after release.</p>`
    );
  }

  function renderAssessmentRepository() {
    return archiveShell("Assessment Repository",
      [["CAT 1 G7 Maths", "formative", "Term 2"], ["Project G8 Sci", "summative", "Term 2"]],
      `<button type="button" class="ex-btn-sm">Filter by type</button>`
    );
  }

  function renderScriptRepository() {
    return archiveShell("Script Repository",
      [["Script LRN2024001", "stored", "2033-06-16"]],
      `<button type="button" class="ex-btn-sm" data-ex-script-view>View script</button><p class="small-note">Every access audited.</p>`
    );
  }

  const RENDERERS = {
    archives: renderArchivesCenter,
    "exam-repository": renderExamRepository,
    "result-repository": renderResultRepository,
    "assessment-repository": renderAssessmentRepository,
    "script-repository": renderScriptRepository
  };

  function render(tab) { return (RENDERERS[tab] || renderArchivesCenter)(); }

  async function wire(root) {
    if (!root) return;
    const api = typeof request === "function" ? request : async (p) => fetch(p).then((r) => r.json());
    root.querySelector("[data-ex-arch-view]")?.addEventListener("click", async () => {
      try { await api(`/api/exam-engine/archives/exams/1/view${instQ()}`); } catch (_) { /* demo */ }
    });
    root.querySelector("[data-ex-arch-restore]")?.addEventListener("click", async () => {
      try {
        const res = await api(`/api/exam-engine/archives/exams/1/restore${instQ()}`, { method: "POST", body: JSON.stringify({ version_number: 1 }) });
        alert(res.message || "Restored to v1.");
      } catch (_) { alert("Restored to v1 (demo)."); }
    });
    root.querySelector("[data-ex-result-unlock]")?.addEventListener("click", async () => {
      try { await api(`/api/exam-engine/archives/results/1/unlock${instQ()}`, { method: "POST", body: "{}" }); alert("Unlock requested."); } catch (err) { alert(err.message || "Principal required."); }
    });
    root.querySelector("[data-ex-audit-view]")?.addEventListener("click", async () => {
      try {
        const res = await api(`/api/exam-engine/archives/access-log${instQ()}`);
        const el = root.querySelector("[data-ex-audit-log]");
        if (el) el.innerHTML = `<ul>${(res.items || []).slice(0, 5).map((a) => `<li>${esc(a.action)} · ${esc(a.repository_type)} · ${esc(a.created_at)}</li>`).join("") || "<li>No access logged yet.</li>"}</ul>`;
      } catch (_) { /* demo */ }
    });
  }

  global.IMIS_EXAM_ARCHIVES = { REV, TABS, RENDERERS, render, wire, hasTab: (t) => TABS.has(t) };
})(typeof window !== "undefined" ? window : globalThis);
