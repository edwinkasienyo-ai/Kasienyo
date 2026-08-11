/**
 * IMIS HR Vacancies unified hub — declare → advertise → apply → shortlist → vet → approve → award
 */
(function (global) {
  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeHtmlAttribute(value) {
    return escapeHtml(value).replace(/'/g, "&#39;");
  }

  function isDemoViewer() {
    return typeof global.isVacanciesDemoViewer === "function" && global.isVacanciesDemoViewer();
  }

  const STAGE_CONFIG = {
    shortlisting: { filterStatus: "SUBMITTED", advanceTo: "SHORTLISTED", title: "Shortlisting", subtitle: "Review submitted applications and shortlist candidates." },
    vetting: { filterStatus: "SHORTLISTED", advanceTo: "UNDER_VETTING", title: "Vetting", subtitle: "Verify documents and conduct background checks." },
    approving: { filterStatus: "UNDER_VETTING", advanceTo: "APPROVED", title: "Approving", subtitle: "Final approval of vetted candidates." }
  };

  const SUBMODULES = {
    dashboard: { title: "Vacancies Dashboard", subtitle: "Open positions and application pipeline summary." },
    declare: { title: "Declaring Vacancies", subtitle: "Declare new vacancy positions before advertisement." },
    advertisement: { title: "Vacancy Advertisement", subtitle: "Create and publish vacancy postings (HOI)." },
    "application-hub": { title: "Applications Received", subtitle: "Applications received from the vacancies portal." },
    shortlisting: { title: "Shortlisting", subtitle: STAGE_CONFIG.shortlisting.subtitle },
    vetting: { title: "Vetting", subtitle: STAGE_CONFIG.vetting.subtitle },
    approving: { title: "Approving", subtitle: STAGE_CONFIG.approving.subtitle },
    awarding: { title: "Awarding of Letters", subtitle: "Generate provision and appointment letters." },
    "application-process": { title: "Application Processing", subtitle: "Review applications, documents, and outcomes." },
    "load-seed": { title: "Load Vacancies", subtitle: "Seed demo vacancy records for testing." },
    audit: { title: "Audit & Correspondence", subtitle: "Track all stage communications and status changes." },
    provision: { title: "Provision Letter", subtitle: "Generate provision letters for shortlisted applicants." },
    appointment: { title: "Appointment Letter", subtitle: "Generate appointment letters for successful candidates." },
    demo: { title: "Demo (SSD/SSA)", subtitle: "Portal and dashboard demo previews." }
  };

  function resolveFocus(options = {}) {
    const raw = String(options?.vacanciesFocus || options?.focus || "dashboard").toLowerCase();
    return SUBMODULES[raw] ? raw : "dashboard";
  }

  async function renderStagePanel(host, stageKey, options = {}) {
    const cfg = STAGE_CONFIG[stageKey];
    if (!cfg || !host) return;
    host.innerHTML = `<div class="section-card-header hub-section-title"><h3>${escapeHtml(cfg.title)}</h3><p class="small-note">${escapeHtml(cfg.subtitle)}</p></div>
      <div id="vacanciesStageMount" class="imis-vacancies-panel"><p class="small-note">Loading applications…</p></div>`;
    const mount = document.getElementById("vacanciesStageMount");
    try {
      const res = await request(`/api/vacancies/applications?status=${encodeURIComponent(cfg.filterStatus)}&detail=1`);
      const rows = Array.isArray(res?.applications) ? res.applications : [];
      if (!rows.length) {
        mount.innerHTML = `<p class="small-note">No applications at <strong>${escapeHtml(cfg.filterStatus)}</strong> stage.</p>`;
        return;
      }
      mount.innerHTML = `<div class="imis-hub-process-table">
        <div class="imis-hub-process-head imis-hub-process-grid imis-hub-process-grid--vacancy">
          <span>Ref</span><span>Name</span><span>Email</span><span>Status</span><span>Action</span>
        </div>
        ${rows
          .map(
            (row) => `<div class="imis-hub-process-item">
              <div class="imis-hub-process-grid imis-hub-process-grid--vacancy">
                <div class="imis-hub-process-cell"><span class="cell-val">${escapeHtml(row.tracking_number || row.id || "-")}</span></div>
                <div class="imis-hub-process-cell"><span class="cell-val">${escapeHtml(row.applicant_name || "-")}</span></div>
                <div class="imis-hub-process-cell"><span class="cell-val">${escapeHtml(row.applicant_email || "-")}</span></div>
                <div class="imis-hub-process-cell"><span class="cell-val">${escapeHtml(row.status || "-")}</span></div>
                <div class="imis-hub-process-cell">
                  <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-vac-stage-advance="${Number(row.id)}" data-vac-stage-to="${escapeHtmlAttribute(cfg.advanceTo)}">Advance → ${escapeHtml(cfg.advanceTo)}</button>
                </div>
              </div>
            </div>`
          )
          .join("")}
      </div>`;
      mount.querySelectorAll("[data-vac-stage-advance]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = Number(btn.getAttribute("data-vac-stage-advance") || 0);
          const nextStatus = btn.getAttribute("data-vac-stage-to") || cfg.advanceTo;
          if (!id) return;
          if (id < 0) {
            alert(`Demo: advanced to ${nextStatus}.`);
            await renderStagePanel(host, stageKey, options);
            return;
          }
          try {
            await request(`/api/vacancies/applications/${id}`, {
              method: "PATCH",
              body: JSON.stringify({ status: nextStatus, reviewer_comment: `${cfg.title} completed` })
            });
            alert(`Application advanced to ${nextStatus}.`);
            await renderStagePanel(host, stageKey, options);
          } catch (error) {
            alert(error.message || "Could not update application.");
          }
        });
      });
    } catch (error) {
      mount.innerHTML = `<p class="small-note error">${escapeHtml(error.message)}</p>`;
    }
  }

  async function renderDeclarePanel(host) {
    host.innerHTML = `<div class="section-card-header hub-section-title"><h3>Declaring Vacancies</h3><p class="small-note">Declare a vacancy position before advertising it on the portal.</p></div>
      <div class="reg-inline-row reg-inline-row--2">
        <div class="reg-field"><label>Title</label><input id="vacDeclareTitle" placeholder="e.g. Mathematics Teacher" /></div>
        <div class="reg-field"><label>Type</label>
          <select id="vacDeclareType"><option value="teacher">Teacher</option><option value="support_staff">Support Staff</option><option value="bom">BoM</option></select>
        </div>
        <div class="reg-field"><label>Slots</label><input id="vacDeclareSlots" type="number" min="1" value="1" /></div>
        <div class="reg-field"><label>Deployment / Level</label><input id="vacDeclareLevel" placeholder="e.g. Junior Secondary" /></div>
      </div>
      <div class="imis-toolbar-row" data-keep-button-style="1">
        <button type="button" id="vacDeclareSave" class="ax-btn ax-btn--process ax-btn--sm">Declare Vacancy</button>
        <button type="button" id="vacDeclareRefresh" class="ax-btn ax-btn--view ax-btn--sm">Refresh List</button>
      </div>
      <div id="vacDeclareList" class="imis-vacancies-panel"><p class="small-note">Loading declared vacancies…</p></div>`;

    async function loadDeclared() {
      const list = document.getElementById("vacDeclareList");
      try {
        const res = await request("/api/vacancies/positions");
        const rows = Array.isArray(res?.vacancies) ? res.vacancies : [];
        if (!rows.length) {
          list.innerHTML = `<p class="small-note">No declared vacancies yet.</p>`;
          return;
        }
        list.innerHTML = `<table class="data-table"><thead><tr><th>Title</th><th>Type</th><th>Slots</th><th>Status</th></tr></thead><tbody>
          ${rows.map((r) => `<tr><td>${escapeHtml(r.title || "-")}</td><td>${escapeHtml(r.vacancy_type || r.category || "-")}</td><td>${Number(r.slots || 1)}</td><td>${escapeHtml(r.status || "open")}</td></tr>`).join("")}
        </tbody></table>`;
      } catch (error) {
        list.innerHTML = `<p class="small-note error">${escapeHtml(error.message)}</p>`;
      }
    }

    document.getElementById("vacDeclareSave")?.addEventListener("click", async () => {
      try {
        const result = await request("/api/vacancies/positions", {
          method: "POST",
          body: JSON.stringify({
            title: document.getElementById("vacDeclareTitle")?.value || "Vacancy",
            vacancy_type: document.getElementById("vacDeclareType")?.value || "teacher",
            slots: Number(document.getElementById("vacDeclareSlots")?.value || 1),
            level_name: document.getElementById("vacDeclareLevel")?.value || "",
            status: "draft"
          })
        });
        alert(result.message || "Vacancy declared.");
        await loadDeclared();
      } catch (error) {
        alert(error.message || "Could not declare vacancy.");
      }
    });
    document.getElementById("vacDeclareRefresh")?.addEventListener("click", loadDeclared);
    await loadDeclared();
  }

  async function renderAwardingPanel(host, focus) {
    const letterType = focus === "appointment" ? "Appointment" : "Provision";
    host.innerHTML = `<div class="section-card-header"><h3>${letterType} Letter Generator</h3><p class="small-note">${escapeHtml(SUBMODULES.awarding.subtitle)}</p></div>
      <div class="imis-toolbar-row" data-keep-button-style="1">
        <button type="button" class="ax-btn ax-btn--sm ${focus !== "appointment" ? "ax-btn--process" : ""}" data-vac-award-tab="provision">Provision Letters</button>
        <button type="button" class="ax-btn ax-btn--sm ${focus === "appointment" ? "ax-btn--process" : ""}" data-vac-award-tab="appointment">Appointment Letters</button>
      </div>
      <div id="vacAwardFormMount"></div>`;
    const renderLetterForm = (tab) => {
      const mount = document.getElementById("vacAwardFormMount");
      if (!mount) return;
      const lt = tab === "appointment" ? "Appointment" : "Provision";
      mount.innerHTML = `<div class="reg-inline-row reg-inline-row--2">
        <div class="reg-field"><label>Candidate name</label><input id="vacancyLetterCandidate" placeholder="Full name" /></div>
        <div class="reg-field"><label>Position</label><input id="vacancyLetterPosition" placeholder="Job title" /></div>
      </div>
      <div class="imis-toolbar-row" data-keep-button-style="1">
        <button type="button" id="vacancyLetterGenerate" class="ax-btn ax-btn--process ax-btn--sm">Generate ${lt}</button>
        <button type="button" id="vacancyLetterPrint" class="ax-btn ax-btn--print ax-btn--sm">Print</button>
      </div>
      <pre id="vacancyLetterOutput" class="imis-vacancies-letter-output small-note"></pre>`;
      document.getElementById("vacancyLetterGenerate")?.addEventListener("click", () => {
        const name = document.getElementById("vacancyLetterCandidate")?.value || "Candidate";
        const position = document.getElementById("vacancyLetterPosition")?.value || "Position";
        const inst = portalContext?.institution_name || "Institution";
        const text =
          tab === "appointment"
            ? `${inst}\n\nAPPOINTMENT LETTER\n\nDear ${name},\n\nWe are pleased to appoint you as ${position}, effective next term.\n\nPrincipal`
            : `${inst}\n\nPROVISION LETTER\n\nDear ${name},\n\nYou are provisionally shortlisted for ${position}. Further steps will follow.\n\nPrincipal`;
        document.getElementById("vacancyLetterOutput").textContent = text;
      });
      document.getElementById("vacancyLetterPrint")?.addEventListener("click", () => window.print());
    };
    host.querySelectorAll("[data-vac-award-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        host.querySelectorAll("[data-vac-award-tab]").forEach((b) => b.classList.remove("ax-btn--process"));
        btn.classList.add("ax-btn--process");
        renderLetterForm(btn.getAttribute("data-vac-award-tab") || "provision");
      });
    });
    renderLetterForm(focus === "appointment" ? "appointment" : "provision");
  }

  async function renderLoadSeedPanel(host) {
    host.innerHTML = `<div class="section-card-header hub-section-title"><h3>Load Vacancies (Demo)</h3><p class="small-note">Seed demo vacancy records and sample applications for institution testing.</p></div>
      <div class="imis-toolbar-row" data-keep-button-style="1">
        <button type="button" id="vacancyLoadSeedBtn" class="ax-btn ax-btn--process ax-btn--sm">Load Vacancies</button>
      </div>
      <p id="vacancyLoadSeedStatus" class="small-note"></p>
      <div id="vacancyLoadSeedPreview" class="imis-vacancies-panel"></div>`;
    document.getElementById("vacancyLoadSeedBtn")?.addEventListener("click", async () => {
      const status = document.getElementById("vacancyLoadSeedStatus");
      try {
        const result = await request("/api/vacancies/demo-data", { method: "POST", body: JSON.stringify({}) });
        status.textContent = result.message || "Demo vacancies loaded.";
        const preview = document.getElementById("vacancyLoadSeedPreview");
        const list = await request("/api/vacancies/positions");
        const rows = Array.isArray(list?.vacancies) ? list.vacancies : [];
        preview.innerHTML = rows.length
          ? `<table class="data-table"><thead><tr><th>Title</th><th>Status</th><th>Slots</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${escapeHtml(r.title || "-")}</td><td>${escapeHtml(r.status || "open")}</td><td>${Number(r.slots || 1)}</td></tr>`).join("")}</tbody></table>`
          : `<p class="small-note">No vacancies returned after seed.</p>`;
      } catch (error) {
        status.textContent = error.message || "Load failed.";
      }
    });
  }

  async function renderAuditPanel(host) {
    host.innerHTML = `<div class="section-card-header hub-section-title"><h3>Audit &amp; Correspondence</h3><p class="small-note">All vacancy stage communications and status changes.</p></div>
      <div id="vacanciesAuditMount" class="imis-vacancies-panel"><p class="small-note">Loading audit trail…</p></div>`;
    const mount = document.getElementById("vacanciesAuditMount");
    try {
      const res = await request("/api/vacancies/audit");
      const rows = Array.isArray(res?.entries) ? res.entries : [];
      if (!rows.length) {
        mount.innerHTML = `<p class="small-note">No correspondence recorded yet.</p>`;
        return;
      }
      mount.innerHTML = `<table class="data-table"><thead><tr><th>Date</th><th>Stage</th><th>Reference</th><th>Subject</th><th>Status</th><th>Note</th></tr></thead><tbody>
        ${rows
          .map(
            (r) => `<tr>
              <td>${escapeHtml(String(r.date || r.created_at || "").slice(0, 16))}</td>
              <td>${escapeHtml(r.stage || r.kind || "-")}</td>
              <td>${escapeHtml(r.reference || r.tracking_number || "-")}</td>
              <td>${escapeHtml(r.subject || r.applicant_name || r.title || "-")}</td>
              <td>${escapeHtml(r.status || "-")}</td>
              <td>${escapeHtml(r.note || r.reviewer_comment || "-")}</td>
            </tr>`
          )
          .join("")}
      </tbody></table>`;
    } catch (error) {
      mount.innerHTML = `<p class="small-note error">${escapeHtml(error.message)}</p>`;
    }
  }

  async function renderVacanciesHub(options = {}) {
    const focus = resolveFocus(options);
    currentModule = "vacancies-hub";
    setActiveSidebarButton("vacancies-hub");
    document.getElementById("moduleTitle").textContent = "HR Vacancies Management";
    document.getElementById("cards").innerHTML = `
      <div class="card stats-card metric-emphasis"><h4>HR Vacancies</h4><p>${escapeHtml(SUBMODULES[focus].title)}</p></div>
      <div class="card stats-card"><h4>Portal</h4><p>/vacancies-portal.html</p></div>
      <div class="card stats-card"><h4>Workflow</h4><p>Declare → Advertise → Apply → Shortlist → Vet → Approve → Award</p></div>`;
    const host = document.getElementById("formArea");
    if (!host) return;
    resetDataTable("");
    document.querySelector(".main-content .table-area").style.display = "none";

    if (focus === "dashboard") {
      host.innerHTML = `<div class="section-card-header hub-section-title"><h3>Vacancies Dashboard</h3><p class="small-note">${escapeHtml(SUBMODULES.dashboard.subtitle)}</p></div><div id="vacanciesDashboardMount" class="imis-vacancies-panel"><p class="small-note">Loading metrics…</p></div>`;
      try {
        const stats = await request("/api/vacancies/dashboard");
        const s = stats || {};
        document.getElementById("vacanciesDashboardMount").innerHTML = `
          <div class="imis-vacancies-kpi-grid">
            <div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${Number(s.open_vacancies || 0)}</span><span class="imis-vacancies-kpi__label">Open vacancies</span></div>
            <div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${Number(s.pending_applications || 0)}</span><span class="imis-vacancies-kpi__label">Pending applications</span></div>
            <div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${Number(s.approved_applications || 0)}</span><span class="imis-vacancies-kpi__label">Approved</span></div>
          </div>`;
      } catch (error) {
        document.getElementById("vacanciesDashboardMount").innerHTML = `<p class="small-note error">${escapeHtml(error.message)}</p>`;
      }
    } else if (focus === "declare") {
      await renderDeclarePanel(host);
    } else if (focus === "advertisement") {
      host.innerHTML = global.IMIS_VACANCY_ADVERTISEMENT_HUB?.buildHubHtml?.() || `<p class="small-note">Vacancy Advertisement hub loading…</p>`;
      global.wireVacancyAdvertisementHub?.();
    } else if (focus === "application-hub") {
      host.innerHTML = global.IMIS_VACANCIES_APPLICATION_HUB?.buildHubHtml?.(options) || `<p class="small-note">Vacancies Application Hub loading…</p>`;
      global.wireVacanciesApplicationHub?.(options);
    } else if (focus === "application-process") {
      host.innerHTML = global.IMIS_VACANCIES_PROCESSING_HUB?.buildHubHtml?.(options) || `<p class="small-note">Application Processing Hub loading…</p>`;
      global.wireVacanciesProcessingHub?.(options);
    } else if (focus === "shortlisting" || focus === "vetting" || focus === "approving") {
      await renderStagePanel(host, focus, options);
    } else if (focus === "awarding" || focus === "provision" || focus === "appointment") {
      await renderAwardingPanel(host, focus);
    } else if (focus === "load-seed") {
      await renderLoadSeedPanel(host);
    } else if (focus === "audit") {
      await renderAuditPanel(host);
    } else if (focus === "demo") {
      if (!isDemoViewer()) {
        host.innerHTML = `<div class="section-card-header"><h3>Demo (SSD/SSA)</h3><p class="small-note error">Access denied — Super System Developer or Super System Administrator only.</p></div>`;
        injectHorizontalSubmoduleTabs?.("vacancies-hub", options?.vacanciesSubId || `vacancies-${focus}`);
        return;
      }
      host.innerHTML = `<div class="section-card-header submodule-section-gold"><h3>Demo (SSD/SSA)</h3><p class="small-note">${escapeHtml(SUBMODULES.demo.subtitle)}</p></div>
        <section class="dashboard-section imis-vacancies-demo-panel submodule-section-gold">
          <h4>Portal preview</h4>
          <div class="imis-toolbar-row" data-keep-button-style="1">
            <a class="ax-btn ax-btn--process ax-btn--sm" href="/vacancies-portal.html?ssd_demo=1&amp;purpose=teaching" target="_blank" rel="noopener">Teaching portal demo</a>
            <a class="ax-btn ax-btn--process ax-btn--sm" href="/vacancies-portal.html?ssd_demo=1&amp;purpose=support" target="_blank" rel="noopener">Support portal demo</a>
          </div>
        </section>
        <section class="dashboard-section imis-vacancies-demo-panel submodule-section-gold">
          <h4>Seed demo vacancy</h4>
          <button type="button" id="vacancyDemoCreateBtn" class="ax-btn ax-btn--process ax-btn--sm" data-keep-button-style="1">Create Demo Vacancy</button>
          <p id="vacancyDemoStatus" class="small-note"></p>
        </section>`;
      document.getElementById("vacancyDemoCreateBtn")?.addEventListener("click", async () => {
        try {
          const result = await request("/api/vacancies/demo-data", { method: "POST", body: JSON.stringify({}) });
          document.getElementById("vacancyDemoStatus").textContent = result.message || "Demo created.";
        } catch (error) {
          document.getElementById("vacancyDemoStatus").textContent = error.message;
        }
      });
    }

    injectHorizontalSubmoduleTabs?.("vacancies-hub", options?.vacanciesSubId || `vacancies-${focus}`);
    applyCompactIconButtons?.(host);
  }

  global.IMIS_VACANCIES_HUB = { renderVacanciesHub, resolveFocus, SUBMODULES };
})(typeof window !== "undefined" ? window : globalThis);
