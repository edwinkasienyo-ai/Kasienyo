"use strict";

(function initControlCentreRequestsHub(global) {
  const WORKFLOW = {
    institution_application: ["SUBMITTED", "UNDER_REVIEW", "ACCEPTED", "APPROVED", "REGISTERED", "REJECTED"],
    vacancy_request: ["SUBMITTED", "UNDER_REVIEW", "APPROVED", "REJECTED"],
    admission_request: [
      "PENDING",
      "UNDER_REVIEW",
      "MORE_INFO",
      "INTERVIEW_REQUESTED",
      "APPROVED",
      "WAITLIST",
      "REJECTED"
    ]
  };

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function api(path, options = {}) {
    if (typeof global.request === "function") return global.request(path, options);
    const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
    const res = await fetch(path, {
      ...options,
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    return data;
  }

  function isSsdActor() {
    const role = String(global.portalContext?.role || "").toUpperCase();
    return role === "SUPER_SYSTEM_DEVELOPER";
  }

  function canOpenRequestsHub() {
    if (isSsdActor()) return true;
    if (typeof global.isSidebarModuleAllowed === "function") {
      if (global.isSidebarModuleAllowed("control-requests")) return true;
      if (global.isSidebarModuleAllowed("communication-requests")) return true;
    }
    if (typeof global.isModuleAllowed === "function") {
      const keys = ["control-requests", "admission", "hr-recruitment", "communication-announcements"];
      return keys.some((k) => global.isModuleAllowed(k));
    }
    return true;
  }

  function kindLabel(kind) {
    if (kind === "institution_application") return "Institution application portal";
    if (kind === "vacancy_request") return "Vacancies portal";
    if (kind === "admission_request") return "Admission portal";
    return kind || "Request";
  }

  function statusBadge(status) {
    const s = String(status || "PENDING").toUpperCase();
    return `<span class="cc-req-status cc-req-status--${escapeHtml(s.toLowerCase())}">${escapeHtml(s.replace(/_/g, " "))}</span>`;
  }

  function workflowRail(kind, currentStatus) {
    const steps = WORKFLOW[kind] || [];
    const current = String(currentStatus || "").toUpperCase();
    const idx = steps.indexOf(current);
    return `<ol class="cc-req-workflow" aria-label="Request workflow">
      ${steps
        .map((step, i) => {
          let cls = "cc-req-workflow__step";
          if (idx >= 0 && i < idx) cls += " is-done";
          if (step === current) cls += " is-current";
          return `<li class="${cls}"><span>${escapeHtml(step.replace(/_/g, " "))}</span></li>`;
        })
        .join("")}
    </ol>`;
  }

  async function loadDetail(kind, id) {
    const data = await api(`/api/control-centre/requests/${encodeURIComponent(kind)}/${id}`);
    return data?.item || data;
  }

  async function patchRequest(kind, id, body) {
    if (kind === "admission_request") {
      return api(`/api/admission/online-requests/${id}`, { method: "PATCH", body: JSON.stringify(body) });
    }
    if (kind === "vacancy_request") {
      return api(`/api/vacancy-requests/${id}`, { method: "PATCH", body: JSON.stringify(body) });
    }
    if (kind === "institution_application") {
      return api(`/api/institution-applications/${id}`, { method: "PATCH", body: JSON.stringify(body) });
    }
    throw new Error("Unsupported request type.");
  }

  function renderDocuments(detail) {
    const docs = Array.isArray(detail?.documents) ? detail.documents : [];
    if (!docs.length) {
      return `<p class="small-note">No uploaded documents on this request. Applicants attach files on the public portal when submitting.</p>`;
    }
    return `<div class="cc-req-docs">
      <h5>Attached documents</h5>
      <ul class="cc-req-docs__list">
        ${docs
          .map((doc) => {
            const href = String(doc.href || "").trim();
            const label = escapeHtml(doc.label || doc.type || "Document");
            if (!href) return `<li>${label} <span class="small-note">(file reference missing)</span></li>`;
            const isSecure = href.includes("/api/secure-uploads/");
            return `<li>
              <a href="${escapeHtml(href)}" class="cc-req-doc-link" ${isSecure ? 'target="_blank" rel="noopener"' : 'target="_blank" rel="noopener"'}
                data-cc-doc-link="${escapeHtml(href)}">${label}</a>
              ${doc.file_name ? `<span class="small-note">${escapeHtml(doc.file_name)}</span>` : ""}
            </li>`;
          })
          .join("")}
      </ul>
    </div>`;
  }

  function renderFieldTable(detail, kind) {
    const skip = new Set([
      "id",
      "status",
      "created_at",
      "payload_json",
      "payload_json_parsed",
      "documents",
      "kind",
      "portal_url",
      "document_list_json"
    ]);
    const rows = [];
    if (kind === "admission_request" && detail?.payload_json_parsed) {
      Object.entries(detail.payload_json_parsed).forEach(([key, value]) => {
        if (value == null || value === "") return;
        if (typeof value === "object") {
          rows.push(
            `<tr><td>${escapeHtml(key)}</td><td><pre class="cc-req-pre">${escapeHtml(JSON.stringify(value, null, 2))}</pre></td></tr>`
          );
        } else {
          rows.push(`<tr><td>${escapeHtml(key)}</td><td>${escapeHtml(String(value))}</td></tr>`);
        }
      });
    }
    Object.entries(detail || {}).forEach(([key, value]) => {
      if (skip.has(key) || value == null || value === "") return;
      if (typeof value === "object") return;
      if (rows.some((r) => r.includes(`>${escapeHtml(key)}</td>`))) return;
      rows.push(`<tr><td>${escapeHtml(key.replace(/_/g, " "))}</td><td>${escapeHtml(String(value))}</td></tr>`);
    });
    if (!rows.length) return `<p class="small-note">No additional fields.</p>`;
    return `<table class="dashboard-table cc-req-detail-table"><tbody>${rows.join("")}</tbody></table>`;
  }

  async function renderControlCentreRequests(container, options = {}) {
    if (!container) return;
    const enterpriseScope = String(options?.requestsScope || "").toLowerCase() === "enterprise";
    if (!canOpenRequestsHub()) {
      container.innerHTML = `<div class="module-header-card submodule-section-gold">
        <h3>Requests</h3>
        <p class="form-notice error">You do not have permission to open the portal requests inbox. Ask your System Developer to grant <strong>control-requests</strong>, <strong>admission</strong>, or <strong>hr-recruitment</strong> module access.</p>
      </div>`;
      return;
    }

    const ssd = isSsdActor();
    let items = [];
    let allItems = [];
    let selected = null;
    let detail = null;
    let filterKind = "";
    let filterStatus = "PENDING";
    let filterSearch = "";

    const reload = async () => {
      const data = await api("/api/notifications/centre");
      allItems = Array.isArray(data?.items) ? data.items : [];
      items = [...allItems];
      if (enterpriseScope) {
        items = items.filter((row) => row.kind === "institution_application");
      } else if (!ssd) {
        items = items.filter((row) => row.kind !== "institution_application");
      }
      if (filterKind) items = items.filter((row) => row.kind === filterKind);
      if (filterStatus) {
        items = items.filter(
          (row) => String(row.status || "").toUpperCase() === String(filterStatus).toUpperCase()
        );
      }
      const q = String(filterSearch || "").trim().toLowerCase();
      if (q) {
        items = items.filter((row) => {
          const hay = [
            row.tracking_number,
            row.reference_number,
            row.title,
            row.email,
            row.phone,
            row.mobile_number,
            row.status
          ]
            .map((v) => String(v || "").toLowerCase())
            .join(" ");
          return hay.includes(q);
        });
      }
    };

    const paintList = () => {
      const listHost = container.querySelector("#ccReqListBody");
      if (!listHost) return;
      if (!items.length) {
        listHost.innerHTML = `<tr><td colspan="7" class="table-empty-state cc-req-empty">No records found.</td></tr>`;
        return;
      }
      listHost.innerHTML = items
        .map((row) => {
          const id = Number(row.id);
          const active = selected && selected.kind === row.kind && Number(selected.id) === id;
          return `<tr class="cc-req-row${active ? " is-active" : ""}" data-kind="${escapeHtml(row.kind)}" data-id="${id}">
            <td>${escapeHtml(kindLabel(row.kind))}</td>
            <td>${escapeHtml(row.tracking_number || row.reference_number || id)}</td>
            <td>${escapeHtml(row.title || "-")}</td>
            <td>${statusBadge(row.status)}</td>
            <td>${escapeHtml(row.email || "-")}</td>
            <td>${escapeHtml(row.phone || row.mobile_number || "-")}</td>
            <td><button type="button" class="ax-btn ax-btn--view ax-btn--sm cc-req-open-btn">Open</button></td>
          </tr>`;
        })
        .join("");
      listHost.querySelectorAll(".cc-req-open-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const tr = btn.closest("tr");
          selected = { kind: tr?.dataset?.kind, id: Number(tr?.dataset?.id || 0) };
          await paintDetail();
          paintList();
        });
      });
    };

    const processRequest = async (nextStatus, comment) => {
      const statusEl = container.querySelector("#ccReqActionStatus");
      if (!selected?.id || !nextStatus) {
        if (statusEl) statusEl.textContent = "Choose a status.";
        return;
      }
      try {
        const body =
          selected.kind === "admission_request"
            ? { status: nextStatus, review_comment: comment }
            : { status: nextStatus, reviewer_comment: comment };
        const result = await patchRequest(selected.kind, selected.id, body);
        if (statusEl) {
          statusEl.textContent =
            result.message ||
            "Processed. The applicant will see the outcome on the portal and receive SMS/email when channels are configured.";
        }
        await reload();
        detail = await loadDetail(selected.kind, selected.id);
        await paintDetail();
        paintList();
        paintDatabase();
      } catch (err) {
        if (statusEl) statusEl.textContent = err.message;
      }
    };

    const paintDetail = async () => {
      const host = container.querySelector("#ccReqDetailPane");
      if (!host) return;
      if (!selected?.id) {
        host.innerHTML = `<p class="small-note">Select a request from the inbox to review all information, attachments, and workflow actions.</p>`;
        return;
      }
      host.innerHTML = `<p class="small-note">Loading request…</p>`;
      try {
        detail = await loadDetail(selected.kind, selected.id);
        if (!detail) {
          host.innerHTML = `<p class="form-notice error">Request not found.</p>`;
          return;
        }
        const allowedStatuses = WORKFLOW[selected.kind] || ["PENDING", "APPROVED", "REJECTED"];
        const tracking = detail.reference_number || detail.tracking_number || detail.reference_id || selected.id;
        const portal = detail.portal_url || "#";
        host.innerHTML = `
          <div class="cc-req-detail">
            <header class="cc-req-detail__head">
              <div>
                <h4>${escapeHtml(kindLabel(selected.kind))}</h4>
                <p class="small-note">Ref <strong>${escapeHtml(tracking)}</strong> · Submitted ${escapeHtml(detail.created_at || "—")}</p>
              </div>
              ${statusBadge(detail.status)}
            </header>
            ${workflowRail(selected.kind, detail.status)}
            <p class="small-note">Source portal: <a href="${escapeHtml(portal)}" target="_blank" rel="noopener">${escapeHtml(portal)}</a> — applicants track status with reference + email.</p>
            ${renderDocuments(detail)}
            <h5>Request information</h5>
            <div class="cc-req-detail__body">${renderFieldTable(detail, selected.kind)}</div>
            <div class="reg-inline-row reg-inline-row--wrap cc-req-actions">
              <div class="reg-field reg-field--grow"><label>Reviewer comment</label>
                <textarea id="ccReqComment" rows="3" placeholder="Visible to applicant when processed">${escapeHtml(detail.reviewer_comment || detail.review_comment || "")}</textarea>
              </div>
              <div class="reg-field"><label>Next status</label>
                <select id="ccReqNextStatus">
                  ${allowedStatuses.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s.replace(/_/g, " "))}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="imis-toolbar-row cc-req-toolbar">
              <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-cc-action="UNDER_REVIEW">Under review</button>
              <button type="button" class="ax-btn ax-btn--save ax-btn--sm" data-cc-action="MORE_INFO">Request info</button>
              <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-cc-action="APPROVED">Accept / Approve</button>
              <button type="button" class="ax-btn ax-btn--delete ax-btn--sm" data-cc-action="REJECTED">Reject</button>
              <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="ccReqProcessBtn">Process &amp; notify (SMS + email)</button>
            </div>
            <p id="ccReqActionStatus" class="small-note" aria-live="polite"></p>
          </div>`;
        host.querySelectorAll("[data-cc-action]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const sel = host.querySelector("#ccReqNextStatus");
            const action = btn.getAttribute("data-cc-action");
            if (sel && action) sel.value = action;
          });
        });
        host.querySelector("#ccReqProcessBtn")?.addEventListener("click", async () => {
          const nextStatus = String(host.querySelector("#ccReqNextStatus")?.value || "").trim();
          const comment = String(host.querySelector("#ccReqComment")?.value || "").trim();
          await processRequest(nextStatus, comment);
        });
        host.querySelectorAll("[data-cc-doc-link]").forEach((link) => {
          link.addEventListener("click", (event) => {
            const href = link.getAttribute("data-cc-doc-link") || "";
            if (!href.includes("/api/secure-uploads/")) return;
            event.preventDefault();
            const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
            fetch(href, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: "same-origin" })
              .then((res) => {
                if (!res.ok) throw new Error("Could not open attachment.");
                return res.blob();
              })
              .then((blob) => {
                const url = URL.createObjectURL(blob);
                window.open(url, "_blank", "noopener");
              })
              .catch((err) => alert(err.message));
          });
        });
      } catch (err) {
        host.innerHTML = `<p class="form-notice error">${escapeHtml(err.message)}</p>`;
      }
    };

    const paintDatabase = () => {
      const listHost = container.querySelector("#ccReqDatabaseBody");
      if (!listHost) return;
      let rows = [...allItems];
      if (enterpriseScope) {
        rows = rows.filter((r) => r.kind === "institution_application");
      } else if (!ssd) rows = rows.filter((r) => r.kind !== "institution_application");
      if (!rows.length) {
        listHost.innerHTML = `<tr><td colspan="6" class="table-empty-state">No requests in the database yet. Submissions from public portals will appear here.</td></tr>`;
        return;
      }
      listHost.innerHTML = rows
        .map(
          (row) => `<tr class="cc-req-db-row" data-kind="${escapeHtml(row.kind)}" data-id="${Number(row.id)}">
              <td>${escapeHtml(kindLabel(row.kind))}</td>
              <td>${escapeHtml(row.tracking_number || row.reference_number || row.id)}</td>
              <td>${escapeHtml(row.title || "-")}</td>
              <td>${statusBadge(row.status)}</td>
              <td>${escapeHtml(row.created_at || "-")}</td>
              <td>${escapeHtml(row.reviewer_comment || row.review_comment || "—")}</td>
            </tr>`
        )
        .join("");
      listHost.querySelectorAll(".cc-req-db-row").forEach((tr) => {
        tr.addEventListener("click", async () => {
          selected = { kind: tr.dataset.kind, id: Number(tr.dataset.id || 0) };
          filterStatus = "";
          const statusSel = container.querySelector("#ccReqFilterStatus");
          if (statusSel) statusSel.value = "";
          await reload();
          paintList();
          await paintDetail();
          tr.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
      });
    };

    container.innerHTML = `
      <div class="module-header-card submodule-section-gold">
        <h3>${enterpriseScope ? "Enterprise Requests" : "Requests — Control Centre"}</h3>
        <p class="small-note">${enterpriseScope ? "All institution application portal submissions — approve, reject, or comment before registration." : "Admission, vacancy, and institution portal requests with approve / reject workflow and reviewer comments."}</p>
      </div>
      <div class="reg-inline-row reg-inline-row--4 cc-req-filters">
        <div class="reg-field"><label>Search</label>
          <input id="ccReqSearchInput" type="search" placeholder="Tracking, title, email…" />
        </div>
        <div class="reg-field"><label>Type</label>
          <select id="ccReqFilterKind">
            <option value="">All types</option>
            ${enterpriseScope ? '<option value="institution_application" selected>Institution application</option>' : `<option value="admission_request">Admission portal</option>
            <option value="vacancy_request">Vacancy portal</option>
            ${ssd ? '<option value="institution_application">Institution application (SSD only)</option>' : ""}`}
          </select>
        </div>
        <div class="reg-field"><label>Status</label>
          <select id="ccReqFilterStatus">
            <option value="">All statuses</option>
            <option value="PENDING" selected>Pending</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="UNDER_REVIEW">Under review</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
        <div class="reg-field reg-field--actions">
          <button type="button" class="ax-btn ax-btn--refresh ax-btn--sm" id="ccReqRefreshBtn">Refresh</button>
        </div>
      </div>
      <div class="cc-req-layout">
        <section class="cc-req-list-panel dashboard-section">
          <h4>Incoming requests</h4>
          <div class="dashboard-table-wrap">
            <table class="dashboard-table">
              <thead><tr><th>Type</th><th>Tracking</th><th>Title</th><th>Status</th><th>Email</th><th>Phone</th><th></th></tr></thead>
              <tbody id="ccReqListBody"></tbody>
            </table>
          </div>
        </section>
        <section class="cc-req-detail-panel dashboard-section" id="ccReqDetailPane">
          <p class="small-note">Select a request to review.</p>
        </section>
      </div>
      <section class="dashboard-section cc-req-database">
        <h4>Request database</h4>
        <p class="small-note">Complete history of all portal requests (click a row to open). Institution application rows are SSD-only.</p>
        <div class="dashboard-table-wrap">
          <table class="dashboard-table">
            <thead><tr><th>Type</th><th>Tracking</th><th>Title</th><th>Status</th><th>Submitted</th><th>Last comment</th></tr></thead>
            <tbody id="ccReqDatabaseBody"></tbody>
          </table>
        </div>
      </section>`;

    container.querySelector("#ccReqSearchInput")?.addEventListener("input", async (e) => {
      filterSearch = String(e.target.value || "");
      await reload();
      paintList();
    });
    container.querySelector("#ccReqFilterKind")?.addEventListener("change", async (e) => {
      filterKind = String(e.target.value || "");
      await reload();
      paintList();
    });
    container.querySelector("#ccReqFilterStatus")?.addEventListener("change", async (e) => {
      filterStatus = String(e.target.value || "");
      await reload();
      paintList();
    });
    container.querySelector("#ccReqRefreshBtn")?.addEventListener("click", async () => {
      await reload();
      paintList();
      paintDatabase();
      if (selected?.id) await paintDetail();
    });

    if (enterpriseScope) filterKind = "institution_application";

    try {
      await reload();
      paintList();
      paintDatabase();
    } catch (err) {
      container.querySelector("#ccReqListBody").innerHTML =
        `<tr><td colspan="7" class="table-empty-state">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  global.renderControlCentreRequests = renderControlCentreRequests;
  global.canOpenControlCentreRequests = canOpenRequestsHub;
})(typeof window !== "undefined" ? window : globalThis);
