/**
 * IMIS SMS Configuration Hub — Super System Developer only.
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

  function checkRow(label, ok, detail = "") {
    return `<div class="imis-sms-check ${ok ? "imis-sms-check--ok" : "imis-sms-check--bad"}">
      <span class="imis-sms-check__icon">${ok ? "✓" : "✗"}</span>
      <span class="imis-sms-check__label">${esc(label)}</span>
      ${detail ? `<span class="imis-sms-check__detail">${esc(detail)}</span>` : ""}
    </div>`;
  }

  async function renderSmsConfigHub(options = {}) {
    const host =
      global.IMIS_HUB_MOUNT?.prepareHubMount({
        sidebarId: "enterprise-security",
        parentTitle: "Security & Audit",
        title: "SMS Configuration",
        statusMessage: "SMS Configuration loaded."
      }) || document.getElementById("formArea");
    if (!host) return;

    host.innerHTML = `<div class="imis-sec306-hub imis-readable-panel">
      <div class="section-card-header hub-section-title">
        <h3>SMS Configuration</h3>
        <p class="small-note">Africa's Talking is the sole SMS provider. API keys are never shown here — configure them in .env only.</p>
      </div>
      <div id="imisSmsConfigMount"><p class="small-note">Loading SMS health…</p></div>
    </div>`;

    const mount = document.getElementById("imisSmsConfigMount");
    try {
      const [config, health, emergency] = await Promise.all([
        api("/api/security/sms/config"),
        api("/api/security/sms/health"),
        api("/api/security/emergency/state").catch(() => ({ state: {} }))
      ]);

      const secState = emergency?.state || {};
      const readOnlyBanner = secState.read_only_mode
        ? `<div class="imis-sms-warn"><strong>Read-only mode is ON</strong> — data edits are blocked system-wide. SMS test sends are still allowed for Super System Developer. Turn off via Emergency Response Center → Read-only OFF.</div>`
        : "";
      const senderNote = `<div class="imis-sms-warn"><strong>Sender ID THEIMIS</strong> is submitted for Africa's Talking approval. Until approved, IMIS automatically retries using the platform default sender so SMS still delivers.</div>`;

      const wallet = health.wallet || {};
      const walletText =
        wallet.balance != null ? `${wallet.balance} ${wallet.currency || "KES"}` : wallet.error || "Unavailable";

      mount.innerHTML = `
        ${readOnlyBanner}
        ${senderNote}
        <div class="imis-sms-sections-row">
        <section class="imis-sec306-section">
          <h4 class="imis-sec306-section__title">Environment &amp; Health</h4>
          <div class="imis-sms-check-grid">
            ${checkRow("SMS Provider", config.provider === "africastalking", config.provider || "—")}
            ${checkRow("Sender ID", Boolean(config.sender_id), config.sender_id || "THEIMIS pending")}
            ${checkRow("API Status", config.startup_valid, health.api_status || "—")}
            ${checkRow("SMS Enabled", config.enabled, config.enabled ? "ON" : "OFF")}
            ${checkRow("API Key Configured", config.api_key_configured, config.api_key_configured ? "Set in .env" : "Missing in .env")}
          </div>
        </section>
        <section class="imis-sec306-section">
          <h4 class="imis-sec306-section__title">Delivery</h4>
          <div class="imis-sms-check-grid">
            ${checkRow("Last SMS Sent", Boolean(health.last_sms_sent), health.last_sms_sent?.at || "None yet")}
            ${checkRow("Last SMS Failed", !health.last_sms_failed, health.last_sms_failed?.error || "None")}
            ${checkRow("Delivery Status", health.delivery_status !== "last_attempt_failed", health.delivery_status || "—")}
            ${checkRow("Wallet Status", wallet.balance != null, walletText)}
          </div>
        </section>
        <section class="imis-sec306-section">
          <h4 class="imis-sec306-section__title">Test SMS</h4>
          <div class="imis-sms-test-form">
            <label for="imisSmsTestPhone">Phone Number</label>
            <input id="imisSmsTestPhone" type="text" placeholder="+254725757767 or 0725757767" />
            <label for="imisSmsTestMessage">Message</label>
            <textarea id="imisSmsTestMessage" rows="2" placeholder="IMIS test message">IMIS SMS configuration test from Security console.</textarea>
            <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="imisSmsTestBtn">Send Test SMS</button>
          </div>
          <div id="imisSmsTestResult" class="imis-sms-test-result" aria-live="polite"></div>
        </section>
        <section class="imis-sec306-section">
          <h4 class="imis-sec306-section__title">Startup Notes</h4>
          ${
            (config.startup_errors || []).length
              ? `<div class="imis-sms-errors"><strong>Startup errors:</strong><ul>${(config.startup_errors || [])
                  .map((e) => `<li>${esc(e)}</li>`)
                  .join("")}</ul></div>`
              : `<p class="small-note">No startup errors reported.</p>`
          }
          ${
            (health.warnings || []).length
              ? `<div class="imis-sms-warn"><strong>Notes:</strong><ul>${(health.warnings || [])
                  .map((w) => `<li>${esc(w)}</li>`)
                  .join("")}</ul></div>`
              : ""
          }
        </section>
        <section class="imis-sec306-section">
          <h4 class="imis-sec306-section__title">.env Reference</h4>
          <pre class="imis-sms-env-ref">SMS_PROVIDER=africastalking
AT_USERNAME=IMIS
AT_API_KEY=&lt;paste after deployment&gt;
AT_SENDER_ID=THEIMIS
SMS_DEFAULT_SENDER=THEIMIS
SMS_ENABLED=true
SECURITY_ALERT_PHONE=+254725757767</pre>
        </section>
        </div>`;

      document.getElementById("imisSmsTestBtn")?.addEventListener("click", async () => {
        const phone = document.getElementById("imisSmsTestPhone")?.value || "";
        const message = document.getElementById("imisSmsTestMessage")?.value || "";
        const resultEl = document.getElementById("imisSmsTestResult");
        if (resultEl) resultEl.textContent = "Sending…";
        try {
          const result = await api("/api/security/sms/test", {
            method: "POST",
            body: JSON.stringify({ phone, message })
          });
          if (resultEl) {
            resultEl.innerHTML = `<div class="imis-sms-test-result--ok"><strong>Success</strong> — ${esc(result.message || "Sent")}<br/>
              Provider: ${esc(result.provider || "—")} • Delivery: ${esc(result.delivery_status || "—")}<br/>
              Sender: ${esc(result.sender_used || "THEIMIS")}</div>`;
          }
          notify(result.message || "Test SMS sent.", "success");
          await renderSmsConfigHub(options);
        } catch (err) {
          const body = err.body || {};
          if (resultEl) {
            resultEl.innerHTML = `<div class="imis-sms-test-result--bad"><strong>Failure</strong> — ${esc(err.message || body.error || "Send failed")}<br/>
              ${body.delivery_status ? `Delivery: ${esc(body.delivery_status)}` : ""}</div>`;
          }
          notify(err.message || "Test SMS failed.", "error");
        }
      });
    } catch (error) {
      mount.innerHTML = `<p class="small-note error">${esc(error.message)}</p>`;
    }

    global.injectHorizontalSubmoduleTabs?.("enterprise-security", options?.securitySubId || "sec-sms-config");
  }

  global.IMIS_SMS_CONFIG = { renderSmsConfigHub };
})(typeof window !== "undefined" ? window : globalThis);
