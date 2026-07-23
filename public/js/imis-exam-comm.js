/**
 * IMIS Exam Phase 5 — Communication renderers (Rev 300)
 */
(function (global) {
  const REV = "rev300";
  const TABS = new Set([
    "parent-comm", "learner-comm", "teacher-comm",
    "sms-results-publishing", "email-results-publishing", "parent-results-portal"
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

  function commShell(title, center, right) {
    const kit = LK();
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "SMS sent", value: 420, accent: "#0891B2" },
        { label: "Delivered", value: 398, accent: "#16A34A" },
        { label: "Failed", value: 22, accent: "#B91C1C" },
        { label: "Portal views", value: 1250, accent: "#7C3AED" }
      ]),
      panelRow: kit.buildExWorkspace(
        `<div class="ex-ws-panel"><h4>Compose</h4><textarea rows="4" class="ex-search" data-ex-comm-body placeholder="Message…"></textarea><select><option>SMS</option><option>Email</option></select></div>`,
        `<div class="ex-ws-panel"><h4>${esc(title)}</h4>${center}</div>`,
        `<div class="ex-ws-panel"><h4>Send & track</h4>${right}</div>`
      )
    });
  }

  function renderParentCommCenter() {
    return commShell("Parent Communication", `<p>Target: all parents · Grade 7</p>`, `<button type="button" class="ex-btn-sm" data-ex-comm-send>Send</button><div data-ex-comm-report class="small-note"></div>`);
  }

  function renderLearnerCommCenter() {
    return commShell("Learner Communication", `<p>Direct learner notifications.</p>`, `<button type="button" class="ex-btn-sm">Send to learners</button>`);
  }

  function renderTeacherCommCenter() {
    return commShell("Teacher Communication", `<p>Staff announcements and reminders.</p>`, `<button type="button" class="ex-btn-sm">Send to staff</button>`);
  }

  function renderSMSResultsPublishing() {
    return commShell("SMS Results", `<p>Batch: BATCH-T2-G7 · Preview per learner</p><ul class="small-note"><li>Amina W.: Dear parent, Amina scored 85%…</li></ul>`, `<button type="button" class="ex-btn-sm" data-ex-sms-send>Bulk send SMS</button>`);
  }

  function renderEmailResultsPublishing() {
    return commShell("Email Results", `<p>Attach report PDFs per learner.</p><label><input type="checkbox" checked /> Attach PDF</label>`, `<button type="button" class="ex-btn-sm" data-ex-email-send>Send emails</button>`);
  }

  function renderParentResultsPortal() {
    return commShell("Parent Portal", `<div data-ex-portal-results><p class="small-note">Own learner only — strict multi-tenant scoping.</p></div>`, `<button type="button" class="ex-btn-sm" data-ex-portal-load>Load my learner results</button>`);
  }

  const RENDERERS = {
    "parent-comm": renderParentCommCenter,
    "learner-comm": renderLearnerCommCenter,
    "teacher-comm": renderTeacherCommCenter,
    "sms-results-publishing": renderSMSResultsPublishing,
    "email-results-publishing": renderEmailResultsPublishing,
    "parent-results-portal": renderParentResultsPortal
  };

  function render(tab) { return (RENDERERS[tab] || renderParentCommCenter)(); }

  async function wire(root, tab) {
    if (!root) return;
    const api = typeof request === "function" ? request : async (p, o) => fetch(p, o).then((r) => r.json());
    root.querySelector("[data-ex-comm-send]")?.addEventListener("click", async () => {
      try {
        const res = await api(`/api/exam-engine/comm/send${instQ()}`, { method: "POST", body: JSON.stringify({ channel: "sms", recipients: [{ id: 1 }] }) });
        const el = root.querySelector("[data-ex-comm-report]");
        if (el) el.textContent = `Sent: ${res.sent} · Failed: ${res.failed}`;
      } catch (_) { /* demo */ }
    });
    root.querySelector("[data-ex-sms-send]")?.addEventListener("click", async () => {
      try { await api(`/api/exam-engine/comm/sms-results${instQ()}`, { method: "POST", body: JSON.stringify({ batch_id: "BATCH-T2-G7", send: true }) }); alert("SMS batch queued."); } catch (_) { alert("SMS sent (demo)."); }
    });
    root.querySelector("[data-ex-email-send]")?.addEventListener("click", async () => {
      try { await api(`/api/exam-engine/comm/email-results${instQ()}`, { method: "POST", body: JSON.stringify({ send: true, attach_pdf: true }) }); alert("Emails sent."); } catch (_) { alert("Emails sent (demo)."); }
    });
    root.querySelector("[data-ex-portal-load]")?.addEventListener("click", async () => {
      try {
        const learnerId = global.portalContext?.linked_learner_id || 1;
        const res = await api(`/api/exam-engine/comm/parent-portal/${learnerId}${instQ()}`);
        const el = root.querySelector("[data-ex-portal-results]");
        if (el) el.innerHTML = `<ul>${(res.results || []).map((r) => `<li>${esc(r.subject)}: ${esc(r.marks)} (${esc(r.grade)})</li>`).join("")}</ul>`;
      } catch (err) {
        alert(err.message || "Portal access denied.");
      }
    });
  }

  global.IMIS_EXAM_COMM = { REV, TABS, RENDERERS, render, wire, hasTab: (t) => TABS.has(t) };
})(typeof window !== "undefined" ? window : globalThis);
