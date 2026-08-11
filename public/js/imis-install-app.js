/**
 * PWA install prompt + LAN mobile test banner + persistent header install chip.
 */
(function initImisInstallApp(global) {
  if (!global.document) return;

  let deferredPrompt = null;

  function isStandalonePwa() {
    return (
      global.matchMedia?.("(display-mode: standalone)")?.matches ||
      global.navigator?.standalone === true
    );
  }

  function removeInstallConfirmModal() {
    global.document.getElementById("imisInstallConfirmModal")?.remove();
  }

  function showInstallConfirmModal() {
    removeInstallConfirmModal();
    const overlay = global.document.createElement("div");
    overlay.id = "imisInstallConfirmModal";
    overlay.className = "imis-install-confirm-modal";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Install IMIS App");
    overlay.innerHTML =
      '<div class="imis-install-confirm-modal__card">' +
      "<h3>Install IMIS App?</h3>" +
      "<p>Add IMIS to your home screen for quick access with the same desktop layout.</p>" +
      '<div class="imis-install-confirm-modal__actions">' +
      '<button type="button" id="imisInstallConfirmYes" class="imis-install-confirm-modal__btn imis-install-confirm-modal__btn--yes" title="Yes, install">' +
      '<i class="fa-solid fa-circle-check" aria-hidden="true"></i><span>Yes</span></button>' +
      '<button type="button" id="imisInstallConfirmNo" class="imis-install-confirm-modal__btn imis-install-confirm-modal__btn--no" title="No, return to dashboard">' +
      '<i class="fa-solid fa-circle-xmark" aria-hidden="true"></i><span>No</span></button>' +
      "</div></div>";
    global.document.body.appendChild(overlay);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) removeInstallConfirmModal();
    });
    global.document.getElementById("imisInstallConfirmNo")?.addEventListener("click", () => {
      sessionStorage.setItem("imisInstallPromptDismissed", "1");
      removeInstallConfirmModal();
      if (typeof global.loadDashboard === "function") {
        global.loadDashboard().catch(() => {});
      }
    });
    global.document.getElementById("imisInstallConfirmYes")?.addEventListener("click", () => {
      removeInstallConfirmModal();
      promptInstallApp();
    });
  }

  function promptInstallApp() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      return deferredPrompt.userChoice
        .catch(() => ({}))
        .then((choice) => {
          if (choice?.outcome === "accepted") {
            global.document.getElementById("imisHeaderInstallAppChip")?.setAttribute("hidden", "true");
            global.document.getElementById("imisInstallAppBanner")?.remove();
            global.imisNotify?.("IMIS App installation started.", "success");
          }
          deferredPrompt = null;
        });
    }
    global.imisNotify?.("Use browser menu → Install app / Add to Home Screen.", "info");
    return Promise.resolve();
  }

  function requestInstallApp() {
    showInstallConfirmModal();
    return Promise.resolve();
  }

  function isLoginPage() {
    return global.document.body?.classList.contains("login-page");
  }

  function showInstallBanner() {
    if (isStandalonePwa() || isLoginPage()) return;
    const host = global.document.querySelector(".main-content.imis-main") || global.document.body;
    if (!host || global.document.getElementById("imisInstallAppBanner")) return;
    const bar = global.document.createElement("div");
    bar.id = "imisInstallAppBanner";
    bar.className = "imis-install-app-banner is-visible";
    bar.innerHTML =
      '<span><strong>Install IMIS App</strong> — add to home screen for quick access (same desktop layout).</span>' +
      '<div class="imis-install-app-banner__actions">' +
      '<button type="button" id="imisInstallAppBtn">Install app</button>' +
      '<button type="button" class="imis-install-dismiss" id="imisInstallDismissBtn">Not now</button>' +
      "</div>";
    host.insertBefore(bar, host.firstChild);
    global.document.getElementById("imisInstallDismissBtn")?.addEventListener("click", () => bar.remove());
    global.document.getElementById("imisInstallAppBtn")?.addEventListener("click", () => requestInstallApp());
  }

  function isMobileDashboard() {
    if (!global.document?.body?.classList?.contains("dashboard-page")) return false;
    return (
      global.matchMedia?.("(max-width: 768px)")?.matches ||
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
        global.navigator?.userAgent || ""
      )
    );
  }

  function ensureDashboardInstallVisible() {
    if (isStandalonePwa()) return;
    mountHeaderInstallChip();
    const chip = global.document.getElementById("imisHeaderInstallAppChip");
    if (!chip) return;
    if (deferredPrompt || isMobileDashboard()) {
      chip.hidden = false;
      chip.removeAttribute("hidden");
    }
  }

  function mountHeaderInstallChip() {
    if (isStandalonePwa()) return;
    let chip = global.document.getElementById("imisHeaderInstallAppChip");
    const installHost =
      global.document.querySelector(".imis-header__toolbar-inline") ||
      global.document.querySelector(".imis-header__search-stack");
    if (!installHost) return;
    if (!chip) {
      chip = global.document.createElement("button");
      chip.type = "button";
      chip.id = "imisHeaderInstallAppChip";
      chip.className = "imis-header__toolbar-pill imis-header__toolbar-pill--install";
      chip.title = "Install IMIS App — add to home screen for quick access";
      chip.setAttribute("aria-label", "Install IMIS App");
      chip.textContent = "Install IMIS";
      installHost.appendChild(chip);
    } else if (!chip.classList.contains("imis-header__toolbar-pill")) {
      chip.className = "imis-header__toolbar-pill imis-header__toolbar-pill--install";
      chip.textContent = "Install IMIS";
    }
    if (chip.dataset.imisInstallWired !== "1") {
      chip.dataset.imisInstallWired = "1";
      chip.addEventListener("click", () => requestInstallApp());
    }
    if (chip.parentElement !== installHost) {
      installHost.appendChild(chip);
    }
    if (deferredPrompt || isMobileDashboard()) {
      chip.hidden = false;
      chip.removeAttribute("hidden");
    }
  }

  async function showLanConnectBanner() {
    if (global.location?.hostname !== "localhost" && global.location?.hostname !== "127.0.0.1") return;
    const host = global.document.querySelector(".main-content.imis-main") || global.document.body;
    if (!host || global.document.getElementById("imisMobileConnectBanner")) return;
    try {
      const res = await fetch("/api/lan-access", { credentials: "same-origin" });
      if (!res.ok) return;
      const data = await res.json();
      const urls = Array.isArray(data.urls) ? data.urls : [];
      if (!urls.length) return;
      const primary = urls[0];
      const bar = global.document.createElement("div");
      bar.id = "imisMobileConnectBanner";
      bar.className = "imis-mobile-connect-banner";
      bar.innerHTML =
        `<span><strong>Test on phone/tablet</strong> — same Wi‑Fi, open <a href="${primary}" target="_blank" rel="noopener">${primary}</a> (not localhost).</span>` +
        `<span class="imis-mobile-connect-banner__actions">` +
        `<a href="/mobile-connect.html">QR &amp; setup</a>` +
        `</span>`;
      host.insertBefore(bar, host.firstChild);
    } catch (_) {
      /* optional dev helper */
    }
  }

  global.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    if (!isLoginPage()) {
      showInstallBanner();
      mountHeaderInstallChip();
    }
  });

  global.addEventListener("load", () => {
    showLanConnectBanner();
    bindLoginDownloadControls();
    if (deferredPrompt && !isLoginPage()) showInstallBanner();
    if (global.document.body.classList.contains("dashboard-page")) {
      ensureDashboardInstallVisible();
      if (sessionStorage.getItem("imisShowInstallAfterLogin") === "1") {
        sessionStorage.removeItem("imisShowInstallAfterLogin");
        showLoginInstallPrompt();
      }
    }
  });

  function bindLoginDownloadControls() {
    const loginBtn = global.document.getElementById("imisLoginDownloadApp");
    if (loginBtn && loginBtn.dataset.imisInstallWired !== "1") {
      loginBtn.dataset.imisInstallWired = "1";
      loginBtn.addEventListener("click", (event) => {
        event.preventDefault();
        requestInstallApp();
      });
    }
    /* Install prompt only after successful login — see main.js post-auth handler. */
  }

  function showLoginInstallPrompt() {
    if (isStandalonePwa() || isLoginPage()) return Promise.resolve(false);
    if (sessionStorage.getItem("imisInstallPromptDismissed") === "1") return Promise.resolve(false);
    showInstallConfirmModal();
    return Promise.resolve(true);
  }

  global.IMIS_INSTALL_APP = {
    promptInstall: () => requestInstallApp(),
    mountHeaderInstallChip,
    ensureDashboardInstallVisible,
    showLoginInstallPrompt
  };
})(typeof window !== "undefined" ? window : globalThis);
