/**
 * IMIS Security Module v527 — 8 live submodules (dashboard, threat, intrusion, lockdown, session, audit, compliance, backup).
 */
(function (global) {
  const API = "/api/security/v527";
  let pollTimer = null;
  let eventSource = null;
  let cancelLockdownTimer = null;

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
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options?.headers || {})
      },
      body: options?.body
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || res.statusText || "Request failed.");
    }
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("application/json")) return res.json();
    return res.text();
  }

  function badge(severity) {
    const s = String(severity || "LOW").toLowerCase();
    return `<span class="imis-sec527__badge imis-sec527__badge--${s}">${esc(severity || "LOW")}</span>`;
  }

  function statusDot(status) {
    const s = String(status || "SECURE").toUpperCase();
    let cls = "";
    if (s.includes("LOCK") || s.includes("ATTACK")) cls = "imis-sec527__dot--crit";
    else if (s.includes("WARN") || s.includes("RESTRICT")) cls = "imis-sec527__dot--warn";
    return `<span class="imis-sec527__status"><span class="imis-sec527__dot ${cls}"></span> ${esc(s)}</span>`;
  }

  function stopStreams() {
    if (global.IMIS_POLL) {
      global.IMIS_POLL.clear("security-module-poll");
    }
    if (pollTimer && pollTimer !== true) {
      clearInterval(pollTimer);
    }
    pollTimer = null;
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
  }

  function startPoll(fn, ms = 60000) {
    stopStreams();
    void fn();
    const intervalMs = Math.max(60000, Number(ms) || 60000);
    const tick = () => {
      if (document.hidden) return;
      void fn();
    };
    if (global.IMIS_POLL) {
      global.IMIS_POLL.setInterval("security-module-poll", tick, intervalMs, { serverPoll: true });
    } else {
      pollTimer = setInterval(tick, intervalMs);
    }
  }

  function tryEventSource(onData) {
    if (typeof EventSource === "undefined") return false;
    try {
      eventSource = new EventSource(`${API}/stream`);
      eventSource.addEventListener("dashboard", (e) => {
        try {
          onData(JSON.parse(e.data));
        } catch (_) {
          /* noop */
        }
      });
      eventSource.addEventListener("threat", () => {
        /* refresh handled by poll */
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  function showPinDialog({ title, message, cancelWindow = 10 }) {
    return new Promise((resolve) => {
      const overlay = document.createElement("div");
      overlay.className = "imis-sec527__overlay";
      overlay.innerHTML = `
        <div class="imis-sec527__dialog">
          <h4>${esc(title)}</h4>
          <p class="imis-sec527__meta">${esc(message)}</p>
          <label>Admin PIN (your password)</label>
          <input type="password" id="imisSecPin" autocomplete="current-password" />
          <div class="imis-sec527__countdown" id="imisSecCountdown">${cancelWindow}</div>
          <div class="imis-sec527__actions">
            <button type="button" class="imis-sec527__btn" id="imisSecCancel">Cancel</button>
            <button type="button" class="imis-sec527__btn imis-sec527__btn--danger" id="imisSecConfirm">Confirm</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);
      const pinEl = overlay.querySelector("#imisSecPin");
      const cdEl = overlay.querySelector("#imisSecCountdown");
      let left = cancelWindow;
      cancelLockdownTimer = setInterval(() => {
        left -= 1;
        if (cdEl) cdEl.textContent = String(left);
        if (left <= 0) {
          cleanup(false);
        }
      }, 1000);
      function cleanup(result) {
        clearInterval(cancelLockdownTimer);
        cancelLockdownTimer = null;
        overlay.remove();
        resolve(result);
      }
      overlay.querySelector("#imisSecCancel").addEventListener("click", () => cleanup(false));
      overlay.querySelector("#imisSecConfirm").addEventListener("click", () => {
        const pin = pinEl?.value || "";
        cleanup(pin || false);
      });
      pinEl?.focus();
    });
  }

  const FOCUS_MAP = {
    "sec-dashboard": "dashboard",
    "sec-threat-engine": "threat-engine",
    "sec-intrusion": "intrusion-shield",
    "sec-lockdown": "lockdown-control",
    "sec-session": "session-guardian",
    "sec-audit": "audit-ledger",
    "sec-compliance": "compliance-engine",
    "sec-content-review": "content-review-queue",
    "sec-backup": "backup-vault"
  };

  const FOCUS_TITLES = {
    dashboard: "Security Dashboard",
    "threat-engine": "Threat Engine",
    "intrusion-shield": "Intrusion Shield",
    "lockdown-control": "Lockdown Control",
    "session-guardian": "Session Guardian",
    "audit-ledger": "Audit Ledger",
    "compliance-engine": "Compliance Engine",
    "content-review-queue": "Content Review Queue",
    "backup-vault": "Backup Vault"
  };

  async function renderDashboard(host, data) {
    const d = data || (await api(`${API}/dashboard`));
    const scoreCls = d.security_score < 60 ? "imis-sec527__score--high" : d.security_score < 80 ? "imis-sec527__score--med" : "";
    if (String(d.system_status).includes("LOCK")) document.body.classList.add("lockdown");
    else document.body.classList.remove("lockdown");

    host.innerHTML = `
      <div class="imis-sec527">
        <div class="imis-sec527__head">
          <h3 class="imis-sec527__title">Security Dashboard</h3>
          ${statusDot(d.system_status)}
        </div>
        <div class="imis-sec527__card">
          <span class="imis-sec527__meta">Security Score</span>
          <div class="imis-sec527__score ${scoreCls}">${d.security_score}/100</div>
          <div class="imis-sec527__bar"><div class="imis-sec527__bar-fill" style="width:${d.security_score}%"></div></div>
        </div>
        <div class="imis-sec527__kpi-row">
          <div class="imis-sec527__kpi"><span class="imis-sec527__kpi-val">${d.active_threats || 0}</span><span class="imis-sec527__kpi-lbl">Threats</span></div>
          <div class="imis-sec527__kpi"><span class="imis-sec527__kpi-val">${d.blocked_ips || 0}</span><span class="imis-sec527__kpi-lbl">Blocked IPs</span></div>
          <div class="imis-sec527__kpi"><span class="imis-sec527__kpi-val">${d.active_sessions || 0}</span><span class="imis-sec527__kpi-lbl">Sessions</span></div>
          <div class="imis-sec527__kpi"><span class="imis-sec527__kpi-val">${d.compliance_score || 0}%</span><span class="imis-sec527__kpi-lbl">Compliance</span></div>
          <div class="imis-sec527__kpi"><span class="imis-sec527__kpi-val">${d.backup_age_hours != null ? d.backup_age_hours + "h" : "—"}</span><span class="imis-sec527__kpi-lbl">Last Backup</span></div>
        </div>
        <div class="imis-sec527__actions">
          <button type="button" class="imis-sec527__btn imis-sec527__btn--lock" data-sec-action="goto-lockdown">Lockdown</button>
          <button type="button" class="imis-sec527__btn" data-sec-action="kill-all">Kill Sessions</button>
          <button type="button" class="imis-sec527__btn" data-sec-action="run-backup">Run Backup</button>
          <button type="button" class="imis-sec527__btn" data-sec-action="run-compliance">Compliance Check</button>
        </div>
        <div class="imis-sec527__card">
          <strong>Recent Alerts</strong>
          <div class="imis-sec527__feed">${(d.recent_alerts || [])
            .map((a) => `<div class="imis-sec527__feed-item">${badge(a.severity)} ${esc(a.message)} ${a.ip ? "— " + esc(a.ip) : ""}</div>`)
            .join("") || "<p class='imis-sec527__meta'>No recent alerts.</p>"}</div>
        </div>
      </div>`;
    wireDashboardActions(host);
  }

  function wireDashboardActions(host) {
    host.querySelector("[data-sec-action=goto-lockdown]")?.addEventListener("click", () => {
      global.currentSidebarSubmoduleId = "sec-lockdown";
      renderSecurityModule({ securityFocus: "lockdown-control", securitySubId: "sec-lockdown" });
    });
    host.querySelector("[data-sec-action=kill-all]")?.addEventListener("click", async () => {
      if (!window.confirm("Terminate all sessions except yours?")) return;
      await api(`${API}/sessions/kill`, { method: "POST", body: JSON.stringify({ kill_all: true }) });
      notify("All sessions terminated.", "success");
    });
    host.querySelector("[data-sec-action=run-backup]")?.addEventListener("click", async () => {
      await api(`${API}/backup/run`, { method: "POST", body: JSON.stringify({}) });
      notify("Backup started.", "success");
    });
    host.querySelector("[data-sec-action=run-compliance]")?.addEventListener("click", async () => {
      const r = await api(`${API}/compliance/run`, { method: "POST", body: JSON.stringify({}) });
      notify(`Compliance score: ${r.score}%`, "success");
    });
  }

  async function renderThreatEngine(host) {
    const d = await api(`${API}/threats`);
    host.innerHTML = `
      <div class="imis-sec527">
        <div class="imis-sec527__head">
          <h3 class="imis-sec527__title">Threat Engine</h3>
          ${statusDot("LIVE")}
        </div>
        <div class="imis-sec527__grid imis-sec527__grid--2">
          <div class="imis-sec527__card">
            <span class="imis-sec527__meta">Threat Score</span>
            <div class="imis-sec527__score ${d.threat_score >= 45 ? "imis-sec527__score--high" : ""}">${d.threat_score}</div>
            <div>${badge(d.threat_level)}</div>
            <p class="imis-sec527__meta">Auto-Response: ON · Auto-Lockdown: ON</p>
          </div>
          <div class="imis-sec527__card">
            <strong>Active Threats Feed</strong>
            <div class="imis-sec527__feed" id="imisThreatFeed">${(d.threats || [])
              .map(
                (t) =>
                  `<div class="imis-sec527__feed-item imis-sec527__feed-item--threat" data-threat-id="${esc(t.incident_id || t.id || "")}" data-threat-expandable="${t.expandable !== false ? "1" : "0"}">
                    ${badge(t.severity)} <button type="button" class="imis-sec527__link" data-threat-open="${esc(t.incident_id || t.id || "")}">${esc(t.message || t.type)}</button>
                    ${t.ip ? `<span class="imis-sec527__meta">IP: ${esc(t.ip)}</span>` : ""}
                    ${t.timestamp ? `<span class="imis-sec527__meta">${esc(String(t.timestamp).slice(0, 19))}</span>` : ""}
                    ${t.attempt_count ? `<span class="imis-sec527__meta">${esc(String(t.attempt_count))} attempts</span>` : ""}
                    ${t.ip ? `<button type="button" class="imis-sec527__btn" data-threat-block="${esc(t.ip || "")}">Block</button>` : ""}
                  </div>`
              )
              .join("") || "No active threats."}</div>
          </div>
        </div>
        <div class="imis-sec527__card" id="imisThreatDetailPanel" hidden>
          <strong>Linked Login Attempts</strong>
          <div id="imisThreatDetailBody" class="imis-sec527__meta">Select a threat entry to inspect underlying login attempts.</div>
        </div>
      </div>`;
    host.querySelectorAll("[data-threat-block]").forEach((btn) => {
      btn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        const ip = btn.getAttribute("data-threat-block");
        if (!ip) return;
        await api(`${API}/threats/action`, { method: "POST", body: JSON.stringify({ action: "block", ip }) });
        notify(`Blocked ${ip}`, "success");
        renderThreatEngine(host);
      });
    });
    async function openThreatDetail(incidentId) {
      const panel = host.querySelector("#imisThreatDetailPanel");
      const body = host.querySelector("#imisThreatDetailBody");
      if (!panel || !body || !incidentId) return;
      panel.hidden = false;
      body.innerHTML = "Loading linked login attempts…";
      try {
        const detail = await api(`${API}/threats/${encodeURIComponent(incidentId)}/attempts`);
        const rows = Array.isArray(detail?.attempts) ? detail.attempts : [];
        if (!rows.length) {
          body.innerHTML = `<p class="imis-sec527__meta">No linked login attempts found for incident <code>${esc(incidentId)}</code>. Historical incidents before logging was enabled will not have detail.</p>`;
          return;
        }
        body.innerHTML = `<table class="imis-sec527__table"><thead><tr><th>Username</th><th>Role</th><th>IP</th><th>Location</th><th>Reason</th><th>OTP</th><th>Time</th></tr></thead><tbody>${rows
          .map(
            (row) =>
              `<tr><td>${esc(row.username || "—")}</td><td>${esc(row.attempted_role || "—")}</td><td>${esc(row.ip_address || "—")}</td><td>${esc(row.location || "—")}</td><td>${esc(row.failure_reason_label || row.failure_reason || "—")}</td><td>${esc(row.otp_method || "—")}</td><td>${esc(String(row.created_at || "").slice(0, 19))}</td></tr>`
          )
          .join("")}</tbody></table>`;
      } catch (err) {
        body.innerHTML = `<p class="imis-sec527__meta">${esc(err.message || "Could not load linked attempts.")}</p>`;
      }
    }
    host.querySelectorAll("[data-threat-open]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const incidentId = btn.getAttribute("data-threat-open");
        openThreatDetail(incidentId);
      });
    });
    startPoll(() => renderThreatEngine(host), 5000);
  }

  async function renderIntrusionShield(host) {
    const d = await api(`${API}/intrusion`);
    host.innerHTML = `
      <div class="imis-sec527">
        <div class="imis-sec527__head">
          <h3 class="imis-sec527__title">Intrusion Shield</h3>
          <span class="imis-sec527__meta">Rules: ${d.active_rules} Active</span>
        </div>
        <div class="imis-sec527__grid imis-sec527__grid--2">
          <div class="imis-sec527__card">
            <strong>Detection Rules</strong>
            ${(d.rules || [])
              .map((r) => `<div class="imis-sec527__rule">${r.enabled ? "✅" : "⚪"} ${esc(r.label)} ${r.enabled ? "[ON]" : "[OFF]"}</div>`)
              .join("")}
          </div>
          <div class="imis-sec527__card">
            <strong>Recent Events</strong>
            <div class="imis-sec527__feed">${(d.events || [])
              .map((e) => `<div class="imis-sec527__feed-item">[${esc(e.action)}] ${esc(e.message || e.type)}</div>`)
              .join("") || "No events."}</div>
          </div>
        </div>
        <p class="imis-sec527__meta">Blocked IPs: ${d.blocked_ips_count} | Flagged Sessions: ${d.flagged_sessions}</p>
      </div>`;
    startPoll(() => renderIntrusionShield(host), 10000);
  }

  async function renderLockdownControl(host) {
    const d = await api(`${API}/lockdown`);
    const op = d.operational ? "OPERATIONAL" : "LOCKED DOWN";
    host.innerHTML = `
      <div class="imis-sec527">
        <div class="imis-sec527__head">
          <h3 class="imis-sec527__title">Lockdown Control</h3>
          ${statusDot(op)}
        </div>
        <div class="imis-sec527__lockdown-grid">
          <button type="button" class="imis-sec527__lock-btn imis-sec527__lock-btn--l1" data-level="1"><span class="imis-sec527__lock-label">RESTRICT</span><span class="imis-sec527__lock-sub">Level 1</span></button>
          <button type="button" class="imis-sec527__lock-btn imis-sec527__lock-btn--l2" data-level="2"><span class="imis-sec527__lock-label">SUSPEND</span><span class="imis-sec527__lock-sub">Level 2</span></button>
          <button type="button" class="imis-sec527__lock-btn imis-sec527__lock-btn--l3" data-level="3"><span class="imis-sec527__lock-label">FREEZE</span><span class="imis-sec527__lock-sub">Level 3</span></button>
          <button type="button" class="imis-sec527__lock-btn imis-sec527__lock-btn--l4" data-level="4"><span class="imis-sec527__lock-label">SHUTDOWN</span><span class="imis-sec527__lock-sub">Level 4</span></button>
        </div>
        <div class="imis-sec527__card">
          <strong>AUTO-LOCKDOWN</strong>
          <p class="imis-sec527__meta">✅ Trigger on CRITICAL threat · ✅ 3+ HIGH in 5 min · ✅ Admin compromise</p>
          <div class="imis-sec527__actions">
            <button type="button" class="imis-sec527__btn" id="imisSecRestore">Restore System</button>
          </div>
        </div>
      </div>`;
    host.querySelectorAll("[data-level]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const level = btn.getAttribute("data-level");
        const pin = await showPinDialog({
          title: `Confirm Level ${level} Lockdown`,
          message: `This will activate lockdown level ${level}. You have 10 seconds to cancel.`,
          cancelWindow: 10
        });
        if (!pin) return;
        const r = await api(`${API}/lockdown`, { method: "POST", body: JSON.stringify({ level: Number(level), pin }) });
        notify(r.message || "Lockdown activated.", "warning");
        renderLockdownControl(host);
      });
    });
    host.querySelector("#imisSecRestore")?.addEventListener("click", async () => {
      const pin = await showPinDialog({ title: "Restore System", message: "Enter PIN to restore operational state.", cancelWindow: 10 });
      if (!pin) return;
      await api(`${API}/lockdown/restore`, { method: "POST", body: JSON.stringify({ pin }) });
      document.body.classList.remove("lockdown");
      notify("System restored.", "success");
      renderLockdownControl(host);
    });
  }

  async function renderSessionGuardian(host) {
    const d = await api(`${API}/sessions`);
    host.innerHTML = `
      <div class="imis-sec527">
        <div class="imis-sec527__head">
          <h3 class="imis-sec527__title">Session Guardian</h3>
          <span class="imis-sec527__meta">Active: ${d.stats?.active_count || 0}</span>
          <button type="button" class="imis-sec527__btn imis-sec527__btn--danger" id="imisKillAll">Kill All</button>
        </div>
        <div class="imis-sec527__table-wrap">
          <table class="imis-sec527__table">
            <thead><tr><th>User</th><th>Role</th><th>IP</th><th>Location</th><th>Age</th><th></th></tr></thead>
            <tbody>${(d.sessions || [])
              .map(
                (s) =>
                  `<tr class="${s.flagged ? "flagged" : ""}"><td>${esc(s.username)}${s.flagged ? " ⚠️" : ""}</td><td>${esc(s.role)}</td><td>${esc(s.ip)}</td><td>${esc(s.location)}</td><td>${esc(s.age)}</td>
                  <td><button type="button" class="imis-sec527__btn" data-kill="${s.id}">Kill</button></td></tr>`
              )
              .join("")}</tbody>
          </table>
        </div>
        <p class="imis-sec527__meta">Suspicious: ${d.stats?.suspicious_count || 0} | Timeout: ${d.stats?.idle_timeout_minutes || 30}min idle</p>
      </div>`;
    host.querySelectorAll("[data-kill]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await api(`${API}/sessions/kill`, { method: "POST", body: JSON.stringify({ session_id: Number(btn.getAttribute("data-kill")) }) });
        notify("Session terminated.", "success");
        renderSessionGuardian(host);
      });
    });
    host.querySelector("#imisKillAll")?.addEventListener("click", async () => {
      if (!window.confirm("Kill all sessions?")) return;
      await api(`${API}/sessions/kill`, { method: "POST", body: JSON.stringify({ kill_all: true }) });
      renderSessionGuardian(host);
    });
    startPoll(() => renderSessionGuardian(host), 10000);
  }

  async function renderAuditLedger(host) {
    const d = await api(`${API}/audit?limit=80`);
    const intact = d.integrity?.intact;
    host.innerHTML = `
      <div class="imis-sec527">
        <div class="imis-sec527__head">
          <h3 class="imis-sec527__title">Audit Ledger</h3>
          <span class="imis-sec527__meta">Integrity: ${intact ? "✅ VERIFIED" : "🔴 BROKEN"}</span>
        </div>
        <input type="search" class="imis-sec527__search" id="imisAuditSearch" placeholder="Search logs..." />
        <div class="imis-sec527__feed" id="imisAuditFeed">${(d.entries || [])
          .map((e) => {
            const sev = String(e.severity || "LOW").toLowerCase();
            const icon = sev === "critical" || sev === "high" ? "🔴" : sev === "medium" ? "🟡" : "🟢";
            return `<div class="imis-sec527__feed-item" data-text="${esc((e.action + " " + (e.resource || "")).toLowerCase())}">${icon} ${esc(e.timestamp || e.created_at)} ${esc(e.action)} — ${esc(e.resource || "")}</div>`;
          })
          .join("")}</div>
        <p class="imis-sec527__meta">Hash chain: ${intact ? "✅ Intact" : "🔴 Broken"} | Total: ${d.stats?.total_entries || 0} | Retention: ${d.stats?.retention_days || 180} days</p>
      </div>`;
    host.querySelector("#imisAuditSearch")?.addEventListener("input", (ev) => {
      const q = String(ev.target.value || "").toLowerCase();
      host.querySelectorAll("#imisAuditFeed .imis-sec527__feed-item").forEach((el) => {
        el.style.display = !q || el.getAttribute("data-text")?.includes(q) ? "" : "none";
      });
    });
    startPoll(() => renderAuditLedger(host), 15000);
  }

  async function renderComplianceEngine(host) {
    const d = await api(`${API}/compliance`);
    host.innerHTML = `
      <div class="imis-sec527">
        <div class="imis-sec527__head">
          <h3 class="imis-sec527__title">Compliance Engine</h3>
          <span class="imis-sec527__meta">Score: ${d.score}%</span>
          <button type="button" class="imis-sec527__btn" id="imisRunCheck">Run Check</button>
        </div>
        <div class="imis-sec527__grid imis-sec527__grid--2">
          <div class="imis-sec527__card">
            <strong>Active Policies (${d.active_policies || 0})</strong>
            ${(d.policies || [])
              .filter((p) => p.enabled)
              .slice(0, 8)
              .map((p) => `<div class="imis-sec527__rule">✅ ${esc(p.label)}</div>`)
              .join("")}
          </div>
          <div class="imis-sec527__card">
            <strong>Violations (${(d.violations || []).length})</strong>
            ${(d.violations || [])
              .map((v) => `<div class="imis-sec527__feed-item">⚠️ ${esc(v.label)}</div>`)
              .join("") || "<p class='imis-sec527__meta'>No violations.</p>"}
          </div>
        </div>
        <p class="imis-sec527__meta">Last check: ${d.last_check ? new Date(d.last_check).toLocaleString() : "—"}</p>
      </div>`;
    host.querySelector("#imisRunCheck")?.addEventListener("click", async () => {
      const r = await api(`${API}/compliance/run`, { method: "POST", body: JSON.stringify({}) });
      notify(`Compliance: ${r.score}%`, "success");
      renderComplianceEngine(host);
    });
  }

  async function renderContentReviewQueue(host) {
    const d = await api("/api/compliance/content-reports");
    const reports = d.reports || [];
    const openCount = reports.filter((r) => !r.status || r.status === "open" || r.status === "reviewing").length;
    host.innerHTML = `
      <div class="imis-sec527">
        <div class="imis-sec527__head">
          <h3 class="imis-sec527__title">Content Review Queue</h3>
          <span class="imis-sec527__meta">${openCount} open · ${reports.length} total</span>
          <button type="button" class="imis-sec527__btn" id="imisRefreshContentQueue">Refresh</button>
        </div>
        <p class="imis-sec527__meta">User-reported uploads and flagged content. Illegal-content reports are escalated per CHILD_SAFETY_ESCALATION policy.</p>
        <div class="imis-sec527__table-wrap">
          <table class="imis-sec527__table">
            <thead><tr><th>ID</th><th>File / path</th><th>Reason</th><th>Status</th><th>Reported</th><th>Action</th></tr></thead>
            <tbody>${reports.length
              ? reports.map((r) => {
                  const urgent = String(r.reason || "").toLowerCase() === "illegal_content";
                  return `<tr>
                    <td>${esc(r.id)}</td>
                    <td>${esc(r.reported_file_path || "—")}</td>
                    <td>${urgent ? "🔴 " : ""}${esc(r.reason || "—")}</td>
                    <td>${esc(r.status || "open")}</td>
                    <td>${esc(r.created_at || "—")}</td>
                    <td>
                      <select class="imis-sec527__select" data-content-status="${esc(r.id)}">
                        <option value="open"${r.status === "open" || !r.status ? " selected" : ""}>Open</option>
                        <option value="reviewing"${r.status === "reviewing" ? " selected" : ""}>Reviewing</option>
                        <option value="removed"${r.status === "removed" ? " selected" : ""}>Removed</option>
                        <option value="dismissed"${r.status === "dismissed" ? " selected" : ""}>Dismissed</option>
                      </select>
                    </td>
                  </tr>`;
                }).join("")
              : "<tr><td colspan=\"6\">No content reports yet.</td></tr>"}
            </tbody>
          </table>
        </div>
      </div>`;
    host.querySelector("#imisRefreshContentQueue")?.addEventListener("click", () => renderContentReviewQueue(host));
    host.querySelectorAll("[data-content-status]").forEach((sel) => {
      sel.addEventListener("change", async () => {
        const id = sel.getAttribute("data-content-status");
        const status = sel.value;
        try {
          await api(`/api/compliance/content-reports/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
          notify(`Report #${id} → ${status}`, "success");
        } catch (err) {
          notify(err.message || "Update failed.", "error");
          renderContentReviewQueue(host);
        }
      });
    });
  }

  async function renderBackupVault(host) {
    const d = await api(`${API}/backup`);
    const age = d.last_backup_age_hours;
    host.innerHTML = `
      <div class="imis-sec527">
        <div class="imis-sec527__head">
          <h3 class="imis-sec527__title">Backup Vault</h3>
          <span class="imis-sec527__meta">Last backup: ${age != null ? age + "h ago" : "—"} ${d.healthy ? "✅" : "⚠️"}</span>
          <button type="button" class="imis-sec527__btn" id="imisRunBackup">Run Backup Now</button>
        </div>
        <div class="imis-sec527__table-wrap">
          <table class="imis-sec527__table">
            <thead><tr><th>Snapshot</th><th>Date</th><th>Status</th></tr></thead>
            <tbody>${(d.snapshots || [])
              .slice(0, 8)
              .map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.date || "—")}</td><td>${s.status === "Good" ? "✅" : "⚠️"} ${esc(s.status)}</td></tr>`)
              .join("")}</tbody>
          </table>
        </div>
        <p class="imis-sec527__meta">Auto-backup: Every ${d.auto_backup_hours || 6}h · Retention: ${d.retention_days || 30} days</p>
      </div>`;
    host.querySelector("#imisRunBackup")?.addEventListener("click", async () => {
      await api(`${API}/backup/run`, { method: "POST", body: JSON.stringify({}) });
      notify("Backup started.", "success");
      renderBackupVault(host);
    });
  }

  const RENDERERS = {
    dashboard: renderDashboard,
    "threat-engine": renderThreatEngine,
    "intrusion-shield": renderIntrusionShield,
    "lockdown-control": renderLockdownControl,
    "session-guardian": renderSessionGuardian,
    "audit-ledger": renderAuditLedger,
    "compliance-engine": renderComplianceEngine,
    "content-review-queue": renderContentReviewQueue,
    "backup-vault": renderBackupVault
  };

  async function renderSecurityModule(options = {}) {
    stopStreams();
    const subId = String(options.securitySubId || global.currentSidebarSubmoduleId || "sec-dashboard").trim();
    const focus =
      String(options.securityFocus || FOCUS_MAP[subId] || "dashboard").toLowerCase() === "dashboard"
        ? "dashboard"
        : String(options.securityFocus || FOCUS_MAP[subId] || "dashboard").toLowerCase();

    global.currentModule = "enterprise-security";
    global.currentSidebarSubmoduleId = subId;
    if (typeof global.stopDashboardAutoRefresh === "function") global.stopDashboardAutoRefresh();
    if (typeof global.syncDashboardChrome === "function") global.syncDashboardChrome();
    if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton("enterprise-security");

    const title = FOCUS_TITLES[focus] || "Security Dashboard";
    document.getElementById("moduleTitle").textContent = "Security & Audit";
    document.getElementById("cards").innerHTML = "";

    const host =
      global.IMIS_HUB_MOUNT?.prepareHubMount({
        sidebarId: "enterprise-security",
        parentTitle: "Security & Audit",
        title,
        statusMessage: `${title} loaded.`
      }) || document.getElementById("formArea");

    if (!host) return;

    const tabs =
      typeof renderHorizontalSubmoduleTabs === "function"
        ? renderHorizontalSubmoduleTabs("enterprise-security", subId)
        : typeof global.injectHorizontalSubmoduleTabs === "function"
          ? ""
          : "";

    host.innerHTML = `${tabs}<div id="imisSec527Mount"><p class="small-note">Loading…</p></div>`;
    const mount = host.querySelector("#imisSec527Mount");

    if (typeof bindHorizontalSubmoduleTabs === "function") {
      bindHorizontalSubmoduleTabs("enterprise-security", host, async (sub) => {
        global.currentSidebarSubmoduleId = sub.id;
        await renderSecurityModule({ ...options, securitySubId: sub.id, securityFocus: FOCUS_MAP[sub.id] || "dashboard" });
      });
    } else if (typeof global.injectHorizontalSubmoduleTabs === "function") {
      global.injectHorizontalSubmoduleTabs("enterprise-security", subId);
    }

    const renderer = RENDERERS[focus] || renderDashboard;
    try {
      await renderer(mount, null);
      if (focus === "dashboard" && !tryEventSource((data) => renderDashboard(mount, data))) {
        startPoll(() => renderDashboard(mount), 5000);
      }
      if (typeof global.resetDataTable === "function") global.resetDataTable(`${title} ready.`);
    } catch (err) {
      mount.innerHTML = `<p class="small-note error">${esc(err.message)}</p>`;
    }
  }

  global.IMIS_SECURITY_MODULE = {
    renderSecurityModule,
    SECURITY_SUBMODULES: [
      { id: "sec-dashboard", label: "Security Dashboard", tier: "live", icon: "shield" },
      { id: "sec-threat-engine", label: "Threat Engine", tier: "live", icon: "zap" },
      { id: "sec-intrusion", label: "Intrusion Shield", tier: "live", icon: "eye" },
      { id: "sec-lockdown", label: "Lockdown Control", tier: "live", icon: "lock" },
      { id: "sec-session", label: "Session Guardian", tier: "live", icon: "users" },
      { id: "sec-audit", label: "Audit Ledger", tier: "live", icon: "list" },
      { id: "sec-compliance", label: "Compliance Engine", tier: "live", icon: "check-circle" },
      { id: "sec-content-review", label: "Content Review Queue", tier: "live", icon: "flag" },
      { id: "sec-backup", label: "Backup Vault", tier: "live", icon: "database" }
    ],
    FOCUS_MAP,
    stopStreams
  };
})(typeof window !== "undefined" ? window : globalThis);
