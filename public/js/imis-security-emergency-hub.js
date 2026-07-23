/**
 * IMIS Security, Recovery & Emergency Response Center (rev304).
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

  function iconBtn(action, icon, title) {
    return `<button type="button" class="imis-sec-icon-btn" data-sec-action="${esc(action)}" title="${esc(title)}" aria-label="${esc(title)}">${icon}</button>`;
  }

  function stateBadge(label, on) {
    return `<span class="imis-sec-state-pill imis-sec-state-pill--${on ? "on" : "off"}">${esc(label)}: ${on ? "ON" : "OFF"}</span>`;
  }

  async function runAction(action, root) {
    const apiFn = (act, note) =>
      api("/api/security/emergency/action", {
        method: "POST",
        body: JSON.stringify({ action: act, note })
      });
    const actionUi = global.IMIS_SECURITY_ACTION_UI;
    if (actionUi?.runEmergencyAction) {
      const result = await actionUi.runEmergencyAction(action, root || document, apiFn);
      if (result) notify(result.message || "Updated.", "success");
      return result?.state || {};
    }
    const note = "";
    const result = await apiFn(action, note);
    notify(result.message || "Updated.", "success");
    return result.state || {};
  }

  async function renderEmergencyCenter(host, options = {}) {
    const actionBar = global.IMIS_SECURITY_ACTION_UI?.actionBarHtml?.() || "";
    host.innerHTML = `<div class="imis-sec-hub imis-readable-panel">
      <div class="section-card-header hub-section-title"><h3>Security, Recovery &amp; Emergency Response Center</h3>
        <p class="small-note">Emergency controls for SSD/System Developer only. Auto-repair limited to safe actions.</p></div>
      ${actionBar}
      <div id="imisSecEmergencyMount"><p class="small-note">Loading…</p></div>
    </div>`;
    const mount = host.querySelector("#imisSecEmergencyMount") || document.getElementById("imisSecEmergencyMount");
    try {
      const data = await api("/api/security/emergency/dashboard");
      const demoNote = data.demo_mode
        ? `<p class="small-note imis-sec306-demo">Demo data shown — live records will replace these when detected.</p>`
        : "";
      const state = data.state || {};
      const backup = data.backup || {};
      const encryption = data.encryption || {};
      const mfa = data.mfa || {};
      const tiers = data.backup_tiers || backup.tiers || {};
      const autoFreeze = data.auto_freeze || {};
      mount.innerHTML = `${demoNote}
        <section class="imis-sec-section">
          <h4 class="imis-sec-section__title">1.0 Emergency Response</h4>
          <div class="imis-sec-icon-row">
            ${stateBadge("Read-only", state.read_only_mode)}
            ${iconBtn("read_only_on", "🔒", "Enable read-only mode")}
            ${iconBtn("read_only_off", "🔓", "Disable read-only mode")}
            ${stateBadge("System lock", state.lock_system)}
            ${iconBtn("lock_system_on", "⛔", "Lock entire system")}
            ${iconBtn("lock_system_off", "✅", "Unlock system")}
            ${stateBadge("DB freeze", state.freeze_database)}
            ${iconBtn("freeze_on", "🧊", "Freeze database")}
            ${iconBtn("freeze_off", "♨", "Unfreeze database")}
            ${stateBadge("API kill", state.disable_apis)}
            ${iconBtn("disable_apis_on", "🛑", "Disable API writes")}
            ${iconBtn("disable_apis_off", "▶", "Enable API writes")}
            ${iconBtn("reset_all", "♻", "Reset all emergency flags")}
          </div>
          ${autoFreeze.auto_frozen ? `<p class="imis-sec-meta imis-sec-state-pill imis-sec-state-pill--on">Threat auto-freeze ACTIVE</p>` : ""}
        </section>
        <section class="imis-sec-section">
          <h4 class="imis-sec-section__title">2.0 Backup &amp; Recovery</h4>
          <div class="imis-sec-icon-row">
            <span class="imis-sec-meta">Last: ${esc(backup.last_backup?.completed_at || backup.last_backup?.started_at || "—")}</span>
            ${iconBtn("run_backup", "💾", "Run backup now")}
            ${stateBadge("Recovery", state.recovery_mode)}
            ${iconBtn("recovery_on", "🚑", "Recovery mode ON")}
            ${iconBtn("recovery_off", "✓", "Recovery mode OFF")}
          </div>
          <p class="imis-sec-meta">WORM: ${esc(backup.worm_status?.checksum_algorithm || "sha256")} • Cloud: ${esc(backup.cloud_sync_status?.configured ? "configured" : "stub")}</p>
          <p class="imis-sec-meta">Tiers — hourly: ${esc(tiers.hourly?.last_run?.completed_at || "—")} | daily: ${esc(tiers.daily?.last_run?.completed_at || "—")}</p>
        </section>
        <section class="imis-sec-section">
          <h4 class="imis-sec-section__title">3.0 Threat Intelligence</h4>
          <div class="imis-sec-icon-row">
            <span class="imis-sec-meta">Open threats: ${esc(String(data.open_threats || 0))}</span>
            <span class="imis-sec-meta">Portal roles audited: ${esc(String(data.portal_roles_count || 0))}</span>
          </div>
        </section>
        <section class="imis-sec-section">
          <h4 class="imis-sec-section__title">4.0 Column Encryption</h4>
          <p class="imis-sec-meta">${esc(encryption.algorithm || "AES-256-GCM")} active — key: ${esc(encryption.key_source || "—")}</p>
          <p class="imis-sec-meta">${esc(encryption.note || "")}</p>
        </section>
        <section class="imis-sec-section">
          <h4 class="imis-sec-section__title">5.0 MFA Enforcement</h4>
          <p class="imis-sec-meta">Enabled: ${mfa.enabled ? "YES" : "NO"} • Required roles: ${esc(String(mfa.required_roles?.length || 0))}</p>
          <div class="imis-sec-meta" style="max-height:120px;overflow:auto;font-size:11px;">
            ${(mfa.by_role || []).filter((r) => r.mfa_required).slice(0, 12).map((r) => `<span>${esc(r.label || r.role)} </span>`).join("• ") || "—"}
          </div>
        </section>
        <section class="imis-sec-section">
          <h4 class="imis-sec-section__title">6.0 Device Trust</h4>
          <p class="imis-sec-meta">Trusted devices: ${esc(String((data.trusted_devices || []).length))}</p>
        </section>`;
      mount.querySelectorAll("[data-sec-action]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            await runAction(btn.getAttribute("data-sec-action"), host);
            await renderEmergencyCenter(host, options);
          } catch (error) {
            notify(error.message || "Action failed.", "error");
            global.IMIS_SECURITY_ACTION_UI?.setActionStatus?.(host, error.message || "Action failed.", true);
          }
        });
      });
      await global.IMIS_SECURITY_ACTION_UI?.wireDemoAlertButton?.(host, api);
    } catch (error) {
      if (mount) {
        mount.innerHTML = `<p class="small-note error">${esc(error.message)}</p>`;
      }
    }
  }

  async function renderSecurityEmergencyHub(options = {}) {
    if (window.IMIS_SECURITY_OPERATIONS?.renderSecurityOperationsHub) {
      return window.IMIS_SECURITY_OPERATIONS.renderSecurityOperationsHub(options);
    }
    const host =
      global.IMIS_HUB_MOUNT?.prepareHubMount({
        sidebarId: "enterprise-security",
        parentTitle: "Security & Audit",
        title: "Emergency Response Center",
        statusMessage: "Emergency Response Center loaded."
      }) || document.getElementById("formArea");
    if (!host) return;
    await renderEmergencyCenter(host, options);
    global.injectHorizontalSubmoduleTabs?.("enterprise-security", options?.securitySubId || "sec-emergency-response");
  }

  global.IMIS_SECURITY_EMERGENCY = {
    renderSecurityEmergencyHub,
    renderEmergencyCenter
  };
})(typeof window !== "undefined" ? window : globalThis);
