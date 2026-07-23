/**
 * IMIS Face Enrollment — inline biodata integration + 7-step wizard (rev356).
 */
(function (global) {
  const API = "/api/biometric";

  const STEP_HINTS = {
    front: "Look straight at the camera",
    left_30: "Turn head 30° left",
    left_60: "Turn head 60° left",
    right_30: "Turn head 30° right",
    right_60: "Turn head 60° right",
    look_up: "Tilt head up slightly",
    look_down: "Tilt head down slightly"
  };

  const pending = {
    steps: [],
    captured: {},
    consent: false,
    profileId: null,
    enrolled: false,
    portraitDataUrl: null,
    captureFailures: 0,
    deferred: false
  };

  const MAX_CAPTURE_FAILURES = 2;

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  async function bioApi(path, options = {}) {
    if (typeof request === "function") return request(`${API}${path}`, options);
    const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
    const res = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    return data;
  }

  function personTypeFromModule(moduleKey) {
    const map = {
      "management-teachers": "teacher",
      "management-non-teaching": "support",
      "management-bom": "bom",
      "management-pa": "pa",
      "management-sponsors": "sponsor",
      "management-service-providers": "service_provider",
      admission: "learner",
      "registration-hoi": "user",
      "registration-ssd": "user"
    };
    return map[moduleKey] || "teacher";
  }

  function readPersonContext(options = {}) {
    const root = options.mount || document;
    const admissionRoot = root.closest?.(".admission-bio-panel") || document.querySelector(".admission-bio-panel");
    const fullFromAdmission =
      admissionRoot?.querySelector("#field-full_name")?.value?.trim() ||
      [
        admissionRoot?.querySelector("#field-first_name")?.value?.trim(),
        admissionRoot?.querySelector("#field-last_name")?.value?.trim()
      ]
        .filter(Boolean)
        .join(" ");
    return {
      person_type: options.person_type || personTypeFromModule(options.moduleKey || global.currentModule),
      person_id: String(options.person_id || global.currentEditId || root.querySelector("#field-id")?.value || "").trim(),
      full_name:
        options.full_name ||
        root.querySelector("#field-full_name")?.value?.trim() ||
        fullFromAdmission ||
        "",
      staff_number: root.querySelector("#field-staff_number")?.value?.trim() || null,
      tsc_number: root.querySelector("#field-tsc_number")?.value?.trim() || null,
      national_id: root.querySelector("#field-id_number")?.value?.trim() || null,
      role:
        root.querySelector("#field-category")?.value?.trim() ||
        root.querySelector("#field-position")?.value?.trim() ||
        null,
      department: root.querySelector("#field-position_department")?.value?.trim() || null
    };
  }

  function clearLocalCaptures(state, stepKey = null) {
    if (stepKey) {
      delete pending.captured[stepKey];
      if (stepKey === "front") pending.portraitDataUrl = null;
    } else {
      pending.captured = {};
      pending.portraitDataUrl = null;
    }
    state.captured = { ...pending.captured };
    state.portraitDataUrl = pending.portraitDataUrl;
    state.enrolled = false;
    state.enrolledSummary = "";
    state.currentStep = state.steps.findIndex((s) => !pending.captured[s.key]);
    if (state.currentStep < 0) state.currentStep = 0;
  }

  async function clearSavedCapture(stepKey = null) {
    if (!pending.profileId) return;
    await bioApi("/enroll/clear", {
      method: "POST",
      body: JSON.stringify({
        profile_id: pending.profileId,
        ...(stepKey ? { step_key: stepKey } : {})
      })
    });
  }

  function resetPending() {
    pending.steps = [];
    pending.captured = {};
    pending.consent = false;
    pending.profileId = null;
    pending.enrolled = false;
    pending.portraitDataUrl = null;
    pending.captureFailures = 0;
    pending.deferred = false;
  }

  function recordCaptureFailure() {
    pending.captureFailures += 1;
    if (pending.captureFailures >= MAX_CAPTURE_FAILURES) {
      pending.deferred = true;
    }
    return pending.captureFailures;
  }

  function isCaptureDeferred() {
    return Boolean(pending.deferred);
  }

  function deferCapture() {
    pending.deferred = true;
  }

  function isEnrollmentComplete() {
    if (!pending.steps.length) return false;
    return pending.steps.every((s) => pending.captured[s.key]);
  }

  function hasPendingCaptures() {
    return Object.keys(pending.captured).length > 0;
  }

  function isAlreadyEnrolled() {
    return pending.enrolled;
  }

  function getPortraitSnapshot() {
    return pending.portraitDataUrl || null;
  }

  function validateBeforeSave(requireComplete = true) {
    if (isCaptureDeferred() && !hasPendingCaptures()) {
      return {
        ok: true,
        deferred: true,
        message: "Face biometric deferred — you can complete capture later when editing this profile."
      };
    }
    if (pending.enrolled && !hasPendingCaptures()) return { ok: true };
    if (!pending.consent && requireComplete && !isCaptureDeferred()) {
      return { ok: false, message: "Consent is required for face biometric enrollment before saving." };
    }
    if (requireComplete && !isEnrollmentComplete() && !isCaptureDeferred()) {
      const done = Object.keys(pending.captured).length;
      const total = pending.steps.length || 1;
      return {
        ok: false,
        message: `Complete face biometric enrollment (${done}/${total} steps captured) or retry capture. After ${MAX_CAPTURE_FAILURES} failed attempts you may save and complete biometrics later.`
      };
    }
    return { ok: true };
  }

  function renderInlineShell(host, state) {
    const steps = state.steps || [];
    const current = state.currentStep || 0;
    const doneCount = Object.keys(state.captured || {}).length;
    const stepLabel = steps[current]?.label || "Front";
    host.innerHTML = `
      <section class="imis-bio-compact imis-bio-compact--minimal" data-imis-bio-inline>
        <nav class="imis-bio-compact__steps" aria-label="Capture progress">${steps
          .map((s, i) => {
            const done = Boolean(state.captured?.[s.key]);
            const active = i === current && !done;
            return `<span class="imis-bio-enroll-step imis-bio-compact__step${done ? " is-done" : ""}${active ? " is-active" : ""}" title="${esc(s.label)}">${i + 1}</span>`;
          })
          .join("")}</nav>
        <div class="imis-bio-compact__thumb" data-bio-inline-preview>
          ${state.portraitDataUrl ? `<img src="${state.portraitDataUrl}" alt="" />` : ""}
        </div>
        <label class="imis-bio-compact__consent"><input type="checkbox" data-bio-consent ${state.consent ? "checked" : ""} /> I consent to face biometric capture</label>
        <div class="imis-bio-wizard-panel">
          <p class="small-note imis-bio-wizard-panel__hint">${esc(STEP_HINTS[steps[current]?.key] || steps[current]?.label || "Center your face in the camera frame.")}</p>
          <button type="button" class="ax-btn ax-btn--save ax-btn--sm" data-bio-inline-capture>
            ${state.enrolled && !hasPendingCaptures() ? "Re-enroll with camera" : `Capture ${doneCount + 1} of ${steps.length || 1}: ${esc(stepLabel)}`}
          </button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-bio-open-wizard>Open full capture wizard</button>
          ${state.portraitDataUrl || doneCount > 0 ? `<button type="button" class="ax-btn ax-btn--delete ax-btn--sm" data-bio-remove-photo><i class="fa fa-trash"></i> Remove photo</button>` : ""}
          ${doneCount > 1 ? `<button type="button" class="ax-btn ax-btn--delete ax-btn--sm" data-bio-clear-all-captures>Clear all captures</button>` : ""}
        </div>
        <span class="imis-bio-compact__status" data-bio-inline-status>${esc(state.statusText || "")}</span>
        ${state.enrolledSummary ? `<span class="imis-bio-compact__ok">${esc(state.enrolledSummary)}</span>` : ""}
        ${state.deferred ? `<span class="imis-bio-compact__warn">Biometric deferred — complete face capture later when editing.</span>` : ""}
      </section>`;
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read capture image."));
      reader.readAsDataURL(blob);
    });
  }

  function validateStepPose(step, analysis, relaxedFront = false) {
    if (analysis.multiple_faces) return false;
    if (step.key === "front" || relaxedFront) {
      if (analysis?.blob || analysis?.canvas) return true;
      if (!analysis?.embedding?.length) return false;
      return Number(analysis.detection_score || 0) >= 0.08 || Number(analysis.quality_score || 0) >= 15;
    }
    if (!analysis?.embedding?.length) return false;
    if (step.key === "left_30" && analysis.head_yaw > -0.05) return false;
    if (step.key === "left_60" && analysis.head_yaw > -0.12) return false;
    if (step.key === "right_30" && analysis.head_yaw < 0.05) return false;
    if (step.key === "right_60" && analysis.head_yaw < 0.12) return false;
    if (step.key === "look_up" && (analysis.head_pitch == null || analysis.head_pitch > -0.03)) return false;
    if (step.key === "look_down" && (analysis.head_pitch == null || analysis.head_pitch < 0.03)) return false;
    return true;
  }

  function assertStepPose(step, analysis) {
    if (step.key === "front") {
      if (!analysis?.embedding?.length && !(analysis?.blob || analysis?.canvas)) {
        throw new Error("Face not detected — adjust position and retry.");
      }
      return;
    }
    if (step.key === "left_30" && analysis.head_yaw > -0.05) throw new Error("Turn head further left (30°).");
    if (step.key === "left_60" && analysis.head_yaw > -0.12) throw new Error("Turn head further left (60°).");
    if (step.key === "right_30" && analysis.head_yaw < 0.05) throw new Error("Turn head further right (30°).");
    if (step.key === "right_60" && analysis.head_yaw < 0.12) throw new Error("Turn head further right (60°).");
    if (step.key === "look_up" && (analysis.head_pitch == null || analysis.head_pitch > -0.03)) {
      throw new Error("Tilt head up slightly.");
    }
    if (step.key === "look_down" && (analysis.head_pitch == null || analysis.head_pitch < 0.03)) {
      throw new Error("Tilt head down slightly.");
    }
    if (analysis.multiple_faces) throw new Error("Multiple faces detected.");
  }

  async function applyStepCapture(host, state, step, analysis) {
    assertStepPose(step, analysis);
    const statusEl = host.querySelector("[data-bio-inline-status]");
    pending.captured[step.key] = {
      embedding: Array.isArray(analysis.embedding) && analysis.embedding.length >= 8 ? analysis.embedding : [],
      quality_score: analysis.quality_score,
      liveness_score: analysis.liveness_score,
      landmarks: analysis.landmarks
    };
    if (!pending.captured[step.key].embedding.length && (analysis.canvas || analysis.blob)) {
      const camera = global.IMIS_BIOMETRIC_CAMERA;
      if (camera?.deriveFallbackEmbedding && analysis.canvas) {
        pending.captured[step.key].embedding = camera.deriveFallbackEmbedding(analysis.canvas);
      }
    }
    if (step.key === "front") {
      try {
        if (analysis.canvas) {
          pending.portraitDataUrl = analysis.canvas.toDataURL("image/jpeg", 0.85);
        } else if (analysis.blob) {
          pending.portraitDataUrl = await blobToDataUrl(analysis.blob);
        }
      } catch (_) { /* ignore */ }
    }

    let duplicateWarning = "";
    let twinWarning = "";
    if (analysis.embedding?.length) {
      try {
        const dup = await bioApi("/duplicate-check", {
          method: "POST",
          body: JSON.stringify({
            embedding: analysis.embedding,
            exclude_profile_id: pending.profileId || null
          })
        });
        if (dup.duplicate || dup.match) {
          duplicateWarning = `Possible duplicate detected — Similarity: ${Number(dup.similarity || dup.match_score || 0).toFixed(1)}% (${dup.match_name || dup.existing_name || "existing user"})`;
        }
        if (dup.twin_risk) twinWarning = "Twin-risk flagged — secondary verification may be required at clock-in.";
      } catch (_) { /* optional during pre-save capture */ }
    }

    const nextStep = state.steps.findIndex((s) => !pending.captured[s.key]);
    state.currentStep = nextStep >= 0 ? nextStep : state.steps.length;
    state.captured = { ...pending.captured };
    state.consent = pending.consent;
    state.portraitDataUrl = pending.portraitDataUrl;
    state.quality = analysis.quality_score;
    state.liveness = analysis.liveness_score;
    state.duplicateWarning = duplicateWarning;
    state.twinWarning = twinWarning;
    state.statusText =
      isEnrollmentComplete()
        ? "All steps captured — press Save to store biodata and biometric profile."
        : `Step captured. Next: ${state.steps[state.currentStep]?.label || "complete"}.`;

    renderInlineShell(host, state);
    wireInlineEvents(host, state);

    const qEl = host.querySelector("[data-bio-metric-quality]");
    const lEl = host.querySelector("[data-bio-metric-liveness]");
    if (qEl) qEl.textContent = String(analysis.quality_score ?? "—");
    if (lEl) lEl.textContent = String(analysis.liveness_score ?? "—");
    if (statusEl) statusEl.textContent = state.statusText;
    return true;
  }

  async function handleCaptureFailure(host, state, statusEl, e) {
    const failures = recordCaptureFailure();
    state.captureFailures = pending.captureFailures;
    if (pending.deferred) {
      state.deferred = true;
      state.statusText =
        "Capture failed twice — you may save now and complete face biometric later when editing this profile.";
      renderInlineShell(host, state);
      wireInlineEvents(host, state);
      alert(
        `${e.message || "Capture failed."}\n\nYou may save the record now and add face biometric later when editing.`
      );
    } else {
      alert(`${e.message || "Capture failed."}\n\nPlease retry (${failures}/${MAX_CAPTURE_FAILURES} attempts).`);
      if (statusEl) statusEl.textContent = `Capture failed — retry ${failures}/${MAX_CAPTURE_FAILURES}.`;
    }
    return false;
  }

  async function captureCurrentStep(host, state, options = {}) {
    const step = state.steps[state.currentStep];
    if (!step) return;
    const statusEl = host.querySelector("[data-bio-inline-status]");
    const camera = global.IMIS_BIOMETRIC_CAMERA;
    if (!camera) {
      alert("Biometric camera engine not loaded.");
      return;
    }
    await camera.openCaptureSession({
      title: `Enrollment: ${step.label} (${state.currentStep + 1}/${state.steps.length})`,
      poseHint: STEP_HINTS[step.key] || step.label,
      enrollmentStep: step,
      panelMode: options.panelMode !== false,
      autoCapture: Boolean(options.autoCapture),
      validateCapture: options.autoCapture ? (analysis) => validateStepPose(step, analysis, step.key === "front") : null,
      onCapture: async (analysis) => {
        try {
          await applyStepCapture(host, state, step, analysis);
        } catch (e) {
          await handleCaptureFailure(host, state, statusEl, e);
          return false;
        }
      }
    });
  }

  function wireInlineEvents(host, state) {
    host.querySelector("[data-bio-consent]")?.addEventListener("change", (e) => {
      pending.consent = Boolean(e.target.checked);
      state.consent = pending.consent;
    });
    host.querySelector("[data-bio-defer-later]")?.addEventListener("click", () => {
      deferCapture();
      state.deferred = true;
      state.statusText = "Face biometric deferred — save allowed; complete capture later when editing.";
      renderInlineShell(host, state);
      wireInlineEvents(host, state);
    });
    host.querySelector("[data-bio-inline-capture]")?.addEventListener("click", async () => {
      if (!pending.consent) {
        alert("Please confirm biometric consent before capturing.");
        return;
      }
      const ctx = readPersonContext({ mount: host.closest("#uphCrudMount") || host.closest("#staffHubMount") || document });
      if (!ctx.full_name?.trim()) {
        alert("Enter full name before face biometric capture.");
        return;
      }
      if (state.enrolled && !hasPendingCaptures()) {
        resetPending();
        pending.consent = true;
        state.enrolled = false;
        state.currentStep = 0;
        state.captured = {};
        state.enrolledSummary = "";
        renderInlineShell(host, state);
        wireInlineEvents(host, state);
        return;
      }
      await captureCurrentStep(host, state);
    });
    host.querySelector("[data-bio-open-wizard]")?.addEventListener("click", async () => {
      if (!pending.consent) {
        alert("Please confirm biometric consent before capturing.");
        return;
      }
      const ctx = readPersonContext({ mount: host.closest("#staffHubMount") || document });
      if (!ctx.full_name?.trim()) {
        alert("Enter full name before face biometric capture.");
        return;
      }
      await runFullCaptureWizard(host, state);
    });
    host.querySelector("[data-bio-remove-photo]")?.addEventListener("click", async () => {
      const frontStep = state.steps.find((s) => s.key === "front") || state.steps[0];
      const stepKey = frontStep?.key || "front";
      if (!window.confirm("Remove this captured photo and retake?")) return;
      try {
        if (pending.profileId) await clearSavedCapture(stepKey);
      } catch (_) { /* local clear still applies */ }
      clearLocalCaptures(state, stepKey);
      state.statusText = "Photo removed — capture again when ready.";
      renderInlineShell(host, state);
      wireInlineEvents(host, state);
    });
    host.querySelector("[data-bio-clear-all-captures]")?.addEventListener("click", async () => {
      if (!window.confirm("Remove all captured photos and start enrollment again?")) return;
      try {
        if (pending.profileId) await clearSavedCapture(null);
      } catch (_) { /* local clear still applies */ }
      clearLocalCaptures(state, null);
      state.statusText = "All captures cleared — start enrollment again.";
      renderInlineShell(host, state);
      wireInlineEvents(host, state);
    });
  }

  async function runFullCaptureWizard(host, state) {
    const camera = global.IMIS_BIOMETRIC_CAMERA;
    if (!camera) {
      alert("Biometric camera engine not loaded.");
      return;
    }
    const steps = (state.steps || []).filter((s) => !pending.captured[s.key]);
    if (!steps.length) return;
    let stepIdx = 0;
    const statusEl = host.querySelector("[data-bio-inline-status]");
    if (statusEl) statusEl.textContent = `Wizard: capturing ${steps.length} angle(s) automatically…`;

    let sessionRef = null;
    sessionRef = await camera.openCaptureSession({
      title: `Wizard: ${steps[0].label} (1/${steps.length})`,
      poseHint: STEP_HINTS[steps[0].key] || steps[0].label,
      enrollmentStep: steps[0],
      panelMode: true,
      autoCapture: true,
      keepOpenOnCapture: true,
      validateCapture: (analysis) => validateStepPose(steps[stepIdx], analysis, steps[stepIdx].key === "front"),
      onCapture: async (analysis) => {
        const step = steps[stepIdx];
        state.currentStep = state.steps.findIndex((s) => s.key === step.key);
        try {
          await applyStepCapture(host, state, step, analysis);
        } catch (e) {
          await handleCaptureFailure(host, state, statusEl, e);
          return false;
        }
        stepIdx += 1;
        if (stepIdx >= steps.length) {
          state.statusText = "All angles captured — press Save to store biodata and biometric profile.";
          renderInlineShell(host, state);
          wireInlineEvents(host, state);
          return undefined;
        }
        const next = steps[stepIdx];
        state.currentStep = state.steps.findIndex((s) => s.key === next.key);
        sessionRef?.updateStep?.(
          `Wizard: ${next.label} (${stepIdx + 1}/${steps.length})`,
          STEP_HINTS[next.key] || next.label,
          next
        );
        if (statusEl) statusEl.textContent = `Wizard step ${stepIdx + 1}/${steps.length}: ${next.label}`;
        return false;
      }
    });

    if (isEnrollmentComplete()) {
      state.statusText = "All angles captured — press Save to store biodata and biometric profile.";
      renderInlineShell(host, state);
      wireInlineEvents(host, state);
    }
  }

  async function mountInlineFaceEnrollment(host, options = {}) {
    if (!host) return null;
    resetPending();
    const stepsResp = await bioApi("/enrollment/steps").catch(() => ({ steps: [] }));
    pending.steps = stepsResp.steps || [];
    const ctx = readPersonContext(options);
    const state = {
      steps: pending.steps,
      currentStep: 0,
      captured: {},
      consent: false,
      statusText: "Capture 7 angles, then Save.",
      portraitDataUrl: null,
      enrolled: false,
      enrolledSummary: "",
      captureFailures: pending.captureFailures,
      deferred: pending.deferred
    };

    if (ctx.person_id) {
      try {
        const s = await bioApi(`/profile/${encodeURIComponent(ctx.person_type)}/${encodeURIComponent(ctx.person_id)}`);
        if (s.enrollment_status === "enrolled") {
          pending.enrolled = true;
          pending.profileId = s.profile_id;
          state.enrolled = true;
          state.enrolledSummary = `Enrolled — Quality ${s.quality_score ?? "—"} · Confidence ${s.confidence_score ?? "—"} · Last verify ${s.last_verification || "—"}`;
          state.statusText = "Face enrolled. Re-enroll to replace template, or save biodata changes only.";
          state.confidence = s.confidence_score;
        } else if (s.profile_id) {
          pending.profileId = s.profile_id;
        }
      } catch (_) { /* new profile */ }
    }

    renderInlineShell(host, state);
    wireInlineEvents(host, state);
    return state;
  }

  async function commitEnrollmentAfterSave(personId, options = {}) {
    if (!personId || !hasPendingCaptures()) {
      if (pending.enrolled && pending.profileId) return { ok: true, profile_id: pending.profileId };
      return { ok: true, skipped: true };
    }
    const ctx = readPersonContext(options);
    ctx.person_id = String(personId);
    let profileId = pending.profileId;
    if (!profileId) {
      const started = await bioApi("/enroll/start", {
        method: "POST",
        body: JSON.stringify({ ...ctx, consent_given: true })
      });
      profileId = started.profile_id;
      pending.profileId = profileId;
    }
    for (const step of pending.steps) {
      const cap = pending.captured[step.key];
      if (!cap) continue;
      const saved = await bioApi("/enroll/step", {
        method: "POST",
        body: JSON.stringify({
          profile_id: profileId,
          step_key: step.key,
          embedding: cap.embedding,
          quality_score: cap.quality_score,
          liveness_score: cap.liveness_score,
          landmarks: cap.landmarks
        })
      });
      if (saved.twin_warning) pending.twinWarning = saved.twin_warning;
    }
    const done = await bioApi("/enroll/complete", { method: "POST", body: JSON.stringify({ profile_id: profileId }) });
    pending.enrolled = true;
    pending.profileId = profileId;
    pending.captured = {};
    return { ok: true, profile_id: profileId, confidence_score: done.confidence_score };
  }

  function mountEnrollmentWizard(host, options = {}) {
    return mountInlineFaceEnrollment(host, options);
  }

  function renderProfileBiometricTab(host, options = {}) {
    if (!host) return;
    host.innerHTML = `<div id="imisBioInlineTabMount"></div><p class="small-note">Biometric enrollment is part of the Profile form. Open Profile to enroll or re-enroll.</p>`;
    const inner = host.querySelector("#imisBioInlineTabMount");
    if (inner) mountInlineFaceEnrollment(inner, options);
  }

  global.IMIS_BIOMETRIC_ENROLLMENT = {
    mountInlineFaceEnrollment,
    mountEnrollmentWizard,
    renderProfileBiometricTab,
    readPersonContext,
    personTypeFromModule,
    commitEnrollmentAfterSave,
    validateBeforeSave,
    isEnrollmentComplete,
    hasPendingCaptures,
    isAlreadyEnrolled,
    isCaptureDeferred,
    deferCapture,
    recordCaptureFailure,
    getPortraitSnapshot,
    resetPending
  };
})(typeof window !== "undefined" ? window : globalThis);
