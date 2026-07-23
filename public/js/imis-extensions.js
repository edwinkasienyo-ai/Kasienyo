/**
 * IMIS extensions — demo labels, unified timetable builder, dashboard chart boost.
 */
(function initImisExtensions(global) {
  const EXAM_SESSIONS = [
    "Head Start",
    "CATS",
    "Midterm",
    "End Term",
    "Joint",
    "Mock",
    "KNEC",
    "Inter-Schools",
    "Inter-County",
    "Other"
  ];

  const demoState = {
    loaded: false,
    learner: new Set(),
    user: new Set(),
    academic_exam: new Set()
  };

  async function loadDemoIndex() {
    if (!global.isSuperSystemDeveloperPortal || !global.isSuperSystemDeveloperPortal()) {
      demoState.loaded = true;
      return demoState;
    }
    try {
      const data = await global.request("/api/system/demo-data/index");
      const idx = data?.index || {};
      demoState.learner = new Set((idx.learner || []).map(Number));
      demoState.user = new Set((idx.user || []).map(Number));
      demoState.academic_exam = new Set((idx.academic_exam || []).map(Number));
    } catch (_) {
      /* optional */
    }
    demoState.loaded = true;
    return demoState;
  }

  function isDemoEntity(type, id) {
    const n = Number(id || 0);
    if (!n) return false;
    const key = String(type || "").toLowerCase();
    if (key === "learner") return demoState.learner.has(n);
    if (key === "academic_exam" || key === "exam") return demoState.academic_exam.has(n);
    return demoState.user.has(n);
  }

  function demoBadgeHtml() {
    return '<span class="imis-demo-badge" title="Demo data — Super System Developer only">demo</span>';
  }

  function labelWithDemo(text, type, id) {
    const name = String(text ?? "").trim() || "-";
    if (!global.isSuperSystemDeveloperPortal || !global.isSuperSystemDeveloperPortal()) return name;
    if (!isDemoEntity(type, id)) return global.escapeHtml ? global.escapeHtml(name) : name;
    const safe = global.escapeHtml ? global.escapeHtml(name) : name;
    return `${safe} ${demoBadgeHtml()}`;
  }

  function paintDemoBadgesIn(root) {
    if (!root || !global.isSuperSystemDeveloperPortal || !global.isSuperSystemDeveloperPortal()) return;
    root.querySelectorAll("[data-demo-type][data-demo-id]").forEach((el) => {
      const type = el.getAttribute("data-demo-type");
      const id = el.getAttribute("data-demo-id");
      if (!isDemoEntity(type, id)) return;
      if (el.querySelector(".imis-demo-badge")) return;
      el.insertAdjacentHTML("beforeend", ` ${demoBadgeHtml()}`);
    });
  }

  function examTimetableBuilderHtml(title, prefix) {
    const p = prefix || "tt";
    return `
      <p class="small-note">Select session and grade(s), set date/time per learning area, save rows, then process printable timetable.</p>
      <div class="reg-inline-row reg-inline-row--3">
        <div class="reg-field"><label>Exam session</label>
          <select id="${p}Session"><option value="">Select session</option>${EXAM_SESSIONS.map((s) => `<option value="${s}">${s}</option>`).join("")}</select>
        </div>
        <div class="reg-field reg-field--grow"><label>Grade / Form</label>
          <div id="${p}GradeGrid" class="tp-multi-grid"></div>
        </div>
      </div>
      <div class="reg-field"><label>Learning areas — date &amp; time</label>
        <div id="${p}AreaSchedule" class="tt-exam-area-schedule"></div>
      </div>
      <div class="imis-toolbar-row" data-keep-button-style="1">
        <button type="button" id="${p}AddRow" class="ax-btn ax-btn--save ax-btn--sm">＋ Save row</button>
        <button type="button" id="${p}SaveAll" class="ax-btn ax-btn--process ax-btn--sm">Save timetable</button>
        <button type="button" id="${p}ProcessPrint" class="ax-btn ax-btn--print ax-btn--sm">Process / Print</button>
        <button type="button" id="${p}Download" class="ax-btn ax-btn--download ax-btn--sm">Download CSV</button>
      </div>
      <div id="${p}DraftRows" class="tt-exam-draft-table small-note"></div>
      <div id="${p}PrintHost" class="tt-exam-print-host" hidden></div>`;
  }

  function initExamStyleTimetable(formArea, options = {}) {
    const prefix = options.prefix || "ttClass";
    const category = options.category || "Class";
    const sessionEl = document.getElementById(`${prefix}Session`);
    const gradeGrid = document.getElementById(`${prefix}GradeGrid`);
    const areaHost = document.getElementById(`${prefix}AreaSchedule`);
    const draftHost = document.getElementById(`${prefix}DraftRows`);
    const printHost = document.getElementById(`${prefix}PrintHost`);
    if (!formArea || !sessionEl) return;

    const grades = Array.isArray(global.meta?.gradeOptions) ? global.meta.gradeOptions : [];
    const forms = Array.isArray(global.meta?.formOptions) ? global.meta.formOptions : [];
    const gradeList = [...new Set([...grades, ...forms])];
    if (gradeGrid) {
      gradeGrid.innerHTML = gradeList
        .map((g) => `<label><input type="checkbox" class="${prefix}-grade-cb" value="${g}" /> ${g}</label>`)
        .join("");
    }
    const areas =
      typeof global.getDashboardLearningAreaCatalog === "function"
        ? global.getDashboardLearningAreaCatalog()
        : ["Mathematics", "English", "Kiswahili", "Science and Technology", "Pre-Technical Studies", "Social Studies"];

    const paintAreas = () => {
      if (!areaHost) return;
      areaHost.innerHTML = areas
        .map(
          (area) => `<div class="tt-exam-area-row" data-area="${area}">
            <label class="tt-exam-area-row__label"><input type="checkbox" class="${prefix}-area-cb" value="${area}" /> ${area}</label>
            <input type="date" class="${prefix}-area-date" disabled />
            <input type="time" class="${prefix}-area-time" disabled />
          </div>`
        )
        .join("");
      areaHost.querySelectorAll(`.${prefix}-area-cb`).forEach((cb) => {
        cb.addEventListener("change", () => {
          const row = cb.closest(".tt-exam-area-row");
          const on = cb.checked;
          row?.querySelector(`.${prefix}-area-date`)?.toggleAttribute("disabled", !on);
          row?.querySelector(`.${prefix}-area-time`)?.toggleAttribute("disabled", !on);
        });
      });
    };
    paintAreas();

    let draft = [];
    const renderDraft = () => {
      if (!draftHost) return;
      if (!draft.length) {
        draftHost.innerHTML = "<p>No saved rows yet.</p>";
        return;
      }
      draftHost.innerHTML = `<table class="dashboard-table"><thead><tr><th>Session</th><th>Grade</th><th>Area</th><th>Date</th><th>Time</th><th></th></tr></thead><tbody>
        ${draft
          .map(
            (row, idx) => `<tr>
              <td>${row.exam_session}</td><td>${row.grade}</td><td>${row.learning_area}</td>
              <td>${row.exam_date}</td><td>${row.start_time}</td>
              <td><button type="button" class="ax-btn ax-btn--delete ax-btn--sm" data-${prefix}-del="${idx}">Delete</button></td>
            </tr>`
          )
          .join("")}
      </tbody></table>`;
      draftHost.querySelectorAll(`[data-${prefix}-del]`).forEach((btn) => {
        btn.addEventListener("click", () => {
          draft.splice(Number(btn.getAttribute(`data-${prefix}-del`)), 1);
          renderDraft();
        });
      });
    };

    const collectRows = () => {
      const exam_session = String(sessionEl.value || "").trim();
      const selectedGrades = Array.from(formArea.querySelectorAll(`.${prefix}-grade-cb:checked`)).map((el) => el.value);
      if (!exam_session || !selectedGrades.length) {
        global.alert("Select session and at least one grade.");
        return [];
      }
      const rows = [];
      selectedGrades.forEach((grade) => {
        formArea.querySelectorAll(".tt-exam-area-row").forEach((row) => {
          const cb = row.querySelector(`.${prefix}-area-cb`);
          if (!cb?.checked) return;
          const exam_date = String(row.querySelector(`.${prefix}-area-date`)?.value || "").trim();
          const start_time = String(row.querySelector(`.${prefix}-area-time`)?.value || "").trim();
          if (!exam_date || !start_time) return;
          rows.push({
            exam_session,
            grade,
            learning_area: cb.value,
            exam_date,
            start_time,
            timetable_category: category,
            day_of_week: exam_date
          });
        });
      });
      return rows;
    };

    document.getElementById(`${prefix}AddRow`)?.addEventListener("click", () => {
      const rows = collectRows();
      if (!rows.length) return;
      draft.push(...rows);
      renderDraft();
    });

    document.getElementById(`${prefix}SaveAll`)?.addEventListener("click", async () => {
      if (!draft.length) {
        global.alert("Add rows first.");
        return;
      }
      try {
        const result = await global.request("/api/staff/teacher-timetable/exam-batch", {
          method: "POST",
          body: JSON.stringify({ rows: draft })
        });
        global.alert(result.message || "Saved.");
        draft = [];
        renderDraft();
      } catch (e) {
        global.alert(e.message);
      }
    });

    document.getElementById(`${prefix}ProcessPrint`)?.addEventListener("click", async () => {
      const session = String(sessionEl.value || "").trim();
      try {
        const branding = await global.request("/api/institution/branding").catch(() => ({}));
        const data = await global.request(`/api/staff/teacher-timetable?category=${encodeURIComponent(category)}`);
        const rows = (Array.isArray(data?.rows) ? data.rows : draft).filter(
          (r) => !session || String(r.exam_session || r.timetable_category || "").includes(session)
        );
        const byDay = new Map();
        rows.forEach((row) => {
          const day = row.exam_date || row.day_of_week || "Unscheduled";
          if (!byDay.has(day)) byDay.set(day, []);
          byDay.get(day).push(row);
        });
        const days = Array.from(byDay.keys()).sort();
        const timeSlots = [...new Set(rows.map((r) => String(r.start_time || "").slice(0, 5)).filter(Boolean))].sort();
        const logo = branding?.logo_url || branding?.institution_logo || "";
        if (printHost) {
          printHost.hidden = false;
          printHost.innerHTML = `
            <div class="tt-exam-print-sheet">
              ${logo ? `<img src="${logo}" class="tt-exam-print-logo" alt="logo" />` : ""}
              <h2>${category} Timetable — ${session}</h2>
              <table class="tt-exam-print-grid"><thead><tr><th>Day</th>${(timeSlots.length ? timeSlots : ["Time"])
                .map((t) => `<th>${t}</th>`)
                .join("")}</tr></thead><tbody>${days
                .map((day) => {
                  const dayRows = byDay.get(day) || [];
                  const cells = (timeSlots.length ? timeSlots : ["—"]).map((slotTime) => {
                    const match = dayRows.find((r) => String(r.start_time || "").slice(0, 5) === slotTime);
                    if (!match) return "<td>—</td>";
                    return `<td><strong>${match.learning_area || match.subject || "-"}</strong></td>`;
                  });
                  return `<tr><th>${day}</th>${cells.join("")}</tr>`;
                })
                .join("")}</tbody></table>
            </div>`;
        }
      } catch (e) {
        global.alert(e.message);
      }
    });

    document.getElementById(`${prefix}Download`)?.addEventListener("click", () => {
      if (!draft.length) {
        global.alert("No rows.");
        return;
      }
      const header = ["exam_session", "grade", "learning_area", "exam_date", "start_time"];
      const lines = [header.join(",")].concat(
        draft.map((r) => header.map((k) => `"${String(r[k] || "").replace(/"/g, '""')}"`).join(","))
      );
      if (typeof global.downloadTextFile === "function") {
        global.downloadTextFile(`${category}-timetable.csv`, lines.join("\n"), "text/csv");
      }
    });

    renderDraft();
  }

  function boostDashboardCharts() {
    document.querySelectorAll(".dashboard-charts-grid--pro").forEach((grid) => {
      grid.classList.add("dashboard-charts-grid--rev213", "dashboard-charts-grid--rev214");
    });
    document.querySelectorAll(".dash-photo-layout").forEach((grid) => {
      grid.classList.add("dash-photo-layout--rev214");
    });
  }

  global.IMIS_EXTENSIONS = {
    loadDemoIndex,
    labelWithDemo,
    isDemoEntity,
    demoBadgeHtml,
    paintDemoBadgesIn,
    examTimetableBuilderHtml,
    initExamStyleTimetable,
    boostDashboardCharts,
    EXAM_SESSIONS
  };
})(typeof window !== "undefined" ? window : globalThis);
