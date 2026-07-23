(function () {
  var logged = Object.create(null);

  function logOnce(msg, src) {
    var k = String(src || "") + "::" + String(msg || "").slice(0, 160);
    if (logged[k]) return;
    logged[k] = true;
    console.error("[IMIS frontend]", src || "error", msg);
  }

  function showToast(text) {
    try {
      var id = "imisFrontendErrToast";
      var el = document.getElementById(id);
      if (!el) {
        el = document.createElement("div");
        el.id = id;
        el.setAttribute("role", "alert");
        el.style.cssText =
          "position:fixed;bottom:16px;right:16px;max-width:340px;padding:12px 16px;" +
          "background:#7f1d1d;color:#fff;font:14px/1.4 system-ui,sans-serif;" +
          "border-radius:8px;z-index:99999;box-shadow:0 4px 12px rgba(0,0,0,.3)";
        (document.body || document.documentElement).appendChild(el);
      }
      el.textContent = text;
      el.hidden = false;
      setTimeout(function () {
        el.hidden = true;
      }, 9000);
    } catch (_) {
      /* no toast host yet */
    }
  }

  function onCompatError(msg) {
    if (!/global is not defined|process is not defined|Buffer is not defined/i.test(String(msg))) return false;
    showToast("A page script failed to load. Hard-refresh (Ctrl+F5) or clear browser cache, then try again.");
    return true;
  }

  window.addEventListener(
    "error",
    function (ev) {
      logOnce(ev.message, (ev.filename || "") + ":" + (ev.lineno || ""));
      if (onCompatError(ev.message)) ev.preventDefault();
    },
    true
  );

  function isAbortRejection(reason) {
    var name = reason && reason.name ? String(reason.name) : "";
    var msg = reason && (reason.message || String(reason)) ? String(reason.message || reason) : "";
    return name === "AbortError" || /signal is aborted|aborted without reason|the user aborted/i.test(msg);
  }

  window.addEventListener("unhandledrejection", function (ev) {
    var reason = ev.reason;
    if (isAbortRejection(reason)) {
      ev.preventDefault();
      return;
    }
    var msg = reason && (reason.message || String(reason)) ? reason.message || String(reason) : "Unhandled rejection";
    logOnce(msg, "promise");
    onCompatError(msg);
  });
})();
