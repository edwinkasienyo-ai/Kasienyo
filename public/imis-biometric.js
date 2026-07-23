/**
 * IMIS Biometric — enrollment helpers (rev266).
 */
(function (global) {
  const STORAGE_KEY = "imis_webauthn_credentials";

  function supportsWebAuthn() {
    return !!(global.PublicKeyCredential && global.navigator?.credentials);
  }

  function readStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function writeStore(map) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map || {}));
    } catch (_) { /* noop */ }
  }

  function bufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let str = "";
    bytes.forEach((b) => { str += String.fromCharCode(b); });
    return btoa(str);
  }

  function base64ToBuffer(base64) {
    const str = atob(String(base64 || ""));
    const bytes = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i += 1) bytes[i] = str.charCodeAt(i);
    return bytes.buffer;
  }

  function userKey(username, institutionCode = "") {
    return `${String(institutionCode || "").trim().toUpperCase()}::${String(username || "").trim().toLowerCase()}`;
  }

  async function registerBiometric(options = {}) {
    if (!supportsWebAuthn()) throw new Error("Biometric hardware or browser support is not available on this device.");
    const username = String(options.username || "").trim();
    const institutionCode = String(options.institutionCode || "").trim();
    const displayName = String(options.displayName || username || "IMIS User");
    if (!username) throw new Error("Username is required before enrolling biometrics.");
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = crypto.getRandomValues(new Uint8Array(16));
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: "IMIS", id: global.location?.hostname || "localhost" },
        user: {
          id: userId,
          name: username,
          displayName
        },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "preferred"
        },
        timeout: 120000,
        attestation: "none"
      }
    });
    if (!credential?.rawId) throw new Error("Biometric enrollment was cancelled or failed.");
    const store = readStore();
    store[userKey(username, institutionCode)] = {
      credentialId: bufferToBase64(credential.rawId),
      enrolled_at: new Date().toISOString(),
      displayName
    };
    writeStore(store);
    return { ok: true, message: "Fingerprint / face biometric enrolled successfully." };
  }

  async function authenticateBiometric(options = {}) {
    if (!supportsWebAuthn()) throw new Error("Biometric verification is not available on this device.");
    const username = String(options.username || "").trim();
    const institutionCode = String(options.institutionCode || "").trim();
    const store = readStore();
    const entry = store[userKey(username, institutionCode)];
    const allowIds = entry?.credentialId
      ? [{ type: "public-key", id: base64ToBuffer(entry.credentialId) }]
      : [];
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: allowIds,
        userVerification: "required",
        timeout: 120000
      }
    });
    if (!assertion) throw new Error("Biometric verification was cancelled.");
    return { ok: true, message: "Biometric verified." };
  }

  function resolveUsername(options = {}) {
    return options.username
      || document.getElementById("username")?.value?.trim()
      || document.getElementById("field-full_name")?.value?.trim()
      || document.getElementById("field-staff_name")?.value?.trim()
      || "imis-user";
  }

  function resolveInstitutionCode(options = {}) {
    return options.institutionCode
      || document.getElementById("institutionCode")?.value?.trim()
      || "";
  }

  function downloadCsvTemplate(kind) {
    const templates = {
      "names-grades": "full_name,grade\nSample Learner,Grade 7",
      "names-grades-stream": "full_name,grade,stream\nSample Learner,Grade 7,A",
      full: "full_name,grade,stream,parent_name,parent_phone,parent_email\nSample Learner,Grade 7,A,Parent Name,0712345678,parent@example.com"
    };
    const body = templates[kind] || templates["names-grades"];
    const blob = new Blob([body], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `imis-biometric-${kind}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function getBiometricStatus(host) {
    const section = host?.querySelector?.("[data-imis-biometric-section]") || document.querySelector("[data-imis-biometric-section]");
    if (!section) return "none";
    const choice = section.querySelector('[data-imis-bio-choice]:checked')?.value || "no";
    if (choice === "later") return "pending";
    if (choice === "no") return "none";
    const fpDone = Boolean(section.querySelector("[data-imis-bio-fp-status]")?.dataset?.done);
    const faceDone = Boolean(
      section.querySelector("[data-imis-bio-face-status]")?.dataset?.done ||
        global.IMIS_BIOMETRIC_ENROLLMENT?.isEnrollmentComplete?.() ||
        global.IMIS_BIOMETRIC_ENROLLMENT?.isAlreadyEnrolled?.()
    );
    if (fpDone && faceDone) return "complete";
    if (fpDone || faceDone) return "partial";
    return "partial";
  }

  function renderEnrollmentSection(host, options = {}) {
    if (!host || host.querySelector("[data-imis-biometric-section]")) return;
    const webauthnAvailable = supportsWebAuthn();
    host.insertAdjacentHTML(
      "beforeend",
      `<section class="imis-biometric-wizard imis-biometric-section imis-biometric-section--learner" data-imis-biometric-section>
      <h5 class="imis-biometric-section__title">Biometric — Yes / No / Later</h5>
      <div class="imis-biometric-wizard__pills imis-biometric-wizard__pills--visible" role="radiogroup" aria-label="Biometric enrollment choice">
        <label class="imis-biometric-wizard__pill imis-biometric-wizard__pill--yes"><input type="radio" name="imisBioChoice" value="yes" data-imis-bio-choice /> <span>Yes</span></label>
        <label class="imis-biometric-wizard__pill imis-biometric-wizard__pill--no"><input type="radio" name="imisBioChoice" value="no" data-imis-bio-choice checked /> <span>No</span></label>
        <label class="imis-biometric-wizard__pill imis-biometric-wizard__pill--later"><input type="radio" name="imisBioChoice" value="later" data-imis-bio-choice /> <span>Later</span></label>
      </div>
      <p class="small-note imis-biometric-later-note" data-imis-bio-later-note hidden>Biometric capture deferred — complete later via Learners Register Edit.</p>
      <div class="imis-biometric-wizard__panels" data-imis-bio-panels hidden>
        <div class="imis-biometric-wizard__step">
          <label>Biometric type
            <select data-imis-bio-type><option value="face">Face</option><option value="fingerprint">Fingerprint</option><option value="both">Fingerprint + Face</option></select>
          </label>
        </div>
        <div class="imis-biometric-wizard__step" data-imis-bio-fp-step hidden>
          <h6>Fingerprint scan</h6>
          ${webauthnAvailable
            ? `<button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-imis-bio-fingerprint data-keep-button-style="1">Scan fingerprint</button>`
            : `<p class="small-note">Biometric hardware not detected — use face capture or complete later when editing.</p>`}
          <span class="imis-biometric-section__status" data-imis-bio-fp-status aria-live="polite"></span>
        </div>
        <div class="imis-biometric-wizard__step" data-imis-bio-face-step hidden>
          <h6>Face biometric</h6>
          <div id="imisBioInlineMountLearner" class="imis-bio-learner-inline"></div>
          <span class="imis-biometric-section__status" data-imis-bio-face-status aria-live="polite"></span>
        </div>
      </div>
    </section>`
    );

    const panels = host.querySelector("[data-imis-bio-panels]");
    const laterNote = host.querySelector("[data-imis-bio-later-note]");
    const faceStep = host.querySelector("[data-imis-bio-face-step]");
    const fpStep = host.querySelector("[data-imis-bio-fp-step]");
    const bioTypeEl = host.querySelector("[data-imis-bio-type]");
    const faceStatus = host.querySelector("[data-imis-bio-face-status]");

    const mountLearnerFace = () => {
      const mount = host.querySelector("#imisBioInlineMountLearner");
      if (!mount || !global.IMIS_BIOMETRIC_ENROLLMENT?.mountInlineFaceEnrollment) return;
      global.IMIS_BIOMETRIC_ENROLLMENT.mountInlineFaceEnrollment(mount, {
        person_type: "learner",
        person_id: String(global.currentEditId || document.getElementById("field-id")?.value || ""),
        moduleKey: "admission",
        mount: host.closest(".admission-bio-panel") || host
      });
    };

    const syncBioType = () => {
      const type = String(bioTypeEl?.value || "face").toLowerCase();
      const showFp = type === "fingerprint" || type === "both";
      const showFace = type === "face" || type === "both";
      if (fpStep) fpStep.hidden = !showFp;
      if (faceStep) {
        faceStep.hidden = !showFace;
        if (showFace) mountLearnerFace();
      }
    };

    const syncChoice = () => {
      const choice = host.querySelector('[data-imis-bio-choice]:checked')?.value || "no";
      if (panels) panels.hidden = choice !== "yes";
      if (laterNote) laterNote.hidden = choice !== "later";
      if (choice === "yes") syncBioType();
      if (choice !== "yes") {
        host.querySelectorAll(".imis-biometric-section__status").forEach((el) => {
          el.textContent = "";
          delete el.dataset.done;
        });
        if (faceStep) faceStep.hidden = true;
        if (fpStep) fpStep.hidden = true;
      }
    };
    host.querySelectorAll("[data-imis-bio-choice]").forEach((input) => {
      input.addEventListener("change", syncChoice);
    });
    bioTypeEl?.addEventListener("change", syncBioType);
    syncChoice();

    host.querySelector("[data-imis-bio-fingerprint]")?.addEventListener("click", async () => {
      const status = host.querySelector("[data-imis-bio-fp-status]");
      if (status) status.textContent = "Scan fingerprint when prompted…";
      try {
        const result = await registerBiometric({
          username: resolveUsername(options),
          institutionCode: resolveInstitutionCode(options),
          displayName: options.displayName || resolveUsername(options)
        });
        if (status) {
          status.textContent = result.message;
          status.dataset.done = "1";
        }
        syncBioType();
      } catch (err) {
        if (status) status.textContent = err.message || "Fingerprint enrollment failed.";
      }
    });

    if (faceStatus) {
      const faceObserver = new MutationObserver(() => {
        if (global.IMIS_BIOMETRIC_ENROLLMENT?.isEnrollmentComplete?.() || global.IMIS_BIOMETRIC_ENROLLMENT?.isAlreadyEnrolled?.()) {
          faceStatus.textContent = "Face biometric captured.";
          faceStatus.dataset.done = "1";
        }
      });
      faceObserver.observe(host, { childList: true, subtree: true, characterData: true });
    }
  }

  function isLearnerRegistrationHost(host) {
    if (!host) return false;
    if (host.id === "admissionLearnersRegistrationPanel") return true;
    return Boolean(host.closest && host.closest("#admissionLearnersRegistrationPanel"));
  }

  function mountEnrollment(container, options = {}) {
    if (isLearnerRegistrationHost(container)) return;
    if (!container) return;
    renderEnrollmentSection(container, options);
  }

  function mountEnrollmentHooks() {
    const targets = [
      document.getElementById("admissionLearnersRegistrationPanel"),
      document.querySelector(".admission-bio-panel")
    ].filter(Boolean);
    targets.forEach((host) => {
      if (isLearnerRegistrationHost(host)) return;
      if (host.querySelector("[data-imis-biometric-section]")) return;
      renderEnrollmentSection(host, { label: "Do you want to add biometric?" });
    });
  }

  function observeEnrollmentHosts() {
    const obs = new MutationObserver(() => mountEnrollmentHooks());
    ["formArea", "admissionLearnersRegistrationPanel", "staffHubMount"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) obs.observe(el, { childList: true, subtree: true });
    });
    mountEnrollmentHooks();
  }

  global.IMIS_BIOMETRIC = {
    supportsWebAuthn,
    registerBiometric,
    authenticateBiometric,
    renderEnrollmentSection,
    mountEnrollment,
    mountEnrollmentHooks,
    observeEnrollmentHosts,
    downloadCsvTemplate,
    getBiometricStatus
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", observeEnrollmentHosts, { once: true });
  } else {
    observeEnrollmentHosts();
  }
})(typeof window !== "undefined" ? window : globalThis);
