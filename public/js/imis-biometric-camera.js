/**
 * IMIS Biometric Camera Engine — production getUserMedia with diagnostics (rev355).
 * NO silent fallback to file upload on camera failure.
 */
(function (global) {
  const DEFAULT_CONSTRAINTS = {
    video: {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      facingMode: "user"
    },
    audio: false
  };

  const DEVICE_STORAGE_KEY = "imis_bio_camera_device";
  const FACE_INPUT_SIZES = [416, 512, 608];
  const FACE_SCORE_THRESHOLD = 0.08;

  let activeStream = null;
  let faceApiReady = null;

  function esc(v) {
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function browserInfo() {
    const ua = navigator.userAgent || "";
    return {
      userAgent: ua,
      mediaDevices: Boolean(navigator.mediaDevices),
      getUserMedia: Boolean(navigator.mediaDevices?.getUserMedia),
      secureContext: global.isSecureContext,
      platform: navigator.platform || "unknown",
      vendor: navigator.vendor || "unknown",
      isChrome: /Chrome/i.test(ua) && !/Edg/i.test(ua),
      isEdge: /Edg/i.test(ua),
      isFirefox: /Firefox/i.test(ua),
      isSafari: /Safari/i.test(ua) && !/Chrome/i.test(ua)
    };
  }

  async function listVideoDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === "videoinput");
  }

  function pickUserFacingDevice(devices) {
    if (!devices?.length) return null;
    const preferred = devices.find((d) =>
      /front|user|facetime|integrated|built.?in|selfie/i.test(String(d.label || ""))
    );
    return preferred || devices[0];
  }

  async function resolveInitialDeviceId(options = {}) {
    if (options.deviceId) return options.deviceId;
    try {
      const stored = sessionStorage.getItem(DEVICE_STORAGE_KEY);
      if (stored) {
        const devices = await listVideoDevices();
        if (devices.some((d) => d.deviceId === stored)) return stored;
      }
    } catch (_) { /* ignore */ }
    const devices = await listVideoDevices();
    if (devices.length >= 2) {
      const pick = pickUserFacingDevice(devices);
      if (pick?.deviceId) {
        try {
          sessionStorage.setItem(DEVICE_STORAGE_KEY, pick.deviceId);
        } catch (_) { /* ignore */ }
        return pick.deviceId;
      }
    }
    return devices[0]?.deviceId || null;
  }

  function persistDeviceId(deviceId) {
    if (!deviceId) return;
    try {
      sessionStorage.setItem(DEVICE_STORAGE_KEY, deviceId);
    } catch (_) { /* ignore */ }
  }

  async function checkPermissions() {
    if (!navigator.permissions?.query) return { camera: "unknown", note: "Permissions API unavailable" };
    try {
      const cam = await navigator.permissions.query({ name: "camera" });
      return { camera: cam.state, onchange: cam.onchange };
    } catch (_) {
      return { camera: "unknown", note: "Camera permission query blocked" };
    }
  }

  async function runDiagnostics() {
    const info = browserInfo();
    const perms = await checkPermissions();
    let devices = [];
    try {
      devices = await listVideoDevices();
    } catch (e) {
      devices = [{ label: `Error: ${e.message}` }];
    }
    return {
      ...info,
      permissions: perms,
      deviceCount: devices.length,
      devices: devices.map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` })),
      recommendations: [
        !info.secureContext ? "Use HTTPS or localhost for camera access." : null,
        perms.camera === "denied" ? "Reset camera permission in browser site settings." : null,
        !devices.length ? "No camera detected — connect a webcam or enable built-in camera." : null,
        info.isSafari ? "Safari: ensure camera is allowed under Settings > Websites > Camera." : null
      ].filter(Boolean)
    };
  }

  function stopStream() {
    if (activeStream) {
      activeStream.getTracks().forEach((t) => t.stop());
      activeStream = null;
    }
  }

  function buildVideoConstraints(options = {}, relaxed = false) {
    const video = relaxed
      ? { width: { ideal: 640, min: 320 }, height: { ideal: 480, min: 240 }, facingMode: "user" }
      : { ...DEFAULT_CONSTRAINTS.video };
    if (options.deviceId) {
      video.deviceId = { exact: options.deviceId };
      delete video.facingMode;
    }
    return { video, audio: false };
  }

  async function startCamera(options = {}) {
    stopStream();
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera API not supported in this browser.");
    }
    if (!global.isSecureContext) {
      throw new Error("Secure context required (HTTPS or localhost).");
    }
    const attempts = [
      () => buildVideoConstraints(options, false),
      () => buildVideoConstraints(options, true),
      () => ({
        video: options.deviceId ? { deviceId: { exact: options.deviceId } } : true,
        audio: false
      })
    ];
    let lastError;
    for (const build of attempts) {
      try {
        activeStream = await navigator.mediaDevices.getUserMedia(build());
        return activeStream;
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error("Unable to access camera.");
  }

  function captureFrame(videoEl, mirror = true) {
    const canvas = document.createElement("canvas");
    const width = Number(videoEl.videoWidth || 1280);
    const height = Number(videoEl.videoHeight || 720);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (mirror) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(videoEl, 0, 0, width, height);
    return canvas;
  }

  async function loadScriptOnce(src) {
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });
  }

  async function loadFaceApi() {
    if (faceApiReady) return faceApiReady;
    faceApiReady = (async () => {
      if (!global.faceapi) {
        const scriptSources = [
          "/vendor/face-api/dist/face-api.min.js",
          "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/dist/face-api.min.js"
        ];
        let loaded = false;
        let lastErr = null;
        for (const src of scriptSources) {
          try {
            await loadScriptOnce(src);
            loaded = Boolean(global.faceapi);
            if (loaded) break;
          } catch (err) {
            lastErr = err;
          }
        }
        if (!loaded) {
          throw lastErr || new Error("Face detection library unavailable.");
        }
      }
      const modelBases = [
        "/vendor/face-api/model/",
        "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/model/"
      ];
      let modelsLoaded = false;
      let modelErr = null;
      for (const modelBase of modelBases) {
        try {
          await Promise.all([
            faceapi.nets.tinyFaceDetector.loadFromUri(modelBase),
            faceapi.nets.faceLandmark68Net.loadFromUri(modelBase),
            faceapi.nets.faceRecognitionNet.loadFromUri(modelBase)
          ]);
          modelsLoaded = true;
          break;
        } catch (err) {
          modelErr = err;
        }
      }
      if (!modelsLoaded) {
        throw modelErr || new Error("Face detection models unavailable.");
      }
      return faceapi;
    })();
    return faceApiReady;
  }

  async function detectFacesOnCanvas(canvas) {
    let api;
    try {
      api = await loadFaceApi();
    } catch (err) {
      return { detections: [], error: err.message || "Face detection unavailable." };
    }
    for (const inputSize of FACE_INPUT_SIZES) {
      try {
        const detections = await api
          .detectAllFaces(canvas, new api.TinyFaceDetectorOptions({ inputSize, scoreThreshold: FACE_SCORE_THRESHOLD }))
          .withFaceLandmarks()
          .withFaceDescriptors();
        if (detections?.length) return { detections, error: null };
      } catch (_) { /* try next input size */ }
    }
    return { detections: [], error: null };
  }

  async function analyzeFrame(source, prevLandmarks = null) {
    const canvas =
      source instanceof HTMLCanvasElement ? source : captureFrame(source, true);
    const videoWidth = source instanceof HTMLVideoElement ? Number(source.videoWidth || 0) : canvas.width;
    const videoHeight = source instanceof HTMLVideoElement ? Number(source.videoHeight || 0) : canvas.height;

    const { detections, error: loadError } = await detectFacesOnCanvas(canvas);
    if (loadError) {
      return {
        ok: false,
        error: loadError,
        quality_score: 0,
        liveness_score: 0,
        canvas,
        embedding: [],
        detection_score: 0
      };
    }
    if (!detections?.length) {
      return {
        ok: false,
        error: "No face detected — move closer or improve lighting.",
        quality_score: 0,
        liveness_score: 0,
        canvas,
        embedding: [],
        detection_score: 0
      };
    }

    const detection = detections.sort(
      (a, b) =>
        b.detection.box.width * b.detection.box.height - a.detection.box.width * a.detection.box.height
    )[0];
    const box = detection.detection.box;
    const landmarks = detection.landmarks;
    const pts = landmarks.positions;
    const leftEye = pts[36];
    const rightEye = pts[45];
    const nose = pts[30];
    const mouth = pts[51];
    const eyeDist = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y);
    const faceWidth = box.width;
    const sharpness = Math.min(100, Math.round((eyeDist / Math.max(faceWidth, 1)) * 180));
    const centerScore = box.x > canvas.width * 0.12 && box.x + box.width < canvas.width * 0.88 ? 20 : 8;
    const sizeScore = box.width > canvas.width * 0.18 ? 25 : box.width > canvas.width * 0.1 ? 18 : 12;
    const featureScore = leftEye && rightEye && nose && mouth ? 25 : 12;
    const quality_score = Math.min(100, sharpness + centerScore + sizeScore + featureScore);

    let liveness_score = 20;
    let head_yaw = 0;
    let head_pitch = 0;
    let motion = 0;
    if (leftEye && rightEye && nose) {
      const midEyeX = (leftEye.x + rightEye.x) / 2;
      head_yaw = (nose.x - midEyeX) / Math.max(eyeDist, 1);
      const midEyeY = (leftEye.y + rightEye.y) / 2;
      head_pitch = (nose.y - midEyeY) / Math.max(eyeDist, 1);
    }
    if (prevLandmarks) {
      const prevPts = prevLandmarks.positions || [];
      const blinkDelta = Math.abs((pts[37]?.y || 0) - (pts[41]?.y || 0));
      const prevBlink = Math.abs((prevPts[37]?.y || 0) - (prevPts[41]?.y || 0));
      if (Math.abs(blinkDelta - prevBlink) > 2) liveness_score += 35;
      motion = Math.hypot(nose.x - (prevPts[30]?.x || nose.x), nose.y - (prevPts[30]?.y || nose.y));
      if (motion > 3) liveness_score += 25;
    }
    liveness_score = Math.min(100, liveness_score + Math.round(detection.detection.score * 20));

    const detection_score = detection.detection.score;
    const faceDetected = detection_score >= FACE_SCORE_THRESHOLD;
    const leftEyeOpen = Math.abs((pts[37]?.y || 0) - (pts[41]?.y || 0)) > 1.2;
    const rightEyeOpen = Math.abs((pts[43]?.y || 0) - (pts[47]?.y || 0)) > 1.2;
    const eyes_hidden = !(leftEyeOpen && rightEyeOpen);
    const face_covered = quality_score < 8 || featureScore === 0;
    const multiple_faces = detections.length > 1;
    const visibleVideo = videoWidth > 0 && videoHeight > 0;
    const hasFaceSignal =
      Boolean(detection.descriptor?.length) ||
      detection_score >= FACE_SCORE_THRESHOLD ||
      (quality_score >= 15 && visibleVideo);
    const ok =
      hasFaceSignal &&
      !multiple_faces &&
      !face_covered &&
      (faceDetected || quality_score >= 15);

    return {
      ok,
      quality_score,
      liveness_score,
      head_yaw,
      head_pitch,
      embedding: Array.from(detection.descriptor || []),
      landmarks: pts.map((p) => ({ x: p.x, y: p.y })),
      detection_score,
      low_light: quality_score < 30,
      eyes_hidden,
      face_covered,
      multiple_faces,
      canvas,
      capture_quality: {
        sharpness,
        lighting: quality_score >= 50 ? "good" : quality_score >= 30 ? "fair" : "poor",
        face_visibility: faceDetected ? "visible" : "none",
        motion_blur: motion > 8 ? "high" : "low",
        positioning: centerScore > 10 ? "centered" : "off-center"
      }
    };
  }

  function hasDetectableFace(analysis, videoEl) {
    if (!analysis) return false;
    if (analysis.embedding?.length) return true;
    if (Number(analysis.detection_score || 0) >= FACE_SCORE_THRESHOLD) return true;
    const vw = Number(videoEl?.videoWidth || analysis.canvas?.width || 0);
    const vh = Number(videoEl?.videoHeight || analysis.canvas?.height || 0);
    return Number(analysis.quality_score || 0) >= 15 && vw > 0 && vh > 0;
  }

  function deriveFallbackEmbedding(canvas) {
    const ctx = canvas.getContext("2d");
    const sample = ctx.getImageData(0, 0, Math.min(canvas.width, 160), Math.min(canvas.height, 120)).data;
    const vector = new Array(128).fill(0);
    for (let i = 0; i < sample.length && i < vector.length * 4; i += 4) {
      vector[Math.floor(i / 4) % 128] += (sample[i] + sample[i + 1] + sample[i + 2]) / (3 * 255);
    }
    const norm = Math.hypot(...vector) || 1;
    return vector.map((v) => v / norm);
  }

  function showUnavailableOverlay(options = {}) {
    const { onRetry, onSelectDevice, onDiagnostics, errorMessage } = options;
    const overlay = document.createElement("div");
    overlay.className = "imis-bio-camera-overlay imis-bio-camera-overlay--error";
    overlay.innerHTML = `
      <div class="imis-bio-camera-card">
        <h4>Camera Not Available</h4>
        <p class="imis-bio-camera-error">${esc(errorMessage || "Unable to access camera.")}</p>
        <p class="small-note">Live camera is required for biometric capture. File upload fallback is disabled for identity security.</p>
        <div class="imis-bio-camera-actions">
          <button type="button" class="ax-btn ax-btn--process" data-bio-cam-retry>Retry</button>
          <button type="button" class="ax-btn ax-btn--view" data-bio-cam-device>Select Device</button>
          <button type="button" class="ax-btn ax-btn--sm" data-bio-cam-diag>Run Diagnostics</button>
          <button type="button" class="ax-btn ax-btn--delete" data-bio-cam-close>Close</button>
        </div>
        <pre class="imis-bio-diag-output" hidden data-bio-diag-out></pre>
        <select class="imis-bio-device-select" hidden data-bio-device-select></select>
      </div>`;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector("[data-bio-cam-close]")?.addEventListener("click", close);
    overlay.querySelector("[data-bio-cam-retry]")?.addEventListener("click", () => {
      close();
      onRetry?.();
    });
    overlay.querySelector("[data-bio-cam-device]")?.addEventListener("click", async () => {
      const sel = overlay.querySelector("[data-bio-device-select]");
      const devices = await listVideoDevices();
      if (!sel || !devices.length) {
        alert("No video devices found.");
        return;
      }
      sel.innerHTML = devices.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || `Camera ${i + 1}`)}</option>`).join("");
      sel.hidden = false;
      sel.onchange = () => {
        persistDeviceId(sel.value);
        close();
        onSelectDevice?.(sel.value);
      };
    });
    overlay.querySelector("[data-bio-cam-diag]")?.addEventListener("click", async () => {
      const out = overlay.querySelector("[data-bio-diag-out]");
      const diag = await runDiagnostics();
      if (out) {
        out.hidden = false;
        out.textContent = JSON.stringify(diag, null, 2);
      }
      onDiagnostics?.(diag);
    });
    return overlay;
  }

  async function openCaptureSession(options = {}) {
    const title = options.title || "Biometric Capture";
    const livenessChallenge = options.livenessChallenge || "";
    const poseHint = options.poseHint || "";
    const enrollmentStep = options.enrollmentStep || null;
    const panelMode = options.panelMode !== false;
    const onFrame = options.onFrame;
    const onCapture = options.onCapture;
    const autoCapture = Boolean(options.autoCapture);
    const validateCapture = typeof options.validateCapture === "function" ? options.validateCapture : null;
    let deviceId = await resolveInitialDeviceId(options);
    let prevLandmarks = null;
    let rafId = null;
    let autoStableFrames = 0;
    let capturing = false;

    const overlay = document.createElement("div");
    overlay.className = panelMode
      ? "imis-bio-camera-overlay imis-bio-camera-overlay--panel"
      : "imis-bio-camera-overlay";
    overlay.innerHTML = `
      <div class="imis-bio-camera-card">
        <div class="imis-bio-camera-card__head">
          <h4 data-bio-title>${esc(title)}</h4>
        </div>
        ${livenessChallenge ? `<p class="imis-bio-liveness-challenge"><strong>Liveness:</strong> ${esc(livenessChallenge)}</p>` : ""}
        <p class="imis-bio-pose-hint" data-bio-pose-hint${poseHint ? "" : " hidden"}><strong>Pose:</strong> <span data-bio-pose-text>${esc(poseHint)}</span></p>
        ${
          enrollmentStep
            ? `<p class="imis-bio-camera-pose-guide imis-bio-camera-pose-guide--compact" data-bio-pose-guide hidden aria-hidden="true">
          <span class="imis-bio-camera-pose-guide__label" data-bio-step-label>${esc(enrollmentStep.label || "Front")}</span>
        </p>`
            : ""
        }
        <p class="small-note imis-bio-camera-status" data-bio-status>Initializing camera…</p>
        <select class="imis-bio-device-select" data-bio-device-picker hidden aria-label="Camera device"></select>
        <video class="imis-bio-camera-video imis-bio-camera-video--mirror" autoplay playsinline muted data-bio-video></video>
        <div class="imis-bio-quality-bar"><span data-bio-quality>Quality: —</span><span data-bio-liveness>Liveness: —</span></div>
        <div class="imis-bio-camera-actions">
          <button type="button" class="ax-btn ax-btn--sm imis-bio-camera-back" data-bio-close><i class="fa fa-arrow-left"></i> Back</button>
          <button type="button" class="ax-btn ax-btn--save" data-bio-capture>Capture Photo</button>
          <button type="button" class="ax-btn ax-btn--view" data-bio-switch>Switch Camera</button>
          <button type="button" class="ax-btn ax-btn--delete" data-bio-close>Close</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const video = overlay.querySelector("[data-bio-video]");
    const statusEl = overlay.querySelector("[data-bio-status]");
    const qualityEl = overlay.querySelector("[data-bio-quality]");
    const livenessEl = overlay.querySelector("[data-bio-liveness]");
    const captureBtn = overlay.querySelector("[data-bio-capture]");
    const devicePicker = overlay.querySelector("[data-bio-device-picker]");
    const stepLabelEl = overlay.querySelector("[data-bio-step-label]");

    const teardown = () => {
      if (rafId) cancelAnimationFrame(rafId);
      stopStream();
      overlay.remove();
    };

    overlay.querySelectorAll("[data-bio-close]").forEach((btn) => {
      btn.addEventListener("click", teardown);
    });

    async function performCapture(closeAfter = true) {
      if (capturing || !video?.videoWidth) return false;
      capturing = true;
      if (captureBtn) captureBtn.disabled = true;

      const canvas = captureFrame(video, true);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));

      let analysis;
      try {
        analysis = await analyzeFrame(canvas, prevLandmarks);
        overlay.__lastAnalysis = analysis;
      } catch (_) {
        analysis = overlay.__lastAnalysis || { ok: false, quality_score: 0, embedding: [], canvas };
      }

      if (!hasDetectableFace(analysis, video)) {
        try {
          const retryAnalysis = await analyzeFrame(canvas, prevLandmarks);
          if (hasDetectableFace(retryAnalysis, video)) analysis = retryAnalysis;
        } catch (_) { /* keep prior analysis */ }
      }

      let captureAnalysis = { ...analysis, blob, canvas };
      if (!hasDetectableFace(captureAnalysis, video)) {
        const fallbackMsg =
          captureAnalysis.error && /face-api|face detection|models unavailable/i.test(captureAnalysis.error)
            ? "Face detection is unavailable (library not loaded). You can still capture a photo, but re-capture with good lighting is recommended before clock-in."
            : captureAnalysis.error ||
              "Face could not be verified automatically. Capture this photo anyway? You can complete a clearer scan later.";
        if (!window.confirm(fallbackMsg)) {
          capturing = false;
          if (captureBtn) captureBtn.disabled = false;
          return false;
        }
        captureAnalysis = {
          ...captureAnalysis,
          embedding: deriveFallbackEmbedding(canvas),
          ok: false,
          quality_score: Number(captureAnalysis.quality_score || 0),
          liveness_score: Number(captureAnalysis.liveness_score || 15),
          face_detection_unavailable: Boolean(captureAnalysis.error)
        };
      }

      if (!captureAnalysis.ok && hasDetectableFace(captureAnalysis, video)) {
        const lowMsg = captureAnalysis.low_light
          ? `Lighting or camera quality is low (${captureAnalysis.quality_score}%). Capture anyway? You can complete a clearer scan later when editing.`
          : captureAnalysis.eyes_hidden
            ? `Eyes may be partially hidden (quality ${captureAnalysis.quality_score}%). Capture anyway?`
            : `Face quality is low (${captureAnalysis.quality_score}%). Capture anyway?`;
        if (!window.confirm(lowMsg)) {
          capturing = false;
          if (captureBtn) captureBtn.disabled = false;
          return false;
        }
      }

      const result = await onCapture?.(captureAnalysis);
      capturing = false;
      if (captureBtn) captureBtn.disabled = false;
      if (result !== false) teardown();
      return true;
    }

    const tick = async () => {
      if (!video?.videoWidth) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      try {
        const analysis = await analyzeFrame(video, prevLandmarks);
        prevLandmarks = analysis.landmarks ? { positions: analysis.landmarks.map((p) => ({ x: p.x, y: p.y })) } : prevLandmarks;
        qualityEl.textContent = `Quality: ${analysis.quality_score || 0}%`;
        livenessEl.textContent = `Liveness: ${analysis.liveness_score || 0}%`;
        if (statusEl) {
          const stepPrefix = stepLabelEl?.textContent ? `${stepLabelEl.textContent}: ` : "";
          if (analysis.error && /face-api|face detection|models unavailable/i.test(analysis.error)) {
            statusEl.textContent = `${stepPrefix}Camera active — face detection loading… (capture still works)`;
          } else {
            statusEl.textContent = analysis.ok
              ? autoCapture
                ? `${stepPrefix}Face detected — hold steady for auto-capture`
                : `${stepPrefix}Face detected — hold steady`
              : analysis.error || `${stepPrefix}Adjust lighting and position`;
          }
        }
        onFrame?.(analysis, video);
        overlay.__lastAnalysis = analysis;

        if (autoCapture && validateCapture && !capturing) {
          if (validateCapture(analysis)) {
            autoStableFrames += 1;
            if (autoStableFrames >= 10) {
              autoStableFrames = 0;
              await performCapture(options.keepOpenOnCapture === true ? false : true);
            }
          } else {
            autoStableFrames = 0;
          }
        }
      } catch (_) { /* frame skip */ }
      rafId = requestAnimationFrame(tick);
    };

    async function setupDevicePicker(devices) {
      if (!devicePicker || devices.length < 2) {
        if (devicePicker) devicePicker.hidden = true;
        return;
      }
      devicePicker.hidden = false;
      devicePicker.innerHTML = devices
        .map(
          (d, i) =>
            `<option value="${esc(d.deviceId)}"${d.deviceId === deviceId ? " selected" : ""}>${esc(d.label || `Camera ${i + 1}`)}</option>`
        )
        .join("");
      devicePicker.onchange = async () => {
        deviceId = devicePicker.value;
        persistDeviceId(deviceId);
        stopStream();
        await boot(deviceId, { skipEnumerate: true });
      };
    }

    const boot = async (devId, bootOpts = {}) => {
      try {
        if (!bootOpts.skipEnumerate) {
          let devices = [];
          try {
            devices = await listVideoDevices();
          } catch (_) { /* ignore */ }
          if (!devId && devices.length >= 2) {
            const pick = pickUserFacingDevice(devices);
            devId = pick?.deviceId || devices[0]?.deviceId || null;
          }
          if (devId) persistDeviceId(devId);
          deviceId = devId;
          await setupDevicePicker(devices);
        }
        if (statusEl) statusEl.textContent = "Starting camera…";
        const stream = await startCamera({ deviceId: devId });
        video.srcObject = stream;
        await video.play();
        if (statusEl) statusEl.textContent = "Camera active";
        rafId = requestAnimationFrame(tick);
      } catch (err) {
        teardown();
        showUnavailableOverlay({
          errorMessage: err.message || "Permission denied",
          onRetry: () => openCaptureSession(options),
          onSelectDevice: (id) => openCaptureSession({ ...options, deviceId: id }),
          onDiagnostics: () => {}
        });
      }
    };

    captureBtn?.addEventListener("click", () => {
      void performCapture(options.keepOpenOnCapture !== true);
    });

    overlay.querySelector("[data-bio-switch]")?.addEventListener("click", async () => {
      const devices = await listVideoDevices();
      if (devices.length < 2) {
        alert("Only one camera available.");
        return;
      }
      const idx = devices.findIndex((d) => d.deviceId === deviceId);
      const next = devices[(idx + 1) % devices.length];
      deviceId = next.deviceId;
      persistDeviceId(deviceId);
      if (devicePicker) {
        devicePicker.value = deviceId;
        devicePicker.hidden = false;
      }
      stopStream();
      await boot(deviceId, { skipEnumerate: true });
    });

    overlay.updateStep = (nextTitle, nextHint, nextStep) => {
      const titleEl = overlay.querySelector("[data-bio-title]");
      if (titleEl) titleEl.textContent = nextTitle;
      const poseHintEl = overlay.querySelector("[data-bio-pose-hint]");
      const poseText = overlay.querySelector("[data-bio-pose-text]");
      if (poseText) poseText.textContent = nextHint || "";
      if (poseHintEl) poseHintEl.hidden = !nextHint;
      const guide = overlay.querySelector("[data-bio-pose-guide]");
      if (guide && nextStep?.key) {
        guide.className = "imis-bio-camera-pose-guide imis-bio-camera-pose-guide--compact";
        const lbl = guide.querySelector("[data-bio-step-label]");
        if (lbl) lbl.textContent = nextStep.label || nextStep.key;
      }
      autoStableFrames = 0;
    };

    await boot(deviceId);
    return { overlay, teardown, updateStep: overlay.updateStep };
  }

  function openSimpleCapture(options = {}) {
    return openCaptureSession({
      title: options.title || "Capture Photo",
      onCapture: async (result) => {
        if (result.blob && options.onPhoto) {
          const file = new File([result.blob], `capture-${Date.now()}.jpg`, { type: "image/jpeg" });
          await options.onPhoto(file, result);
        }
      }
    });
  }

  global.IMIS_BIOMETRIC_CAMERA = {
    DEFAULT_CONSTRAINTS,
    DEVICE_STORAGE_KEY,
    browserInfo,
    checkPermissions,
    listVideoDevices,
    pickUserFacingDevice,
    resolveInitialDeviceId,
    persistDeviceId,
    runDiagnostics,
    startCamera,
    stopStream,
    captureFrame,
    analyzeFrame,
    analyzeCanvas: analyzeFrame,
    hasDetectedFace: hasDetectableFace,
    hasDetectableFace,
    deriveFallbackEmbedding,
    loadFaceApi,
    openCaptureSession,
    openSimpleCapture,
    showUnavailableOverlay
  };

  if (typeof document !== "undefined") {
    const onDashboard = /\/dashboard\.html$/i.test(String(location.pathname || ""));
    if (!onDashboard) {
      const prewarm = () => {
        void loadFaceApi().catch(() => {});
      };
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", prewarm, { once: true });
      } else {
        prewarm();
      }
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
