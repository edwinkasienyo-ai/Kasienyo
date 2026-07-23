/**
 * IMIS Face Verification — identity match with MFA hooks (rev355).
 */
(function (global) {
  const API = "/api/biometric";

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

  function deviceFingerprint() {
    const nav = navigator;
    const raw = [nav.userAgent, nav.language, nav.platform, screen.width, screen.height, screen.colorDepth].join("|");
    let hash = 0;
    for (let i = 0; i < raw.length; i += 1) hash = (hash << 5) - hash + raw.charCodeAt(i);
    return `fp-${Math.abs(hash)}`;
  }

  async function verifyIdentity(options = {}) {
    const camera = global.IMIS_BIOMETRIC_CAMERA;
    if (!camera) throw new Error("Biometric camera engine not loaded.");

    return new Promise((resolve, reject) => {
      camera.openCaptureSession({
        title: options.title || "Verify Identity",
        onCapture: async (analysis) => {
          try {
            const payload = {
              embedding: analysis.embedding,
              quality_score: analysis.quality_score,
              liveness_score: analysis.liveness_score,
              verification_type: options.verification_type || "profile",
              staff_number: options.staff_number || null,
              username: options.username || null,
              person_type: options.person_type || null,
              person_id: options.person_id || null,
              profile_id: options.profile_id || null,
              device_id: options.device_id || deviceFingerprint(),
              browser_fingerprint: deviceFingerprint(),
              gps_lat: options.gps_lat,
              gps_lng: options.gps_lng,
              mfa_passed: options.mfa_passed || false,
              mfa_method: options.mfa_method || null
            };
            const result = await bioApi("/verify", { method: "POST", body: JSON.stringify(payload) });
            if (result.mfa_required && !result.verified) {
              const mfa = await promptMfa(result, options);
              if (mfa) {
                const retry = await bioApi("/verify", {
                  method: "POST",
                  body: JSON.stringify({ ...payload, mfa_passed: true, mfa_method: mfa.method, ...mfa.fields })
                });
                resolve(retry);
                return;
              }
            }
            resolve(result);
          } catch (e) {
            reject(e);
          }
        }
      });
    });
  }

  async function promptMfa(result, options = {}) {
    const methods = ["face_username", "face_staff_number", "face_otp", "face_pin"];
    const choice = window.prompt(
      `Secondary verification required (confidence ${result.confidence_score}). Enter method: ${methods.join(", ")}`,
      "face_staff_number"
    );
    if (!choice || !methods.includes(choice)) return null;
    const fields = {};
    if (choice === "face_username") fields.username = window.prompt("Enter username:") || options.username;
    if (choice === "face_staff_number") fields.staff_number = window.prompt("Enter staff number:") || options.staff_number;
    if (choice === "face_otp") fields.otp_code = window.prompt("Enter OTP code:");
    if (choice === "face_pin") fields.pin_code = window.prompt("Enter PIN:");
    return { method: choice, fields };
  }

  global.IMIS_BIOMETRIC_VERIFICATION = {
    verifyIdentity,
    deviceFingerprint,
    bioApi
  };
})(typeof window !== "undefined" ? window : globalThis);
