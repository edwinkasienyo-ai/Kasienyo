/**
 * Vacancies Application Processing Hub — teaching & support staff — v330
 */
(function (global) {
  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  const TEACHING_DEMO = [
    {
      id: -901,
      applicant_name: "Demo Teacher",
      id_number: "28471903",
      applicant_email: "demo.teacher@example.com",
      tracking_number: "DEMO-VAC-TCH-2026",
      mobile_number: "0712345678",
      deployment_category: "Junior Secondary",
      level_name: "Junior Secondary",
      major_learning_area: "Mathematics",
      other_learning_area: "Physics",
      slots: 2,
      status: "UNDER_REVIEW",
      created_at: "2026-06-10",
      documents: [
        { type: "ID", name: "id.pdf" },
        { type: "Resume", name: "resume.pdf" },
        { type: "Certificate", name: "cert.pdf" }
      ]
    },
    {
      id: -902,
      applicant_name: "Peter Ochieng",
      id_number: "30192847",
      applicant_email: "peter@demo.imis",
      mobile_number: "0723456789",
      deployment_category: "Primary",
      level_name: "Primary",
      major_learning_area: "ALL",
      other_learning_area: "ALL",
      slots: 1,
      status: "SUBMITTED",
      created_at: "2026-06-09",
      documents: [{ type: "ID", name: "id.pdf" }]
    }
  ];

  const SUPPORT_DEMO = [
    {
      id: -911,
      applicant_name: "Demo Support Staff",
      id_number: "11223344",
      applicant_email: "demo.support@example.com",
      tracking_number: "DEMO-VAC-SUP-2026",
      mobile_number: "0745678901",
      job_type: "Cook",
      deployment_category: "Support",
      slots: 1,
      status: "SUBMITTED",
      created_at: "2026-06-11",
      documents: [{ type: "ID", name: "id.pdf" }, { type: "Resume", name: "cv.pdf" }]
    }
  ];

  const editingIds = new Set();
  const pendingStatus = new Map();
  const pendingSlots = new Map();

  function isVacanciesDemoViewer() {
    if (typeof global.isVacanciesDemoViewer === "function") return global.isVacanciesDemoViewer();
    const r = String(portalContext?.role || global.portalContext?.role || "").toUpperCase();
    return (typeof isSuperSystemDeveloperPortal === "function" && isSuperSystemDeveloperPortal()) ||
      r === "SYSTEM_ADMINISTRATOR" || r === "ICT_MANAGER";
  }

  function staffType(options = {}) {
    return String(options?.vacanciesStaffType || "teaching").toLowerCase() === "support" ? "support" : "teaching";
  }

  function categoryParam(type) {
    return type === "support" ? "support_staff" : "teaching_staff";
  }

  function hubTitle(type) {
    return type === "support" ? "Application Processing Hub (Support Staff)" : "Application Processing Hub (Teaching)";
  }

  function demoFor(type) {
    return type === "support" ? SUPPORT_DEMO : TEACHING_DEMO;
  }

  function setDemoBadge(showBadge) {
    const section = document.getElementById("vacanciesProcessingHubSection");
    if (!section) return;
    let badge = section.querySelector(".imis-demo-ssd-badge");
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "imis-demo-ssd-badge";
      section.querySelector("h4")?.insertAdjacentElement("afterend", badge);
    }
    badge.textContent = "Demo preview (SSD)";
    badge.hidden = !showBadge;
  }

  function docIconsHtml(docs = [], rowId) {
    if (!docs.length) return `<span class="small-note">—</span>`;
    return docs
      .map(
        (d, i) =>
          `<span class="imis-doc-icon-group">
            <span class="small-note">${esc(d.type || "Doc")}</span>
            <button type="button" class="search-action-icon view" data-vph-action="doc-view" data-vph-id="${rowId}" data-vph-doc="${i}" title="View">👁</button>
            <button type="button" class="search-action-icon save" data-vph-action="doc-dl" data-vph-id="${rowId}" data-vph-doc="${i}" title="Download">⬇</button>
            <button type="button" class="search-action-icon edit" data-vph-action="doc-print" data-vph-id="${rowId}" data-vph-doc="${i}" title="Print">🖨</button>
          </span>`
      )
      .join("");
  }

  function buildHubHtml(options = {}) {
    const type = staffType(options);
    const prefix = type === "support" ? "vphs" : "vpht";
    return `
    <section id="vacanciesProcessingHubSection" class="dashboard-section imis-gold-hub submodule-section-gold" data-vph-staff="${esc(type)}">
      <h4>${esc(hubTitle(type))}</h4>
      <p class="small-note">Process vacancy applications — review documents, assign slots, mark outcome.</p>
      <div class="imis-gold-hub__toolbar">
        <label class="av-hub-field"><span>Status</span>
          <select id="${prefix}StatusFilter">
            <option value="">All</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="UNDER_REVIEW">Under review</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </label>
        <button type="button" id="${prefix}RefreshBtn" class="search-action-icon view" title="Refresh">↻</button>
      </div>
      <div id="${prefix}RowsHost" class="imis-gold-process-list"></div>
    </section>
    <div id="vphDetailBackdrop" class="admission-online-detail-backdrop recycle-detail-backdrop" style="display:none" aria-hidden="true">
      <div class="admission-online-detail-panel recycle-detail-panel" role="dialog">
        <div class="admission-online-detail-toolbar">
          <strong>Applicant &amp; Documents</strong>
          <button type="button" id="vphDetailClose" class="search-action-icon delete" title="Close">✕</button>
        </div>
        <pre id="vphDetailBody" class="admission-online-detail-pre"></pre>
      </div>
    </div>`;
  }

  function applicantDetail(row = {}) {
    const docs = Array.isArray(row.documents) ? row.documents : [];
    return [
      `Name: ${row.applicant_name || "-"}`,
      `ID: ${row.id_number || "-"}`,
      `Mobile: ${row.mobile_number || "-"}`,
      `Email: ${row.applicant_email || "-"}`,
      `Deployment: ${row.deployment_category || row.level_name || row.job_type || "-"}`,
      `Major LA: ${row.major_learning_area || "-"}`,
      `Other LA: ${row.other_learning_area || row.other_learning_areas || "-"}`,
      `Status: ${row.status || "-"}`,
      `Submitted: ${String(row.created_at || "").slice(0, 10)}`,
      "",
      "Documents:",
      ...docs.map((d) => `  • ${d.type || "Doc"}: ${d.name || d.path || "attached"}`)
    ].join("\n");
  }

  function rowStatus(row) {
    const id = Number(row.id || 0);
    return pendingStatus.get(id) || row.status || "-";
  }

  function rowSlots(row) {
    const id = Number(row.id || 0);
    return pendingSlots.has(id) ? pendingSlots.get(id) : Number(row.slots || 1);
  }

  function actionIcons(id, editing) {
    return `<span class="imis-hub-process-actions">
      <button type="button" class="search-action-icon view" data-vph-action="view" data-vph-id="${id}" title="View">👁</button>
      <button type="button" class="search-action-icon activate" data-vph-action="approve" data-vph-id="${id}" title="Approve" ${editing ? "" : "disabled"}>✓</button>
      <button type="button" class="search-action-icon delete" data-vph-action="reject" data-vph-id="${id}" title="Reject" ${editing ? "" : "disabled"}>✕</button>
      <button type="button" class="search-action-icon suspend" data-vph-action="waitlist" data-vph-id="${id}" title="Wait list" ${editing ? "" : "disabled"}>⏳</button>
      <button type="button" class="search-action-icon edit" data-vph-action="edit" data-vph-id="${id}" title="Edit">✎</button>
      <button type="button" class="search-action-icon save" data-vph-action="save" data-vph-id="${id}" title="Save" ${editing ? "" : "disabled"}>💾</button>
    </span>`;
  }

  function renderProcessRows(prefix, rows = []) {
    const host = document.getElementById(`${prefix}RowsHost`);
    if (!host) return;
    if (!rows.length) {
      host.innerHTML = `<p class="small-note">No applications to process.</p>`;
      return;
    }

    global.__vphRowsById = Object.fromEntries(rows.map((r) => [Number(r.id), r]));

    host.innerHTML = `<div class="imis-hub-process-table">
      <div class="imis-hub-process-head imis-hub-process-grid imis-hub-process-grid--vacancy">
        <span>No.</span><span>Name</span><span>Mobile No.</span><span>Email</span><span>Deploy</span><span>Date</span><span>Status</span><span>Actions</span>
      </div>
      ${rows
        .map((row, idx) => {
          const id = Number(row.id || 0);
          const date = String(row.created_at || "").slice(0, 10);
          const deploy = row.deployment_category || row.level_name || row.job_type || "-";
          const docs = Array.isArray(row.documents) ? row.documents : [];
          const editing = editingIds.has(id);
          const status = rowStatus(row);
          const slots = rowSlots(row);
          return `<div class="imis-hub-process-item${editing ? " is-editing" : ""}" data-vph-row="${id}">
            <div class="imis-hub-process-grid imis-hub-process-grid--vacancy">
              <div class="imis-hub-process-cell"><span class="cell-lbl">No.</span><span class="cell-val">${esc(String(idx + 1))}</span></div>
              <div class="imis-hub-process-cell"><span class="cell-lbl">Name</span><span class="cell-val">${esc(row.applicant_name || "-")}</span></div>
              <div class="imis-hub-process-cell"><span class="cell-lbl">Mobile No.</span><span class="cell-val">${esc(row.mobile_number || "-")}</span></div>
              <div class="imis-hub-process-cell"><span class="cell-lbl">Email</span><span class="cell-val">${esc(row.applicant_email || "-")}</span></div>
              <div class="imis-hub-process-cell"><span class="cell-lbl">Deploy</span><span class="cell-val">${esc(deploy)}</span></div>
              <div class="imis-hub-process-cell"><span class="cell-lbl">Date</span><span class="cell-val">${esc(date)}</span></div>
              <div class="imis-hub-process-cell"><span class="cell-lbl">Status</span><span class="cell-val" data-vph-status-val="${id}">${esc(status)}</span></div>
              <div class="imis-hub-process-cell imis-hub-process-cell--actions"><span class="cell-lbl">Actions</span>${actionIcons(id, editing)}</div>
            </div>
            <div class="imis-hub-process-sub">
              <span><b>Major LA:</b> ${esc(row.major_learning_area || "-")}</span>
              <span><b>Other LA:</b> ${esc(row.other_learning_area || row.other_learning_areas || "-")}</span>
              <span><b>Slots:</b> <input type="number" min="0" max="99" value="${slots}" data-vph-slots="${id}" style="width:3rem" ${editing ? "" : "disabled"} /></span>
              <span><b>Docs:</b> ${docIconsHtml(docs, id)}</span>
            </div>
          </div>`;
        })
        .join("")}
    </div>`;
  }

  async function saveRow(id, options = {}) {
    const row = global.__vphRowsById?.[id];
    if (!row) return;
    const host = document.getElementById(`${staffType(options) === "support" ? "vphs" : "vpht"}RowsHost`);
    const status = pendingStatus.get(id) || row.status || "";
    const slots = Number(host?.querySelector(`[data-vph-slots="${id}"]`)?.value || rowSlots(row));
    if (!status) {
      alert("Select Approve, Reject, or Wait list while editing.");
      return;
    }
    if (id < 0) {
      row.status = status;
      row.slots = slots;
      pendingStatus.delete(id);
      pendingSlots.delete(id);
      editingIds.delete(id);
      alert(`Demo: saved — ${status}, slots ${slots}.`);
      renderProcessRows(staffType(options) === "support" ? "vphs" : "vpht", Object.values(global.__vphRowsById || {}));
      return;
    }
    try {
      await request(`/api/vacancies/applications/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, slots })
      });
      row.status = status;
      row.slots = slots;
      pendingStatus.delete(id);
      pendingSlots.delete(id);
      editingIds.delete(id);
      alert("Application updated.");
      await loadRows(options);
    } catch (e) {
      alert(e.message);
    }
  }

  function bindProcessActions(options = {}) {
    const prefix = staffType(options) === "support" ? "vphs" : "vpht";
    const host = document.getElementById(`${prefix}RowsHost`);
    if (!host || host.dataset.vphActionsBound === "1") return;
    host.dataset.vphActionsBound = "1";
    host.addEventListener("click", async (evt) => {
      const btn = evt.target.closest("[data-vph-action]");
      if (!btn || btn.disabled) return;
      const action = btn.dataset.vphAction;
      const id = Number(btn.dataset.vphId || 0);
      if (!id) return;
      const row = global.__vphRowsById?.[id];
      if (!row) return;

      if (action === "view" || action === "doc-view") {
        const backdrop = document.getElementById("vphDetailBackdrop");
        const body = document.getElementById("vphDetailBody");
        if (!backdrop || !body) return;
        body.textContent = applicantDetail({ ...row, status: rowStatus(row), slots: rowSlots(row) });
        backdrop.style.display = "flex";
        backdrop.removeAttribute("aria-hidden");
        return;
      }

      if (action === "doc-dl") {
        if (typeof downloadTextFile === "function") {
          downloadTextFile(`applicant-${id}.txt`, applicantDetail(row), "text/plain;charset=utf-8");
        } else {
          alert(applicantDetail(row));
        }
        return;
      }

      if (action === "doc-print") {
        const w = window.open("", "_blank");
        if (w) {
          w.document.write(`<pre>${esc(applicantDetail(row))}</pre>`);
          w.document.close();
          w.print();
        }
        return;
      }

      if (action === "edit") {
        editingIds.add(id);
        if (!pendingStatus.has(id)) pendingStatus.set(id, row.status || "SUBMITTED");
        pendingSlots.set(id, rowSlots(row));
        renderProcessRows(prefix, Object.values(global.__vphRowsById || {}));
        return;
      }

      if (!editingIds.has(id)) return;

      if (action === "approve") {
        pendingStatus.set(id, "APPROVED");
        host.querySelector(`[data-vph-status-val="${id}"]`).textContent = "APPROVED";
        return;
      }
      if (action === "reject") {
        pendingStatus.set(id, "REJECTED");
        host.querySelector(`[data-vph-status-val="${id}"]`).textContent = "REJECTED";
        return;
      }
      if (action === "waitlist") {
        pendingStatus.set(id, "UNDER_REVIEW");
        host.querySelector(`[data-vph-status-val="${id}"]`).textContent = "UNDER_REVIEW";
        return;
      }
      if (action === "save") {
        await saveRow(id, options);
      }
    });
  }

  async function loadRows(options = {}) {
    const type = staffType(options);
    const prefix = type === "support" ? "vphs" : "vpht";
    const status = document.getElementById(`${prefix}StatusFilter`)?.value || "";
    const cat = categoryParam(type);
    const qsParts = [`category=${encodeURIComponent(cat)}`];
    if (status) qsParts.push(`status=${encodeURIComponent(status)}`);
    let usedDemo = false;
    try {
      const data = await request(`/api/vacancies/applications?${qsParts.join("&")}&detail=1`);
      let rows = Array.isArray(data?.applications) ? data.applications : [];
      if (!rows.length && isVacanciesDemoViewer()) {
        rows = status
          ? demoFor(type).filter((r) => String(r.status || "").toUpperCase() === status.toUpperCase())
          : demoFor(type).slice();
        usedDemo = rows.length > 0;
      }
      setDemoBadge(usedDemo);
      renderProcessRows(prefix, rows);
    } catch (e) {
      if (isVacanciesDemoViewer()) {
        setDemoBadge(true);
        renderProcessRows(prefix, demoFor(type));
      } else {
        setDemoBadge(false);
        renderProcessRows(prefix, []);
      }
    }
  }

  function wireVacanciesProcessingHub(options = {}) {
    const type = staffType(options);
    const prefix = type === "support" ? "vphs" : "vpht";
    const section = document.getElementById("vacanciesProcessingHubSection");
    bindProcessActions(options);
    if (!section || section.dataset.vphWired === "1") {
      loadRows(options);
      return;
    }
    section.dataset.vphWired = "1";
    global.__vphStaffType = type;
    document.getElementById(`${prefix}RefreshBtn`)?.addEventListener("click", () => loadRows(options));
    document.getElementById(`${prefix}StatusFilter`)?.addEventListener("change", () => loadRows(options));
    document.getElementById("vphDetailClose")?.addEventListener("click", () => {
      const backdrop = document.getElementById("vphDetailBackdrop");
      if (backdrop) {
        backdrop.style.display = "none";
        backdrop.setAttribute("aria-hidden", "true");
      }
    });
    loadRows(options);
  }

  global.IMIS_VACANCIES_PROCESSING_HUB = {
    buildHubHtml,
    wireVacanciesProcessingHub,
    TEACHING_DEMO,
    SUPPORT_DEMO
  };
  global.wireVacanciesProcessingHub = wireVacanciesProcessingHub;
})(typeof window !== "undefined" ? window : globalThis);
