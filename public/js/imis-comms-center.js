(function imisCommsCenter(global) {
  "use strict";

  const API = "/api/comms";
  const CSG_API = "/api/central-sms-gateway";
  const REV = "comms-center-phase1-v8";
  const COMMS_TAB_LABELS = {
    dashboard: "Dashboard",
    sms: "SMS",
    announcements: "Announcements",
    events: "Events & Meetings",
    providers: "Provider Configuration",
    gateway: "SMS Gateway",
    outbox: "Outbox",
    failed: "Failed Messages"
  };
  const COMMS_TAB_ORDER = ["dashboard", "sms", "announcements", "events", "providers", "gateway", "outbox", "failed"];
  let refreshTimer = null;
  let staffCache = [];
  let activeRecipientType = "staff";

  const RECIPIENT_TYPES = [
    { id: "staff", label: "Staff" },
    { id: "support", label: "Support Staff" },
    { id: "parents", label: "Parents/Guardians" },
    { id: "bom", label: "BOM" },
    { id: "all", label: "All Contacts" }
  ];

  function esc(v) {
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function notify(msg, tone = "info") {
    if (global.imisNotify) return global.imisNotify(msg, tone);
    alert(msg);
  }

  async function apiRequest(path, options = {}) {
    const opts = { timeoutMs: 25000, ...options };
    return request(path, opts);
  }

  async function request(path, options = {}) {
    if (typeof global.request === "function") return global.request(path, options);
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText || "Request failed");
    return data;
  }

  function cacheBust(path) {
    const sep = path.includes("?") ? "&" : "?";
    return `${path}${sep}_=${Date.now()}`;
  }

  function statusBadge(status) {
    const s = String(status || "").toLowerCase();
    const cls = {
      pending: "comms-badge--pending",
      queued: "comms-badge--pending",
      processing: "comms-badge--processing",
      sent: "comms-badge--sent",
      delivered: "comms-badge--ok",
      failed: "comms-badge--fail",
      retry: "comms-badge--retry",
      expired: "comms-badge--fail",
      cancelled: "comms-badge--fail",
      online: "comms-badge--ok",
      offline: "comms-badge--fail",
      unknown: "comms-badge--pending"
    }[s] || "comms-badge--pending";
    return `<span class="comms-badge ${cls}">${esc(status || "—")}</span>`;
  }

  function canActOnMessage(status) {
    return ["pending", "queued", "retry", "failed", "processing"].includes(String(status || "").toLowerCase());
  }

  function messageRowActions(m) {
    if (!canActOnMessage(m.status)) return "";
    const id = esc(m.id);
    return `<div class="comms-row-actions" role="group" aria-label="Message actions">
      <button type="button" class="comms-icon-btn" data-comms-resend="${id}" title="Resend"><i class="fa fa-repeat"></i></button>
      <button type="button" class="comms-icon-btn" data-comms-edit="${id}" title="Edit"><i class="fa fa-pencil"></i></button>
      <button type="button" class="comms-icon-btn comms-icon-btn--danger" data-comms-delete="${id}" title="Delete"><i class="fa fa-trash"></i></button>
    </div>`;
  }

  async function editMessagePrompt(m) {
    const phone = window.prompt("Recipient phone (+254…)", m.recipient_phone || "");
    if (phone === null) return null;
    const body = window.prompt("Message text", m.rendered_body || "");
    if (body === null) return null;
    if (!String(body).trim() && !String(phone).trim()) return null;
    return { phone: String(phone).trim() || undefined, body: String(body).trim() || undefined };
  }

  function wireMessageRowActions(mount, reload) {
    mount.querySelectorAll("[data-comms-resend]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          await request(`${API}/messages/${btn.dataset.commsResend}/retry`, { method: "POST", body: {} });
          notify("Message re-queued for delivery.", "success");
          await reload();
        } catch (err) {
          notify(err.message, "error");
        } finally {
          btn.disabled = false;
        }
      });
    });
    mount.querySelectorAll("[data-comms-delete]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.confirm("Cancel this message? It will not be sent.")) return;
        btn.disabled = true;
        try {
          await request(`${API}/messages/${btn.dataset.commsDelete}`, { method: "DELETE" });
          notify("Message cancelled.", "success");
          await reload();
        } catch (err) {
          notify(err.message, "error");
        } finally {
          btn.disabled = false;
        }
      });
    });
    mount.querySelectorAll("[data-comms-edit]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.commsEdit;
        let msg = null;
        try {
          const data = await request(`${API}/messages/${id}`);
          msg = data.message;
        } catch (_) { /* use row data fallback below */ }
        const patch = await editMessagePrompt(msg || { id, recipient_phone: "", rendered_body: "" });
        if (!patch) return;
        btn.disabled = true;
        try {
          await request(`${API}/messages/${id}`, { method: "PATCH", body: patch });
          notify("Message updated and re-queued.", "success");
          await reload();
        } catch (err) {
          notify(err.message, "error");
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  function smsCounter(text) {
    const len = String(text || "").length;
    const segments = len <= 160 ? 1 : Math.ceil(len / 153);
    return { len, segments };
  }

  function renderShell(host, page = "dashboard") {
    host.innerHTML = `
      <div class="comms-center imis-readable-panel">
        <div class="section-card-header hub-section-title">
          <h3><i class="fa fa-comments"></i> Communication Center</h3>
          <p class="small-note">Unified staff communication — SMS (+254725757767), announcements, and meeting invites. SMS messages are prefixed with <strong>IMIS SYSTEM:</strong>. All sends are queued instantly.</p>
        </div>
        <nav class="comms-tabs" role="tablist">
          ${COMMS_TAB_ORDER.map((id) =>
            `<button type="button" class="comms-tab${id === page ? " comms-tab--active" : ""}" data-comms-tab="${id}">${esc(COMMS_TAB_LABELS[id] || id)}</button>`
          ).join("")}
        </nav>
        <div id="commsLiveStatus" class="comms-live-status" aria-live="polite"></div>
        <div id="commsPageMount" class="comms-page-mount"></div>
      </div>`;
    host.querySelectorAll("[data-comms-tab]").forEach((btn) => {
      btn.addEventListener("click", () => renderCommsCenter(host, btn.dataset.commsTab));
    });
  }

  async function refreshLiveStatus(host) {
    const el = host?.querySelector?.("#commsLiveStatus");
    if (!el) return;
    try {
      const data = await request(cacheBust(`${CSG_API}/health`));
      const phone = data.line_number || "+254725757767";
      const online = Boolean(data.gateway_online);
      el.innerHTML = `<span class="comms-live-status__label">SMS Gateway (${esc(phone)}):</span> ${statusBadge(online ? "online" : "offline")}
        <span class="small-note"> · Sender on phone: ${esc(phone)} · Text prefix: <strong>${esc(data.message_branding || "IMIS SYSTEM")}:</strong></span>`;
      el.classList.toggle("comms-live-status--online", online);
      el.classList.toggle("comms-live-status--offline", !online);
    } catch (_) {
      try {
        const data = await request(cacheBust(`${API}/dashboard/summary`));
        const p = data.summary?.provider || {};
        const online = String(p.status || "").toLowerCase() === "online";
        el.innerHTML = `<span class="comms-live-status__label">SMS Gateway (+254725757767):</span> ${statusBadge(p.status || "unknown")}
          <span class="small-note"> · Pending: ${Number(data.summary?.pending || 0)}</span>`;
        el.classList.toggle("comms-live-status--online", online);
        el.classList.toggle("comms-live-status--offline", !online);
      } catch (__) {
        el.innerHTML = `<span class="small-note">Could not refresh SMS gateway status.</span>`;
      }
    }
  }

  async function loadDashboard(mount) {
    mount.innerHTML = `<p class="small-note">Loading dashboard…</p>`;
    const data = await request(cacheBust(`${API}/dashboard/summary`));
    const s = data.summary || {};
    const p = s.provider || {};
    mount.innerHTML = `
      <div class="comms-kpi-grid">
        <div class="comms-kpi"><div class="comms-kpi__val">${Number(s.messages_today || 0)}</div><div class="comms-kpi__lbl">Messages Today</div></div>
        <div class="comms-kpi"><div class="comms-kpi__val">${Number(s.pending || 0)}</div><div class="comms-kpi__lbl">Pending / Queued</div></div>
        <div class="comms-kpi"><div class="comms-kpi__val">${Number(s.delivered_today || 0)}</div><div class="comms-kpi__lbl">Delivered Today</div></div>
        <div class="comms-kpi"><div class="comms-kpi__val">${Number(s.failed || 0)}</div><div class="comms-kpi__lbl">Failed</div></div>
      </div>
      <section class="comms-section">
        <h4>Default SMS Provider</h4>
        <p><strong>${esc(p.name || "Staff SMS (Safaricom)")}</strong> · ${statusBadge(p.status)} · ${esc(p.phone_number || "+254725757767")}</p>
        <p class="small-note">Daily limit: ${Number(p.daily_limit || 0) <= 0 ? "Unlimited" : esc(p.daily_limit)} · Last seen: ${esc(p.last_seen_at || "—")}</p>
        <p class="small-note">Keep the SMS Gateway phone online, on Wi‑Fi/mobile data, with the app running in background for uninterrupted delivery.</p>
        <p class="small-note"><strong>Phone fix:</strong> On +254725757767 open Settings → Apps → SMS Gateway → Permissions → <strong>SMS → Allow</strong>. Failed sends with “does not have android.permission.SEND_SMS” mean this permission is denied.</p>
      </section>`;
  }

  async function loadRecipientList(root, q = "", type = activeRecipientType) {
    activeRecipientType = type;
    const data = await request(cacheBust(`${API}/staff-recipients?type=${encodeURIComponent(type)}&q=${encodeURIComponent(q)}`));
    staffCache = data.items || [];
    const list = root.querySelector("#commsStaffList");
    if (!list) return;
    list.innerHTML = staffCache.map((s) => `
      <label class="comms-staff-row">
        <input type="checkbox" value="${s.id}" data-comms-staff-check ${s.phone_normalized ? "" : "disabled"} />
        <span class="comms-staff-name">${esc(s.name)}</span>
        <span class="comms-staff-meta">${esc(s.role)} · ${esc(s.phone_normalized || s.phone || "No phone")}</span>
      </label>`).join("") || `<p class="small-note">No recipients found for this group.</p>`;
  }

  async function loadSmsPage(mount) {
    mount.innerHTML = `
      <section class="comms-section">
        <h4>Send SMS</h4>
        <div class="comms-recipient-tabs" role="tablist">
          ${RECIPIENT_TYPES.map((t) =>
            `<button type="button" class="comms-recipient-tab${t.id === activeRecipientType ? " comms-recipient-tab--active" : ""}" data-comms-recipient-type="${t.id}">${esc(t.label)}</button>`
          ).join("")}
        </div>
        <div class="comms-sms-layout">
          <div class="comms-staff-panel">
            <label>Search recipients<input type="search" id="commsStaffSearch" placeholder="Name, phone, role…" /></label>
            <div id="commsStaffList" class="comms-staff-list">Loading…</div>
          </div>
          <div class="comms-compose-panel">
            <label>Message<textarea id="commsMessageBody" rows="6" maxlength="640" placeholder="Type your message to selected recipients…"></textarea></label>
            <div class="comms-counter" id="commsSmsCounter">0 characters · 0 SMS segment(s)</div>
            <div class="comms-actions">
              <button type="button" class="ax-btn ax-btn--process" id="commsSendBtn"><i class="fa fa-paper-plane"></i> Send SMS</button>
            </div>
            <div id="commsSendResult" class="small-note" aria-live="polite"></div>
          </div>
        </div>
      </section>`;
    const bodyEl = mount.querySelector("#commsMessageBody");
    const counterEl = mount.querySelector("#commsSmsCounter");
    bodyEl?.addEventListener("input", () => {
      const c = smsCounter(bodyEl.value);
      counterEl.textContent = `${c.len} characters · ${c.segments} SMS segment(s)`;
    });
    mount.querySelector("#commsStaffSearch")?.addEventListener("input", (e) => {
      void loadRecipientList(mount, e.target.value, activeRecipientType);
    });
    mount.querySelectorAll("[data-comms-recipient-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeRecipientType = btn.dataset.commsRecipientType || "staff";
        mount.querySelectorAll(".comms-recipient-tab").forEach((el) => {
          el.classList.toggle("comms-recipient-tab--active", el.dataset.commsRecipientType === activeRecipientType);
        });
        void loadRecipientList(mount, mount.querySelector("#commsStaffSearch")?.value || "", activeRecipientType);
      });
    });
    mount.querySelector("#commsSendBtn")?.addEventListener("click", async () => {
      const ids = [...mount.querySelectorAll("[data-comms-staff-check]:checked")].map((el) => Number(el.value));
      const body = String(bodyEl?.value || "").trim();
      if (!ids.length) return notify("Select at least one recipient.", "warn");
      if (!body) return notify("Enter a message.", "warn");
      const sendBtn = mount.querySelector("#commsSendBtn");
      const resultEl = mount.querySelector("#commsSendResult");
      const sendBtnHtml = sendBtn ? sendBtn.innerHTML : "";
      if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Queuing…';
      }
      if (resultEl) resultEl.innerHTML = '<span class="small-note">Queuing message…</span>';
      try {
        const res = await apiRequest(`${API}/messages/send`, {
          method: "POST",
          body: { staff_ids: ids, body, priority: "medium" }
        });
        const skipped = (res.skipped || []).length;
        const msgIds = res.messageIds || [];
        let html = `<span class="comms-ok">${esc(res.message || "Queued.")}</span>`;
        if (msgIds.length) html += ` <span class="small-note">IDs: ${msgIds.map((id) => esc(id)).join(", ")}</span>`;
        if (skipped) html += ` <span class="comms-error">${skipped} skipped (invalid phone or duplicate).</span>`;
        if (resultEl) resultEl.innerHTML = html;
        notify(res.message || "SMS queued.", msgIds.length ? "success" : "warn");
        if (msgIds.length) {
          setTimeout(() => renderCommsCenter(mount.closest(".comms-center-host") || mount.parentElement?.closest("[id^='panel-']") || mount, "outbox"), 600);
        }
      } catch (err) {
        if (resultEl) resultEl.innerHTML = `<span class="comms-error">${esc(err.message || "Send failed.")}</span>`;
        notify(err.message || "Send failed.", "error");
      } finally {
        if (sendBtn) {
          sendBtn.disabled = false;
          sendBtn.innerHTML = sendBtnHtml || '<i class="fa fa-paper-plane"></i> Send SMS';
        }
      }
    });
    await loadRecipientList(mount, "", activeRecipientType);
  }

  async function loadProvidersPage(mount) {
    mount.innerHTML = `<p class="small-note">Loading provider…</p>`;
    const data = await request(cacheBust(`${API}/providers`));
    let p = (data.items || [])[0];
    if (!p) {
      mount.innerHTML = `<p class="small-note">No SMS provider configured.</p>`;
      return;
    }
    try {
      const ping = await request(`${API}/providers/${p.id}/ping`, { method: "POST", body: {} });
      p = { ...p, status: ping.health?.online ? "online" : "offline", last_seen_at: ping.health?.lastSeen || p.last_seen_at };
    } catch (_) { /* show cached */ }
    mount.innerHTML = `
      <section class="comms-section">
        <h4>${esc(p.name)}</h4>
        <p>Sending number: <strong>${esc(p.phone_number || "+254725757767")}</strong></p>
        <p>Status: ${statusBadge(p.status)} · Enabled: ${p.is_enabled ? "Yes" : "No"}</p>
        <p class="small-note">Relay: ${esc(p.config?.relay_base_url || "—")} · Daily limit: ${Number(p.daily_limit || 0) <= 0 ? "Unlimited" : esc(p.daily_limit)}</p>
        <div class="comms-actions">
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" id="commsPingBtn">Ping Test</button>
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="commsTestSmsBtn">Test SMS</button>
          <button type="button" class="ax-btn ax-btn--sm" id="commsToggleProvider">${p.is_enabled ? "Disable" : "Enable"}</button>
        </div>
        <div class="comms-test-row">
          <label>Test phone<input type="text" id="commsTestPhone" placeholder="+2547XXXXXXXX" value="+254727104185" /></label>
        </div>
        <div id="commsProviderResult" class="small-note" aria-live="polite"></div>
      </section>`;
    const resultEl = mount.querySelector("#commsProviderResult");
    mount.querySelector("#commsPingBtn")?.addEventListener("click", async () => {
      try {
        const res = await request(`${API}/providers/${p.id}/ping`, { method: "POST", body: {} });
        const online = res.health?.online;
        resultEl.innerHTML = online
          ? `<span class="comms-ok">Relay online — phone connected.</span>`
          : `<span class="comms-error">Relay offline: ${esc(res.health?.detail?.error || res.health?.detail?.note || "check phone app and internet")}</span>`;
        const host = mount.closest(".comms-center");
        if (host) void refreshLiveStatus(host);
      } catch (err) {
        resultEl.textContent = err.message;
      }
    });
    mount.querySelector("#commsTestSmsBtn")?.addEventListener("click", async () => {
      const phone = mount.querySelector("#commsTestPhone")?.value;
      try {
        const res = await request(`${API}/providers/${p.id}/test`, { method: "POST", body: { phone } });
        resultEl.innerHTML = `<span class="comms-ok">${esc(res.message || "Test queued.")} Check Outbox for status.</span>`;
        notify(res.message || "Test SMS queued.", "success");
      } catch (err) {
        notify(err.message, "error");
      }
    });
    mount.querySelector("#commsToggleProvider")?.addEventListener("click", async () => {
      await request(`${API}/providers/${p.id}`, {
        method: "PATCH",
        body: { is_enabled: !p.is_enabled }
      });
      await loadProvidersPage(mount);
    });
  }

  function renderMessagesTable(items, { showActions = false } = {}) {
    const rows = Array.isArray(items) ? items : [];
    if (!rows.length) return `<p class="small-note">No messages.</p>`;
    const body = rows.map((m) => `
      <tr>
        <td>${esc(m.id)}</td>
        <td>${esc(m.recipient_phone)}</td>
        <td>${esc((m.rendered_body || "").slice(0, 80))}${(m.rendered_body || "").length > 80 ? "…" : ""}</td>
        <td>${statusBadge(m.status)}</td>
        <td>${esc(m.priority)}</td>
        <td>${esc(m.last_error || "—")}</td>
        <td>${esc(m.created_at || "")}</td>
        <td>${showActions ? messageRowActions(m) : ""}</td>
      </tr>`).join("");
    return `<div class="table-wrap"><table class="comms-table"><thead><tr>
      <th>ID</th><th>Phone</th><th>Message</th><th>Status</th><th>Priority</th><th>Error</th><th>Created</th><th>Actions</th>
    </tr></thead><tbody>${body}</tbody></table></div>`;
  }

  async function loadOutboxPage(mount) {
    mount.innerHTML = `<p class="small-note">Loading outbox…</p>`;
    try {
      await request(`${API}/messages/process-pending`, { method: "POST", body: {} }).catch(() => {});
      const data = await request(cacheBust(`${API}/messages?limit=100`));
      const items = (data.items || []).filter((m) => !["sent", "delivered", "cancelled"].includes(String(m.status || "").toLowerCase()));
      mount.innerHTML = `
        <section class="comms-section">
          <div class="comms-section-head">
            <h4>Outbox (${items.length})</h4>
            <div class="comms-actions">
              <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="commsProcessQueue">Send now</button>
              <button type="button" class="ax-btn ax-btn--sm" id="commsRefreshOutbox">Refresh</button>
            </div>
          </div>
          <p class="small-note">Resend, edit, or delete any message that has not been delivered yet. The queue auto-refreshes every 8 seconds.</p>
          ${renderMessagesTable(items, { showActions: true })}
        </section>`;
      const reload = () => loadOutboxPage(mount);
      wireMessageRowActions(mount, reload);
      mount.querySelector("#commsRefreshOutbox")?.addEventListener("click", reload);
      mount.querySelector("#commsProcessQueue")?.addEventListener("click", async () => {
        const btn = mount.querySelector("#commsProcessQueue");
        if (btn) btn.disabled = true;
        try {
          await request(`${API}/messages/process-pending`, { method: "POST", body: {} });
          notify("Queue processed — check status below.", "success");
          await reload();
        } catch (err) {
          notify(err.message, "error");
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    } catch (err) {
      mount.innerHTML = `<p class="comms-error">${esc(err.message || "Could not load outbox.")}</p>`;
    }
  }

  const ANNOUNCEMENT_AUDIENCES = [
    { value: "ALL", label: "All staff" },
    { value: "TEACHER", label: "Teachers" },
    { value: "SUPPORT_STAFF", label: "Support staff" },
    { value: "HEAD_OF_INSTITUTION", label: "Principal / HOI" },
    { value: "DEPUTY_HEAD_OF_INSTITUTION", label: "Deputy Principal" },
    { value: "ICT_MANAGER", label: "ICT Manager" },
    { value: "BOM", label: "Board of Management" }
  ];

  async function loadAnnouncementsPage(mount) {
    mount.innerHTML = `
      <section class="comms-section">
        <h4>Institution Announcements</h4>
        <p class="small-note">Publish to the dashboard feed and optionally send SMS to staff via the Safaricom line. SMS bodies are prefixed with <strong>IMIS SYSTEM:</strong>.</p>
        <div class="comms-form-grid">
          <label>Audience
            <select id="commsAnnAudience">${ANNOUNCEMENT_AUDIENCES.map((a) => `<option value="${esc(a.value)}">${esc(a.label)}</option>`).join("")}</select>
          </label>
          <label>Title<input type="text" id="commsAnnTitle" maxlength="200" placeholder="Announcement subject" /></label>
          <label class="comms-form-grid__full">Message<textarea id="commsAnnBody" rows="4" maxlength="2000" placeholder="Message for staff and dashboard…"></textarea></label>
          <label class="comms-check-row"><input type="checkbox" id="commsAnnSms" /> Also send SMS to matching staff</label>
          <label class="comms-check-row"><input type="checkbox" id="commsAnnEmail" /> Also queue email (when SMTP configured)</label>
        </div>
        <div class="comms-actions">
          <button type="button" class="ax-btn ax-btn--process" id="commsAnnSend"><i class="fa fa-bullhorn"></i> Publish</button>
        </div>
        <div id="commsAnnResult" class="small-note" aria-live="polite"></div>
      </section>
      <section class="comms-section">
        <div class="comms-section-head"><h4>Recent announcements</h4><button type="button" class="ax-btn ax-btn--sm" id="commsAnnRefresh">Refresh</button></div>
        <div id="commsAnnList"><p class="small-note">Loading…</p></div>
      </section>`;

    const refreshList = async () => {
      const listEl = mount.querySelector("#commsAnnList");
      if (!listEl) return;
      try {
        const rows = await request(cacheBust("/api/communication/announcements"));
        const list = Array.isArray(rows) ? rows : (rows.items || []);
        if (!list.length) {
          listEl.innerHTML = `<p class="small-note">No announcements yet.</p>`;
          return;
        }
        listEl.innerHTML = `<div class="table-wrap"><table class="comms-table"><thead><tr>
          <th>Title</th><th>Audience</th><th>Start</th><th>Message</th>
        </tr></thead><tbody>${list.map((row) => `
          <tr>
            <td>${esc(row.title || "—")}</td>
            <td>${esc(row.audience || "ALL")}</td>
            <td>${esc(row.start_date || "—")}</td>
            <td>${esc(String(row.message || "").slice(0, 100))}${String(row.message || "").length > 100 ? "…" : ""}</td>
          </tr>`).join("")}</tbody></table></div>`;
      } catch (err) {
        listEl.innerHTML = `<p class="comms-error">${esc(err.message || "Could not load announcements.")}</p>`;
      }
    };

    mount.querySelector("#commsAnnRefresh")?.addEventListener("click", refreshList);
    mount.querySelector("#commsAnnSend")?.addEventListener("click", async () => {
      const title = String(mount.querySelector("#commsAnnTitle")?.value || "").trim();
      const message = String(mount.querySelector("#commsAnnBody")?.value || "").trim();
      const audience = mount.querySelector("#commsAnnAudience")?.value || "ALL";
      const deliverySms = Boolean(mount.querySelector("#commsAnnSms")?.checked);
      const deliveryEmail = Boolean(mount.querySelector("#commsAnnEmail")?.checked);
      const resultEl = mount.querySelector("#commsAnnResult");
      const btn = mount.querySelector("#commsAnnSend");
      if (!title || !message) return notify("Title and message are required.", "warn");
      const btnHtml = btn ? btn.innerHTML : "";
      if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Publishing…'; }
      if (resultEl) resultEl.textContent = "Publishing…";
      try {
        const res = await apiRequest("/api/dashboard/announcement-broadcast", {
          method: "POST",
          body: { audience_role: audience, title, message, delivery_sms: deliverySms, delivery_email: deliveryEmail }
        });
        if (resultEl) resultEl.innerHTML = `<span class="comms-ok">${esc(res.message || "Announcement published.")}</span>`;
        notify(res.message || "Announcement published.", "success");
        mount.querySelector("#commsAnnTitle").value = "";
        mount.querySelector("#commsAnnBody").value = "";
        await refreshList();
      } catch (err) {
        if (resultEl) resultEl.innerHTML = `<span class="comms-error">${esc(err.message || "Publish failed.")}</span>`;
        notify(err.message || "Publish failed.", "error");
      } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = btnHtml || '<i class="fa fa-bullhorn"></i> Publish'; }
      }
    });
    await refreshList();
  }

  async function loadEventsPage(mount) {
    mount.innerHTML = `
      <section class="comms-section">
        <h4>Events &amp; Meetings</h4>
        <p class="small-note">Schedule staff meetings and send SMS invitations via the Safaricom line.</p>
        <div class="comms-form-grid">
          <label>Event type
            <select id="commsEvType">
              <option value="meeting">Meeting</option>
              <option value="training">Training</option>
              <option value="briefing">Briefing</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>Audience
            <select id="commsEvAudience">${ANNOUNCEMENT_AUDIENCES.map((a) => `<option value="${esc(a.value)}">${esc(a.label)}</option>`).join("")}</select>
          </label>
          <label>Title<input type="text" id="commsEvTitle" maxlength="200" placeholder="Staff meeting / event title" /></label>
          <label>Date &amp; time<input type="datetime-local" id="commsEvStart" /></label>
          <label>Venue<input type="text" id="commsEvVenue" maxlength="200" placeholder="Staff room, hall…" /></label>
          <label class="comms-form-grid__full">Details<textarea id="commsEvDesc" rows="3" maxlength="2000" placeholder="Agenda, dress code, what to bring…"></textarea></label>
          <label class="comms-check-row"><input type="checkbox" id="commsEvSendInvites" checked /> Send SMS invites immediately</label>
        </div>
        <div class="comms-actions">
          <button type="button" class="ax-btn ax-btn--process" id="commsEvCreate"><i class="fa fa-calendar-plus-o"></i> Create event</button>
        </div>
        <div id="commsEvResult" class="small-note" aria-live="polite"></div>
      </section>
      <section class="comms-section">
        <div class="comms-section-head"><h4>Scheduled events</h4><button type="button" class="ax-btn ax-btn--sm" id="commsEvRefresh">Refresh</button></div>
        <div id="commsEvList"><p class="small-note">Loading…</p></div>
      </section>`;

    const refreshList = async () => {
      const listEl = mount.querySelector("#commsEvList");
      if (!listEl) return;
      try {
        const data = await request(cacheBust(`${API}/events`));
        const items = data.items || [];
        if (!items.length) {
          listEl.innerHTML = `<p class="small-note">No events scheduled yet.</p>`;
          return;
        }
        listEl.innerHTML = `<div class="table-wrap"><table class="comms-table"><thead><tr>
          <th>Title</th><th>Type</th><th>When</th><th>Venue</th><th>Audience</th><th>Actions</th>
        </tr></thead><tbody>${items.map((ev) => `
          <tr>
            <td>${esc(ev.title || "—")}</td>
            <td>${esc(ev.event_type || "meeting")}</td>
            <td>${esc(ev.starts_at ? String(ev.starts_at).replace("T", " ").slice(0, 16) : "TBC")}</td>
            <td>${esc(ev.venue || "—")}</td>
            <td>${esc(ev.audience || "ALL")}</td>
            <td><button type="button" class="ax-btn ax-btn--sm ax-btn--process" data-comms-ev-invite="${esc(ev.id)}">SMS invite</button></td>
          </tr>`).join("")}</tbody></table></div>`;
        listEl.querySelectorAll("[data-comms-ev-invite]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            btn.disabled = true;
            try {
              const res = await apiRequest(`${API}/events/${btn.dataset.commsEvInvite}/invite`, { method: "POST", body: {} });
              notify(res.notice || "Invites queued.", "success");
            } catch (err) {
              notify(err.message, "error");
            } finally {
              btn.disabled = false;
            }
          });
        });
      } catch (err) {
        listEl.innerHTML = `<p class="comms-error">${esc(err.message || "Could not load events.")}</p>`;
      }
    };

    mount.querySelector("#commsEvRefresh")?.addEventListener("click", refreshList);
    mount.querySelector("#commsEvCreate")?.addEventListener("click", async () => {
      const title = String(mount.querySelector("#commsEvTitle")?.value || "").trim();
      const startsAt = mount.querySelector("#commsEvStart")?.value || "";
      const venue = String(mount.querySelector("#commsEvVenue")?.value || "").trim();
      const description = String(mount.querySelector("#commsEvDesc")?.value || "").trim();
      const eventType = mount.querySelector("#commsEvType")?.value || "meeting";
      const audience = mount.querySelector("#commsEvAudience")?.value || "ALL";
      const sendInvites = Boolean(mount.querySelector("#commsEvSendInvites")?.checked);
      const resultEl = mount.querySelector("#commsEvResult");
      const btn = mount.querySelector("#commsEvCreate");
      if (!title) return notify("Event title is required.", "warn");
      const btnHtml = btn ? btn.innerHTML : "";
      if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Saving…'; }
      if (resultEl) resultEl.textContent = "Creating event…";
      try {
        const res = await apiRequest(`${API}/events`, {
          method: "POST",
          body: {
            event_type: eventType,
            title,
            description,
            venue,
            starts_at: startsAt || null,
            audience,
            send_invites: sendInvites
          }
        });
        if (resultEl) resultEl.innerHTML = `<span class="comms-ok">${esc(res.notice || "Event created.")}</span>`;
        notify(res.notice || "Event created.", "success");
        mount.querySelector("#commsEvTitle").value = "";
        mount.querySelector("#commsEvDesc").value = "";
        mount.querySelector("#commsEvVenue").value = "";
        await refreshList();
      } catch (err) {
        if (resultEl) resultEl.innerHTML = `<span class="comms-error">${esc(err.message || "Could not create event.")}</span>`;
        notify(err.message || "Could not create event.", "error");
      } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = btnHtml || '<i class="fa fa-calendar-plus-o"></i> Create event'; }
      }
    });
    await refreshList();
  }

  async function loadGatewayPage(mount) {
    mount.innerHTML = `<p class="small-note">Loading Central SMS Gateway…</p>`;
    try {
      const data = await request(cacheBust(`${CSG_API}/dashboard`));
      const d = data.dashboard || {};
      const h = d.health || {};
      const fc = d.forecast || {};
      const q = d.queue || {};
      const hiw = d.how_it_works || {};
      const providers = h.providers || [];
      const devices = h.devices || [];
      const templates = d.templates || [];
      mount.innerHTML = `
        <section class="comms-section">
          <div class="comms-section-head">
            <h4>Central SMS Gateway</h4>
            <div class="comms-actions">
              <button type="button" class="ax-btn ax-btn--sm" id="csgSync">Sync phone</button>
              <button type="button" class="ax-btn ax-btn--sm" id="csgRefresh">Refresh</button>
            </div>
          </div>
          <p class="small-note">Your dedicated Safaricom line <strong>${esc(hi.line || h.line_number || "+254725757767")}</strong> sends school SMS. Recipients see the <strong>phone number</strong> as sender; message text starts with <strong>${esc(hi.text_prefix || "IMIS SYSTEM:")}</strong></p>
          <div class="comms-kpi-grid">
            <div class="comms-kpi"><span class="comms-kpi-label">Gateway</span><strong>${h.gateway_online ? "Online" : "Offline"}</strong></div>
            <div class="comms-kpi"><span class="comms-kpi-label">Devices</span><strong>${devices.length}</strong></div>
            <div class="comms-kpi"><span class="comms-kpi-label">Queue pending</span><strong>${Number(q.pending || 0)}</strong></div>
            <div class="comms-kpi"><span class="comms-kpi-label">Sent today</span><strong>${Number(q.today || 0)}</strong></div>
            <div class="comms-kpi"><span class="comms-kpi-label">Daily capacity</span><strong>${fc.total_daily_gateway_capacity ?? "—"}</strong></div>
            <div class="comms-kpi"><span class="comms-kpi-label">Institution quota left</span><strong>${d.quota ? Math.max(0, Number(d.quota.quota?.daily_sms_limit || 200) - Number(d.quota.sentToday || 0)) : "—"}</strong></div>
          </div>
          ${fc.capacity_warning ? `<p class="comms-error">${esc(fc.capacity_warning)}</p>` : ""}
          <section class="comms-section">
            <h5>Test your line</h5>
            <p class="small-note">Sends a real SMS via your Android phone on emergency priority. Use your own number to confirm delivery.</p>
            <div class="comms-test-row">
              <input type="tel" id="csgTestPhone" placeholder="+2547…" class="ax-input" />
              <button type="button" class="ax-btn ax-btn--primary" id="csgTestSend">Send test SMS</button>
            </div>
            <div id="csgTestResult" class="small-note"></div>
          </section>
          <h5>How it works</h5>
          <ul class="small-note">
            <li><strong>Staff SMS:</strong> ${esc(hiw.staff_sms || "Communication Center → SMS → queue → phone")}</li>
            <li><strong>Login OTP:</strong> ${esc(hiw.otp_path || "Critical lane → Africa's Talking, then phone")}</li>
            <li><strong>Sender on recipient phone:</strong> ${esc(hiw.sender_on_phone || h.line_number || "+254725757767")}</li>
          </ul>
          <h5>Providers</h5>
          <table class="comms-table"><thead><tr><th>Key</th><th>Name</th><th>Status</th></tr></thead>
          <tbody>${providers.map((p) => `<tr><td>${esc(p.provider_key)}</td><td>${esc(p.display_name)}</td><td>${statusBadge(p.online ? "online" : "offline")}</td></tr>`).join("") || "<tr><td colspan='3'>No providers</td></tr>"}</tbody></table>
          <h5>Phone devices</h5>
          <table class="comms-table"><thead><tr><th>Device</th><th>Phone</th><th>Status</th><th>Battery</th><th>Signal</th><th>Sent/limit</th><th>Last seen</th></tr></thead>
          <tbody>${devices.map((dev) => `<tr>
            <td>${esc(dev.display_name || dev.device_key)}<br><span class="small-note">${esc(dev.model || "")}</span></td>
            <td>${esc(dev.phone_number || "—")}</td>
            <td>${statusBadge(dev.status)}</td>
            <td>${dev.battery_pct != null ? esc(dev.battery_pct) + "%" : "—"}</td>
            <td>${dev.signal_strength != null ? esc(dev.signal_strength) : "—"}</td>
            <td>${esc(dev.sent_today ?? 0)}/${esc(dev.daily_limit ?? "∞")}</td>
            <td>${esc(dev.last_heartbeat_at || "—")}</td>
          </tr>`).join("") || "<tr><td colspan='7'>No devices — tap Sync phone after SMS Gateway app is running</td></tr>"}</tbody></table>
          <p class="small-note"><strong>Phone checklist:</strong> SMS Gateway app running · SMS permission allowed · phone on internet · relay registered.</p>
          <h5>Message templates (${templates.length})</h5>
          <table class="comms-table"><thead><tr><th>Name</th><th>Category</th><th>Preview</th></tr></thead>
          <tbody>${templates.map((t) => `<tr><td>${esc(t.name)}</td><td>${esc(t.category)}</td><td class="small-note">${esc(String(t.body_template || "").slice(0, 80))}…</td></tr>`).join("") || "<tr><td colspan='3'>Templates seed on first dashboard load</td></tr>"}</tbody></table>
        </section>`;
      mount.querySelector("#csgRefresh")?.addEventListener("click", () => loadGatewayPage(mount));
      mount.querySelector("#csgSync")?.addEventListener("click", async () => {
        const btn = mount.querySelector("#csgSync");
        btn.disabled = true;
        try {
          await request(`${CSG_API}/devices/sync`, { method: "POST", body: {} });
          notify("Phone sync complete.", "success");
          await loadGatewayPage(mount);
        } catch (err) {
          notify(err.message || "Sync failed.", "error");
        } finally {
          btn.disabled = false;
        }
      });
      mount.querySelector("#csgTestSend")?.addEventListener("click", async () => {
        const phone = String(mount.querySelector("#csgTestPhone")?.value || "").trim();
        const resultEl = mount.querySelector("#csgTestResult");
        const btn = mount.querySelector("#csgTestSend");
        if (!phone) return notify("Enter a test phone number.", "warn");
        btn.disabled = true;
        if (resultEl) resultEl.textContent = "Queuing test SMS…";
        try {
          const res = await apiRequest(`${CSG_API}/test-send`, { method: "POST", body: { to: phone } });
          if (resultEl) resultEl.innerHTML = `<span class="comms-ok">${esc(res.notice || "Test queued.")}</span>`;
          notify(res.notice || "Test SMS queued.", "success");
        } catch (err) {
          if (resultEl) resultEl.innerHTML = `<span class="comms-error">${esc(err.message)}</span>`;
          notify(err.message, "error");
        } finally {
          btn.disabled = false;
        }
      });
    } catch (err) {
      mount.innerHTML = `<p class="comms-error">${esc(err.message || "Could not load SMS Gateway.")}</p>`;
    }
  }

  async function loadFailedPage(mount) {
    mount.innerHTML = `<p class="small-note">Loading failed messages…</p>`;
    try {
      const data = await request(cacheBust(`${API}/messages?failed=1&limit=100`));
      const items = data.items || [];
      mount.innerHTML = `
        <section class="comms-section">
          <div class="comms-section-head"><h4>Failed Messages (${items.length})</h4><button type="button" class="ax-btn ax-btn--sm" id="commsRefreshFailed">Refresh</button></div>
          ${renderMessagesTable(items, { showActions: true })}
        </section>`;
      const reload = () => loadFailedPage(mount);
      wireMessageRowActions(mount, reload);
      mount.querySelector("#commsRefreshFailed")?.addEventListener("click", reload);
    } catch (err) {
      mount.innerHTML = `<p class="comms-error">${esc(err.message || "Could not load failed messages.")}</p>`;
    }
  }

  async function renderCommsCenter(host, page = "dashboard") {
    if (!host) return;
    const mountHost = host.classList?.contains("comms-center-host") ? host : host;
    renderShell(mountHost, page);
    const mount = mountHost.querySelector("#commsPageMount");
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
    try {
      void refreshLiveStatus(mountHost);
      if (page === "dashboard") await loadDashboard(mount);
      else if (page === "sms") await loadSmsPage(mount);
      else if (page === "announcements") await loadAnnouncementsPage(mount);
      else if (page === "events") await loadEventsPage(mount);
      else if (page === "providers") await loadProvidersPage(mount);
      else if (page === "gateway") await loadGatewayPage(mount);
      else if (page === "outbox") {
        await loadOutboxPage(mount);
        refreshTimer = setInterval(() => loadOutboxPage(mount), 8000);
      } else if (page === "failed") {
        await loadFailedPage(mount);
        refreshTimer = setInterval(() => loadFailedPage(mount), 12000);
      }
    } catch (err) {
      const msg = String(err?.message || err || "Could not load Communication Center.");
      mount.innerHTML = `<div class="comms-section">
        <h4>Communication Center</h4>
        <p class="small-note comms-error">${esc(msg)}</p>
        <p class="small-note">If you see “API endpoint not found”, SSD must deploy <code>routes/comms.js</code> and restart the server.</p>
      </div>`;
    }
  }

  global.IMIS_COMMS_CENTER = {
    REV,
    render: renderCommsCenter
  };
})(typeof window !== "undefined" ? window : global);
