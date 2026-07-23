(function (global) {
  const REV = "rev267";
  const F = global.IMIS_EXAM_MODULE_FOUNDATION;
  if (!F?.ImisModuleFoundation) return;
  const { ImisModuleFoundation, apiFetch, instQuery, esc, escAttr } = F;

  function token() {
    return String(localStorage.getItem("token") || "").trim();
  }

  async function lessonApi(path, opts = {}) {
    const inst = instQuery();
    const sep = path.includes("?") ? "&" : "?";
    const url = `${path}${inst ? `${sep}${inst.replace(/^\?/, "")}` : ""}`;
    if (typeof apiFetch === "function") return apiFetch(url, opts);
    const res = await fetch(url, {
      method: opts.method || "GET",
      headers: {
        "Content-Type": "application/json",
        ...(token() ? { Authorization: `Bearer ${token()}` } : {})
      },
      body: opts.body
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  }

  class ImisAcad_academic_lesson_clockWorkspace extends ImisModuleFoundation {
    constructor() {
      super({
        moduleId: "academic-lesson-clock",
        label: "Lesson Clock In/Out",
        apiBase: "/api/lesson-clock",
        icon: "fa-clock",
        workflowStates: ["Active"],
        initialState: "Active"
      });
    }

    async fetchData() {
      const data = await lessonApi("/api/lesson-clock/my-lessons");
      this._data = data;
      return data;
    }

    buildDedicatedHTML(data) {
      const lessons = Array.isArray(data.lessons) ? data.lessons : [];
      const rows = lessons.map((row) => {
        const canIn = row.clock_in === "—" || !row.clock_in;
        const canOut = row.clock_in !== "—" && row.clock_in && (row.clock_out === "—" || !row.clock_out);
        return `<tr data-timetable-id="${escAttr(row.timetable_id)}">
          <td>${esc(row.status_icon || "")} ${esc(row.status_label || "—")}</td>
          <td>${esc(row.time || "—")}</td>
          <td>${esc(row.grade || "—")}</td>
          <td>${esc(row.stream || "—")}</td>
          <td>${esc(row.learning_area || "—")}</td>
          <td>${esc(row.teacher || "—")}</td>
          <td>${esc(row.staff_number || "—")}</td>
          <td>${esc(row.clock_in || "—")}</td>
          <td>${esc(row.clock_out || "—")}</td>
          <td class="imis-lesson-clock-actions">
            ${canIn ? `<button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-clock-in="${escAttr(row.timetable_id)}">Clock In</button>` : ""}
            ${canOut ? `<button type="button" class="ax-btn ax-btn--save ax-btn--sm" data-clock-out="${escAttr(row.timetable_id)}">Clock Out</button>` : ""}
          </td>
        </tr>`;
      }).join("");

      return `<div class="imis-exam-dedicated imis-lesson-clock-module" data-module="academic-lesson-clock">
        <header class="imis-exam-mod-header imis-exam-mod-header--dedicated">
          <h5>${esc(this.label)}</h5>
          <p class="small-note">Academic Management → Lesson Attendance · ${REV} · GPS optional on supported devices</p>
        </header>
        <div class="imis-lesson-clock-summary">
          <span>Today: <strong>${esc(data.day || "—")}</strong></span>
          <span>Scheduled: <strong>${esc(String(data.summary?.scheduled ?? 0))}</strong></span>
          <span>Compliance: <strong>${esc(String(data.summary?.compliance_pct ?? 0))}%</strong></span>
          <button type="button" class="ax-btn ax-btn--refresh ax-btn--sm" data-lesson-clock-refresh>Refresh</button>
        </div>
        <div class="dashboard-table-wrap">
          <table class="imis-exam-table imis-lesson-clock-table">
            <thead><tr>
              <th>Status</th><th>Time</th><th>Grade</th><th>Stream</th><th>Learning Area</th>
              <th>Teacher</th><th>Staff No.</th><th>Clock In</th><th>Clock Out</th><th>Actions</th>
            </tr></thead>
            <tbody>${rows || "<tr><td colspan=10>No lessons scheduled for you today. Configure timetable under Lesson Allocation.</td></tr>"}</tbody>
          </table>
        </div>
      </div>`;
    }

    async captureGeo() {
      return new Promise((resolve) => {
        if (!navigator.geolocation) return resolve({});
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
          () => resolve({}),
          { timeout: 8000, maximumAge: 60000 }
        );
      });
    }

    bindEvents() {
      super.bindEvents();
      const root = this.container;
      root?.querySelector("[data-lesson-clock-refresh]")?.addEventListener("click", () => this.init(root));
      root?.querySelectorAll("[data-clock-in]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.getAttribute("data-clock-in");
          btn.disabled = true;
          try {
            const geo = await this.captureGeo();
            await lessonApi("/api/lesson-clock/clock-in", {
              method: "POST",
              body: JSON.stringify({ teacher_timetable_id: Number(id), ...geo })
            });
            await this.init(root);
          } catch (e) {
            alert(e.message || "Clock in failed.");
            btn.disabled = false;
          }
        });
      });
      root?.querySelectorAll("[data-clock-out]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.getAttribute("data-clock-out");
          btn.disabled = true;
          try {
            const geo = await this.captureGeo();
            await lessonApi("/api/lesson-clock/clock-out", {
              method: "POST",
              body: JSON.stringify({ teacher_timetable_id: Number(id), ...geo })
            });
            await this.init(root);
          } catch (e) {
            alert(e.message || "Clock out failed.");
            btn.disabled = false;
          }
        });
      });
    }
  }

  global.IMIS_ACADEMIC_WORKSPACES = global.IMIS_ACADEMIC_WORKSPACES || {};
  global.IMIS_ACADEMIC_WORKSPACES["academic-lesson-clock"] = ImisAcad_academic_lesson_clockWorkspace;
})(typeof window !== "undefined" ? window : globalThis);
