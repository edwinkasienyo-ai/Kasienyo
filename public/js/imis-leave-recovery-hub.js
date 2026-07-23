/**
 * IMIS Leave & Time Off Management hub — enterprise v338
 */
(function (global) {
  const API_BASE = "/api/leave-recovery";

  const SUBMODULES = [
    { id: "leave-applications", label: "Leave Applications" },
    { id: "my-leave", label: "My Leave Requests" },
    { id: "leave-approvals", label: "Leave Approval Centre" },
    { id: "leave-calendar", label: "Calendar" },
    { id: "leave-balances", label: "Balance Management" },
    { id: "leave-handover", label: "Lesson Recovery Plan" },
    { id: "leave-analytics", label: "Analytics & Reports" },
    { id: "leave-policies", label: "Policies & Settings" },
    { id: "leave-audit", label: "Audit Centre" }
  ];

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function notify(msg, tone = "info") {
    if (global.imisNotify) return global.imisNotify(msg, tone);
    alert(msg);
  }

  async function api(path, options = {}) {
    if (typeof request === "function") return request(path, options);
    const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
    const res = await fetch(path, {
      ...options,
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

  function kpiCard(label, value, tone = "") {
    return `<div class="imis-lvr-kpi imis-lvr-kpi--${tone || "default"}"><span class="imis-lvr-kpi__value">${esc(value)}</span><span class="imis-lvr-kpi__label">${esc(label)}</span></div>`;
  }

  function resolveFocus(options = {}) {
    const raw = String(
      options?.leaveFocus || options?.leaveRecoveryFocus || options?.ltoFocus || options?.focus || ""
    ).toLowerCase();
    return SUBMODULES.some((t) => t.id === raw) ? raw : "";
  }

  function panel(title, body, actions = "") {
    return `<div class="imis-lvr-panel"><div class="imis-lvr-panel__head"><h4>${esc(title)}</h4>${actions}</div>${body}</div>`;
  }

  function tableWrap(headers, rowsHtml) {
    return `<div class="imis-lvr-table-wrap"><table class="dashboard-table"><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rowsHtml || `<tr><td colspan="${headers.length}">No records.</td></tr>`}</tbody></table></div>`;
  }

  function isSsdDemoViewer() {
    return String(global.portalContext?.role || "").toUpperCase().replace(/[\s-]+/g, "_") === "SUPER_SYSTEM_DEVELOPER";
  }

  function ssdDemoToolbarHtml() {
    if (!isSsdDemoViewer()) return "";
    return `<p class="small-note imis-demo-banner"><strong>SSD demo</strong> — sample leave data for Super System Developer preview only.
      <button type="button" id="ltoSeedDemoGlobal" class="ax-btn ax-btn--sm ax-btn--register">Seed demo data</button></p>`;
  }

  function wireSsdDemoSeed(host, rerender) {
    document.getElementById("ltoSeedDemoGlobal")?.addEventListener("click", async () => {
      try {
        const r = await api(`${API_BASE}/leave/seed-demo`, { method: "POST", body: "{}" });
        notify(r.message || "Demo seeded.", "success");
        if (typeof rerender === "function") await rerender(host);
      } catch (e) {
        notify(e.message, "error");
      }
    });
  }

  async function renderLeaveDashboard(host) {
    const [data, rec, ai] = await Promise.all([
      api(`${API_BASE}/leave/dashboard`).catch(() => ({})),
      api(`${API_BASE}/recovery/dashboard`).catch(() => ({})),
      api(`${API_BASE}/leave/ai/recommendations`).catch(() => ({ suggestions: [] }))
    ]);
    host.innerHTML = panel(
      "Leave Dashboard",
      `<div class="imis-lvr-kpi-grid">
        ${kpiCard("Draft", data.draft_requests ?? 0)}
        ${kpiCard("Active", data.active_requests ?? 0, "gold")}
        ${kpiCard("Pending", data.pending_requests ?? 0, "warn")}
        ${kpiCard("Approved", data.approved_requests ?? 0, "ok")}
        ${kpiCard("Rejected", data.rejected_requests ?? 0)}
        ${kpiCard("On Leave Today", data.staff_on_leave_today ?? 0, "gold")}
        ${kpiCard("Upcoming", data.upcoming_leave ?? 0)}
        ${kpiCard("Overdue Approvals", data.overdue_approvals ?? 0, "warn")}
        ${kpiCard("Recovery Pending", data.recovery_pending ?? rec.handover_pending ?? 0, "warn")}
        ${kpiCard("Low Balances", data.low_balance_staff ?? 0, "warn")}
        ${kpiCard("Compliance %", `${rec.compliance_rate ?? 100}%`, "ok")}
      </div>
      <div class="imis-lvr-subgrid" style="margin-top:1rem">
        <div class="imis-lvr-panel imis-lvr-panel--compact"><h5>AI Recommendations</h5>
          <ul class="imis-lvr-list">${(ai.suggestions || []).map((s) => `<li><strong>${esc(s.title)}</strong> — ${esc(s.detail)}</li>`).join("")}</ul>
        </div>
        <div class="imis-lvr-panel imis-lvr-panel--compact"><h5>Recovery (30d)</h5>
          <p>Lost: ${esc(rec.lessons_lost_30d ?? 0)} · Recovered: ${esc(rec.lessons_recovered_30d ?? 0)} · Overdue: ${esc(rec.overdue_recoveries ?? 0)}</p>
        </div>
      </div>`,
      `<button type="button" id="ltoSeedDemo" class="ax-btn ax-btn--sm ax-btn--register" title="Seed demo"><i class="fa fa-database"></i></button>`
    );
    document.getElementById("ltoSeedDemo")?.addEventListener("click", async () => {
      try {
        const r = await api(`${API_BASE}/leave/seed-demo`, { method: "POST", body: "{}" });
        notify(r.message || "Demo seeded.", "success");
        await renderLeaveDashboard(host);
      } catch (e) {
        notify(e.message, "error");
      }
    });
  }

  async function loadMeta() {
    const [types, cats] = await Promise.all([
      api(`${API_BASE}/leave-types`).catch(() => ({ leave_types: [] })),
      api(`${API_BASE}/staff-categories`).catch(() => ({ staff_categories: [] }))
    ]);
    return { leaveTypes: types.leave_types || [], staffCategories: types.staff_categories || [] };
  }

  function canAccessLeaveApprovals() {
    const role = String(global.portalContext?.role || "").toUpperCase().replace(/[\s-]+/g, "_");
    return [
      "SUPER_SYSTEM_DEVELOPER",
      "HEAD_OF_INSTITUTION",
      "HEAD_OF_INSTITUTION_2",
      "DEPUTY_HEAD_OF_INSTITUTION",
      "PRINCIPAL",
      "DEPUTY_PRINCIPAL"
    ].includes(role);
  }

  function applicationFormHtml(meta, values = {}) {
    const v = (k, d = "") => esc(values[k] ?? d);
    return `<div class="imis-lvr-form-grid imis-lvr-form-grid--compact">
      <label>Your Name<input id="ltoApplicantName" value="${v("applicant_name")}" readonly /></label>
      <label>TSC / ID Number<input id="ltoTscNumber" value="${v("tsc_number")}" readonly placeholder="TSC or national ID" /></label>
      <label>Phone<input id="ltoPhone" value="${v("contact_phone")}" readonly /></label>
      <label>Email<input id="ltoEmail" type="email" value="${v("contact_email")}" readonly /></label>
      <label>Leave Type<select id="ltoLeaveType">${meta.leaveTypes.map((t) => `<option ${values.leave_type === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
      <label>Start Date<input id="ltoStartDate" type="date" value="${v("start_date")}" /></label>
      <label>End Date<input id="ltoEndDate" type="date" value="${v("end_date")}" /></label>
      <label>Days (auto)<input id="ltoDays" type="number" min="0.5" step="0.5" value="${v("days_requested", "0")}" readonly /></label>
      <label>Return Date (auto)<input id="ltoReturnDate" type="date" value="${v("return_date")}" readonly /></label>
      <label class="imis-lvr-span">Lessons to be covered
        <textarea id="ltoLessonsCovered" rows="3" placeholder="Auto-calculated from your timetable when dates are selected"></textarea>
        <span id="ltoLessonsHint" class="small-note"></span>
      </label>
      <label class="imis-lvr-span">Reason<textarea id="ltoReason" rows="2">${v("reason")}</textarea></label>
    </div>
    <div class="imis-toolbar-row" data-keep-button-style="1">
      <button type="button" id="ltoCheckConflict" class="ax-btn ax-btn--sm" title="Check conflicts"><i class="fa fa-exclamation-triangle"></i> Conflicts</button>
      <button type="button" id="ltoPrintApp" class="ax-btn ax-btn--print ax-btn--sm">Print</button>
      <button type="button" id="ltoDownloadAppPdf" class="ax-btn ax-btn--download ax-btn--sm">Download PDF</button>
      <button type="button" id="ltoSaveDraft" class="ax-btn ax-btn--save ax-btn--sm">Save Draft</button>
      <button type="button" id="ltoSubmitLeave" class="ax-btn ax-btn--process ax-btn--sm">Submit</button>
    </div>
    <div id="ltoConflictBox" class="small-note"></div>
    <div id="ltoFormStatus" class="small-note" aria-live="polite"></div>`;
  }

  function collectFormPayload(submitFlag) {
    const ctx = global.portalContext || {};
    const tscOrId = document.getElementById("ltoTscNumber")?.value || ctx.tsc_number || ctx.id_number || "";
    const lessonsText = document.getElementById("ltoLessonsCovered")?.value || "";
    const recoveryRequired = !document.getElementById("ltoLessonsCovered")?.disabled;
    return {
      applicant_name: document.getElementById("ltoApplicantName")?.value || ctx.full_name || "",
      tsc_number: tscOrId,
      id_number: ctx.id_number || ctx.national_id || tscOrId,
      staff_category: ctx.role || "Teacher",
      position_title: ctx.position || "",
      employment_type: "Permanent",
      leave_type: document.getElementById("ltoLeaveType")?.value,
      start_date: document.getElementById("ltoStartDate")?.value,
      end_date: document.getElementById("ltoEndDate")?.value,
      days_requested: document.getElementById("ltoDays")?.value,
      return_date: document.getElementById("ltoReturnDate")?.value,
      contact_phone: document.getElementById("ltoPhone")?.value || ctx.phone || "",
      contact_email: document.getElementById("ltoEmail")?.value || ctx.email || "",
      lessons_lost: recoveryRequired ? (lessonsText.split("\n").filter(Boolean).length || 0) : 0,
      lesson_recovery_required: recoveryRequired,
      lessons_summary: lessonsText,
      reason: document.getElementById("ltoReason")?.value,
      applicant_user_id: ctx.id || ctx.user_id || null,
      submit: submitFlag
    };
  }

  function syncLeaveDateFields() {
    const start = document.getElementById("ltoStartDate")?.value;
    const end = document.getElementById("ltoEndDate")?.value;
    const daysEl = document.getElementById("ltoDays");
    const returnEl = document.getElementById("ltoReturnDate");
    if (!start || !end || !daysEl || !returnEl) return;
    const s = new Date(`${start}T00:00:00`);
    const e = new Date(`${end}T00:00:00`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return;
    const diff = Math.round((e - s) / 86400000) + 1;
    daysEl.value = String(diff);
    const ret = new Date(e);
    ret.setDate(ret.getDate() + 1);
    returnEl.value = ret.toISOString().slice(0, 10);
  }

  async function refreshProjectedLessons() {
    const start = document.getElementById("ltoStartDate")?.value;
    const end = document.getElementById("ltoEndDate")?.value;
    const lessonsEl = document.getElementById("ltoLessonsCovered");
    const hintEl = document.getElementById("ltoLessonsHint");
    if (!lessonsEl || !start || !end) return;
    try {
      const payload = collectFormPayload(false);
      const projected = await api(`${API_BASE}/leave/projected-lessons`, {
        method: "POST",
        body: JSON.stringify(payload)
      });
      if (projected.count > 0 && projected.summary) {
        lessonsEl.value = projected.summary;
        lessonsEl.readOnly = false;
        lessonsEl.disabled = false;
        if (hintEl) hintEl.textContent = `${projected.count} lesson(s) identified during absence. You may edit if needed.`;
      } else if (projected.covered_by_substitute) {
        lessonsEl.value = "Lessons covered by substitute teacher — no recovery required.";
        lessonsEl.disabled = true;
        if (hintEl) hintEl.textContent = "Recovery deactivated: substitute coverage detected.";
      } else if (projected.manual_entry) {
        lessonsEl.value = "";
        lessonsEl.readOnly = false;
        lessonsEl.disabled = false;
        if (hintEl) hintEl.textContent = "Timetable not found — enter lessons manually.";
      } else {
        lessonsEl.value = "No lessons scheduled during this period.";
        lessonsEl.disabled = true;
        if (hintEl) hintEl.textContent = "Recovery deactivated: no lessons to recover.";
      }
    } catch (e) {
      if (hintEl) hintEl.textContent = e.message || "Could not auto-calculate lessons.";
    }
  }

  async function autofillLeaveApplicationForm(host) {
    const ctx = global.portalContext || {};
    let profile = {};
    try {
      profile = (await api("/api/auth/me")) || {};
    } catch (_e) {
      profile = ctx;
    }
    const set = (id, val) => {
      const el = host.querySelector(`#${id}`) || document.getElementById(id);
      if (el && val != null && String(val).trim() !== "") el.value = String(val);
    };
    set("ltoApplicantName", profile.full_name || ctx.full_name);
    const tsc = profile.tsc_number || ctx.tsc_number || "";
    const idNo = profile.id_number || profile.national_id || ctx.id_number || ctx.national_id || "";
    set("ltoTscNumber", tsc || idNo);
    set("ltoPhone", profile.phone || profile.phone_number);
    set("ltoEmail", profile.email || profile.email_address);
  }

  function printLeaveApplicationForm() {
    const payload = collectFormPayload(false);
    const html = `<html><head><title>Leave Application</title><style>body{font-family:Arial,sans-serif;padding:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:8px;text-align:left}</style></head><body>
      <h2>Leave Application</h2>
      <table><tbody>
        <tr><th>Name</th><td>${esc(payload.applicant_name)}</td></tr>
        <tr><th>TSC / ID</th><td>${esc(payload.tsc_number || payload.id_number)}</td></tr>
        <tr><th>Leave Type</th><td>${esc(payload.leave_type)}</td></tr>
        <tr><th>Start</th><td>${esc(payload.start_date)}</td></tr>
        <tr><th>End</th><td>${esc(payload.end_date)}</td></tr>
        <tr><th>Days</th><td>${esc(payload.days_requested)}</td></tr>
        <tr><th>Lessons</th><td><pre>${esc(payload.lessons_summary || "")}</pre></td></tr>
        <tr><th>Reason</th><td>${esc(payload.reason || "")}</td></tr>
      </tbody></table></body></html>`;
    const w = window.open("", "_blank");
    if (!w) return notify("Allow pop-ups to print.", "error");
    w.document.write(html);
    w.document.close();
    w.print();
  }

  async function downloadLeaveApplicationPdf() {
    const payload = collectFormPayload(false);
    if (!payload.start_date || !payload.end_date || !payload.leave_type) {
      return notify("Complete start date, end date, and leave type before downloading.", "error");
    }
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
      const res = await fetch(`${API_BASE}/leave/application-preview/pdf`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "leave-application.pdf";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      notify(e.message, "error");
    }
  }

  function wireApplicationForm(host, meta, onDone) {
    autofillLeaveApplicationForm(host);
    document.getElementById("ltoStartDate")?.addEventListener("change", () => {
      syncLeaveDateFields();
      refreshProjectedLessons();
    });
    document.getElementById("ltoEndDate")?.addEventListener("change", () => {
      syncLeaveDateFields();
      refreshProjectedLessons();
    });
    const submit = async (flag) => {
      const statusEl = document.getElementById("ltoFormStatus");
      const payload = collectFormPayload(flag);
      if (!payload.start_date || !payload.end_date || !payload.leave_type) {
        notify("Start date, end date, and leave type are required.", "error");
        if (statusEl) statusEl.innerHTML = `<span class="form-notice error">Missing required fields.</span>`;
        return;
      }
      try {
        const result = await api(`${API_BASE}/leave/applications`, {
          method: "POST",
          body: JSON.stringify(payload)
        });
        const msg = result.message || (flag ? "Leave application submitted successfully." : "Leave draft saved successfully.");
        notify(msg, "success");
        if (statusEl) statusEl.innerHTML = `<span class="form-notice ok">${esc(msg)}</span>`;
        onDone();
      } catch (e) {
        notify(e.message, "error");
        if (statusEl) statusEl.innerHTML = `<span class="form-notice error">${esc(e.message)}</span>`;
      }
    };
    document.getElementById("ltoSaveDraft")?.addEventListener("click", () => submit(false));
    document.getElementById("ltoSubmitLeave")?.addEventListener("click", () => submit(true));
    document.getElementById("ltoPrintApp")?.addEventListener("click", printLeaveApplicationForm);
    document.getElementById("ltoDownloadAppPdf")?.addEventListener("click", downloadLeaveApplicationPdf);
    document.getElementById("ltoCheckConflict")?.addEventListener("click", async () => {
      try {
        const payload = collectFormPayload(false);
        const r = await api(`${API_BASE}/leave/conflicts/check`, { method: "POST", body: JSON.stringify(payload) });
        const box = document.getElementById("ltoConflictBox");
        if (box) {
          box.innerHTML = r.has_conflicts
            ? `<span class="form-notice error">${r.conflicts.length} conflict(s) detected.</span>`
            : `<span class="form-notice ok">No conflicts detected.</span>`;
        }
      } catch (e) {
        notify(e.message, "error");
      }
    });
  }

  async function renderApplicationsList(host, endpoint, title, showApprove = false, options = {}) {
    const data = await api(endpoint);
    const rows = Array.isArray(data?.rows) ? data.rows : [];
    host.innerHTML = panel(
      title,
      tableWrap(
        ["No.", "Name", "Category", "Type", "Start", "End", "Status", "Stage", "Actions"],
        rows
          .map(
            (r) => `<tr data-lto-row="${r.id}">
          <td>${esc(r.request_number || r.id)}</td>
          <td>${esc(r.applicant_name)}</td>
          <td>${esc(r.staff_category || "-")}</td>
          <td>${esc(r.leave_type)}</td>
          <td>${esc(r.start_date)}</td>
          <td>${esc(r.end_date)}</td>
          <td>${esc(r.status)}</td>
          <td>${esc(r.approval_stage || "-")}</td>
          <td>${
            showApprove && ["Submitted", "Pending Review", "HOD Review", "Deputy Review", "Principal Review", "HR Review"].includes(r.status)
              ? `<button type="button" class="ax-btn ax-btn--sm ax-btn--view" data-lto-select="${r.id}">Select</button>`
              : "-"
          }</td>
        </tr>`
          )
          .join("")
      ),
      title === "Leave Applications" ? `<button type="button" id="ltoNewApp" class="ax-btn ax-btn--register ax-btn--sm"><i class="fa fa-plus"></i> New</button>` : ""
    );

    host.querySelectorAll("[data-lto-select]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (typeof options.onSelect === "function") options.onSelect(btn.getAttribute("data-lto-select"));
      });
    });

    document.getElementById("ltoNewApp")?.addEventListener("click", async () => {
      const meta = await loadMeta();
      host.innerHTML = panel("New Leave Application", applicationFormHtml(meta));
      wireApplicationForm(host, meta, () => renderApplicationsList(host, `${API_BASE}/leave/applications`, "Leave Applications"));
    });
  }

  async function renderMyLeave(host) {
    await renderApplicationsList(host, `${API_BASE}/leave/my`, "My Leave Requests & Tracking");
  }

  async function renderApprovals(host) {
    if (!canAccessLeaveApprovals()) {
      host.innerHTML = panel(
        "Leave Approval Centre",
        `<p class="form-notice error">Access restricted to Super System Developer, Principal/HOI, Principal/HOI 2, and Deputy Principal/HOI.</p>`
      );
      return;
    }
    host.innerHTML = panel(
      "Leave Approval Centre",
      `<div id="ltoApprovalHost"></div>
       <div id="ltoApprovalPanel" class="imis-lvr-approval-panel" hidden>
         <h5>Process selected application</h5>
         <div class="reg-inline-row reg-inline-row--single-line imis-lvr-approval-actions">
           <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-lto-decision="approve_without_amendments">Approve without amendments</button>
           <button type="button" class="ax-btn ax-btn--save ax-btn--sm" data-lto-decision="approve_with_amendments">Approve with amendments</button>
           <button type="button" class="ax-btn ax-btn--delete ax-btn--sm" data-lto-decision="reject">Reject</button>
         </div>
         <div id="ltoAmendFields" class="reg-inline-row reg-inline-row--single-line" hidden>
           <label>Amended start<input id="ltoAmendStart" type="date" /></label>
           <label>Amended end<input id="ltoAmendEnd" type="date" /></label>
         </div>
         <label class="imis-lvr-span">Comment<textarea id="ltoApprovalComment" rows="2" placeholder="Required for reject; optional for approve"></textarea></label>
         <button type="button" id="ltoProcessApproval" class="ax-btn ax-btn--process ax-btn--sm">Process</button>
         <p id="ltoApprovalStatus" class="small-note"></p>
       </div>`
    );
    const inner = document.getElementById("ltoApprovalHost");
    let selectedId = 0;
    let pendingDecision = "approve_without_amendments";

    const reload = () => renderApplicationsList(inner, `${API_BASE}/leave/approvals`, "Pending Approvals", true, {
      onSelect: (id) => {
        selectedId = Number(id || 0);
        const panel = document.getElementById("ltoApprovalPanel");
        if (panel) {
          panel.hidden = !selectedId;
          if (selectedId) panel.removeAttribute("hidden");
        }
      }
    });

    document.querySelectorAll("[data-lto-decision]").forEach((btn) => {
      btn.addEventListener("click", () => {
        pendingDecision = btn.getAttribute("data-lto-decision") || "approve_without_amendments";
        const amend = document.getElementById("ltoAmendFields");
        if (amend) amend.hidden = pendingDecision !== "approve_with_amendments";
      });
    });

    document.getElementById("ltoProcessApproval")?.addEventListener("click", async () => {
      if (!selectedId) return notify("Select an application first.", "error");
      const comment = document.getElementById("ltoApprovalComment")?.value || "";
      if (pendingDecision === "reject" && !String(comment).trim()) {
        return notify("Comment is required when rejecting.", "error");
      }
      const body = { decision: pendingDecision, comments: comment, approval_comment: comment };
      if (pendingDecision === "approve_with_amendments") {
        body.start_date = document.getElementById("ltoAmendStart")?.value || "";
        body.end_date = document.getElementById("ltoAmendEnd")?.value || "";
        if (!body.start_date || !body.end_date) return notify("Enter amended start and end dates.", "error");
      }
      try {
        const result = await api(`${API_BASE}/leave/applications/${selectedId}/decide`, {
          method: "PUT",
          body: JSON.stringify(body)
        });
        notify(result.message || "Processed.", "success");
        selectedId = 0;
        document.getElementById("ltoApprovalPanel").hidden = true;
        await reload();
      } catch (e) {
        notify(e.message, "error");
      }
    });

    await reload();
  }

  async function renderCalendar(host) {
    const month = new Date().toISOString().slice(0, 7);
    const data = await api(`${API_BASE}/leave/calendar?month=${month}`);
    const events = data.events || [];
    host.innerHTML = panel(
      "Leave Calendar",
      `<p class="small-note">Month: ${esc(data.month || month)}</p>
      ${tableWrap(
        ["Staff", "Type", "Start", "End", "Status", "Department"],
        events
          .map(
            (e) => `<tr><td>${esc(e.applicant_name)}</td><td>${esc(e.leave_type)}</td><td>${esc(e.start_date)}</td><td>${esc(e.end_date)}</td><td>${esc(e.status)}</td><td>${esc(e.department)}</td></tr>`
          )
          .join("")
      )}`
    );
  }

  async function renderBalances(host) {
    const data = await api(`${API_BASE}/leave/balances`);
    const rows = data.rows || [];
    host.innerHTML = panel(
      "Leave Balance Management",
      tableWrap(
        ["Staff", "Category", "Type", "Allocated", "Used", "Pending", "Carry Fwd", "Remaining"],
        rows
          .map(
            (r) => `<tr>
          <td>${esc(r.staff_name)} (${esc(r.staff_number)})</td>
          <td>${esc(r.staff_category)}</td>
          <td>${esc(r.leave_type)}</td>
          <td>${esc(r.allocated_days)}</td>
          <td>${esc(r.used_days)}</td>
          <td>${esc(r.pending_days)}</td>
          <td>${esc(r.carry_forward_days)}</td>
          <td>${esc(r.remaining_days)}</td>
        </tr>`
          )
          .join("")
      )
    );
  }

  async function renderHandover(host) {
    const data = await api(`${API_BASE}/leave/handover`);
    const handover = data.handover_rows || [];
    const recovery = data.recovery_rows || [];
    host.innerHTML = `
      ${panel(
        "Leave Handover",
        tableWrap(
          ["Leave No.", "Staff", "Handover To", "Recovery Status", "Leave Status"],
          handover
            .map(
              (h) => `<tr><td>${esc(h.request_number)}</td><td>${esc(h.applicant_name)}</td><td>${esc(h.handover_to_name)}</td><td>${esc(h.recovery_status)}</td><td>${esc(h.leave_status)}</td></tr>`
            )
            .join("")
        )
      )}
      ${panel(
        "Lesson Recovery Plan",
        `${tableWrap(
          ["No.", "Teacher", "Grade", "Area", "Missed", "Recovery", "Status"],
          recovery
            .map(
              (r) => `<tr><td>${esc(r.recovery_number)}</td><td>${esc(r.teacher_name)}</td><td>${esc(r.grade_name)}</td><td>${esc(r.learning_area)}</td><td>${esc(r.date_missed)}</td><td>${esc(r.recovery_date || "-")}</td><td>${esc(r.status)}</td></tr>`
            )
            .join("")
        )}<div id="ltoRecoveryPlanHost"></div>`,
        `<button type="button" id="ltoNewRecovery" class="ax-btn ax-btn--register ax-btn--sm"><i class="fa fa-plus"></i> Lesson Recovery Plan</button>`
      )}`;

    document.getElementById("ltoNewRecovery")?.addEventListener("click", async () => {
      const ctx = global.portalContext || {};
      const planHost = document.getElementById("ltoRecoveryPlanHost");
      if (!planHost) return;
      let projected = { lessons: [] };
      try {
        projected = await api(`${API_BASE}/leave/projected-lessons`, {
          method: "POST",
          body: JSON.stringify({
            applicant_name: ctx.full_name,
            start_date: new Date().toISOString().slice(0, 10),
            end_date: new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10)
          })
        });
      } catch (_) {
        /* optional */
      }
      const lessons = Array.isArray(projected.lessons) && projected.lessons.length
        ? projected.lessons
        : [{ date_missed: "", grade_name: "", stream_name: "", learning_area: "", start_time: "", end_time: "" }];
      const rowHtml = (lesson, idx) => `<div class="imis-lvr-recovery-row reg-inline-row reg-inline-row--single-line" data-rec-idx="${idx}">
        <label>Missed<input type="date" data-rec-missed value="${esc(lesson.date_missed || "")}" /></label>
        <label>Grade<input data-rec-grade value="${esc(lesson.grade_name || "")}" /></label>
        <label>Stream<input data-rec-stream value="${esc(lesson.stream_name || "")}" /></label>
        <label>Area<input data-rec-area value="${esc(lesson.learning_area || "")}" /></label>
        <label>Time<input data-rec-time value="${esc(`${lesson.start_time || ""}-${lesson.end_time || ""}`)}" placeholder="08:20-09:00" /></label>
        <label>Recovery date<input type="date" data-rec-date /></label>
      </div>`;
      planHost.innerHTML = `<div class="imis-lvr-recovery-toolbar reg-inline-row reg-inline-row--single-line">
        <label>Teacher<input id="ltoRecTeacher" value="${esc(ctx.full_name || "")}" /></label>
        <button type="button" id="ltoRecAddRow" class="ax-btn ax-btn--sm ax-btn--view">Add row</button>
        <button type="button" id="ltoRecSubmit" class="ax-btn ax-btn--save ax-btn--sm">Save plans</button>
      </div><div id="ltoRecRows" class="imis-lvr-recovery-rows">${lessons.map(rowHtml).join("")}</div>`;
      const rowsHost = document.getElementById("ltoRecRows");
      document.getElementById("ltoRecAddRow")?.addEventListener("click", () => {
        rowsHost.insertAdjacentHTML("beforeend", rowHtml({}, rowsHost.children.length));
      });
      document.getElementById("ltoRecSubmit")?.addEventListener("click", async () => {
        const teacher = document.getElementById("ltoRecTeacher")?.value || ctx.full_name || "";
        const rowEls = rowsHost.querySelectorAll(".imis-lvr-recovery-row");
        try {
          for (const rowEl of rowEls) {
            const missed = rowEl.querySelector("[data-rec-missed]")?.value;
            const recoveryDate = rowEl.querySelector("[data-rec-date]")?.value;
            if (!missed || !recoveryDate) continue;
            await api(`${API_BASE}/recovery/plan`, {
              method: "POST",
              body: JSON.stringify({
                teacher_name: teacher,
                grade_name: rowEl.querySelector("[data-rec-grade]")?.value || "",
                stream_name: rowEl.querySelector("[data-rec-stream]")?.value || "",
                learning_area: rowEl.querySelector("[data-rec-area]")?.value || "",
                date_missed: missed,
                recovery_date: recoveryDate,
                lesson_time: rowEl.querySelector("[data-rec-time]")?.value || "",
                lessons_lost: 1,
                recovery_method: "Scheduled recovery",
                venue: "Classroom"
              })
            });
          }
          notify("Lesson recovery plan saved.", "success");
          await renderHandover(host);
        } catch (e) {
          notify(e.message, "error");
        }
      });
    });
  }

  async function renderAnalytics(host) {
    const data = await api(`${API_BASE}/leave/analytics`);
    host.innerHTML = panel(
      "Leave Analytics & Reports",
      `<div class="imis-lvr-kpi-grid">
        ${kpiCard("Active", data.dashboard?.active_requests ?? 0, "gold")}
        ${kpiCard("Approved", data.dashboard?.approved_requests ?? 0, "ok")}
        ${kpiCard("On Leave", data.dashboard?.staff_on_leave_today ?? 0)}
        ${kpiCard("Compliance", `${data.recovery?.compliance_rate ?? 100}%`, "ok")}
      </div>
      <h5 style="margin-top:1rem">By Leave Type</h5>
      ${tableWrap(
        ["Type", "Count"],
        (data.by_leave_type || []).map((r) => `<tr><td>${esc(r.leave_type)}</td><td>${esc(r.cnt)}</td></tr>`).join("")
      )}
      <h5 style="margin-top:1rem">By Staff Category</h5>
      ${tableWrap(
        ["Category", "Count"],
        (data.by_staff_category || []).map((r) => `<tr><td>${esc(r.staff_category || "—")}</td><td>${esc(r.cnt)}</td></tr>`).join("")
      )}`,
      `<div class="imis-toolbar-row" data-keep-button-style="1">
        <button type="button" id="ltoCsvReport" class="ax-btn ax-btn--sm"><i class="fa fa-file-csv"></i> CSV</button>
        <button type="button" id="ltoPrintReport" class="ax-btn ax-btn--sm"><i class="fa fa-print"></i> Print</button>
        <button type="button" id="ltoPdfReport" class="ax-btn ax-btn--sm"><i class="fa fa-file-pdf"></i> PDF</button>
      </div>`
    );
    async function downloadReport(format) {
      const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
      const res = await fetch(`${API_BASE}/leave/reports/${format}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("json")) {
        const r = await res.json();
        const w = window.open("", "_blank");
        if (w) {
          w.document.write(r.body || "");
          w.document.close();
          if (format === "pdf") w.print();
        }
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `leave-report-${Date.now()}.${format === "csv" ? "csv" : "html"}`;
      a.click();
      URL.revokeObjectURL(url);
    }
    document.getElementById("ltoCsvReport")?.addEventListener("click", () => downloadReport("csv").catch((e) => notify(e.message, "error")));
    document.getElementById("ltoPrintReport")?.addEventListener("click", async () => {
      try {
        const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
        const res = await fetch(`${API_BASE}/leave/reports/print`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        const html = await res.text();
        const w = window.open("", "_blank");
        if (w) {
          w.document.write(html);
          w.document.close();
          w.print();
        }
      } catch (e) {
        notify(e.message, "error");
      }
    });
    document.getElementById("ltoPdfReport")?.addEventListener("click", () => downloadReport("pdf").catch((e) => notify(e.message, "error")));
  }

  async function renderPolicies(host) {
    const data = await api(`${API_BASE}/leave/policies`);
    const rows = data.rows || [];
    host.innerHTML = panel(
      "Leave Policies & Settings",
      tableWrap(
        ["Policy", "Leave Type", "Category", "Max Days", "Medical", "Active"],
        rows
          .map(
            (p) => `<tr><td>${esc(p.policy_label)}</td><td>${esc(p.leave_type || "All")}</td><td>${esc(p.staff_category || "All")}</td><td>${esc(p.max_days ?? "—")}</td><td>${p.requires_medical ? "Yes" : "No"}</td><td>${p.active ? "Yes" : "No"}</td></tr>`
          )
          .join("")
      ),
      `<button type="button" id="ltoNewPolicy" class="ax-btn ax-btn--register ax-btn--sm"><i class="fa fa-plus"></i> Add</button>`
    );
    document.getElementById("ltoNewPolicy")?.addEventListener("click", async () => {
      const label = prompt("Policy label:");
      if (!label) return;
      try {
        await api(`${API_BASE}/leave/policies`, {
          method: "POST",
          body: JSON.stringify({ policy_label: label, policy_key: label.toLowerCase().replace(/\s+/g, "_"), max_days: 21 })
        });
        notify("Policy saved.", "success");
        await renderPolicies(host);
      } catch (e) {
        notify(e.message, "error");
      }
    });
  }

  async function renderAudit(host) {
    const data = await api(`${API_BASE}/leave/audit`);
    const rows = data.rows || [];
    host.innerHTML = panel(
      "Leave Audit Centre",
      tableWrap(
        ["When", "Action", "Entity", "Actor", "Role"],
        rows
          .map(
            (a) => `<tr><td>${esc(a.created_at)}</td><td>${esc(a.action)}</td><td>${esc(a.entity_type)} #${esc(a.entity_id || a.leave_request_id || "")}</td><td>${esc(a.actor_name || "—")}</td><td>${esc(a.actor_role || "—")}</td></tr>`
          )
          .join("")
      )
    );
  }

  const RENDERERS = {
    "leave-applications": (h) => renderApplicationsList(h, `${API_BASE}/leave/applications`, "Leave Applications"),
    "my-leave": renderMyLeave,
    "leave-approvals": renderApprovals,
    "leave-calendar": renderCalendar,
    "leave-balances": renderBalances,
    "leave-handover": renderHandover,
    "leave-analytics": renderAnalytics,
    "leave-policies": renderPolicies,
    "leave-audit": renderAudit
  };

  async function paintTab(host, tabId) {
    const tab = SUBMODULES.find((t) => t.id === tabId);
    if (moduleTitleEl) moduleTitleEl.textContent = tab ? `Leave & Time Off — ${tab.label}` : "Leave & Time Off Management";
    const renderer = RENDERERS[tabId];
    if (renderer) {
      await renderer(host);
      if (isSsdDemoViewer()) {
        host.insertAdjacentHTML("afterbegin", ssdDemoToolbarHtml());
        wireSsdDemoSeed(host, renderer);
      }
      return;
    }
    await renderHandover(host);
    if (isSsdDemoViewer()) {
      host.insertAdjacentHTML("afterbegin", ssdDemoToolbarHtml());
      wireSsdDemoSeed(host, renderHandover);
    }
  }

  let moduleTitleEl = null;

  async function renderLeaveRecoveryHub(options = {}) {
    const focus = resolveFocus(options);
    global.currentModule = "leave-recovery-hub";
    global.setActiveSidebarButton?.("leave-recovery-hub");
    moduleTitleEl = document.getElementById("moduleTitle");

    const cards = document.getElementById("cards");
    if (cards) {
      const tab = SUBMODULES.find((t) => t.id === focus);
      cards.innerHTML = focus
        ? `<div class="card stats-card metric-emphasis"><h4>Leave & Time Off</h4><p>${esc(tab?.label || focus)}</p></div>`
        : "";
    }

    const formArea = document.getElementById("formArea");
    if (!formArea) return;

    if (typeof global.resetDataTable === "function") global.resetDataTable("");
    const tableArea = document.querySelector(".main-content .table-area");
    if (tableArea) tableArea.style.display = "none";

    if (!focus) {
      if (moduleTitleEl) moduleTitleEl.textContent = "Leave & Time Off Management";
      formArea.innerHTML = `<div class="imis-lvr-shell submodule-section-gold"><p class="small-note">Select a sub-module from the sidebar (Applications, Recovery &amp; Handover, Approvals, Calendar, etc.).</p></div>`;
      return;
    }

    formArea.innerHTML = `<div class="imis-lvr-shell submodule-section-gold"><div id="ltoPanelHost"></div></div>`;
    const host = document.getElementById("ltoPanelHost");
    try {
      await paintTab(host, focus);
    } catch (error) {
      host.innerHTML = `<p class="form-notice error">${esc(error.message)}</p>`;
    }
    if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(formArea);
    if (typeof global.injectHorizontalSubmoduleTabs === "function") {
      const subId = options?.leaveRecoveryHubSubId || `lto-${focus}`;
      global.injectHorizontalSubmoduleTabs("leave-recovery-hub", subId);
    }
  }

  global.renderLeaveRecoveryHub = renderLeaveRecoveryHub;
  global.IMIS_LEAVE_RECOVERY_HUB = {
    renderLeaveRecoveryHub,
    resolveFocus,
    SUBMODULES,
    LEAVE_TABS: SUBMODULES
  };
})(typeof window !== "undefined" ? window : globalThis);
