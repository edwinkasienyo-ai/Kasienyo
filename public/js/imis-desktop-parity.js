/**
 * Mobile/tablet: scale full 1366px desktop index to fit screen width (exact laptop layout).
 * Desktop (>1024px, non-touch): native layout, no transform.
 */
(function initImisDesktopParity(global) {
  const DESKTOP_W = 1366;
  const MOBILE_FIT_MQ = "(max-width: 1024px)";

  global.IMIS_BIND_TAP = function bindTap(el, handler) {
    if (!el || typeof handler !== "function") return;
    if (el.dataset.imisTapBound === "1") return;
    el.dataset.imisTapBound = "1";
    let last = 0;
    const run = (e) => {
      if (e.type === "pointerup" && e.pointerType === "mouse" && e.button !== 0) return;
      const now = Date.now();
      if (now - last < 280) return;
      last = now;
      const stackMode = global.document?.documentElement?.classList?.contains("imis-mobile-stack");
      if (!stackMode && e.cancelable) e.preventDefault();
      handler(e);
    };
    el.addEventListener("pointerup", run, { passive: false });
    el.addEventListener("touchend", run, { passive: false });
    el.addEventListener("click", (e) => {
      if (Date.now() - last < 400) {
        e.preventDefault();
        e.stopPropagation();
      }
    });
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        run(e);
      }
    });
  };

  function clearMobileFitShell(doc) {
    const shell = doc.getElementById("imis-fit-shell");
    if (shell) {
      shell.style.width = "";
      shell.style.height = "";
      shell.style.transform = "";
      shell.style.transformOrigin = "";
      shell.style.position = "";
      shell.style.top = "";
      shell.style.left = "";
    }
    if (doc.body) {
      doc.body.style.width = "";
      doc.body.style.height = "";
      doc.body.style.overflow = "";
      doc.body.classList.remove("imis-desktop-parity", "imis-mobile-fit-active");
    }
    doc.documentElement.classList.remove("imis-mobile-fit", "imis-desktop-parity");
    global.IMIS_MOBILE_FIT = { active: false, stack: false };
  }

  function shouldUseMobileFit() {
    if (global.IMIS_MOBILE_FIT?.active) return true;
    const ua = String(global.navigator?.userAgent || "");
    if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)) return true;
    return global.matchMedia(MOBILE_FIT_MQ).matches;
  }

  function applyMobileFit(doc) {
    const shell = doc.getElementById("imis-fit-shell");
    if (!shell) return;

    const vw = global.innerWidth || doc.documentElement.clientWidth || 390;
    const vh = global.innerHeight || doc.documentElement.clientHeight || 700;
    const scale = Math.max(0.22, Math.min(1, vw / DESKTOP_W));
    const logicalH = Math.min(Math.max(640, vh / scale), 820);

    doc.documentElement.classList.add("imis-mobile-fit", "imis-desktop-parity");
    doc.documentElement.classList.remove("imis-mobile-stack");
    doc.body?.classList.add("imis-desktop-parity", "imis-mobile-fit-active");
    doc.body?.classList.remove("imis-mobile-stack");

    const meta = doc.getElementById("imis-viewport-meta") || doc.querySelector('meta[name="viewport"]');
    if (meta) {
      meta.setAttribute(
        "content",
        "width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=5, user-scalable=yes, viewport-fit=cover"
      );
    }

    shell.style.width = DESKTOP_W + "px";
    shell.style.height = logicalH + "px";
    shell.style.transform = "scale(" + scale.toFixed(5) + ")";
    shell.style.transformOrigin = "top left";
    shell.style.position = "fixed";
    shell.style.top = "0";
    shell.style.left = "0";

    doc.documentElement.style.setProperty("--imis-mobile-scale", scale.toFixed(5));
    doc.body.style.width = vw + "px";
    doc.body.style.height = vh + "px";
    doc.body.style.overflow = "hidden";

    global.IMIS_MOBILE_FIT = { width: DESKTOP_W, scale, active: true, logicalHeight: logicalH, stack: false };
  }

  function isDashboardShell(doc) {
    return Boolean(doc.body?.classList?.contains("dashboard-page"));
  }

  function applyDashboardMobileStack(doc) {
    clearMobileFitShell(doc);
    doc.documentElement.classList.add("imis-mobile-stack");
    doc.documentElement.classList.remove("imis-mobile-fit", "imis-desktop-parity");
    const meta = doc.getElementById("imis-viewport-meta") || doc.querySelector('meta[name="viewport"]');
    if (meta) {
      meta.setAttribute(
        "content",
        "width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover"
      );
    }
    global.IMIS_MOBILE_FIT = { active: false, stack: true };
  }

  function syncLayout(doc) {
    if (isDashboardShell(doc) && shouldUseMobileFit()) {
      applyDashboardMobileStack(doc);
      return;
    }
    doc.documentElement.classList.remove("imis-mobile-stack");
    if (shouldUseMobileFit()) {
      applyMobileFit(doc);
      return;
    }
    clearMobileFitShell(doc);
  }

  function boot() {
    const doc = global.document;
    if (!doc?.documentElement) return;

    global.IMIS_DESKTOP_PARITY = {
      width: DESKTOP_W,
      active: shouldUseMobileFit(),
      isMobileOrTablet: shouldUseMobileFit(),
      applyMobileFit: () => syncLayout(doc)
    };

    syncLayout(doc);

    global.addEventListener("resize", () => syncLayout(doc));
    global.addEventListener("orientationchange", () => setTimeout(() => syncLayout(doc), 200));
  }

  const doc = global.document;
  if (!doc) return;
  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(typeof window !== "undefined" ? window : globalThis);
