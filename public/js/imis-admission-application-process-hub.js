/**

 * Admission Application Process Hub — v334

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

    { key: "applicant_phone", label: "Parent/guardian mobile" },

    { key: "applicant_email", label: "Parent/guardian email" },

    { key: "grade_or_form", label: "Grade" },

    { key: "created_at", label: "Date" },

    { key: "status", label: "Status" }

  ];



  const DEMO_ROWS = [

    {

      id: 900001,

      learner_name: "Wanjiku Kamau",

      learner_type: "NEW",

      grade_or_form: "Grade 7",

      applicant_email: "demo.parent@example.com",

      applicant_phone: "0711000001",

      status: "SUBMITTED",

      created_at: "2026-06-12",

      payload_json_parsed: { parent_guardian_full_name: "Mary Kamau", emergency_contact: "0722111222", residence: "Nairobi" }

    },

    {

      id: -602,

      learner_name: "Otieno Mwangi",

      learner_type: "TRANSFER",

      grade_or_form: "Grade 8",

      applicant_email: "demo.transfer@example.com",

      applicant_phone: "0722000002",

      status: "WAITLIST",

      created_at: "2026-06-11",

      payload_json_parsed: { previous_school_name: "Demo Primary", transfer_reason: "Relocation" }

    }

  ];



  const editingIds = new Set();

  const pendingStatus = new Map();

  let openDetailId = 0;



  function isVacanciesDemoViewer() {

    if (typeof global.isVacanciesDemoViewer === "function") return global.isVacanciesDemoViewer();

    const r = String(portalContext?.role || global.portalContext?.role || "").toUpperCase();

    return (typeof isSuperSystemDeveloperPortal === "function" && isSuperSystemDeveloperPortal()) ||

      r === "SYSTEM_ADMINISTRATOR" || r === "ICT_MANAGER";

  }



  function setDemoBadge(showBadge) {

    const section = document.getElementById("admissionApplicationProcessSection");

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



  function buildHubHtml() {

    return `

    <section id="admissionApplicationProcessSection" class="dashboard-section imis-gold-hub submodule-section-gold">

      <div class="imis-uph-header-row imis-uph-header-row--database imis-aaph-toolbar-row">
        <h4>Admission Application Process Hub</h4>
        <div class="imis-aaph-toolbar-controls">
          <label class="av-hub-field imis-aaph-status-field"><span>Status</span>
            <select id="aaphStatusFilter">
              <option value="">All</option>
              <option value="PENDING">Pending</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="WAITLIST">Wait list</option>
            </select>
          </label>
          <button type="button" id="aaphRefreshBtn" class="search-action-icon view" title="Refresh">↻</button>
          <span class="imis-uph-bio-label">Output</span>
          <select id="aaphOutputMode" aria-label="Output mode">
            <option value="view">View</option>
            <option value="print">Print</option>
            <option value="download">Download</option>
          </select>
          <select id="aaphOutputMethod" aria-label="Download method" disabled>
            <option value="csv">CSV</option>
            <option value="pdf">PDF</option>
            <option value="excel">Excel</option>
          </select>
          <button type="button" id="aaphOutputProcess" class="search-action-icon save imis-icon--xs" title="Process" disabled>⚙</button>
        </div>
      </div>
      <p id="aaphOutputPreview" class="small-note imis-uph-output-preview" hidden></p>
      <div id="aaphRowsHost" class="imis-gold-process-list"></div>

    </section>`;

  }



  function detailText(row = {}) {

    const payload = row.payload_json_parsed || {};

    const extra = Object.keys(payload).length ? JSON.stringify(payload, null, 2) : "No additional details submitted.";

    return extra;

  }



  function rowStatus(row) {

    const id = Number(row.id || 0);

    return pendingStatus.get(id) || row.status || "-";

  }



  function actionIcons(id, row) {

    const status = String(rowStatus(row)).toUpperCase();

    return `<span class="imis-hub-process-actions imis-hub-process-actions--inline">

      <button type="button" class="search-action-icon view" data-aaph-action="view" data-aaph-id="${id}" title="View">👁</button>

      <button type="button" class="search-action-icon activate" data-aaph-action="approve" data-aaph-id="${id}" title="Approve">✓</button>

      <button type="button" class="search-action-icon delete" data-aaph-action="reject" data-aaph-id="${id}" title="Reject">✕</button>

      <button type="button" class="search-action-icon suspend" data-aaph-action="waitlist" data-aaph-id="${id}" title="Wait list">⏳</button>

      <button type="button" class="search-action-icon activate" data-aaph-action="provisional" data-aaph-id="${id}" title="Provisional">📄</button>

      <button type="button" class="search-action-icon save" data-aaph-action="letter" data-aaph-id="${id}" title="Final">✉</button>

      <button type="button" class="search-action-icon save" data-aaph-action="save" data-aaph-id="${id}" title="Save">💾</button>

      <button type="button" class="search-action-icon edit" data-aaph-action="print" data-aaph-id="${id}" title="Print">🖨</button>

      <button type="button" class="search-action-icon view" data-aaph-action="download" data-aaph-id="${id}" title="Download">⬇</button>

      <button type="button" class="search-action-icon view" data-aaph-action="refresh" data-aaph-id="${id}" title="Refresh">↻</button>

    </span>`;

  }



  function rowsToExportObjects(rows = []) {

    return rows.map((row, idx) => {

      const date = String(row.created_at || "").slice(0, 10);

      return {

        No: idx + 1,

        Name: row.learner_name || "-",

        "Parent/guardian mobile": row.applicant_phone || "-",

        "Parent/guardian email": row.applicant_email || "-",

        Grade: row.grade_or_form || "-",

        Date: date,

        Status: rowStatus(row)

      };

    });

  }



  function printApplicationRows(rows = [], title = "Admission Application Process") {

    const w = global.open("", "_blank");

    if (!w) {

      alert("Allow pop-ups to print.");

      return;

    }

    const head = EXPORT_COLS.map((c) => `<th>${esc(c.label)}</th>`).join("");

    const body = rows

      .map((row, idx) => {

        const cells = [

          idx + 1,

          row.learner_name,

          row.applicant_phone,

          row.applicant_email,

          row.grade_or_form,

          String(row.created_at || "").slice(0, 10),

          rowStatus(row)

        ];

        return `<tr>${cells.map((c) => `<td>${esc(String(c ?? "-"))}</td>`).join("")}</tr>`;

      })

      .join("");

    w.document.write(`<!DOCTYPE html><html><head><title>${esc(title)}</title>

      <style>body{font-family:Arial,sans-serif;font-size:11px}table{border-collapse:collapse;width:100%}

      th,td{border:1px solid #ccc;padding:4px 6px}th{background:#f5f5f5}</style></head>

      <body><h2>${esc(title)}</h2><table><thead><tr><th>No</th>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`);

    w.document.close();

    w.focus();

    w.print();

  }



  function printSingleApplication(row = {}) {

    const w = global.open("", "_blank");

    if (!w) {

      alert("Allow pop-ups to print.");

      return;

    }

    const payload = row.payload_json_parsed || {};

    const lines = [

      ["Learner", row.learner_name || "-"],

      ["Grade", row.grade_or_form || "-"],

      ["Parent/guardian mobile", row.applicant_phone || "-"],

      ["Parent/guardian email", row.applicant_email || "-"],

      ["Status", rowStatus(row)],

      ["Date", String(row.created_at || "").slice(0, 10)],

      ["Type", row.learner_type || "-"]

    ];

    const extra = Object.entries(payload)

      .map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(String(v ?? "-"))}</td></tr>`)

      .join("");

    w.document.write(`<!DOCTYPE html><html><head><title>Application — ${esc(row.learner_name || "")}</title>

      <style>body{font-family:Arial,sans-serif;font-size:12px}table{border-collapse:collapse;width:100%;max-width:640px}

      th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}th{background:#f5f5f5;width:40%}</style></head>

      <body><h2>Admission Application</h2><table>

      ${lines.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(String(v))}</td></tr>`).join("")}

      ${extra}</table></body></html>`);

    w.document.close();

    w.focus();

    w.print();

  }



  function downloadSingleApplication(row = {}) {

    const payload = row.payload_json_parsed || {};

    const text = [

      "Admission Application",

      `Learner: ${row.learner_name || "-"}`,

      `Grade: ${row.grade_or_form || "-"}`,

      `Mobile: ${row.applicant_phone || "-"}`,

      `Email: ${row.applicant_email || "-"}`,

      `Status: ${rowStatus(row)}`,

      `Date: ${String(row.created_at || "").slice(0, 10)}`,

      "",

      "Details:",

      JSON.stringify(payload, null, 2)

    ].join("\n");

    if (typeof global.downloadTextFile === "function") {

      const safeName = String(row.learner_name || "application").replace(/[^a-z0-9_-]+/gi, "-");

      global.downloadTextFile(`admission-application-${safeName}.txt`, text, "text/plain;charset=utf-8");

      return;

    }

    alert(text);

  }



  function generateProvisionalAdmission(row = {}) {

    const name = row.learner_name || "Applicant";

    const grade = row.grade_or_form || "—";

    const text = [

      "PROVISIONAL ADMISSION (Demo)",

      "",

      `Dear Parent/Guardian of ${name},`,

      "",

      `We are pleased to inform you that ${name} has been provisionally admitted to ${grade}, subject to verification of documents and payment of required fees.`,

      "",

      `Status: ${rowStatus(row)}`,

      `Reference: APP-${Number(row.id || 0) || "DEMO"}`,

      "",

      "Please report to the institution on the date communicated in your final admission letter.",

      "",

      "Yours faithfully,",

      "Admissions Office"

    ].join("\n");

    if (isVacanciesDemoViewer() || Number(row.id) < 0 || Number(row.id) === 900001) {

      const w = global.open("", "_blank");

      if (w) {

        w.document.write(`<pre style="font-family:Arial,sans-serif;white-space:pre-wrap;padding:24px">${esc(text)}</pre>`);

        w.document.close();

        w.focus();

        w.print();

        return;

      }

    }

    alert(text);

  }



  function generateAdmissionLetter(row = {}) {

    const name = row.learner_name || "Applicant";

    const grade = row.grade_or_form || "—";

    const status = String(rowStatus(row) || "").toUpperCase();

    if (!["APPROVED", "SUBMITTED", "WAITLIST"].includes(status)) {

      alert("Approve or wait-list the application before generating an admission letter.");

      return;

    }

    const text = [

      "ADMISSION LETTER (Demo)",

      "",

      `Dear Parent/Guardian of ${name},`,

      "",

      `Following review of your application, ${name} is offered a place in ${grade}.`,

      "",

      `Application status: ${status}`,

      `Date: ${String(row.created_at || "").slice(0, 10)}`,

      "",

      "Please complete enrolment and report on the opening day with required documents.",

      "",

      "Principal / Head of Institution"

    ].join("\n");

    if (Number(row.id) > 0 && Number(row.id) !== 900001 && typeof request === "function") {

      request(`/api/admission/online-requests/${Number(row.id)}/letter`, { method: "POST" })

        .then((result) => alert(result?.message || "Admission letter queued."))

        .catch(() => {

          const w = global.open("", "_blank");

          if (w) {

            w.document.write(`<pre style="font-family:Arial,sans-serif;white-space:pre-wrap;padding:24px">${esc(text)}</pre>`);

            w.document.close();

            w.focus();

            w.print();

          }

        });

      return;

    }

    const w = global.open("", "_blank");

    if (w) {

      w.document.write(`<pre style="font-family:Arial,sans-serif;white-space:pre-wrap;padding:24px">${esc(text)}</pre>`);

      w.document.close();

      w.focus();

      w.print();

    } else {

      alert(text);

    }

  }



  function refreshOutputControls() {

    const mode = String(document.getElementById("aaphOutputMode")?.value || "view");

    const methodEl = document.getElementById("aaphOutputMethod");

    const processBtn = document.getElementById("aaphOutputProcess");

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

    const rows = Object.values(global.__aaphRowsById || {});

    const mode = String(document.getElementById("aaphOutputMode")?.value || "view");

    const method = String(document.getElementById("aaphOutputMethod")?.value || "csv");

    if (!rows.length) {

      alert("No applications to output.");

      return;

    }

    const preview = document.getElementById("aaphOutputPreview");

    if (mode === "view") {

      if (preview) {

        preview.hidden = false;

        preview.textContent = `${rows.length} application(s) loaded. Use row actions or Print/Download to export.`;

      }

      document.getElementById("admissionApplicationProcessSection")?.scrollIntoView({ behavior: "smooth", block: "start" });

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

        "admission-applications-process.csv",

        global.rowsToCsv(rowsToExportObjects(rows)),

        "text/csv;charset=utf-8"

      );

    }

  }



  function renderProcessRows(rows = []) {

    const host = document.getElementById("aaphRowsHost");

    if (!host) return;

    if (!rows.length) {

      host.innerHTML = `<p class="small-note">No applications to process.</p>`;

      return;

    }



    global.__aaphRowsById = Object.fromEntries(rows.map((r) => [Number(r.id), r]));



    host.innerHTML = `<div class="imis-hub-process-table">

      <div class="imis-hub-process-head imis-hub-process-grid">

        <span>No.</span><span>Name</span><span>Parent/guardian mobile</span><span>Parent/guardian email</span><span>Grade</span><span>Date</span><span>Status</span><span>Actions</span>

      </div>

      ${rows

        .map((row, idx) => {

          const id = Number(row.id || 0);

          const date = String(row.created_at || "").slice(0, 10);

          const editing = editingIds.has(id);

          const status = rowStatus(row);

          const detailOpen = openDetailId === id;

          return `<div class="imis-hub-process-item-wrap" data-aaph-wrap="${id}">

            <div class="imis-hub-process-item imis-hub-process-grid imis-hub-process-grid--application${editing ? " is-editing" : ""}" data-aaph-row="${id}">

              <div class="imis-hub-process-cell"><span class="cell-lbl">No.</span><span class="cell-val">${esc(String(idx + 1))}</span></div>
              <div class="imis-hub-process-cell"><span class="cell-lbl">Name</span><span class="cell-val">${esc(row.learner_name || "-")}</span></div>
              <div class="imis-hub-process-cell"><span class="cell-lbl">Parent/guardian mobile</span><span class="cell-val">${esc(row.applicant_phone || "-")}</span></div>
              <div class="imis-hub-process-cell"><span class="cell-lbl">Parent/guardian email</span><span class="cell-val">${esc(row.applicant_email || "-")}</span></div>
              <div class="imis-hub-process-cell"><span class="cell-lbl">Grade</span><span class="cell-val">${esc(row.grade_or_form || "-")}</span></div>
              <div class="imis-hub-process-cell"><span class="cell-lbl">Date</span><span class="cell-val">${esc(date)}</span></div>
              <div class="imis-hub-process-cell"><span class="cell-lbl">Status</span><span class="cell-val" data-aaph-status-val="${id}">${esc(status)}</span></div>
              <div class="imis-hub-process-cell imis-hub-process-cell--actions"><span class="cell-lbl">Actions</span>${actionIcons(id, row)}</div>

            </div>

            <pre class="imis-hub-inline-detail${detailOpen ? "" : " hidden"}" data-aaph-detail="${id}">${esc(detailOpen ? detailText(row) : "")}</pre>

          </div>`;

        })

        .join("")}

    </div>`;

  }



  async function saveRow(id) {

    const row = global.__aaphRowsById?.[id];

    if (!row) return;

    const status = pendingStatus.get(id) || row.status || "APPROVED";

    if (id < 0 || id === 900001) {

      row.status = status;

      pendingStatus.delete(id);

      editingIds.delete(id);

      alert(`Demo: application marked ${status}.`);

      renderProcessRows(Object.values(global.__aaphRowsById || {}));

      return;

    }

    try {

      await request(`/api/admission/online-requests/${id}`, {

        method: "PATCH",

        body: JSON.stringify({ status, review_comment: "" })

      });

      row.status = status;

      pendingStatus.delete(id);

      editingIds.delete(id);

      alert("Application updated.");

      await loadRows();

    } catch (e) {

      alert(e.message);

    }

  }



  function bindProcessActions() {

    const host = document.getElementById("aaphRowsHost");

    if (!host || host.dataset.aaphActionsBound === "1") return;

    host.dataset.aaphActionsBound = "1";

    host.addEventListener("click", async (evt) => {

      const btn = evt.target.closest("[data-aaph-action]");

      if (!btn || btn.disabled) return;

      const action = btn.dataset.aaphAction;

      const id = Number(btn.dataset.aaphId || 0);

      if (!id) return;

      const row = global.__aaphRowsById?.[id];

      if (!row) return;



      if (action === "view") {

        openDetailId = openDetailId === id ? 0 : id;

        renderProcessRows(Object.values(global.__aaphRowsById || {}));

        if (openDetailId) {

          host.querySelector(`[data-aaph-detail="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });

        }

        return;

      }



      if (action === "print") {

        printSingleApplication(row);

        return;

      }

      if (action === "download") {

        downloadSingleApplication(row);

        return;

      }

      if (action === "provisional") {

        generateProvisionalAdmission(row);

        return;

      }

      if (action === "letter") {

        generateAdmissionLetter(row);

        return;

      }



      if (action === "refresh") {
        await loadRows();
        return;
      }

      if (action === "approve") {
        pendingStatus.set(id, "APPROVED");
        editingIds.add(id);
        host.querySelector(`[data-aaph-status-val="${id}"]`).textContent = "APPROVED";
        return;
      }

      if (action === "reject") {
        pendingStatus.set(id, "REJECTED");
        editingIds.add(id);
        host.querySelector(`[data-aaph-status-val="${id}"]`).textContent = "REJECTED";
        return;
      }

      if (action === "waitlist") {
        pendingStatus.set(id, "WAITLIST");
        editingIds.add(id);
        host.querySelector(`[data-aaph-status-val="${id}"]`).textContent = "WAITLIST";
        return;
      }

      if (action === "save") {
        await saveRow(id);
      }

    });

  }



  async function loadRows() {

    const status = document.getElementById("aaphStatusFilter")?.value || "";

    const qs = status ? `?status=${encodeURIComponent(status)}` : "";

    let usedDemo = false;

    try {

      const data = await request(`/api/admission/online-requests${qs}`);

      let items = Array.isArray(data?.items) ? data.items : [];
      if (!status) {
        items = items.filter((row) => String(row.status || "PENDING").toUpperCase() !== "PENDING");
      }

      if (!items.length && isVacanciesDemoViewer()) {

        items = status

          ? DEMO_ROWS.filter((r) => String(r.status || "").toUpperCase() === status.toUpperCase())

          : DEMO_ROWS.slice();

        usedDemo = items.length > 0;

      }

      setDemoBadge(usedDemo);

      renderProcessRows(items);

    } catch (e) {

      if (isVacanciesDemoViewer()) {

        setDemoBadge(true);

        renderProcessRows(DEMO_ROWS);

      } else {

        setDemoBadge(false);

        renderProcessRows([]);

      }

    }

    refreshOutputControls();

  }



  function wireAdmissionApplicationProcessHub() {

    const section = document.getElementById("admissionApplicationProcessSection");

    bindProcessActions();

    refreshOutputControls();

    document.getElementById("aaphOutputMode")?.addEventListener("change", refreshOutputControls);

    document.getElementById("aaphOutputMethod")?.addEventListener("change", refreshOutputControls);

    document.getElementById("aaphOutputProcess")?.addEventListener("click", processOutput);

    if (!section || section.dataset.aaphWired === "1") {

      loadRows();

      return;

    }

    section.dataset.aaphWired = "1";

    document.getElementById("aaphRefreshBtn")?.addEventListener("click", loadRows);

    document.getElementById("aaphStatusFilter")?.addEventListener("change", loadRows);

    loadRows();

  }



  global.IMIS_ADMISSION_APPLICATION_PROCESS_HUB = { buildHubHtml, wireAdmissionApplicationProcessHub, DEMO_ROWS };

  global.wireAdmissionApplicationProcessHub = wireAdmissionApplicationProcessHub;

})(typeof window !== "undefined" ? window : globalThis);


