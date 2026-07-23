/**
 * Shared security emergency action UI — inline audit note, confirm, feedback.
 */
(function (global) {
  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  /** DOM scope: Element supports querySelector; only document supports getElementById. */
  function queryScope(root) {
    if (root && root.nodeType === 1 && typeof root.querySelector === "function") return root;
    return document;
  }

  function findInScope(root, selector) {
    const scope = queryScope(root);
    return scope.querySelector(selector) || document.querySelector(selector);
  }

  function findById(root, id) {
    return findInScope(root, `#${id}`);
  }

  function actionBarHtml() {
    return `<div class="imis-sec-action-bar">
      <label class="imis-sec-audit-note-label" for="imisSecAuditNote">Audit note</label>
      <input type="text" class="imis-sec-audit-note-input" id="imisSecAuditNote" placeholder="Optional reason (logged + emailed to Super System Developer)" />
      <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="imisSecDemoAlertBtn" title="Send test email/SMS to Super System Developer">Send demo alert</button>
      <span class="imis-sec-action-status" id="imisSecActionStatus" aria-live="polite"></span>
    </div>`;
  }

  async function wireDemoAlertButton(root, apiFn) {
    const btn = findById(root, "imisSecDemoAlertBtn");
    if (!btn || btn.dataset.wired === "1") return;
    btn.dataset.wired = "1";
    btn.addEventListener("click", async () => {
      if (!window.confirm("Send a DEMO security alert to support@theimis.com and your SECURITY_ALERT_PHONE?\n\nUse this to verify email/SMS before a real emergency.")) {
        return;
      }
      setActionStatus(root, "Sending demo alert…", false);
      try {
        const result = await apiFn("/api/security/emergency/test-alert", { method: "POST", body: JSON.stringify({}) });
        const parts = (result.channels || []).map((c) => {
          const label = c.channel === "email" ? "Email" : "SMS";
          return `${label} ${c.to}: ${c.ok ? "sent" : c.error || "failed"}`;
        });
        setActionStatus(root, parts.join(" • ") || result.message || "Demo alert finished.", !result.any_ok);
        if (global.imisNotify) global.imisNotify(result.message || "Demo alert finished.", result.any_ok ? "success" : "warning");
      } catch (error) {
        setActionStatus(root, error.message || "Demo alert failed.", true);
        if (global.imisNotify) global.imisNotify(error.message || "Demo alert failed.", "error");
      }
    });
  }

  function getAuditNote(root) {
    return String(findInScope(root, ".imis-sec-audit-note-input")?.value || "").trim();
  }

  function setActionStatus(root, message, isError = false) {
    const el = findById(root, "imisSecActionStatus");
    if (!el) return;
    el.textContent = String(message || "");
    el.classList.toggle("is-error", Boolean(isError));
  }

  const CRITICAL_ON = new Set([
    "read_only_on",
    "lock_system_on",
    "freeze_on",
    "disable_apis_on",
    "disable_exports_on",
    "recovery_on"
  ]);

  const ACTION_LABELS = {
    read_only_on: "Enable read-only mode",
    lock_system_on: "Lock entire system",
    freeze_on: "Freeze database",
    disable_apis_on: "Disable API writes",
    disable_exports_on: "Disable exports",
    recovery_on: "Enable recovery mode",
    reset_all: "Reset all emergency flags"
  };

  async function runEmergencyAction(action, root, apiFn) {
    const act = String(action || "").trim().toLowerCase();
    if (!act) return null;
    if (CRITICAL_ON.has(act)) {
      const label = ACTION_LABELS[act] || act.replace(/_/g, " ");
      const ok = window.confirm(
        `${label}?\n\nSuper System Developer will receive an immediate email/SMS alert at support@theimis.com (and configured phone).`
      );
      if (!ok) return null;
    }
    if (act === "reset_all") {
      const ok = window.confirm("Clear ALL emergency flags (lock, freeze, read-only, API kill)?");
      if (!ok) return null;
    }
    setActionStatus(root, "Applying…", false);
    const note = getAuditNote(root);
    const result = await apiFn(act, note);
    const alertMsg = result?.alert_dispatched
      ? " Emergency alert sent to Super System Developer."
      : "";
    setActionStatus(root, `${result?.message || "Updated."}${alertMsg}`, false);
    return result;
  }

  global.IMIS_SECURITY_ACTION_UI = {
    actionBarHtml,
    getAuditNote,
    setActionStatus,
    runEmergencyAction,
    wireDemoAlertButton,
    esc
  };
})(typeof window !== "undefined" ? window : globalThis);
