/** Shared MoE/TSC Communication Hub UI (rev551) */
(function (global) {
  const API = "/api/national-communication";

  function esc(t) {
    const d = document.createElement("div");
    d.textContent = String(t ?? "");
    return d.innerHTML;
  }

  function token() {
    return global.getDashboardAuthToken?.() || localStorage.getItem("imis_token") || "";
  }

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      ...opts,
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token()}`,
        ...(opts.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function bindReceipts(host, prefix) {
    const allBtn = host.querySelector(`#${prefix}ReceiptAll`);
    const someBtn = host.querySelector(`#${prefix}ReceiptSome`);
    const pickWrap = host.querySelector(`#${prefix}InstPick`);
    const setMode = (mode) => {
      host.dataset.receiptMode = mode;
      if (allBtn) allBtn.classList.toggle("is-active", mode === "all");
      if (someBtn) someBtn.classList.toggle("is-active", mode === "some");
      if (pickWrap) pickWrap.hidden = mode !== "some";
    };
    allBtn?.addEventListener("click", () => setMode("all"));
    someBtn?.addEventListener("click", () => setMode("some"));
    setMode("all");
  }

  async function loadInstitutionPick(host, prefix) {
    const box = host.querySelector(`#${prefix}InstPick`);
    if (!box) return;
    try {
      const data = await api(`${API}/institutions`);
      const items = data.items || [];
      box.innerHTML = items.length
        ? items.map((inst) =>
          `<label class="nat-comm-inst-chip"><input type="checkbox" value="${esc(String(inst.id))}" data-nat-comm-inst /> <span>${esc(inst.name)}${inst.code ? ` (${esc(inst.code)})` : ""}</span></label>`
        ).join("")
        : `<p class="small-note">No registered institutions found.</p>`;
    } catch (e) {
      box.innerHTML = `<p class="small-note">${esc(e.message)}</p>`;
    }
  }

  function selectedInstitutionIds(host) {
    return [...host.querySelectorAll("[data-nat-comm-inst]:checked")]
      .map((el) => Number(el.value))
      .filter((n) => n > 0);
  }

  function renderCommHub(host, config) {
    const { portal, prefix, title, subtitle } = config;
    if (!host) return;
    host.innerHTML = `
<div class="imis-card nat-comm-card" style="padding:12px;">
  <h3><i class="fa fa-bullhorn"></i> ${esc(title)}</h3>
  <p class="small-note">${esc(subtitle)}</p>
  <div class="nat-comm-toolbar">
    <label class="nat-comm-field nat-comm-field--channel">Channel
      <select id="${prefix}Channel">
        <option value="all">All (Email + SMS + Dashboard)</option>
        <option value="dashboard">Dashboard only</option>
        <option value="email">Email only</option>
        <option value="sms">SMS only</option>
        <option value="dashboard_email">Dashboard + Email</option>
        <option value="email_sms">Email + SMS</option>
      </select>
    </label>
    <label class="nat-comm-field nat-comm-field--title">Title
      <input id="${prefix}Title" type="text" maxlength="500" placeholder="Message title">
    </label>
    <div class="nat-comm-field nat-comm-field--receipts">
      <span class="nat-comm-field-label">Receipts</span>
      <div class="nat-comm-receipt-btns">
        <button type="button" class="ax-btn ax-btn--sm" id="${prefix}ReceiptAll">All</button>
        <button type="button" class="ax-btn ax-btn--sm" id="${prefix}ReceiptSome">Some</button>
      </div>
    </div>
    <label class="nat-comm-field nat-comm-field--schedule">Send at
      <input id="${prefix}Schedule" type="datetime-local">
    </label>
    <button type="button" class="ax-btn ax-btn--save nat-comm-send-btn" id="${prefix}Send"><i class="fa fa-paper-plane"></i> Send</button>
  </div>
  <div id="${prefix}InstPick" class="nat-comm-inst-pick" hidden></div>
  <label class="nat-comm-body-label">Message<textarea id="${prefix}Body" rows="6" placeholder="Unlimited message body"></textarea></label>
  <h4 style="margin-top:16px;">Sent messages</h4>
  <div id="${prefix}History"><div class="small-note">Loading…</div></div>
</div>`;
    bindReceipts(host, prefix);
    loadInstitutionPick(host, prefix);
    host.querySelector(`#${prefix}Send`)?.addEventListener("click", () => send(host, config));
    loadHistory(host, config);
  }

  async function send(host, config) {
    const { portal, prefix } = config;
    const title = host.querySelector(`#${prefix}Title`)?.value?.trim();
    const body = host.querySelector(`#${prefix}Body`)?.value?.trim();
    const channel = host.querySelector(`#${prefix}Channel`)?.value || "dashboard";
    const scheduled_at = host.querySelector(`#${prefix}Schedule`)?.value || null;
    const mode = host.dataset.receiptMode || "all";
    const institution_ids = mode === "some" ? selectedInstitutionIds(host) : [];
    if (!title || !body) return alert("Title and message are required.");
    if (mode === "some" && !institution_ids.length) return alert("Select at least one institution.");
    try {
      const result = await api(`${API}/send`, {
        method: "POST",
        body: JSON.stringify({
          portal,
          title,
          body,
          channel,
          scheduled_at,
          recipient_scope: { mode, institution_ids }
        })
      });
      const msg = result.status === "scheduled"
        ? `Message scheduled for ${institution_ids.length || result.institution_count} institution(s).`
        : `Message delivered to ${result.recipient_count || 0} leader(s) across ${result.institution_count || 0} institution(s).`;
      alert(msg);
      loadHistory(host, config);
    } catch (e) {
      alert(e.message || "Send failed.");
    }
  }

  async function loadHistory(host, config) {
    const { portal, prefix } = config;
    const box = host.querySelector(`#${prefix}History`);
    if (!box) return;
    try {
      const data = await api(`${API}/messages?portal=${encodeURIComponent(portal)}`);
      const items = data.items || [];
      box.innerHTML = items.length
        ? `<table class="data-table"><thead><tr><th>Sender</th><th>Title</th><th>Channel</th><th>Institutions</th><th>Leaders</th><th>Status</th><th>Sent</th></tr></thead><tbody>${
          items.map((r) => `<tr><td>${esc(r.sender_name)}</td><td>${esc(r.title)}</td><td>${esc(r.channel)}</td><td>${esc(r.institution_count)}</td><td>${esc(r.recipient_count ?? "—")}</td><td>${esc(r.status)}</td><td>${esc(String(r.sent_at || r.scheduled_at || r.created_at || "").slice(0, 16))}</td></tr>`).join("")
        }</tbody></table>`
        : `<p class="small-note">No messages sent yet.</p>`;
    } catch (e) {
      box.innerHTML = `<p class="small-note">${esc(e.message)}</p>`;
    }
  }

  global.IMIS_NATIONAL_COMM_SHARED = { renderCommHub };
})(typeof window !== "undefined" ? window : globalThis);
