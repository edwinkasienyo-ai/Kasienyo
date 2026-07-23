/** Teachers on duty & devotion register (rev496). */
(function (global) {
  const API = "/api/ict/duty-devotion";
  const TEACHERS_API = "/api/exam-engine/workflow/teachers";

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function escAttr(v) {
    return esc(v).replace(/'/g, "&#39;");
  }

  async function api(path, options = {}) {
    if (typeof request === "function") return request(path, options);
    const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
    const res = await fetch(path, {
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

  function instQ() {
    const i = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
    return i ? `?institution_id=${i}` : "";
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  async function loadTeachers() {
    try {
      const data = await api(`${TEACHERS_API}${instQ()}`);
      const items = data.items || [...(data.teachers || []), ...(data.tp_vl || [])];
      return items.map((t) => t.full_name).filter(Boolean);
    } catch (_) {
      return [];
    }
  }

  function teacherOptions(names, selected) {
    const uniq = [...new Set(names)];
    return `<option value="">Select teacher…</option>${uniq.map((n) =>
      `<option value="${escAttr(n)}"${n === selected ? " selected" : ""}>${esc(n)}</option>`
    ).join("")}`;
  }

  async function renderDutyDevotionPanel(host, options = {}) {
    if (!host) return;
    const mode = String(options.mode || "both").toLowerCase();
    const title = mode === "duty" ? "Teacher on Duty" : mode === "devotion" ? "Devotion" : "Teachers on Duty & Devotion";
    const subtitle = mode === "duty"
      ? "Assign the teacher on duty for each date."
      : mode === "devotion"
        ? "Assign the teacher leading devotion / prayer for each date."
        : "Assign the teacher on duty and the teacher leading devotion for each day.";

    host.innerHTML = `
      <div class="imis-standalone-readable">
        <div class="section-card-header hub-section-title submodule-section-gold">
          <h3>${esc(title)}</h3>
          <p class="small-note">${esc(subtitle)} Teachers are loaded from Teacher Bio Data.</p>
        </div>
        <div class="imis-toolbar-row imis-standalone-toolbar" data-keep-button-style="1">
          <button type="button" class="ax-btn ax-btn--register ax-btn--sm" id="dutyDevNew">Add entry</button>
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="dutyDevRefresh">Refresh</button>
        </div>
        <form id="dutyDevForm" class="imis-standalone-form" hidden>
          <input type="hidden" name="edit_id" value="" />
          <label>Date <input type="date" name="duty_date" value="${todayIso()}" required></label>
          <label>Week / term note <input name="week_label" placeholder="e.g. Week 2 Term 2"></label>
          ${mode === "devotion"
            ? `<label>Teacher — devotion <select name="teacher_devotion" required><option value="">Loading teachers…</option></select></label>`
            : mode === "duty"
              ? `<label>Teacher on duty <select name="teacher_on_duty" required><option value="">Loading teachers…</option></select></label>`
              : `<label>Teacher on duty <select name="teacher_on_duty" required><option value="">Loading teachers…</option></select></label>
                 <label>Teacher — devotion <select name="teacher_devotion" required><option value="">Loading teachers…</option></select></label>`}
          <label class="imis-lab-field--wide">Notes <textarea name="notes" rows="2" placeholder="Optional"></textarea></label>
          <div class="imis-toolbar-row" data-keep-button-style="1">
            <button type="submit" class="ax-btn ax-btn--save ax-btn--sm" id="dutyDevSaveBtn"><i class="fa fa-save"></i> Save</button>
            <button type="button" class="ax-btn ax-btn--sm" id="dutyDevCancel">Cancel</button>
          </div>
        </form>
        <div id="dutyDevTable"><p class="small-note">Loading…</p></div>
      </div>`;

    const form = host.querySelector("#dutyDevForm");
    const tableMount = () => host.querySelector("#dutyDevTable");
    const teachers = await loadTeachers();

    const fillTeacherSelects = (row = {}) => {
      form?.querySelectorAll("[name='teacher_on_duty'], [name='teacher_devotion']").forEach((sel) => {
        const selected = row[sel.name] || "";
        sel.innerHTML = teacherOptions(teachers, selected);
        if (selected) sel.value = selected;
      });
    };
    fillTeacherSelects();

    async function load() {
      const mount = tableMount();
      if (!mount) return;
      try {
        const data = await api(`${API}${instQ()}`);
        const rows = data.rows || [];
        const cols = mode === "duty"
          ? ["Date", "Week", "On duty", "Notes", "Actions"]
          : mode === "devotion"
            ? ["Date", "Week", "Devotion", "Notes", "Actions"]
            : ["Date", "Week", "On duty", "Devotion", "Notes", "Actions"];
        mount.innerHTML = `
          <div class="imis-standalone-table-wrap">
            <table class="dashboard-table">
              <thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
              <tbody>${rows.length ? rows.map((r) => {
                const actions = `<button type="button" class="ax-btn ax-btn--sm" data-duty-edit="${r.id}">Edit</button>`;
                if (mode === "duty") {
                  return `<tr data-duty-row="${r.id}"><td>${esc(r.duty_date)}</td><td>${esc(r.week_label || "—")}</td><td>${esc(r.teacher_on_duty)}</td><td>${esc(r.notes || "—")}</td><td>${actions}</td></tr>`;
                }
                if (mode === "devotion") {
                  return `<tr data-duty-row="${r.id}"><td>${esc(r.duty_date)}</td><td>${esc(r.week_label || "—")}</td><td>${esc(r.teacher_devotion)}</td><td>${esc(r.notes || "—")}</td><td>${actions}</td></tr>`;
                }
                return `<tr data-duty-row="${r.id}"><td>${esc(r.duty_date)}</td><td>${esc(r.week_label || "—")}</td><td>${esc(r.teacher_on_duty)}</td><td>${esc(r.teacher_devotion)}</td><td>${esc(r.notes || "—")}</td><td>${actions}</td></tr>`;
              }).join("") : `<tr><td colspan="${cols.length}">No records yet — click Add entry.</td></tr>`}</tbody>
            </table>
          </div>`;
        mount.querySelectorAll("[data-duty-edit]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const id = Number(btn.getAttribute("data-duty-edit"));
            const row = rows.find((x) => Number(x.id) === id);
            if (!row || !form) return;
            form.querySelector('[name="edit_id"]').value = String(id);
            form.querySelector('[name="duty_date"]').value = String(row.duty_date || "").slice(0, 10);
            form.querySelector('[name="week_label"]').value = row.week_label || "";
            form.querySelector('[name="notes"]').value = row.notes || "";
            fillTeacherSelects(row);
            form.removeAttribute("hidden");
          });
        });
      } catch (e) {
        mount.innerHTML = `<p class="small-note">${esc(e.message || "Could not load duty register.")}</p>`;
      }
    }

    host.querySelector("#dutyDevNew")?.addEventListener("click", () => {
      form?.reset();
      form?.querySelector('[name="edit_id"]')?.setAttribute("value", "");
      form?.querySelector('[name="duty_date"]')?.setAttribute("value", todayIso());
      fillTeacherSelects();
      form?.removeAttribute("hidden");
    });
    host.querySelector("#dutyDevCancel")?.addEventListener("click", () => form?.setAttribute("hidden", ""));
    host.querySelector("#dutyDevRefresh")?.addEventListener("click", () => load());
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const saveBtn = form.querySelector("#dutyDevSaveBtn");
      const body = Object.fromEntries(new FormData(form).entries());
      const editId = Number(body.edit_id || 0);
      delete body.edit_id;
      if (mode === "duty" && !body.teacher_on_duty) body.teacher_on_duty = body.teacher_devotion || "";
      if (mode === "devotion" && !body.teacher_devotion) body.teacher_devotion = body.teacher_on_duty || "";
      if (mode === "duty" && !body.teacher_devotion) body.teacher_devotion = body.teacher_on_duty;
      if (mode === "devotion" && !body.teacher_on_duty) body.teacher_on_duty = body.teacher_devotion;
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = `<i class="fa fa-spinner fa-spin"></i> Saving…`;
      }
      try {
        if (editId) {
          await api(`${API}/${editId}${instQ()}`, { method: "PUT", body: JSON.stringify(body) });
        } else {
          await api(`${API}${instQ()}`, { method: "POST", body: JSON.stringify(body) });
        }
        form.reset();
        form.querySelector('[name="duty_date"]')?.setAttribute("value", todayIso());
        form.setAttribute("hidden", "");
        global.imisNotify?.("Duty / devotion record saved.", "success");
        await load();
      } catch (err) {
        alert(err.message || "Could not save.");
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.innerHTML = `<i class="fa fa-save"></i> Save`;
        }
      }
    });
    await load();
  }

  global.IMIS_DUTY_DEVOTION_PANEL = { renderDutyDevotionPanel };
})(typeof window !== "undefined" ? window : globalThis);
