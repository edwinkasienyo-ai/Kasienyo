/**
 * Communication submodule — Marks Entry Window leadership reminders.
 */
(function (global) {
  const API = "/api/exam-engine/workflow";
  let pendingAction = "";
  let batchesCache = [];
  let pendingRecipients = [];

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function notify(msg, type = "info") {
    if (typeof global.imisNotify === "function") return global.imisNotify(msg, type);
    alert(msg);
  }

  function resolveInstitutionId() {
    return Number(
      global.dashboardInstitutionOverride
      || global.portalContext?.institution_id
      || global.currentUser?.institution_id
      || 0
    ) || 0;
  }

  function instQ(extra = "") {
    const parts = [];
    const i = resolveInstitutionId();
    if (i) parts.push(`institution_id=${i}`);
    if (extra) parts.push(String(extra).replace(/^\?/, "").replace(/^&/, ""));
    return parts.length ? `?${parts.join("&")}` : "";
  }

  async function request(path, opts = {}) {
    const body = opts.body;
    const payload = body && typeof body === "object" && !(body instanceof FormData)
      ? { ...body }
      : body;
    if (payload && typeof payload === "object" && !(payload instanceof FormData)) {
      const i = resolveInstitutionId();
      if (i && !payload.institution_id) payload.institution_id = i;
    }
    const nextOpts = { ...opts, body: payload };
    if (typeof global.request === "function") return global.request(path, nextOpts);
    const token = typeof global.getDashboardAuthToken === "function" ? global.getDashboardAuthToken() : "";
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {})
      },
      ...nextOpts,
      body: payload && typeof payload === "object" && !(payload instanceof FormData)
        ? JSON.stringify(payload)
        : payload
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText || "Request failed.");
    return data;
  }

  function datetimeLocalValue(raw) {
    if (!raw) return "";
    const s = String(raw).trim();
    const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/);
    if (m) return `${m[1]}T${m[2]}:${m[3]}`;
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  async function loadBatches() {
    const data = await request(`${API}/batches${instQ()}`).catch(() => ({ items: [] }));
    batchesCache = Array.isArray(data?.items) ? data.items : (Array.isArray(data) ? data : []);
    return batchesCache;
  }

  function applyBatchWindowDates(batchId) {
    const batch = batchesCache.find((b) => Number(b.id || 0) === Number(batchId || 0));
    const win = batch?.batch_json?.entry_window || {};
    const startEl = document.getElementById("mewCommsStart");
    const endEl = document.getElementById("mewCommsEnd");
    if (!startEl || !endEl) return;
    if (win.start) startEl.value = datetimeLocalValue(win.start);
    if (win.end) endEl.value = datetimeLocalValue(win.end);
  }

  function resolveEditorTemplate(result) {
    let subject = result.template_subject || result.templateSubject || result.previews?.[0]?.subject || "";
    let text = result.template_text || result.templateText || "";
    if (!text && result.previews?.length) {
      text = String(result.previews[0].text || "");
      text = text.replace(/^Dear\s[^\n,]+,/i, "Dear {name},");
    }
    if (!subject && result.previews?.[0]?.subject) subject = result.previews[0].subject;
    return { subject, text };
  }

  function formatRoleLabel(role) {
    const map = {
      HEAD_OF_INSTITUTION: "Principal/HOI",
      HEAD_OF_INSTITUTION_2: "Principal/HOI 2",
      DEPUTY_HEAD_OF_INSTITUTION: "Deputy Principal/HOI",
      DIRECTOR_OF_STUDIES: "Director of Studies",
      EXAMINATION_OFFICER: "Examination Officer",
      ICT_MANAGER: "ICT Manager",
      ADMIN: "Admin"
    };
    return map[String(role || "").toUpperCase()] || role || "Admin";
  }

  function renderReadOnlyPreview(previews = [], message = "") {
    const host = document.getElementById("mewCommsPreview");
    const editor = document.getElementById("mewCommsEditor");
    if (editor) editor.hidden = true;
    if (!host) return;
    if (!previews.length) {
      host.innerHTML = `<p class="small-note">${esc(message || "Preview will appear here before sending.")}</p>`;
      return;
    }
    host.innerHTML = previews.map((row) => `
      <article class="mew-comms-preview-card">
        <header><strong>${esc(row.full_name || row.email)}</strong> · ${esc(row.email)} · ${esc(formatRoleLabel(row.role))}</header>
        <p class="mew-comms-preview-subject">${esc(row.subject || "")}</p>
        <pre class="mew-comms-preview-body">${esc(row.text || "")}</pre>
      </article>`).join("");
  }

  function renderRecipientCheckboxes(recipients = []) {
    const host = document.getElementById("mewCommsRecipients");
    if (!host) return;
    pendingRecipients = recipients.slice();
    if (!recipients.length) {
      host.innerHTML = `<span class="small-note">No recipients found in the institution user registry.</span>`;
      return;
    }
    host.innerHTML = `
      <div class="mew-comms-recipient-head">
        <strong>Select recipients</strong>
        <button type="button" class="ax-btn ax-btn--view ax-btn--xs" id="mewCommsSelectAll">Select all</button>
        <button type="button" class="ax-btn ax-btn--view ax-btn--xs" id="mewCommsSelectNone">Clear</button>
      </div>
      <div class="mew-comms-recipient-grid">${recipients.map((r) => `
        <label class="mew-comms-recipient-row">
          <input type="checkbox" data-mew-recipient="${esc(r.email)}" checked />
          <span><strong>${esc(r.full_name || r.email)}</strong> · ${esc(formatRoleLabel(r.role))} · ${esc(r.email)}</span>
        </label>`).join("")}</div>`;
    document.getElementById("mewCommsSelectAll")?.addEventListener("click", () => {
      host.querySelectorAll("[data-mew-recipient]").forEach((el) => { el.checked = true; });
    });
    document.getElementById("mewCommsSelectNone")?.addEventListener("click", () => {
      host.querySelectorAll("[data-mew-recipient]").forEach((el) => { el.checked = false; });
    });
  }

  function showEditor(result, action) {
    pendingAction = action;
    const host = document.getElementById("mewCommsPreview");
    const editor = document.getElementById("mewCommsEditor");
    const subjectEl = document.getElementById("mewCommsSubject");
    const bodyEl = document.getElementById("mewCommsBody");
    if (!host || !editor || !subjectEl || !bodyEl) return;
    host.innerHTML = "";
    editor.hidden = false;
    const tpl = resolveEditorTemplate(result);
    subjectEl.value = tpl.subject;
    bodyEl.value = tpl.text;
    const recipients = result.recipients || result.previews || [];
    renderRecipientCheckboxes(recipients);
    editor.scrollIntoView({ behavior: "smooth", block: "nearest" });
    notify(result.message || "Review the message below, edit if needed, choose recipients, then click Submit.", "info");
  }

  function hideEditor() {
    pendingAction = "";
    pendingRecipients = [];
    const editor = document.getElementById("mewCommsEditor");
    if (editor) editor.hidden = true;
  }

  function selectedRecipientEmails() {
    return [...document.querySelectorAll("[data-mew-recipient]:checked")]
      .map((el) => String(el.getAttribute("data-mew-recipient") || "").trim())
      .filter(Boolean);
  }

  async function fetchReminderPayload(action, previewOnly) {
    const batchId = Number(document.getElementById("mewCommsBatch")?.value || 0);
    if (!batchId) throw new Error("Select an examination batch.");
    const entryStart = document.getElementById("mewCommsStart")?.value || "";
    const entryEnd = document.getElementById("mewCommsEnd")?.value || "";
    const body = {
      batch_id: batchId,
      action,
      entry_start: entryStart || null,
      entry_end: entryEnd || null,
      preview_only: previewOnly
    };
    if (!previewOnly) {
      body.custom_subject = document.getElementById("mewCommsSubject")?.value || "";
      body.custom_text = document.getElementById("mewCommsBody")?.value || "";
      body.recipient_emails = selectedRecipientEmails();
    }
    return request(`${API}/marks-entry/window/leadership-reminder`, { method: "POST", body });
  }

  async function previewReminder(action) {
    const result = await fetchReminderPayload(action, true);
    renderReadOnlyPreview(result.previews || [], result.message || "");
    if ((result.previews || []).length) notify("Reminder preview generated.", "success");
    else notify(result.message || "No leadership or admin recipients found for preview.", "warn");
  }

  async function prepareSendReminder(action) {
    const result = await fetchReminderPayload(action, true);
    const recipients = result.recipients || result.previews || [];
    if (!recipients.length) {
      renderReadOnlyPreview([], result.message || "No recipients found.");
      notify(result.message || "No leadership or admin recipients found.", "warn");
      return;
    }
    showEditor(result, action);
  }

  async function submitReminder() {
    if (!pendingAction) return notify("Choose Send open reminder or Send close reminder first.", "warn");
    const bodyText = document.getElementById("mewCommsBody")?.value || "";
    const subjectText = document.getElementById("mewCommsSubject")?.value || "";
    if (!subjectText.trim()) return notify("Email subject cannot be empty.", "warn");
    if (!bodyText.trim()) return notify("Message body cannot be empty.", "warn");
    const selected = selectedRecipientEmails();
    if (!selected.length) return notify("Select at least one recipient.", "warn");
    const submitBtn = document.getElementById("mewCommsSubmit");
    if (submitBtn) submitBtn.disabled = true;
    try {
      const result = await fetchReminderPayload(pendingAction, false);
      renderReadOnlyPreview(result.previews || [], result.message || "");
      hideEditor();
      notify(result.message || "Reminder sent.", Number(result.sent || 0) > 0 ? "success" : "warn");
    } catch (e) {
      notify(e.message || "Could not send reminder.", "error");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function render(host) {
    if (!host) return;
    host.innerHTML = `<div class="mew-comms-panel submodule-section-gold">
      <h3 class="mew-comms-title">Marks Entry Window</h3>
      <p class="small-note">Send a polished reminder to the Principal/HOI, HOI 2, Deputy Principal/HOI, and other institution admins. Each selected recipient receives a separate personal email — no copy notices.</p>
      <div class="reg-inline-row reg-inline-row--4 mew-comms-form">
        <div class="reg-field"><label>Examination batch</label><select id="mewCommsBatch"><option value="">Select batch</option></select></div>
        <div class="reg-field"><label>Suggested start (optional)</label><input id="mewCommsStart" type="datetime-local" /></div>
        <div class="reg-field"><label>Suggested end (optional)</label><input id="mewCommsEnd" type="datetime-local" /></div>
        <div class="reg-field reg-field--actions">
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" id="mewCommsPreviewOpen">Preview open reminder</button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" id="mewCommsPreviewClose">Preview close reminder</button>
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="mewCommsSendOpen">Send open reminder</button>
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="mewCommsSendClose">Send close reminder</button>
        </div>
      </div>
      <div id="mewCommsPreview" class="mew-comms-preview-host">
        <p class="small-note">Preview will appear here before sending.</p>
      </div>
      <div id="mewCommsEditor" class="mew-comms-editor" hidden>
        <div class="reg-field"><label>Email subject</label><input id="mewCommsSubject" type="text" class="reg-input" /></div>
        <div class="reg-field"><label>Message (editable)</label>
          <textarea id="mewCommsBody" rows="14" class="reg-input mew-comms-body-input"></textarea></div>
        <p class="small-note">Use <code>{name}</code> where each recipient's name should appear. Each selected admin receives an individual email.</p>
        <div id="mewCommsRecipients" class="mew-comms-recipients"></div>
        <div class="mew-comms-editor-actions">
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="mewCommsSubmit">Submit &amp; send emails</button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" id="mewCommsCancel">Cancel</button>
        </div>
      </div>
    </div>`;
    const batchSel = document.getElementById("mewCommsBatch");
    try {
      const batches = await loadBatches();
      batchSel.innerHTML = `<option value="">Select batch</option>` + batches
        .filter((b) => b.batch_number)
        .map((b) => `<option value="${Number(b.id || 0)}">${esc(b.batch_number)} · ${esc(b.exam_session || b.exam_type || "Exam")}</option>`)
        .join("");
    } catch (err) {
      batchSel.innerHTML = `<option value="">Select batch</option>`;
      notify(err.message || "Could not load examination batches.", "error");
    }
    batchSel?.addEventListener("change", () => applyBatchWindowDates(batchSel.value));
    document.getElementById("mewCommsPreviewOpen")?.addEventListener("click", () => previewReminder("open").catch((e) => notify(e.message, "error")));
    document.getElementById("mewCommsPreviewClose")?.addEventListener("click", () => previewReminder("close").catch((e) => notify(e.message, "error")));
    document.getElementById("mewCommsSendOpen")?.addEventListener("click", () => prepareSendReminder("open").catch((e) => notify(e.message, "error")));
    document.getElementById("mewCommsSendClose")?.addEventListener("click", () => prepareSendReminder("close").catch((e) => notify(e.message, "error")));
    document.getElementById("mewCommsSubmit")?.addEventListener("click", () => submitReminder().catch((e) => notify(e.message, "error")));
    document.getElementById("mewCommsCancel")?.addEventListener("click", () => {
      hideEditor();
      renderReadOnlyPreview([], "Send cancelled. Preview will appear here before sending.");
    });
  }

  global.IMIS_MARKS_ENTRY_WINDOW_COMMS = { render };
})(window);
