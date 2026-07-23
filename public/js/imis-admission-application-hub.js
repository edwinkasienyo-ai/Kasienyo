/**
 * Admission Application Hub — learner admission applications only — v333
 */
(function (global) {
  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  const EXPORT_COLS = [
    { key: "learner_name", label: "Name" },
    { key: "applicant_phone", label: "Mobile No." },
    { key: "applicant_email", label: "Email" },
    { key: "grade_or_form", label: "Grade" },
    { key: "created_at", label: "Date" },
    { key: "status", label: "Status" }
  ];

  const DEMO_ROWS = [
    {
      id: 900001,
      learner_name: "Wanjiku Kamau",
      applicant_phone: "0711000001",
      applicant_email: "demo.parent@example.com",
      tracking_number: "DEMO-ADM-2026",
      grade_or_form: "Grade 7",
      created_at: "2026-06-12",
      status: "SUBMITTED"
    },
    {
      id: -502,
      learner_name: "Otieno Mwangi",
      applicant_phone: "0722000002",
      applicant_email: "demo.transfer@example.com",
      grade_or_form: "Grade 8",
      created_at: "2026-06-11",
      status: "WAITLIST"
    }
  ];

  function isVacanciesDemoViewer() {
    if (typeof global.isVacanciesDemoViewer === "function") return global.isVacanciesDemoViewer();
    const r = String(portalContext?.role || global.portalContext?.role || "").toUpperCase();
    return (typeof isSuperSystemDeveloperPortal === "function" && isSuperSystemDeveloperPortal()) ||
      r === "SYSTEM_ADMINISTRATOR" || r === "ICT_MANAGER";
  }

  function setDemoBadge(showBadge) {
    const section = document.getElementById("admissionApplicationHubSection");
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

  function normalizeRow(row = {}) {
    return {
      ...row,
      applicant_phone: row.applicant_phone || row.mobile_number || "-",
      created_at: String(row.created_at || "").slice(0, 10)
    };
  }

  function buildHubHtml() {
    return `
    <section id="admissionApplicationHubSection" class="dashboard-section imis-gold-hub submodule-section-gold">
      <div class="imis-uph-header-row imis-uph-header-row--database">
        <h4>Admission Application Hub</h4>
        <div class="imis-uph-output-bar imis-uph-output-bar--inline">
          <span class="imis-uph-bio-label">Output</span>
          <select id="aahOutputMode" aria-label="Output mode">
            <option value="view">View</option>
            <option value="print">Print</option>
            <option value="download">Download</option>
          </select>
          <select id="aahOutputMethod" aria-label="Download method" disabled>
            <option value="csv">CSV</option>
            <option value="pdf">PDF</option>
            <option value="excel">Excel</option>
          </select>
          <button type="button" id="aahOutputProcess" class="search-action-icon save imis-icon--xs" title="Process" disabled>⚙</button>
        </div>
      </div>
      <p id="aahOutputPreview" class="small-note imis-uph-output-preview" hidden></p>
      <div class="imis-gold-hub__toolbar">
        <label class="av-hub-field"><span>Status</span>
          <select id="aahStatusFilter">
            <option value="">All</option>
            <option value="PENDING">Pending</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="WAITLIST">Wait list</option>
          </select>
        </label>
        <button type="button" id="aahRefreshBtn" class="search-action-icon view" title="Refresh">↻</button>
      </div>
      <div class="imis-gold-hub__table-wrap">
        <table class="dashboard-table imis-gold-hub__table">
          <thead><tr>
            <th>No</th><th>Name</th><th>Mobile No.</th><th>Email</th><th>Grade</th><th>Date</th><th>Status</th>
          </tr></thead>
          <tbody id="aahTableBody"></tbody>
        </table>
      </div>
    </section>`;
  }

  function renderRows(rows = []) {
    const tbody = document.getElementById("aahTableBody");
    if (!tbody) return;
    global.__aahApplicationRows = rows.map(normalizeRow);
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="small-note">No learner admission applications.</td></tr>`;
      return;
    }
    tbody.innerHTML = rows
      .map((row, idx) => {
        const normalized = normalizeRow(row);
        return `<tr>
          <td>${idx + 1}</td>
          <td>${esc(normalized.learner_name || "-")}</td>
          <td>${esc(normalized.applicant_phone || "-")}</td>
          <td>${esc(normalized.applicant_email || "-")}</td>
          <td>${esc(normalized.grade_or_form || "-")}</td>
          <td>${esc(normalized.created_at || "-")}</td>
          <td>${esc(normalized.status || "-")}</td>
        </tr>`;
      })
      .join("");
  }

  function rowsToExportObjects(rows = []) {
    return rows.map((row, idx) => {
      const n = normalizeRow(row);
      return {
        No: idx + 1,
        Name: n.learner_name || "-",
        "Mobile No.": n.applicant_phone || "-",
        Email: n.applicant_email || "-",
        Grade: n.grade_or_form || "-",
        Date: n.created_at || "-",
        Status: n.status || "-"
      };
    });
  }

  function printApplicationRows(rows = []) {
    const w = global.open("", "_blank");
    if (!w) {
      alert("Allow pop-ups to print.");
      return;
    }
    const head = EXPORT_COLS.map((c) => `<th>${esc(c.label)}</th>`).join("");
    const body = rows
      .map((row, idx) => {
        const n = normalizeRow(row);
        const cells = [
          idx + 1,
          n.learner_name,
          n.applicant_phone,
          n.applicant_email,
          n.grade_or_form,
          n.created_at,
          n.status
        ];
        return `<tr>${cells.map((c) => `<td>${esc(String(c ?? "-"))}</td>`).join("")}</tr>`;
      })
      .join("");
    w.document.write(`<!DOCTYPE html><html><head><title>Admission Applications</title>
      <style>body{font-family:Arial,sans-serif;font-size:11px}table{border-collapse:collapse;width:100%}
      th,td{border:1px solid #ccc;padding:4px 6px}th{background:#f5f5f5}</style></head>
      <body><h2>Admission Application Hub</h2><table><thead><tr><th>No</th>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }

  function refreshOutputControls() {
    const mode = String(document.getElementById("aahOutputMode")?.value || "view");
    const methodEl = document.getElementById("aahOutputMethod");
    const processBtn = document.getElementById("aahOutputProcess");
    if (methodEl) {
      methodEl.disabled = mode !== "download";
      if (mode !== "download") methodEl.value = "csv";
    }
    if (processBtn) {
      const method = String(methodEl?.value || "csv");
      processBtn.disabled = !(mode === "view" || mode === "print" || (mode === "download" && method));
    }
  }

  function processOutput() {
    const rows = global.__aahApplicationRows || [];
    const mode = String(document.getElementById("aahOutputMode")?.value || "view");
    const method = String(document.getElementById("aahOutputMethod")?.value || "csv");
    if (!rows.length) {
      alert("No applications to output.");
      return;
    }
    const preview = document.getElementById("aahOutputPreview");
    if (mode === "view") {
      if (preview) {
        preview.hidden = false;
        preview.textContent = `${rows.length} applicant(s) loaded. Use Print or Download to export the full list.`;
      }
      document.getElementById("admissionApplicationHubSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (mode === "print" || method === "pdf") {
      printApplicationRows(rows);
      return;
    }
    if (method === "excel" && typeof global.exportExcel === "function") {
      global.exportExcel();
      return;
    }
    if (typeof global.rowsToCsv === "function" && typeof global.downloadTextFile === "function") {
      global.downloadTextFile(
        "admission-applications.csv",
        global.rowsToCsv(rowsToExportObjects(rows)),
        "text/csv;charset=utf-8"
      );
    }
  }

  async function loadRows() {
    const status = document.getElementById("aahStatusFilter")?.value || "";
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    let usedDemo = false;
    try {
      const data = await request(`/api/admission/online-requests${qs}`);
      let items = Array.isArray(data?.items) ? data.items : [];
      if (!items.length && isVacanciesDemoViewer()) {
        items = status
          ? DEMO_ROWS.filter((r) => String(r.status || "").toUpperCase() === status.toUpperCase())
          : DEMO_ROWS.slice();
        usedDemo = items.length > 0;
      }
      setDemoBadge(usedDemo);
      renderRows(items);
    } catch (e) {
      if (isVacanciesDemoViewer()) {
        const filterStatus = document.getElementById("aahStatusFilter")?.value || "";
        const items = filterStatus
          ? DEMO_ROWS.filter((r) => String(r.status || "").toUpperCase() === filterStatus.toUpperCase())
          : DEMO_ROWS.slice();
        setDemoBadge(true);
        renderRows(items);
      } else {
        setDemoBadge(false);
        renderRows([]);
      }
    }
    refreshOutputControls();
  }

  function wireAdmissionApplicationHub() {
    const section = document.getElementById("admissionApplicationHubSection");
    refreshOutputControls();
    document.getElementById("aahOutputMode")?.addEventListener("change", refreshOutputControls);
    document.getElementById("aahOutputMethod")?.addEventListener("change", refreshOutputControls);
    document.getElementById("aahOutputProcess")?.addEventListener("click", processOutput);
    if (!section || section.dataset.aahWired === "1") {
      loadRows();
      return;
    }
    section.dataset.aahWired = "1";
    document.getElementById("aahRefreshBtn")?.addEventListener("click", loadRows);
    document.getElementById("aahStatusFilter")?.addEventListener("change", loadRows);
    loadRows();
  }

  global.IMIS_ADMISSION_APPLICATION_HUB = { buildHubHtml, wireAdmissionApplicationHub, DEMO_ROWS };
  global.wireAdmissionApplicationHub = wireAdmissionApplicationHub;
})(typeof window !== "undefined" ? window : globalThis);
