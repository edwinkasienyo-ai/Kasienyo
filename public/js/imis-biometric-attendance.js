/**
 * IMIS Biometric Staff Attendance — username + face-verified clock in/out (rev357).
 */
(function (global) {
  const API = "/api/biometric";
  const SWF_API = "/api/staff-workforce";

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function isSsdRole() {
    const role = String(global.portalContext?.role || global.normalizeRoleKey?.(global.portalContext?.role) || "").toUpperCase();
    return ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"].includes(role);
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

  async function swfApi(path, options = {}) {
    if (typeof request === "function") return request(`${SWF_API}${path}`, options);
    const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
    const res = await fetch(`${SWF_API}${path}`, {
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

  function photoHtml(url, name) {
    if (!url) {
      return `<div class="imis-bio-daily-clock__avatar imis-bio-daily-clock__avatar--empty" aria-hidden="true">${esc(String(name || "?").charAt(0))}</div>`;
    }
    return `<img class="imis-bio-daily-clock__avatar" src="${esc(url)}" alt="${esc(name || "Staff photo")}" />`;
  }

  function renderDailyClockPanel(host, options = {}) {
    const category = options.category || "Teacher";
    const title = options.title || `${category} Daily Clock-In & Clock-Out`;
    host.innerHTML = `
      <section class="imis-bio-attendance imis-bio-daily-clock submodule-section-gold">
        <h3>${esc(title)}</h3>
        <p class="small-note">Enter your portal username, confirm your photo, then clock in or out only within the scheduled times set under Clock In Clock Out Management.</p>
        <div class="imis-bio-daily-clock__form">
          <label class="imis-bio-daily-clock__user">Username
            <input id="imisBioDailyUsername" type="text" autocomplete="username" placeholder="Portal username or staff ID" />
          </label>
          <button type="button" class="ax-btn ax-btn--process" id="imisBioDailyVerifyUser">Verify</button>
        </div>
        <div id="imisBioDailyUserStatus" class="small-note imis-bio-daily-clock__status" hidden></div>
        <div id="imisBioDailyIdentity" class="imis-bio-daily-clock__identity" hidden></div>
        <div id="imisBioDailyActions" class="imis-bio-daily-clock__actions" hidden></div>
        <div id="imisBioDailyFaceMount" class="imis-bio-daily-clock__face" hidden></div>
        <div id="imisBioDailyResult" class="imis-bio-clock-result" hidden></div>
        ${
          isSsdRole()
            ? `<section class="tt-ssd-demo-panel submodule-section-gold" style="margin-top:1rem">
          <h4>Demo — Super System Developer</h4>
          <p class="small-note">Try username <strong>ssd</strong> or <strong>demo</strong>, press Verify, then complete face capture within the scheduled window.</p>
        </section>`
            : ""
        }
      </section>`;

    let verifiedUser = null;
    let windowStatus = null;
    const usernameEl = host.querySelector("#imisBioDailyUsername");
    const statusEl = host.querySelector("#imisBioDailyUserStatus");
    const identityEl = host.querySelector("#imisBioDailyIdentity");
    const actionsEl = host.querySelector("#imisBioDailyActions");
    const faceMount = host.querySelector("#imisBioDailyFaceMount");
    const resultEl = host.querySelector("#imisBioDailyResult");

    const resetSession = () => {
      verifiedUser = null;
      windowStatus = null;
      if (identityEl) {
        identityEl.hidden = true;
        identityEl.innerHTML = "";
      }
      if (actionsEl) {
        actionsEl.hidden = true;
        actionsEl.innerHTML = "";
      }
      if (faceMount) {
        faceMount.hidden = true;
        faceMount.innerHTML = "";
      }
      if (resultEl) resultEl.hidden = true;
    };

    async function loadWindowStatus() {
      if (!verifiedUser) return null;
      const staffId = verifiedUser.staff_number || usernameEl?.value?.trim();
      const qs = new URLSearchParams({ category, staff_id: staffId || "" });
      try {
        windowStatus = await swfApi(`/clock-window?${qs.toString()}`);
        return windowStatus;
      } catch (e) {
        windowStatus = null;
        return null;
      }
    }

    function renderIdentityAndActions() {
      if (!verifiedUser || !identityEl || !actionsEl) return;
      const now = new Date();
      const dateStr = now.toLocaleDateString(undefined, { weekday: "short", year: "numeric", month: "short", day: "numeric" });
      const timeStr = now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      const instName =
        global.portalContext?.institution_name ||
        global.portalContext?.institution_display_name ||
        verifiedUser.institution_name ||
        "—";
      identityEl.hidden = false;
      identityEl.innerHTML = `
        <div class="imis-bio-daily-clock__identity-card">
          ${photoHtml(verifiedUser.photo_url, verifiedUser.full_name)}
          <div>
            <p><strong>${esc(verifiedUser.full_name)}</strong></p>
            <p class="small-note">Staff ID: ${esc(verifiedUser.staff_number || "—")} · Role: ${esc(verifiedUser.category || verifiedUser.role || category)}</p>
            <p class="small-note">Department: ${esc(verifiedUser.department || "—")} · Institution: ${esc(instName)}</p>
            <p class="small-note">Date: ${esc(dateStr)} · Time: ${esc(timeStr)}</p>
            <p class="small-note">Username: ${esc(verifiedUser.username || usernameEl?.value?.trim() || "—")} · Face enrolled: ${verifiedUser.face_enrolled ? "Yes" : "No"}</p>
          </div>
        </div>`;

      const sched = windowStatus?.schedule;
      const scheduleNote = sched
        ? `Schedule: In ${esc(sched.time_in)} (+${esc(sched.time_in_grace_minutes || 0)}m grace) · Out ${esc(sched.time_out)} · Server ${esc(windowStatus?.server_time_display || windowStatus?.server_time || "—")}`
        : "Loading schedule…";

      let actionsHtml = `<p class="small-note">${scheduleNote}</p>`;
      if (windowStatus?.clock_in_allowed) {
        actionsHtml += `<button type="button" class="ax-btn ax-btn--save" id="imisBioClockInBtn">Clock In (face verify)</button>`;
      } else if (windowStatus?.has_clock_in && !windowStatus?.has_clock_out && !windowStatus?.clock_out_allowed) {
        actionsHtml += `<p class="small-note imis-bio-window-closed">${esc(windowStatus.clock_out_reason || "Clock-out is not open yet.")}</p>`;
      } else if (!windowStatus?.has_clock_in) {
        actionsHtml += `<p class="small-note imis-bio-window-closed">${esc(windowStatus?.clock_in_reason || "Clock-in is not available right now.")}</p>`;
      }

      if (windowStatus?.clock_out_allowed) {
        actionsHtml += `<button type="button" class="ax-btn ax-btn--process" id="imisBioClockOutBtn">Clock Out (face verify)</button>`;
      } else if (windowStatus?.has_clock_in && !windowStatus?.has_clock_out) {
        actionsHtml += `<p class="small-note imis-bio-window-closed">${esc(windowStatus?.clock_out_reason || "Clock-out is not open yet.")}</p>`;
      }

      if (windowStatus?.has_clock_out) {
        actionsHtml += `<p class="small-note">Today's session complete · In: ${esc(windowStatus.clock_in_time || "—")} · Out: ${esc(windowStatus.clock_out_time || "—")}</p>`;
      }

      actionsEl.hidden = false;
      actionsEl.innerHTML = actionsHtml;

      host.querySelector("#imisBioClockInBtn")?.addEventListener("click", () => openFaceVerification("clock_in"));
      host.querySelector("#imisBioClockOutBtn")?.addEventListener("click", () => openFaceVerification("clock_out"));
    }

    host.querySelector("#imisBioDailyVerifyUser")?.addEventListener("click", async () => {
      const username = usernameEl?.value?.trim();
      if (!username) return alert("Enter username first.");
      resetSession();
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.textContent = "Verifying username…";
      }
      const t0 = performance.now();
      try {
        const lookup = await bioApi("/attendance/lookup", {
          method: "POST",
          body: JSON.stringify({ username, staff_category: category })
        });
        const elapsed = Math.round(performance.now() - t0);
        verifiedUser = lookup;
        if (statusEl) {
          statusEl.innerHTML = `Identity matched in ${elapsed}ms. Confirm your photo below, then choose Clock In or Clock Out when the window is open.`;
        }
        if (!lookup.face_enrolled && !lookup.demo) {
          alert("Face not enrolled. Complete biometric enrollment under Users Profile & Bio Data first.");
          resetSession();
          return;
        }
        await loadWindowStatus();
        renderIdentityAndActions();
      } catch (e) {
        if (statusEl) statusEl.textContent = e.message || "Username verification failed.";
        alert(e.message || "Username not found in the system.");
      }
    });

    async function openFaceVerification(eventType) {
      if (!verifiedUser) return alert("Verify username first.");
      if (eventType === "clock_in" && !windowStatus?.clock_in_allowed) {
        return alert(windowStatus?.clock_in_reason || "Clock-in is not available right now.");
      }
      if (eventType === "clock_out" && !windowStatus?.clock_out_allowed) {
        return alert(windowStatus?.clock_out_reason || "Clock-out is not available right now. Early checkout is not permitted.");
      }

      const camera = global.IMIS_BIOMETRIC_CAMERA;
      const verify = global.IMIS_BIOMETRIC_VERIFICATION;
      if (!camera || !verify) return alert("Biometric camera modules not loaded. Hard-refresh the dashboard.");

      if (faceMount) {
        faceMount.hidden = false;
        faceMount.innerHTML = `<p class="small-note">Opening camera for face verification…</p>`;
      }

      const t0 = performance.now();
      try {
        let gps = {};
        let livenessChallenge = "";
        try {
          const challengeResp = await bioApi("/liveness/challenge");
          livenessChallenge = challengeResp.challenge || "";
        } catch (_) {
          /* optional */
        }
        if (navigator.geolocation) {
          try {
            gps = await new Promise((resolve) => {
              navigator.geolocation.getCurrentPosition(
                (p) => resolve({ gps_lat: p.coords.latitude, gps_lng: p.coords.longitude }),
                () => resolve({}),
                { timeout: 3000 }
              );
            });
          } catch (_) {
            /* optional */
          }
        }

        await camera.openCaptureSession({
          title: eventType === "clock_out" ? "Face Verification — Clock Out" : "Face Verification — Clock In",
          livenessChallenge,
          onCapture: async (analysis) => {
            const payload = {
              staff_number: verifiedUser?.staff_number || usernameEl?.value?.trim(),
              username: verifiedUser?.username || usernameEl?.value?.trim(),
              profile_id: verifiedUser?.profile_id,
              staff_category: category,
              event_type: eventType,
              demo: Boolean(verifiedUser?.demo),
              full_name: verifiedUser?.full_name,
              embedding: analysis.embedding,
              quality_score: analysis.quality_score,
              liveness_score: analysis.liveness_score,
              browser: navigator.userAgent,
              device_name: "Web Browser",
              device_id: verify.deviceFingerprint?.(),
              ...gps
            };
            const result = await bioApi("/attendance/clock", { method: "POST", body: JSON.stringify(payload) });
            const elapsed = Math.round(performance.now() - t0);
            const p = result.profile || verifiedUser || {};
            const label = eventType === "clock_out" ? "Time out" : "Time in";
            if (resultEl) {
              resultEl.hidden = false;
              resultEl.innerHTML = `
                <div class="imis-bio-success-card">
                  <h5>Verified Successfully</h5>
                  ${photoHtml(verifiedUser?.photo_url, p.full_name)}
                  <p><strong>${esc(p.full_name || "Staff")}</strong></p>
                  <p>Username: ${esc(verifiedUser?.username || usernameEl?.value?.trim() || "—")}</p>
                  <p>Category: ${esc(p.role || verifiedUser?.category || category)}</p>
                  <p>${label}: <strong>${esc(result.clock_time || "—")}</strong></p>
                  <p>Staff #: ${esc(p.staff_number || verifiedUser?.staff_number || "—")}</p>
                  <p class="small-note">Saved to Attendance Database · Verified in ${elapsed}ms</p>
                </div>`;
            }
            if (faceMount) faceMount.innerHTML = `<p class="small-note imis-bio-success-inline">Face matched — attendance recorded with millisecond precision.</p>`;
            await loadWindowStatus();
            renderIdentityAndActions();
          }
        });
      } catch (e) {
        if (faceMount) faceMount.innerHTML = `<p class="small-note error">${esc(e.message || "Face verification failed.")}</p>`;
        alert(e.message || "Face verification failed.");
      }
    }
  }

  function renderClockPanel(host, options = {}) {
    renderDailyClockPanel(host, options);
  }

  global.IMIS_BIOMETRIC_ATTENDANCE = { renderClockPanel, renderDailyClockPanel, bioApi };
})(typeof window !== "undefined" ? window : globalThis);
