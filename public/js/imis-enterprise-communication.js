(function (global) {
  const API = "/api/enterprise-communication";
  const REV = "rev-ec-v2";
  const HISTORY_REFRESH_MS = 5000;

  function esc(t) {
    const d = document.createElement("div");
    d.textContent = String(t ?? "");
    return d.innerHTML;
  }

  async function api(path, opts = {}) {
    if (typeof global.request === "function") return global.request(`${API}${path}`, opts);
    const token = global.getDashboardAuthToken?.() || localStorage.getItem("imis_token") || "";
    const res = await fetch(`${API}${path}`, {
      ...opts,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {})
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function roleLabel(role) {
    const r = String(role || "").toUpperCase();
    if (r === "HEAD_OF_INSTITUTION") return "Principal / HOI";
    if (r === "HEAD_OF_INSTITUTION_2") return "Principal / HOI 2";
    return r.replace(/_/g, " ");
  }

  function formatDateTime(val) {
    if (!val) return "—";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val).slice(0, 16);
    return d.toLocaleString("en-KE", { timeZone: "Africa/Nairobi", hour12: false }).slice(0, 16);
  }

  function deliveryModeLabel(row) {
    const st = String(row.status || "").toLowerCase();
    if (st === "scheduled") return "Scheduled";
    if (row.scheduled_delivery_at && st !== "delivered" && st !== "partial" && st !== "failed") return "Scheduled";
    return "Immediate";
  }

  function renderInstitutionChecks(items, selected) {
    const set = new Set((selected || []).map(Number));
    return items.map((inst) => `
      <label class="imis-ec-check">
        <input type="checkbox" data-ec-inst="${inst.id}" ${set.has(Number(inst.id)) ? "checked" : ""} />
        <span><strong>${esc(inst.name)}</strong><br><span class="small-note">${esc(inst.code || "")} · ${esc(inst.county || "")}</span></span>
      </label>`).join("");
  }

  function renderRecipientChecks(items, selected) {
    const set = new Set((selected || []).map(Number));
    return items.map((u) => `
      <label class="imis-ec-check">
        <input type="checkbox" data-ec-recipient="${u.id}" ${set.has(Number(u.id)) ? "checked" : ""} />
        <span><strong>${esc(u.full_name)}</strong> (${esc(roleLabel(u.role))})<br>
        <span class="small-note">${esc(u.institution_name || "")} · ${esc(u.email || "—")}</span></span>
      </label>`).join("") || `<p class="small-note">Select institution(s) to load Principal/HOI recipients.</p>`;
  }

  function renderHistory(rows) {
    if (!rows.length) {
      return `<p class="small-note">No messages yet. Sent and scheduled messages will appear here.</p>`;
    }
    return `<table class="imis-ec-table"><thead><tr>
      <th>Created</th><th>Title</th><th>Institutions</th><th>Recipients</th><th>Channels</th><th>Mode</th><th>Scheduled / Sent</th><th>Status</th>
    </tr></thead><tbody>${rows.map((r) => {
      const instCount = Array.isArray(r.institution_ids) ? r.institution_ids.length : 0;
      const recCount = Array.isArray(r.recipient_user_ids) ? r.recipient_user_ids.length : 0;
      const channels = Array.isArray(r.channels) ? r.channels.join(", ") : "";
      const mode = deliveryModeLabel(r);
      const when = r.sent_at || r.scheduled_delivery_at || r.created_at;
      return `<tr>
        <td>${esc(formatDateTime(r.created_at))}</td>
        <td><strong>${esc(r.title)}</strong></td>
        <td>${instCount}</td>
        <td>${recCount || "All HOI"}</td>
        <td>${esc(channels)}</td>
        <td><span class="imis-ec-mode ${mode === "Immediate" ? "immediate" : "scheduled"}">${esc(mode)}</span></td>
        <td>${esc(formatDateTime(when))}</td>
        <td><span class="imis-ec-status ${esc(String(r.status || "").toLowerCase())}">${esc(r.status || "—")}</span></td>
      </tr>`;
    }).join("")}</tbody></table>`;
  }

  async function render(host) {
    if (!host) return;
    host.innerHTML = `<div class="imis-ec-root"><p class="small-note">Loading Communication Centre…</p></div>`;
    const root = host.querySelector(".imis-ec-root");
    let institutions = [];
    let recipients = [];
    let history = [];
    let selectedInst = [];
    let selectedRecipients = [];
    let historyTimer = null;

    async function refreshHistory() {
      try {
        const histRes = await api("/messages?limit=50");
        history = histRes.items || [];
        const histEl = root.querySelector("#ecHistory");
        if (histEl) histEl.innerHTML = renderHistory(history);
      } catch (_) { /* silent refresh */ }
    }

    function stopHistoryPoll() {
      if (historyTimer) {
        clearInterval(historyTimer);
        historyTimer = null;
      }
    }

    try {
      const [instRes, histRes] = await Promise.all([
        api("/institutions"),
        api("/messages?limit=50")
      ]);
      institutions = instRes.items || [];
      history = histRes.items || [];
    } catch (e) {
      root.innerHTML = `<div class="module-header-card submodule-section-gold"><h3>Communication Centre — Institution Broadcast</h3><p class="small-note">${esc(e.message)}</p></div>`;
      return;
    }

    function paint() {
      root.innerHTML = `
        <div class="module-header-card submodule-section-gold imis-ec-header">
          <h3><i class="fa fa-broadcast-tower"></i> Communication Centre — Institution Broadcast</h3>
          <p class="small-note">SSD only — send immediate or scheduled messages to one or more institutions. Recipients: Principal/HOI and Principal/HOI 2.</p>
        </div>
        <div class="imis-ec-grid">
          <section class="imis-ec-panel">
            <h4>Message</h4>
            <label class="small-note">Title</label>
            <input type="text" id="ecTitle" placeholder="Message title" maxlength="500" />
            <label class="small-note" style="margin-top:0.35rem;display:block;">Message body</label>
            <textarea id="ecBody" placeholder="Type the message to send…"></textarea>
          </section>
          <section class="imis-ec-panel">
            <h4>Institutions</h4>
            <div class="imis-ec-scroll" id="ecInstList">${renderInstitutionChecks(institutions, selectedInst)}</div>
          </section>
          <section class="imis-ec-panel">
            <h4>Recipients (Principal / HOI only)</h4>
            <div class="imis-ec-scroll" id="ecRecipientList">${renderRecipientChecks(recipients, selectedRecipients)}</div>
          </section>
          <section class="imis-ec-panel">
            <h4>Delivery &amp; Channels</h4>
            <div class="imis-ec-delivery-mode">
              <label class="imis-ec-radio"><input type="radio" name="ecDeliveryMode" value="immediate" checked /> Send immediately</label>
              <label class="imis-ec-radio"><input type="radio" name="ecDeliveryMode" value="scheduled" /> Schedule for later</label>
            </div>
            <div id="ecScheduleWrap" hidden>
              <label class="small-note">Date &amp; time (EAT)</label>
              <input type="datetime-local" id="ecDelivery" />
            </div>
            <div class="imis-ec-channels">
              <label class="imis-ec-check"><input type="checkbox" id="ecChEmail" checked /> Email</label>
              <label class="imis-ec-check"><input type="checkbox" id="ecChSms" /> SMS</label>
              <label class="imis-ec-check"><input type="checkbox" id="ecChDash" checked /> Dashboard</label>
            </div>
            <div class="imis-ec-actions">
              <button type="button" class="imis-ec-send" id="ecSendBtn"><i class="fa fa-paper-plane"></i> Send now</button>
              <button type="button" class="imis-ec-schedule" id="ecScheduleBtn"><i class="fa fa-clock"></i> Schedule</button>
              <span id="ecStatus" class="small-note"></span>
            </div>
          </section>
        </div>
        <section class="imis-ec-panel imis-ec-history">
          <div class="imis-ec-history-head">
            <h4>Message history &amp; status</h4>
            <span class="small-note imis-ec-refresh-note">Auto-refreshes every ${HISTORY_REFRESH_MS / 1000}s</span>
          </div>
          <div id="ecHistory">${renderHistory(history)}</div>
        </section>`;

      root.querySelectorAll("[name=ecDeliveryMode]").forEach((inp) => {
        inp.addEventListener("change", () => {
          const scheduled = root.querySelector("[name=ecDeliveryMode]:checked")?.value === "scheduled";
          const wrap = root.querySelector("#ecScheduleWrap");
          const sendBtn = root.querySelector("#ecSendBtn");
          const schedBtn = root.querySelector("#ecScheduleBtn");
          if (wrap) wrap.hidden = !scheduled;
          if (sendBtn) sendBtn.hidden = scheduled;
          if (schedBtn) schedBtn.hidden = !scheduled;
        });
      });
      root.querySelector("#ecScheduleBtn")?.toggleAttribute("hidden", true);

      root.querySelector("#ecInstList")?.addEventListener("change", async () => {
        selectedInst = Array.from(root.querySelectorAll("[data-ec-inst]:checked")).map((el) => Number(el.getAttribute("data-ec-inst")));
        try {
          const recRes = await api(`/recipients?institution_ids=${selectedInst.join(",")}`);
          recipients = recRes.items || [];
          selectedRecipients = recipients.map((r) => Number(r.id));
          root.querySelector("#ecRecipientList").innerHTML = renderRecipientChecks(recipients, selectedRecipients);
        } catch (err) {
          root.querySelector("#ecRecipientList").innerHTML = `<p class="small-note">${esc(err.message)}</p>`;
        }
      });

      async function submitMessage(forceImmediate) {
        const btn = forceImmediate ? root.querySelector("#ecSendBtn") : root.querySelector("#ecScheduleBtn");
        const statusEl = root.querySelector("#ecStatus");
        selectedInst = Array.from(root.querySelectorAll("[data-ec-inst]:checked")).map((el) => Number(el.getAttribute("data-ec-inst")));
        selectedRecipients = Array.from(root.querySelectorAll("[data-ec-recipient]:checked")).map((el) => Number(el.getAttribute("data-ec-recipient")));
        const channels = [];
        if (root.querySelector("#ecChEmail")?.checked) channels.push("email");
        if (root.querySelector("#ecChSms")?.checked) channels.push("sms");
        if (root.querySelector("#ecChDash")?.checked) channels.push("dashboard");
        const deliveryMode = root.querySelector("[name=ecDeliveryMode]:checked")?.value || "immediate";
        const scheduleVal = root.querySelector("#ecDelivery")?.value || "";
        if (deliveryMode === "scheduled" && !forceImmediate && !scheduleVal) {
          statusEl.textContent = "Select a date and time for scheduled delivery.";
          return;
        }
        btn.disabled = true;
        statusEl.textContent = forceImmediate || deliveryMode === "immediate" ? "Sending…" : "Scheduling…";
        try {
          const payload = {
            title: root.querySelector("#ecTitle")?.value || "",
            message_body: root.querySelector("#ecBody")?.value || "",
            institution_ids: selectedInst,
            recipient_user_ids: selectedRecipients,
            channels,
            scheduled_delivery_at: (forceImmediate || deliveryMode === "immediate") ? "" : scheduleVal
          };
          const res = await api("/send", { method: "POST", body: payload });
          statusEl.textContent = res.message || "Done.";
          await refreshHistory();
          if (typeof global.notify === "function") global.notify(res.message || "Message processed.", "success");
        } catch (err) {
          statusEl.textContent = err.message || "Send failed.";
          if (typeof global.notify === "function") global.notify(err.message || "Send failed.", "error");
        } finally {
          btn.disabled = false;
        }
      }

      root.querySelector("#ecSendBtn")?.addEventListener("click", () => submitMessage(true));
      root.querySelector("#ecScheduleBtn")?.addEventListener("click", () => submitMessage(false));

      stopHistoryPoll();
      historyTimer = setInterval(refreshHistory, HISTORY_REFRESH_MS);
    }

    paint();

    return () => stopHistoryPoll();
  }

  global.IMIS_ENTERPRISE_COMMUNICATION = { REV, render };
})(typeof window !== "undefined" ? window : globalThis);
