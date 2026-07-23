(function lessonReminderPanel(global) {
  "use strict";

  const API = "/api/lesson-reminders";
  let formOptions = null;

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function tomorrowIso() {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  }

  async function request(path, options = {}) {
    if (typeof global.request === "function") {
      return global.request(path, options);
    }
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText || "Request failed");
    return data;
  }

  function fillSelect(selectEl, items, { valueKey = "value", labelKey = "label", placeholder = "Select…" } = {}) {
    if (!selectEl) return;
    const current = selectEl.value;
    selectEl.innerHTML = `<option value="">${esc(placeholder)}</option>`;
    (items || []).forEach((item) => {
      const value = typeof item === "object" ? item[valueKey] : item;
      const label = typeof item === "object" ? item[labelKey] : item;
      const opt = document.createElement("option");
      opt.value = String(value ?? "");
      opt.textContent = String(label ?? value ?? "");
      selectEl.appendChild(opt);
    });
    if (current) selectEl.value = current;
  }

  function readManualPayload(root) {
    return {
      teacher_profile_id: Number(root.querySelector("#lrManualTeacher")?.value || 0),
      grade: root.querySelector("#lrManualGrade")?.value || "",
      stream: root.querySelector("#lrManualStream")?.value || "",
      learning_area: root.querySelector("#lrManualLearningArea")?.value || "",
      start_time: root.querySelector("#lrManualStartTime")?.value || "",
      end_time: root.querySelector("#lrManualEndTime")?.value || "",
      lesson_date: root.querySelector("#lrManualLessonDate")?.value || tomorrowIso(),
      channels: {
        sms: root.querySelector("#lrManualChannelSms")?.checked !== false,
        email: root.querySelector("#lrManualChannelEmail")?.checked !== false
      }
    };
  }

  function switchMode(root, mode) {
    root.querySelectorAll("[data-lr-mode-tab]").forEach((btn) => {
      btn.classList.toggle("lr-mode-tab--active", btn.dataset.lrModeTab === mode);
    });
    root.querySelector("#lrAutoPanel")?.classList.toggle("lr-mode-panel--hidden", mode !== "auto");
    root.querySelector("#lrManualPanel")?.classList.toggle("lr-mode-panel--hidden", mode !== "manual");
  }

  function bindActions(root) {
    root.querySelectorAll("[data-lr-mode-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchMode(root, btn.dataset.lrModeTab));
    });
    root.querySelector("#lrRefreshPreview")?.addEventListener("click", () => loadPreview(root));
    root.querySelector("#lrSendNow")?.addEventListener("click", () => sendAutoNow(root));
    root.querySelector("#lrSaveSettings")?.addEventListener("click", () => saveSettings(root));
    root.querySelector("#lrRefreshLogs")?.addEventListener("click", () => loadLogs(root));
    root.querySelector("#lrManualTeacher")?.addEventListener("change", () => onManualTeacherChange(root));
    root.querySelector("#lrManualTimetableSlot")?.addEventListener("change", () => applyTimetableSlot(root));
    root.querySelector("#lrManualPreviewBtn")?.addEventListener("click", () => loadManualPreview(root));
    root.querySelector("#lrManualSendBtn")?.addEventListener("click", () => sendManual(root));
    ["#lrManualGrade", "#lrManualStream", "#lrManualLearningArea", "#lrManualStartTime", "#lrManualEndTime", "#lrManualLessonDate"].forEach(
      (sel) => root.querySelector(sel)?.addEventListener("change", () => loadManualPreview(root))
    );
  }

  async function loadFormOptions(root) {
    formOptions = await request(`${API}/form-options`);
    fillSelect(
      root.querySelector("#lrManualTeacher"),
      (formOptions.teachers || []).map((row) => ({
        value: row.id,
        label: `${row.full_name} (${row.category || "Teacher"})`
      })),
      { placeholder: "Select teacher…" }
    );
    fillSelect(root.querySelector("#lrManualGrade"), (formOptions.grades || []).map((g) => ({ value: g, label: g })), {
      placeholder: "Select grade…"
    });
    fillSelect(root.querySelector("#lrManualStream"), (formOptions.streams || []).map((s) => ({ value: s, label: s })), {
      placeholder: "Select stream (optional)…"
    });
    fillSelect(
      root.querySelector("#lrManualLearningArea"),
      (formOptions.learning_areas || []).map((la) => ({ value: la, label: la })),
      { placeholder: "Select learning area…" }
    );
    const timeSelect = root.querySelector("#lrManualTimeSlot");
    fillSelect(
      timeSelect,
      (formOptions.time_slots || []).map((slot) => ({ value: slot.label, label: slot.label })),
      { placeholder: "Quick pick lesson time…" }
    );
    timeSelect?.addEventListener("change", () => {
      const label = timeSelect.value;
      const slot = (formOptions.time_slots || []).find((row) => row.label === label);
      if (!slot) return;
      const startEl = root.querySelector("#lrManualStartTime");
      const endEl = root.querySelector("#lrManualEndTime");
      if (startEl) startEl.value = slot.start_time || "";
      if (endEl) endEl.value = slot.end_time || "";
      loadManualPreview(root);
    });
    const dateEl = root.querySelector("#lrManualLessonDate");
    if (dateEl && !dateEl.value) dateEl.value = tomorrowIso();
  }

  async function onManualTeacherChange(root) {
    const teacherId = Number(root.querySelector("#lrManualTeacher")?.value || 0);
    const slotSelect = root.querySelector("#lrManualTimetableSlot");
    fillSelect(slotSelect, [], { placeholder: "Load from timetable (optional)…" });
    if (!teacherId) return;
    const teacher = (formOptions?.teachers || []).find((row) => Number(row.id) === teacherId);
    if (teacher?.learning_area) {
      const laEl = root.querySelector("#lrManualLearningArea");
      if (laEl && !laEl.value) laEl.value = teacher.learning_area;
    }
    try {
      const res = await request(`${API}/teacher-slots?teacher_profile_id=${teacherId}`);
      fillSelect(
        slotSelect,
        (res.slots || []).map((slot, index) => ({
          value: String(index),
          label: `${slot.day_of_week} · ${slot.grade}${slot.stream ? ` ${slot.stream}` : ""} · ${slot.learning_area} · ${slot.time_range}`
        })),
        { placeholder: "Load from timetable (optional)…" }
      );
      root.__lrTeacherSlots = res.slots || [];
    } catch (_) {
      root.__lrTeacherSlots = [];
    }
    await loadManualPreview(root);
  }

  function applyTimetableSlot(root) {
    const index = Number(root.querySelector("#lrManualTimetableSlot")?.value);
    const slot = Array.isArray(root.__lrTeacherSlots) ? root.__lrTeacherSlots[index] : null;
    if (!slot) return;
    const set = (id, value) => {
      const el = root.querySelector(id);
      if (el && value) el.value = value;
    };
    set("#lrManualGrade", slot.grade);
    set("#lrManualStream", slot.stream);
    set("#lrManualLearningArea", slot.learning_area);
    set("#lrManualStartTime", slot.start_time);
    set("#lrManualEndTime", slot.end_time);
    loadManualPreview(root);
  }

  async function loadSettings(root) {
    const status = root.querySelector("#lrAutoStatus");
    try {
      const res = await request(`${API}/settings`);
      const settings = res.settings || {};
      root.querySelector("#lrEnabled").checked = Boolean(settings.enabled);
      root.querySelector("#lrSendTime").value = String(settings.send_time || "17:00:00").slice(0, 5);
      root.querySelector("#lrChannelSms").checked = settings.channels?.sms !== false;
      root.querySelector("#lrChannelEmail").checked = settings.channels?.email !== false;
      if (status) {
        status.textContent = settings.last_run_date
          ? `Last auto-run: ${settings.last_run_date}`
          : "Scheduler not run yet.";
      }
    } catch (error) {
      if (status) status.textContent = error.message;
    }
  }

  async function saveSettings(root) {
    const status = root.querySelector("#lrAutoStatus");
    try {
      const body = {
        enabled: root.querySelector("#lrEnabled").checked,
        send_time: `${root.querySelector("#lrSendTime").value || "17:00"}:00`,
        channels: {
          sms: root.querySelector("#lrChannelSms").checked,
          email: root.querySelector("#lrChannelEmail").checked
        }
      };
      await request(`${API}/settings`, { method: "PUT", body });
      if (status) status.textContent = "Auto settings saved.";
      await loadSettings(root);
    } catch (error) {
      if (status) status.textContent = error.message;
    }
  }

  async function loadPreview(root) {
    const mount = root.querySelector("#lrPreviewMount");
    if (!mount) return;
    mount.innerHTML = '<p class="small-note">Loading preview…</p>';
    try {
      const preview = await request(`${API}/preview`);
      if (!preview.messages?.length) {
        mount.innerHTML = `<p class="small-note">No lessons scheduled for ${esc(preview.day_of_week)} (${esc(preview.lesson_date)}).</p>`;
        return;
      }
      mount.innerHTML = preview.messages
        .map(
          (row) => `
        <article class="lr-preview-card">
          <header><strong>${esc(row.teacher_name)}</strong> <span class="small-note">${esc(row.teacher_role || "Teacher")} · ${row.lesson_count} lesson(s)</span></header>
          <p class="small-note">SMS: ${esc(row.sms_preview || "")}</p>
          <pre class="lr-preview-body">${esc(row.message_body || "")}</pre>
        </article>`
        )
        .join("");
    } catch (error) {
      mount.innerHTML = `<p class="small-note">${esc(error.message)}</p>`;
    }
  }

  async function sendAutoNow(root) {
    const status = root.querySelector("#lrAutoStatus");
    if (!global.confirm("Send tomorrow's lesson reminders now to all teachers with timetable entries?")) return;
    try {
      const res = await request(`${API}/send-now`, { method: "POST", body: {} });
      if (status) status.textContent = `Auto send complete — sent ${res.sent || 0}, failed ${res.failed || 0}.`;
      await loadLogs(root);
    } catch (error) {
      if (status) status.textContent = error.message;
    }
  }

  async function loadManualPreview(root) {
    const mount = root.querySelector("#lrManualPreviewMount");
    const status = root.querySelector("#lrManualStatus");
    if (!mount) return;
    const payload = readManualPayload(root);
    if (!payload.teacher_profile_id) {
      mount.innerHTML = '<p class="small-note">Select a teacher to preview the reminder message.</p>';
      return;
    }
    mount.innerHTML = '<p class="small-note">Building preview…</p>';
    try {
      const preview = await request(`${API}/preview-manual`, { method: "POST", body: payload });
      mount.innerHTML = `
        <article class="lr-preview-card lr-preview-card--manual">
          <header>
            <strong>${esc(preview.teacher_name)}</strong>
            <span class="small-note">${esc(preview.teacher_role || "Teacher")}</span>
          </header>
          <p class="small-note">To: ${esc(preview.email || "no email")} · ${esc(preview.phone || "no phone")}</p>
          <p class="small-note">SMS: ${esc(preview.sms_preview || "")}</p>
          <pre class="lr-preview-body">${esc(preview.message_body || "")}</pre>
        </article>`;
      if (status) status.textContent = "Preview ready — review then send.";
    } catch (error) {
      mount.innerHTML = `<p class="small-note">${esc(error.message)}</p>`;
      if (status) status.textContent = error.message;
    }
  }

  async function sendManual(root) {
    const status = root.querySelector("#lrManualStatus");
    const payload = readManualPayload(root);
    if (!payload.teacher_profile_id) {
      if (status) status.textContent = "Select a teacher first.";
      return;
    }
    if (!payload.grade || !payload.learning_area || !payload.start_time) {
      if (status) status.textContent = "Grade, learning area, and start time are required.";
      return;
    }
    if (!global.confirm(`Send lesson reminder to the selected teacher now?`)) return;
    try {
      const res = await request(`${API}/send-manual`, { method: "POST", body: payload });
      if (status) {
        status.textContent =
          res.sent > 0
            ? `Reminder sent to ${res.teacher_name} (${res.status}).`
            : `Send failed (${res.status}). ${(res.errors || []).join("; ")}`;
      }
      await loadLogs(root);
    } catch (error) {
      if (status) status.textContent = error.message;
    }
  }

  async function loadLogs(root) {
    const mount = root.querySelector("#lrLogsMount");
    if (!mount) return;
    mount.innerHTML = '<p class="small-note">Loading history…</p>';
    try {
      const res = await request(`${API}/logs?limit=80`);
      const rows = Array.isArray(res.rows) ? res.rows : [];
      if (!rows.length) {
        mount.innerHTML = '<p class="small-note">No reminder dispatch history yet.</p>';
        return;
      }
      mount.innerHTML = `
        <table class="dashboard-table lr-logs-table">
          <thead><tr><th>When</th><th>Teacher</th><th>Lesson date</th><th>Status</th><th>Trigger</th><th>SMS preview</th></tr></thead>
          <tbody>
            ${rows
              .map(
                (row) => `<tr>
              <td>${esc(row.sent_at || row.created_at || "-")}</td>
              <td>${esc(row.teacher_name)}</td>
              <td>${esc(row.lesson_date)}</td>
              <td>${esc(row.status)}</td>
              <td>${esc(row.triggered_by)}</td>
              <td>${esc(row.sms_preview || "-")}</td>
            </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
    } catch (error) {
      mount.innerHTML = `<p class="small-note">${esc(error.message)}</p>`;
    }
  }

  async function renderLessonReminderPanel(mountEl) {
    const host = mountEl || document.getElementById("lrPanelMount");
    if (!host) return;
    host.innerHTML = `
      <div class="lr-panel submodule-section-gold">
        <div class="section-card-header hub-section-title">
          <h3>Lesson Reminder System</h3>
          <p class="small-note">Send reminders automatically from tomorrow's timetable, or compose and send a manual reminder to one teacher.</p>
        </div>

        <div class="lr-mode-tabs" role="tablist">
          <button type="button" class="lr-mode-tab lr-mode-tab--active" data-lr-mode-tab="auto">Automatic</button>
          <button type="button" class="lr-mode-tab" data-lr-mode-tab="manual">Manual send</button>
        </div>

        <div id="lrAutoPanel" class="lr-mode-panel">
          <section class="lr-section">
            <h4>Automatic reminders</h4>
            <p class="small-note">Daily job reads tomorrow's timetable and sends SMS/email to every teacher with lessons.</p>
            <div class="reg-inline-row reg-inline-row--4">
              <div class="reg-field"><label><input type="checkbox" id="lrEnabled" /> Enable daily auto-send</label></div>
              <div class="reg-field"><label>Daily send time</label><input type="time" id="lrSendTime" value="17:00" /></div>
              <div class="reg-field"><label><input type="checkbox" id="lrChannelSms" checked /> SMS</label></div>
              <div class="reg-field"><label><input type="checkbox" id="lrChannelEmail" checked /> Email</label></div>
            </div>
            <div class="registration-compact-actions">
              <button type="button" class="ax-btn ax-btn--save ax-btn--sm" id="lrSaveSettings">Save auto settings</button>
              <button type="button" class="ax-btn ax-btn--secondary ax-btn--sm" id="lrSendNow">Send all tomorrow now</button>
            </div>
            <p class="small-note" id="lrAutoStatus"></p>
          </section>
          <section class="lr-section">
            <div class="lr-section-head">
              <h4>Auto preview (tomorrow)</h4>
              <button type="button" class="ax-btn ax-btn--secondary ax-btn--sm" id="lrRefreshPreview">Refresh preview</button>
            </div>
            <div id="lrPreviewMount"></div>
          </section>
        </div>

        <div id="lrManualPanel" class="lr-mode-panel lr-mode-panel--hidden">
          <section class="lr-section">
            <h4>Manual reminder</h4>
            <p class="small-note">Select teacher, grade, stream, learning area, and lesson time, then preview and send to one teacher.</p>
            <div class="lr-manual-grid">
              <div class="reg-field">
                <label for="lrManualTeacher">Teacher</label>
                <select id="lrManualTeacher"></select>
              </div>
              <div class="reg-field">
                <label for="lrManualTimetableSlot">Load from timetable</label>
                <select id="lrManualTimetableSlot"></select>
              </div>
              <div class="reg-field">
                <label for="lrManualGrade">Grade</label>
                <select id="lrManualGrade"></select>
              </div>
              <div class="reg-field">
                <label for="lrManualStream">Stream</label>
                <select id="lrManualStream"></select>
              </div>
              <div class="reg-field">
                <label for="lrManualLearningArea">Learning area</label>
                <select id="lrManualLearningArea"></select>
              </div>
              <div class="reg-field">
                <label for="lrManualTimeSlot">Quick pick time</label>
                <select id="lrManualTimeSlot"></select>
              </div>
              <div class="reg-field">
                <label for="lrManualStartTime">Start time</label>
                <input type="time" id="lrManualStartTime" />
              </div>
              <div class="reg-field">
                <label for="lrManualEndTime">End time</label>
                <input type="time" id="lrManualEndTime" />
              </div>
              <div class="reg-field">
                <label for="lrManualLessonDate">Lesson date</label>
                <input type="date" id="lrManualLessonDate" />
              </div>
              <div class="reg-field lr-manual-channels">
                <label><input type="checkbox" id="lrManualChannelSms" checked /> SMS</label>
                <label><input type="checkbox" id="lrManualChannelEmail" checked /> Email</label>
              </div>
            </div>
            <div class="registration-compact-actions">
              <button type="button" class="ax-btn ax-btn--secondary ax-btn--sm" id="lrManualPreviewBtn">Preview message</button>
              <button type="button" class="ax-btn ax-btn--save ax-btn--sm" id="lrManualSendBtn">Send reminder</button>
            </div>
            <p class="small-note" id="lrManualStatus"></p>
          </section>
          <section class="lr-section">
            <h4>Manual message preview</h4>
            <div id="lrManualPreviewMount"></div>
          </section>
        </div>

        <section class="lr-section">
          <div class="lr-section-head">
            <h4>History / logs</h4>
            <button type="button" class="ax-btn ax-btn--secondary ax-btn--sm" id="lrRefreshLogs">Refresh logs</button>
          </div>
          <div id="lrLogsMount"></div>
        </section>
      </div>`;
    bindActions(host);
    await loadFormOptions(host);
    await loadSettings(host);
    await loadPreview(host);
    await loadLogs(host);
  }

  global.IMIS_LESSON_REMINDER_PANEL = { renderLessonReminderPanel };
})(window);
