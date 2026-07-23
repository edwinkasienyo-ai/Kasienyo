/**
 * IMIS Security Operations Hub — SOC, threat intel, lockdown, freeze, DR, forensics, compliance, BCP (rev306).
 */
(function (global) {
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
    throw new Error("API unavailable.");
  }

  function kpiCard(label, value, tone = "neutral") {
    return `<div class="imis-sec306-kpi imis-sec306-kpi--${tone}">
      <span class="imis-sec306-kpi__label">${esc(label)}</span>
      <span class="imis-sec306-kpi__value">${esc(String(value ?? "—"))}</span>
    </div>`;
  }

  function iconBtn(action, icon, title) {
    return `<button type="button" class="imis-sec306-icon-btn" data-sec306-action="${esc(action)}" title="${esc(title)}" aria-label="${esc(title)}">${icon}</button>`;
  }

  const EMERGENCY_ACTION_FOCUS = new Set(["lockdown", "freeze", "backup", "disaster-recovery", "bcp", "emergency"]);

  async function runEmergencyAction(action, root) {
    const apiFn = (act, note) =>
      api("/api/security/emergency/action", {
        method: "POST",
        body: JSON.stringify({ action: act, note })
      });
    const actionUi = global.IMIS_SECURITY_ACTION_UI;
    if (actionUi?.runEmergencyAction) {
      return actionUi.runEmergencyAction(action, root || document, apiFn);
    }
    return apiFn(action, "");
  }

  async function renderSecurityConfigPanel(mount) {
    const cfg = await api("/api/security/configuration-status");
    const controls = Array.isArray(cfg.controls) ? cfg.controls : [];
    mount.innerHTML = `
      <section class="imis-sec306-section">
        <h4 class="imis-sec306-section__title">Security Configuration</h4>
        <div class="imis-kpi-strip imis-sec306-row">
          ${controls
            .map((c) => kpiCard(c.label, c.status.toUpperCase(), c.status === "green" ? "ok" : c.status === "yellow" ? "warn" : "bad"))
            .join("")}
        </div>
        <div class="imis-sec306-detail">${controls
          .map((c) => `<p><strong>${esc(c.label)}:</strong> ${esc(c.detail)}</p>`)
          .join("")}</div>
      </section>`;
  }

  async function renderSocDashboard(mount) {
    const data = await api("/api/security/soc/dashboard");
    mount.innerHTML = `
      <section class="imis-sec306-section">
        <h4 class="imis-sec306-section__title">Security Operations Center</h4>
        <div class="imis-kpi-strip imis-sec306-row">
          ${kpiCard("Open Threats", data.open_threats ?? 0, data.open_threats ? "bad" : "ok")}
          ${kpiCard("Open Incidents", data.open_incidents ?? 0, "warn")}
          ${kpiCard("Failed Logins 24h", data.failed_logins_24h ?? 0, "warn")}
          ${kpiCard("Emergency Flags", data.emergency_flags_on ?? 0, data.emergency_flags_on ? "bad" : "ok")}
        </div>
        <div class="imis-sec306-row">
          ${iconBtn("refresh-soc", "↻", "Refresh SOC")}
        </div>
      </section>`;
  }

  async function renderThreatIntel(mount) {
    const data = await api("/api/security/threat-intel/dashboard");
    mount.innerHTML = `
      <section class="imis-sec306-section">
        <h4 class="imis-sec306-section__title">Threat Intelligence Center</h4>
        ${demoBanner(data.demo_mode)}
        <div class="imis-kpi-strip imis-sec306-row">
          ${kpiCard("Open Threats", data.open_threats ?? 0, "bad")}
          ${kpiCard("Auto-freeze", data.auto_freeze?.auto_frozen ? "ACTIVE" : "OFF", data.auto_freeze?.auto_frozen ? "bad" : "ok")}
          ${kpiCard("Portal Roles", data.portal_roles_count ?? 0, "neutral")}
        </div>
        <div class="imis-sec306-log">${(data.threats || [])
          .slice(0, 8)
          .map((t) => `<div>${esc(t.title || t.type || t.id)} — ${esc(t.status || "OPEN")}</div>`)
          .join("") || "No open threats."}</div>
      </section>`;
  }

  async function renderLockdown(mount) {
    const data = await api("/api/security/emergency/dashboard");
    const state = data.state || {};
    mount.innerHTML = `
      <section class="imis-sec306-section">
        <h4 class="imis-sec306-section__title">System Lockdown Center</h4>
        <div class="imis-sec306-row">
          ${kpiCard("System Lock", state.lock_system ? "ON" : "OFF", state.lock_system ? "bad" : "ok")}
          ${kpiCard("Read-only", state.read_only_mode ? "ON" : "OFF", state.read_only_mode ? "warn" : "ok")}
          ${kpiCard("API Kill", state.disable_apis ? "ON" : "OFF", state.disable_apis ? "bad" : "ok")}
        </div>
        <div class="imis-sec306-row">
          ${iconBtn("lock_system_on", "⛔", "Lock system")}
          ${iconBtn("lock_system_off", "✅", "Unlock system")}
          ${iconBtn("read_only_on", "🔒", "Read-only ON")}
          ${iconBtn("read_only_off", "🔓", "Read-only OFF")}
          ${iconBtn("disable_apis_on", "🛑", "Disable APIs")}
          ${iconBtn("disable_apis_off", "▶", "Enable APIs")}
        </div>
      </section>`;
  }

  async function renderFreeze(mount) {
    const data = await api("/api/security/emergency/dashboard");
    const state = data.state || {};
    mount.innerHTML = `
      <section class="imis-sec306-section">
        <h4 class="imis-sec306-section__title">Database Freeze Center</h4>
        <div class="imis-sec306-row">
          ${kpiCard("DB Freeze", state.freeze_database ? "ON" : "OFF", state.freeze_database ? "bad" : "ok")}
          ${kpiCard("Auto-freeze", data.auto_freeze?.auto_frozen ? "ACTIVE" : "OFF", "warn")}
        </div>
        <div class="imis-sec306-row">
          ${iconBtn("freeze_on", "🧊", "Freeze database")}
          ${iconBtn("freeze_off", "♨", "Unfreeze database")}
        </div>
        <p class="imis-sec306-meta">Per-institution/module freeze uses forensics API — institution_id in audit log.</p>
      </section>`;
  }

  async function renderBackupRecovery(mount) {
    const data = await api("/api/security/emergency/dashboard");
    const backup = data.backup || {};
    mount.innerHTML = `
      <section class="imis-sec306-section">
        <h4 class="imis-sec306-section__title">Backup &amp; Recovery Center</h4>
        <div class="imis-sec306-row">
          ${kpiCard("Last Backup", (backup.last_backup?.completed_at || "—").slice(0, 16), "neutral")}
          ${kpiCard("Recovery Mode", data.state?.recovery_mode ? "ON" : "OFF", "warn")}
        </div>
        <div class="imis-sec306-row">
          ${iconBtn("run_backup", "💾", "Run backup")}
          ${iconBtn("recovery_on", "🚑", "Recovery ON")}
          ${iconBtn("recovery_off", "✓", "Recovery OFF")}
        </div>
      </section>`;
  }

  async function renderDisasterRecovery(mount) {
    mount.innerHTML = `
      <section class="imis-sec306-section">
        <h4 class="imis-sec306-section__title">Disaster Recovery Center</h4>
        <p class="imis-sec306-meta">DR runbook: verify backups → enable recovery mode → restore from WORM tier → validate module health.</p>
        <div class="imis-sec306-row">
          ${iconBtn("recovery_on", "🚑", "Enable recovery mode")}
          ${iconBtn("run_backup", "💾", "Snapshot before restore")}
          ${iconBtn("refresh-soc", "↻", "Refresh status")}
        </div>
      </section>`;
  }

  async function renderForensics(mount) {
    const data = await api("/api/security/forensics/timeline?limit=40");
    mount.innerHTML = `
      <section class="imis-sec306-section">
        <h4 class="imis-sec306-section__title">Audit &amp; Forensics Center</h4>
        ${demoBanner(data.demo_mode)}
        <div class="imis-sec306-log">${(data.timeline || [])
          .map(
            (row) =>
              `<div>${esc(row.created_at)} • ${esc(row.action)} • ${esc(row.actor_role || "—")} • ${esc(row.ip_address || "—")}</div>`
          )
          .join("") || "No audit events."}</div>
      </section>`;
  }

  async function renderCompliance(mount) {
    const data = await api("/api/security/emergency/dashboard");
    mount.innerHTML = `
      <section class="imis-sec306-section">
        <h4 class="imis-sec306-section__title">Security Compliance Center</h4>
        <div class="imis-kpi-strip imis-sec306-row">
          ${kpiCard("MFA Enabled", data.mfa?.enabled ? "YES" : "NO", data.mfa?.enabled ? "ok" : "warn")}
          ${kpiCard("Encryption", data.encryption?.algorithm || "—", "ok")}
          ${kpiCard("MFA Roles", (data.mfa?.required_roles || []).length, "neutral")}
          ${kpiCard("Trusted Devices", (data.trusted_devices || []).length, "neutral")}
        </div>
      </section>`;
  }

  async function renderBcp(mount) {
    mount.innerHTML = `
      <section class="imis-sec306-section">
        <h4 class="imis-sec306-section__title">Business Continuity Center</h4>
        <p class="imis-sec306-meta">Continuity posture: maintain read-only operations, defer exports, preserve audit trail, communicate via SMS/email templates.</p>
        <div class="imis-sec306-row">
          ${iconBtn("read_only_on", "🔒", "Read-only mode")}
          ${iconBtn("disable_exports_on", "📤", "Disable exports")}
          ${iconBtn("disable_exports_off", "📥", "Enable exports")}
        </div>
      </section>`;
  }

  const FOCUS_RENDERERS = {
    soc: renderSocDashboard,
    "threat-intel": renderThreatIntel,
    lockdown: renderLockdown,
    freeze: renderFreeze,
    backup: renderBackupRecovery,
    "disaster-recovery": renderDisasterRecovery,
    forensics: renderForensics,
    compliance: renderCompliance,
    bcp: renderBcp,
    emergency: null
  };

  const FOCUS_TITLES = {
    soc: "Security Operations Center",
    "threat-intel": "Threat Intelligence Center",
    emergency: "Emergency Response Center",
    lockdown: "System Lockdown Center",
    freeze: "Database Freeze Center",
    backup: "Backup & Recovery Center",
    "disaster-recovery": "Disaster Recovery Center",
    forensics: "Audit & Forensics Center",
    compliance: "Security Compliance Center",
    bcp: "Business Continuity Center"
  };

  const FOCUS_SUB_IDS = {
    soc: "sec-soc",
    "threat-intel": "sec-threat-intel",
    emergency: "sec-emergency-response",
    lockdown: "sec-lockdown",
    freeze: "sec-freeze",
    backup: "sec-backup-recovery",
    "disaster-recovery": "sec-disaster-recovery",
    forensics: "sec-forensics",
    compliance: "sec-compliance",
    bcp: "sec-bcp"
  };

  function demoBanner(demoMode) {
    return demoMode
      ? `<p class="small-note imis-sec306-demo">Demo data shown — live records will replace these when detected.</p>`
      : "";
  }

  async function renderSecurityOperationsHub(options = {}) {
    const focus = String(options?.securityFocus || "soc").toLowerCase();
    const title = FOCUS_TITLES[focus] || "Security Center";
    const host =
      global.IMIS_HUB_MOUNT?.prepareHubMount({
        sidebarId: "enterprise-security",
        parentTitle: "Security & Audit",
        title,
        statusMessage: `${title} loaded.`
      }) || document.getElementById("formArea");
    if (!host) return;
    if (focus === "emergency" && global.IMIS_SECURITY_EMERGENCY?.renderEmergencyCenter) {
      await global.IMIS_SECURITY_EMERGENCY.renderEmergencyCenter(host, options);
      global.injectHorizontalSubmoduleTabs?.(
        "enterprise-security",
        options?.securitySubId || FOCUS_SUB_IDS[focus] || "sec-emergency-response"
      );
      return;
    }
    host.innerHTML = `<div class="imis-sec306-hub imis-readable-panel">
      <div class="section-card-header hub-section-title"><h3>${esc(title)}</h3></div>
      ${EMERGENCY_ACTION_FOCUS.has(focus) && global.IMIS_SECURITY_ACTION_UI?.actionBarHtml ? global.IMIS_SECURITY_ACTION_UI.actionBarHtml() : ""}
      <div id="imisSec306Mount"><p class="small-note">Loading…</p></div>
    </div>`;
    const mount = host.querySelector("#imisSec306Mount") || document.getElementById("imisSec306Mount");
    try {
      await renderSecurityConfigPanel(mount);
      const renderer = FOCUS_RENDERERS[focus];
      if (renderer) {
        const section = document.createElement("div");
        mount.appendChild(section);
        await renderer(section);
      }
      host.querySelectorAll("[data-sec306-action]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            const action = btn.getAttribute("data-sec306-action");
            if (action === "refresh-soc") {
              await renderSecurityOperationsHub(options);
              notify("Refreshed.", "success");
              return;
            }
            const result = await runEmergencyAction(action, host);
            if (result) notify(result.message || "Updated.", "success");
            await renderSecurityOperationsHub(options);
          } catch (err) {
            notify(err.message || "Action failed.", "error");
            global.IMIS_SECURITY_ACTION_UI?.setActionStatus?.(host, err.message || "Action failed.", true);
          }
        });
      });
      if (EMERGENCY_ACTION_FOCUS.has(focus)) {
        await global.IMIS_SECURITY_ACTION_UI?.wireDemoAlertButton?.(host, api);
      }
    } catch (error) {
      mount.innerHTML = `<p class="small-note error">${esc(error.message)}</p>`;
    }
    global.injectHorizontalSubmoduleTabs?.("enterprise-security", options?.securitySubId || FOCUS_SUB_IDS[focus] || "sec-soc");
  }

  global.IMIS_SECURITY_OPERATIONS = { renderSecurityOperationsHub };
})(typeof window !== "undefined" ? window : globalThis);
