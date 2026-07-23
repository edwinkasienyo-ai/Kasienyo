/** Shared helpers for public portals (institution application, vacancies, admission). */
window.PortalApi = (function () {
  const PASSWORD_MIN_LENGTH = 8;
  const VACANCY_PORTAL_PASSWORD_MIN_LENGTH = 6;
  const PASSWORD_HINT =
    "Password must be at least 8 characters with uppercase, lowercase, a number, and a special character.";
  const VACANCY_PORTAL_PASSWORD_HINT =
    "Password must be at least 6 characters with uppercase, lowercase, a number, and a special character.";
  const REQUEST_TIMEOUT_MS = Number(window.PORTAL_REQUEST_TIMEOUT_MS || 45000);

  function validatePassword(password) {
    const v = String(password || "");
    if (v.length < PASSWORD_MIN_LENGTH) {
      return `Password is too short (${v.length}/${PASSWORD_MIN_LENGTH}). ${PASSWORD_HINT}`;
    }
    if (!/[A-Z]/.test(v)) return PASSWORD_HINT;
    if (!/[a-z]/.test(v)) return PASSWORD_HINT;
    if (!/\d/.test(v)) return PASSWORD_HINT;
    if (!/[^A-Za-z0-9]/.test(v)) return PASSWORD_HINT;
    return null;
  }

  function validateVacancyPortalPassword(password) {
    const v = String(password || "");
    if (v.length < VACANCY_PORTAL_PASSWORD_MIN_LENGTH) {
      return `Password is too short (${v.length}/${VACANCY_PORTAL_PASSWORD_MIN_LENGTH}). ${VACANCY_PORTAL_PASSWORD_HINT}`;
    }
    if (!/[A-Z]/.test(v)) return VACANCY_PORTAL_PASSWORD_HINT;
    if (!/[a-z]/.test(v)) return VACANCY_PORTAL_PASSWORD_HINT;
    if (!/\d/.test(v)) return VACANCY_PORTAL_PASSWORD_HINT;
    if (!/[^A-Za-z0-9]/.test(v)) return VACANCY_PORTAL_PASSWORD_HINT;
    return null;
  }

  function passwordStrengthLabel(password) {
    const err = validatePassword(password);
    if (!password) return { text: PASSWORD_HINT, ok: false };
    if (err) return { text: err, ok: false };
    return { text: "Password meets requirements.", ok: true };
  }

  function vacancyPortalPasswordStrengthLabel(password) {
    const err = validateVacancyPortalPassword(password);
    if (!password) return { text: VACANCY_PORTAL_PASSWORD_HINT, ok: false };
    if (err) return { text: err, ok: false };
    return { text: "Password meets requirements.", ok: true };
  }

  async function postJson(url, body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let res;
    try {
      res = await fetch(url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body || {}),
        signal: controller.signal
      });
    } catch (error) {
      if (error && error.name === "AbortError") {
        throw new Error("Request timed out. Check your connection and try again.");
      }
      throw new Error(error?.message || "Network error. Please try again.");
    } finally {
      clearTimeout(timer);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || data.message || `Request failed (${res.status}).`);
    }
    return data;
  }

  function bindBusyButton(btn, handler, options) {
    if (!btn || btn.dataset.portalBound === "1") return;
    btn.dataset.portalBound = "1";
    const onError =
      options && typeof options.onError === "function"
        ? options.onError
        : function defaultPortalError(msg) {
            console.error("[portal]", msg);
          };
    btn.addEventListener("click", async (event) => {
      event.preventDefault();
      if (btn.disabled) return;
      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Please wait…";
      try {
        await handler();
      } catch (error) {
        const msg = error && error.message ? error.message : "Request failed. Please try again.";
        onError(msg);
      } finally {
        btn.disabled = false;
        btn.textContent = label;
      }
    });
  }

  function showStatus(el, msg, type) {
    if (!el) return;
    el.hidden = false;
    el.textContent = msg;
    el.className = "portal-status portal-status--pinned " + (type || "");
    try {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (_) {
      /* ignore */
    }
  }

  function bindPasswordHints(passwordInput, hintEl) {
    if (!passwordInput || !hintEl || passwordInput.dataset.portalPwBound === "1") return;
    passwordInput.dataset.portalPwBound = "1";
    const refresh = () => {
      const state = passwordStrengthLabel(passwordInput.value);
      hintEl.textContent = state.text;
      hintEl.className = "portal-password-hint " + (state.ok ? "ok" : "warn");
    };
    passwordInput.addEventListener("input", refresh);
    refresh();
  }

  function bindVacancyPortalPasswordHints(passwordInput, hintEl) {
    if (!passwordInput || !hintEl || passwordInput.dataset.portalVpPwBound === "1") return;
    passwordInput.dataset.portalVpPwBound = "1";
    const refresh = () => {
      const state = vacancyPortalPasswordStrengthLabel(passwordInput.value);
      hintEl.textContent = state.text;
      hintEl.className = "portal-password-hint " + (state.ok ? "ok" : "warn");
    };
    passwordInput.addEventListener("input", refresh);
    refresh();
  }

  function requireFields(pairs) {
    for (const [label, value] of pairs) {
      if (!String(value || "").trim()) return `${label} is required.`;
    }
    return null;
  }

  function sendOtp(payload) {
    return postJson("/api/otp/send", payload || {});
  }

  function verifyOtp(payload) {
    return postJson("/api/otp/verify", payload || {});
  }

  function resendOtp(payload) {
    return postJson("/api/otp/resend", payload || {});
  }

  function mountOtpInput(options = {}) {
    const container = options.container;
    if (!container) return null;

    const phone = String(options.phone || "").trim();
    const purpose = String(options.purpose || "reset").trim();
    let cooldown = 0;
    let cooldownTimer = null;
    let loading = false;

    container.innerHTML = `
      <div class="portal-otp-widget">
        <label class="portal-otp-label">Enter 6-digit OTP</label>
        <div class="portal-otp-boxes" role="group" aria-label="OTP digits">
          ${[0, 1, 2, 3, 4, 5].map((i) => `<input type="text" inputmode="numeric" maxlength="1" class="portal-otp-digit" data-idx="${i}" aria-label="Digit ${i + 1}" />`).join("")}
        </div>
        <p id="portalOtpTimer" class="portal-otp-timer"></p>
        <p id="portalOtpError" class="portal-otp-error" hidden></p>
        <div class="portal-otp-actions">
          <button type="button" id="portalOtpResend" class="portal-otp-btn" disabled>Resend OTP</button>
          <button type="button" id="portalOtpVerify" class="portal-otp-btn portal-otp-btn--primary">Verify</button>
        </div>
      </div>
    `;

    const digits = Array.from(container.querySelectorAll(".portal-otp-digit"));
    const timerEl = container.querySelector("#portalOtpTimer");
    const errEl = container.querySelector("#portalOtpError");
    const resendBtn = container.querySelector("#portalOtpResend");
    const verifyBtn = container.querySelector("#portalOtpVerify");

    const showError = (msg) => {
      if (!errEl) return;
      errEl.hidden = !msg;
      errEl.textContent = msg || "";
      if (typeof options.onError === "function" && msg) options.onError(msg);
    };

    const setLoading = (state) => {
      loading = state;
      if (verifyBtn) verifyBtn.disabled = state;
      if (resendBtn) resendBtn.disabled = state || cooldown > 0;
    };

    const startCooldown = (seconds) => {
      cooldown = Math.max(0, Number(seconds) || 60);
      if (resendBtn) resendBtn.disabled = true;
      if (cooldownTimer) clearInterval(cooldownTimer);
      const tick = () => {
        if (timerEl) timerEl.textContent = cooldown > 0 ? `Resend available in ${cooldown}s` : "You can resend OTP now.";
        if (cooldown <= 0) {
          clearInterval(cooldownTimer);
          if (resendBtn && !loading) resendBtn.disabled = false;
          return;
        }
        cooldown -= 1;
      };
      tick();
      cooldownTimer = setInterval(tick, 1000);
    };

    digits.forEach((input, idx) => {
      input.addEventListener("input", () => {
        input.value = input.value.replace(/\D/g, "").slice(0, 1);
        if (input.value && digits[idx + 1]) digits[idx + 1].focus();
      });
      input.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !input.value && digits[idx - 1]) digits[idx - 1].focus();
      });
      input.addEventListener("paste", (e) => {
        e.preventDefault();
        const text = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
        text.split("").forEach((ch, i) => {
          if (digits[i]) digits[i].value = ch;
        });
        if (digits[Math.min(text.length, 5)]) digits[Math.min(text.length, 5)].focus();
      });
    });

    const readCode = () => digits.map((d) => d.value).join("");

    async function sendOtpRequest() {
      if (!phone) throw new Error("Phone number is required for OTP.");
      setLoading(true);
      showError("");
      try {
        const payload = { phone, purpose, channel: "sms" };
        if (options.email) payload.context = { email: String(options.email).trim() };
        const data = await sendOtp(payload);
        startCooldown(data.cooldown_seconds || 60);
        return data;
      } finally {
        setLoading(false);
      }
    }

    async function verifyOtpRequest() {
      const otp = readCode();
      if (otp.length !== 6) throw new Error("Enter the full 6-digit OTP.");
      setLoading(true);
      showError("");
      try {
        const data = await verifyOtp({ phone, otp, purpose });
        if (typeof options.onVerified === "function") options.onVerified(data);
        return data;
      } catch (err) {
        showError(err.message || "Verification failed.");
        throw err;
      } finally {
        setLoading(false);
      }
    }

    async function resendOtpRequest() {
      setLoading(true);
      showError("");
      try {
        const payload = { phone, purpose, channel: "sms" };
        if (options.email) payload.context = { email: String(options.email).trim() };
        const data = await resendOtp(payload);
        startCooldown(data.cooldown_seconds || 60);
        return data;
      } catch (err) {
        showError(err.message || "Resend failed.");
        throw err;
      } finally {
        setLoading(false);
      }
    }

    resendBtn?.addEventListener("click", () => resendOtpRequest().catch(() => {}));
    verifyBtn?.addEventListener("click", () => verifyOtpRequest().catch(() => {}));

    return {
      send: sendOtpRequest,
      verify: verifyOtpRequest,
      resend: resendOtpRequest,
      readCode,
      startCooldown
    };
  }

  return {
    validatePassword,
    validateVacancyPortalPassword,
    passwordStrengthLabel,
    vacancyPortalPasswordStrengthLabel,
    postJson,
    bindBusyButton,
    showStatus,
    bindPasswordHints,
    bindVacancyPortalPasswordHints,
    requireFields,
    PASSWORD_HINT,
    VACANCY_PORTAL_PASSWORD_HINT,
    PASSWORD_MIN_LENGTH,
    VACANCY_PORTAL_PASSWORD_MIN_LENGTH,
    mountOtpInput,
    sendOtp,
    verifyOtp,
    resendOtp
  };
})();

(function applyPortalEmbeddedMode() {
  const embedded = new URLSearchParams(window.location.search).get("embedded") === "1";
  if (embedded) {
    document.documentElement.classList.add("portal-embedded");
    if (document.body) document.body.classList.add("portal-embedded");
    const signalReady = () => {
      try {
        window.parent?.postMessage?.({ type: "imis-portal-ready", href: window.location.pathname }, "*");
      } catch (_) {
        /* ignore */
      }
    };
    if (document.readyState === "complete") signalReady();
    else window.addEventListener("load", signalReady, { once: true });
  }
  document.querySelectorAll("[data-portal-home]").forEach((link) => {
    link.addEventListener("click", (event) => {
      if (window.parent !== window) {
        event.preventDefault();
        window.parent.postMessage({ type: "imis-portal-home" }, "*");
        return;
      }
      if (embedded) {
        link.setAttribute("target", "_top");
        link.setAttribute("href", "/");
      }
    });
    if (embedded) {
      link.setAttribute("target", "_top");
      link.setAttribute("href", "/");
    }
  });
})();
