/** Header fingerprint + notification badge (rev420). */
(function (global) {
  function paintBuildChip() {
    const fp = global.document.getElementById("dashUiFingerprint");
    if (!fp) return;
    fp.textContent = "";
    fp.setAttribute("hidden", "true");
  }

  function syncNotificationBadge() {
    const bell = global.document.getElementById("imisHeaderNotifications");
    if (!bell) return;
    const count =
      typeof global.IMIS_PHASE2?.getPendingCount === "function" ? global.IMIS_PHASE2.getPendingCount() : 0;
    if (count > 0) {
      bell.classList.add("imis-header__icon-btn--has-badge");
      bell.setAttribute("data-badge-count", String(count));
    } else {
      bell.classList.remove("imis-header__icon-btn--has-badge");
      bell.removeAttribute("data-badge-count");
    }
  }

  function init() {
    paintBuildChip();
    syncNotificationBadge();
    global.IMIS_POLL?.setInterval(
      "header-notification-badge",
      syncNotificationBadge,
      60000,
      { serverPoll: true }
    ) || global.setInterval(() => {
      if (document.hidden) return;
      syncNotificationBadge();
    }, 60000);
  }

  if (global.document.readyState === "loading") {
    global.document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  global.addEventListener("imis-portal-context-ready", paintBuildChip);
  global.addEventListener("imis-enterprise-dashboard-refresh", paintBuildChip);
  global.addEventListener("imis-notifications-updated", syncNotificationBadge);
})(typeof window !== "undefined" ? window : globalThis);
