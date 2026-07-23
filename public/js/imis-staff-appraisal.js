/** IMIS Staff Appraisal submodule — HR Staff Hub (rev001). */
(function (global) {
  const API = "/api/staff-appraisal";

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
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

  function statusBadge(status) {
    const s = String(status || "").toLowerCase();
    const tone = s.includes("complete") || s.includes("approved") ? "save" : s.includes("pending") || s.includes("draft") ? "process" : "sm";
    return `<span class="ax-badge ax-badge--${tone}">${esc(status || "—")}</span>`;
  }

  async function renderStaffAppraisal(host) {
    host.innerHTML = `
      <div class="section-card-header hub-section-title submodule-section-gold">
        <h3>Staff Appraisal</h3>
        <p class="small-note">Record appraisal cycles, due dates, scores, and completion status. Dashboard HR widgets read from here.</p>
      </div>
      <div id="apprKpi" class="imis-standalone-kpi-grid"></div>
      <div class="imis-toolbar-row imis-standalone-toolbar" data-keep-button-style="1">
        <button type="button" class="ax-btn ax-btn--register ax-btn--sm" id="apprNew"><i class="fa-solid fa-plus"></i> New Appraisal</button>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="apprRefresh"><i class="fa-solid fa-rotate"></i> Refresh</button>
      </div>
      <form id="apprForm" class="imis-standalone-form" hidden>
        <input type="hidden" name="id" />
        <label>Staff name<input name="staff_name" required /></label>
        <label>Staff ID<input name="staff_id" /></label>
        <label>Category<select name="staff_category"><option>Teacher</option><option>Support Staff</option><option>Administrative</option></select></label>
        <label>Appraisal cycle<input name="appraisal_cycle" placeholder="e.g. Term 2 2026" /></label>
        <label>Period start<input type="date" name="period_start" /></label>
        <label>Period end<input type="date" name="period_end" /></label>
        <label>Due date<input type="date" name="due_date" /></label>
        <label>Score<input type="number" step="0.1" min="0" max="100" name="score" /></label>
        <label>Rating<input name="rating" placeholder="e.g. Exceeds expectations" /></label>
        <label>Reviewer<input name="reviewer_name" /></label>
        <label>Status<select name="status"><option value="pending">Pending</option><option value="submitted">Submitted</option><option value="completed">Completed</option><option value="approved">Approved</option></select></label>
        <label>Notes<textarea name="notes"></textarea></label>
        <div class="imis-toolbar-row" data-keep-button-style="1">
          <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save</button>
          <button type="button" id="apprCancel" class="ax-btn ax-btn--sm">Cancel</button>
        </div>
      </form>
      <div id="apprTable"><p class="small-note">Loading…</p></div>`;

    const form = host.querySelector("#apprForm");
    const tableMount = host.querySelector("#apprTable");

    async function loadSummary() {
      try {
        const s = await api(`${API}/summary`);
        host.querySelector("#apprKpi").innerHTML = `
          <div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${esc(s.pendingAppraisals ?? 0)}</span><span class="imis-vacancies-kpi__label">Pending</span></div>
          <div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${esc(s.staffDueAppraisal ?? 0)}</span><span class="imis-vacancies-kpi__label">Due (30d)</span></div>
          <div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${esc(s.completedAppraisals ?? 0)}</span><span class="imis-vacancies-kpi__label">Completed</span></div>`;
      } catch (_) {
        host.querySelector("#apprKpi").innerHTML = "";
      }
    }

    async function loadTable() {
      const data = await api(`${API}/records`);
      const rows = data.rows || [];
      if (!rows.length) {
        tableMount.innerHTML = `<p class="small-note">No appraisal records yet. Click <strong>New Appraisal</strong> to add staff due for review.</p>`;
        return;
      }
      tableMount.innerHTML = `<div class="imis-gap-table-wrap"><table class="dashboard-table"><thead><tr>
        <th>Staff</th><th>Category</th><th>Cycle</th><th>Due</th><th>Score</th><th>Status</th><th>Reviewer</th><th>Actions</th>
      </tr></thead><tbody>${rows.map((r) => `<tr>
        <td>${esc(r.staff_name)}<br><span class="small-note">${esc(r.staff_id || "")}</span></td>
        <td>${esc(r.staff_category)}</td>
        <td>${esc(r.appraisal_cycle || "—")}</td>
        <td>${esc(r.due_date || "—")}</td>
        <td>${r.score != null ? esc(r.score) : "—"}</td>
        <td>${statusBadge(r.status)}</td>
        <td>${esc(r.reviewer_name || "—")}</td>
        <td>
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm appr-edit" data-id="${r.id}">Edit</button>
          <button type="button" class="ax-btn ax-btn--delete ax-btn--sm appr-del" data-id="${r.id}">Archive</button>
        </td>
      </tr>`).join("")}</tbody></table></div>`;

      tableMount.querySelectorAll(".appr-edit").forEach((btn) => {
        btn.addEventListener("click", () => {
          const row = rows.find((x) => String(x.id) === btn.dataset.id);
          if (!row || !form) return;
          form.removeAttribute("hidden");
          Object.entries(row).forEach(([k, v]) => {
            const input = form.elements.namedItem(k);
            if (input) input.value = v ?? "";
          });
          form.elements.namedItem("id").value = row.id;
        });
      });
      tableMount.querySelectorAll(".appr-del").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!window.confirm("Archive this appraisal record?")) return;
          await api(`${API}/records/${btn.dataset.id}`, { method: "DELETE" });
          await loadAll();
        });
      });
    }

    async function loadAll() {
      await Promise.all([loadSummary(), loadTable()]);
    }

    host.querySelector("#apprNew")?.addEventListener("click", () => {
      form?.reset();
      form?.elements.namedItem("id")?.value && (form.elements.namedItem("id").value = "");
      form?.removeAttribute("hidden");
    });
    host.querySelector("#apprCancel")?.addEventListener("click", () => {
      form?.reset();
      form?.setAttribute("hidden", "");
    });
    host.querySelector("#apprRefresh")?.addEventListener("click", loadAll);
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form).entries());
      const id = body.id;
      delete body.id;
      if (id) {
        await api(`${API}/records/${id}`, { method: "PUT", body: JSON.stringify(body) });
      } else {
        await api(`${API}/records`, { method: "POST", body: JSON.stringify(body) });
      }
      form.reset();
      form.setAttribute("hidden", "");
      await loadAll();
      global.imisNotify?.("Appraisal saved.", "success");
    });

    await loadAll();
  }

  global.IMIS_STAFF_APPRAISAL = { renderStaffAppraisal, API };
})(typeof window !== "undefined" ? window : globalThis);
