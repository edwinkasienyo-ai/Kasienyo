/**
 * IMIS Assignments & Learning Resources hub (rev298).
 */
(function (global) {
  const TYPE_MAP = {
    __empty__: { title: "Assignments & Learning Resources", apiType: null },
    weekend: { title: "Weekend Assignments", apiType: "weekend" },
    "mid-term": { title: "Mid-Term Break Assignments", apiType: "mid-term" },
    holiday: { title: "End-Term Holiday Assignments", apiType: "holiday" },
    remedial: { title: "Remedial Assignments", apiType: "remedial" },
    projects: { title: "Projects & Research Work", apiType: "project" },
    notes: { title: "Learning Notes Centre", apiType: null },
    templates: { title: "Assignment Templates", apiType: null },
    audit: { title: "Assignment Audit Trail", apiType: null },
    demo: { title: "Demo Data (SSD)", apiType: null }
  };

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function escAttr(v) {
    return esc(v).replace(/'/g, "&#39;");
  }

  function notify(msg, tone = "info") {
    if (global.imisNotify) return global.imisNotify(msg, tone);
    if (tone === "error") alert(msg);
    else alert(msg);
  }

  const DEMO_DASHBOARD_STATS = {
    total: 8,
    active: 5,
    completed: 2,
    pending: 1,
    overdue: 1,
    submitted: 24,
    unsubmitted: 6,
    avg_submission_rate: 80,
    avg_score: 14.5,
    notes: 4,
    holiday_tasks: 2,
    projects: 1,
    by_type: [
      { assignment_type: "homework", count: 4 },
      { assignment_type: "weekend", count: 2 },
      { assignment_type: "project", count: 1 }
    ],
    trend: [
      { day: "2026-06-01", count: 1 },
      { day: "2026-06-05", count: 2 },
      { day: "2026-06-10", count: 3 }
    ]
  };

  function isSsdPortal() {
    return typeof global.isSuperSystemDeveloperPortal === "function" && global.isSuperSystemDeveloperPortal();
  }

  async function api(path, options = {}) {
    if (typeof request === "function") return request(path, options);
    throw new Error("API unavailable.");
  }

  function gradeOptionsHtml() {
    const grades = Array.isArray(global.meta?.gradeOptions) ? global.meta.gradeOptions : [];
    const forms = Array.isArray(global.meta?.formOptions) ? global.meta.formOptions : [];
    return ['<option value="">Select…</option>']
      .concat([...grades, ...forms].map((g) => `<option value="${escAttr(g)}">${esc(g)}</option>`))
      .join("");
  }

  function learningAreaOptionsHtml() {
    const areas =
      typeof global.getDashboardLearningAreaCatalog === "function"
        ? global.getDashboardLearningAreaCatalog()
        : ["Mathematics", "English", "Kiswahili", "Science and Technology", "Social Studies"];
    return ['<option value="">Select…</option>']
      .concat(areas.map((a) => `<option value="${escAttr(a)}">${esc(a)}</option>`))
      .join("");
  }

  function kpiCard(label, value, tone = "") {
    return `<div class="imis-asgn-kpi imis-asgn-kpi--${tone || "default"}"><span class="imis-asgn-kpi__value">${esc(value)}</span><span class="imis-asgn-kpi__label">${esc(label)}</span></div>`;
  }

  function renderCharts(host, stats) {
    if (!host || typeof Chart === "undefined") {
      host.innerHTML += `<p class="small-note">Chart.js unavailable — KPI cards show summary data.</p>`;
      return;
    }
    host.innerHTML += `<div class="imis-asgn-charts">
      <div class="imis-asgn-chart-wrap"><canvas id="asgnChartDoughnut" height="180"></canvas></div>
      <div class="imis-asgn-chart-wrap"><canvas id="asgnChartBar" height="180"></canvas></div>
      <div class="imis-asgn-chart-wrap imis-asgn-chart-wrap--wide"><canvas id="asgnChartLine" height="160"></canvas></div>
    </div>`;
    const byType = Array.isArray(stats.by_type) ? stats.by_type : [];
    const trend = Array.isArray(stats.trend) ? stats.trend : [];
    const doughnutCtx = document.getElementById("asgnChartDoughnut");
    if (doughnutCtx) {
      new Chart(doughnutCtx, {
        type: "doughnut",
        data: {
          labels: byType.length ? byType.map((r) => r.assignment_type) : ["Active", "Pending", "Completed"],
          datasets: [{
            data: byType.length
              ? byType.map((r) => Number(r.count || 0))
              : [Number(stats.active || 0), Number(stats.pending || 0), Number(stats.completed || 0)],
            backgroundColor: ["#c9a227", "#1a5276", "#27ae60", "#8e44ad", "#e67e22"]
          }]
        },
        options: { plugins: { legend: { position: "bottom" } }, maintainAspectRatio: false }
      });
    }
    const barCtx = document.getElementById("asgnChartBar");
    if (barCtx) {
      new Chart(barCtx, {
        type: "bar",
        data: {
          labels: ["Submitted", "Unsubmitted", "Overdue"],
          datasets: [{
            label: "Count",
            data: [Number(stats.submitted || 0), Number(stats.unsubmitted || 0), Number(stats.overdue || 0)],
            backgroundColor: ["#27ae60", "#e74c3c", "#f39c12"]
          }]
        },
        options: { plugins: { legend: { display: false } }, maintainAspectRatio: false }
      });
    }
    const lineCtx = document.getElementById("asgnChartLine");
    if (lineCtx) {
      new Chart(lineCtx, {
        type: "line",
        data: {
          labels: trend.length ? trend.map((r) => String(r.day || "").slice(5)) : ["W1", "W2", "W3", "W4"],
          datasets: [{
            label: "Assignments created",
            data: trend.length ? trend.map((r) => Number(r.count || 0)) : [2, 4, 3, 5],
            borderColor: "#c9a227",
            tension: 0.3,
            fill: false
          }]
        },
        options: { maintainAspectRatio: false }
      });
    }
  }

  function assignmentFormHtml(prefix = "asgn") {
    return `<form id="${prefix}Form" class="imis-asgn-form reg-inline-row reg-inline-row--3">
      <div class="reg-field"><label>Title *</label><input id="${prefix}Title" required /></div>
      <div class="reg-field"><label>Code</label><input id="${prefix}Code" placeholder="ASG-001" /></div>
      <div class="reg-field"><label>Learning area</label><select id="${prefix}Area">${learningAreaOptionsHtml()}</select></div>
      <div class="reg-field"><label>Grade</label><select id="${prefix}Grade">${gradeOptionsHtml()}</select></div>
      <div class="reg-field"><label>Stream</label><input id="${prefix}Stream" placeholder="A / B" /></div>
      <div class="reg-field"><label>Teacher</label><input id="${prefix}Teacher" /></div>
      <div class="reg-field"><label>Type</label>
        <select id="${prefix}Type">
          <option value="homework">Homework</option><option value="weekend">Weekend</option>
          <option value="mid-term">Mid-term break</option><option value="holiday">Holiday</option>
          <option value="remedial">Remedial</option><option value="project">Project</option><option value="research">Research</option>
        </select>
      </div>
      <div class="reg-field"><label>Year</label><input id="${prefix}Year" placeholder="2026" /></div>
      <div class="reg-field"><label>Term</label><input id="${prefix}Term" placeholder="Term One" /></div>
      <div class="reg-field"><label>Week</label><input id="${prefix}Week" type="number" min="1" max="52" /></div>
      <div class="reg-field"><label>Start date</label><input id="${prefix}Start" type="date" /></div>
      <div class="reg-field"><label>Due date</label><input id="${prefix}Due" type="date" /></div>
      <div class="reg-field"><label>Total marks</label><input id="${prefix}Marks" type="number" min="0" step="0.5" value="20" /></div>
      <div class="reg-field reg-field--grow"><label>Instructions</label><textarea id="${prefix}Instructions" rows="3"></textarea></div>
      <div class="reg-field reg-field--grow"><label>Content / resources (URLs, one per line)</label><textarea id="${prefix}Resources" rows="2" placeholder="/uploads/worksheet.pdf"></textarea></div>
    </form>
    <div class="imis-toolbar-row imis-asgn-toolbar imis-asgn-action-icons" data-keep-button-style="1">
      <button type="button" class="ax-btn ax-btn--save ax-btn--sm" data-asgn-action="save" title="Save">Save</button>
      <button type="button" class="ax-btn ax-btn--edit ax-btn--sm" data-asgn-action="edit" title="Edit">Edit</button>
      <button type="button" class="ax-btn ax-btn--delete ax-btn--sm" data-asgn-action="delete" title="Delete">Delete</button>
      <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-asgn-action="preview" title="Preview">Preview</button>
      <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-asgn-action="publish" title="Publish">Publish</button>
      <button type="button" class="ax-btn ax-btn--reset ax-btn--sm" data-asgn-action="unpublish" title="Unpublish">Unpublish</button>
      <button type="button" class="ax-btn ax-btn--print ax-btn--sm" data-asgn-action="print" title="Print">Print</button>
      <button type="button" class="ax-btn ax-btn--download ax-btn--sm" data-asgn-action="export" title="Export">Export</button>
      <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-asgn-action="duplicate" title="Duplicate">Duplicate</button>
    </div>
    <pre id="${prefix}Preview" class="imis-asgn-preview small-note" hidden></pre>`;
  }

  function collectAssignmentPayload(prefix, defaultType) {
    const resources = String(document.getElementById(`${prefix}Resources`)?.value || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    return {
      title: document.getElementById(`${prefix}Title`)?.value,
      assignment_code: document.getElementById(`${prefix}Code`)?.value,
      learning_area: document.getElementById(`${prefix}Area`)?.value,
      grade: document.getElementById(`${prefix}Grade`)?.value,
      stream: document.getElementById(`${prefix}Stream`)?.value,
      teacher_name: document.getElementById(`${prefix}Teacher`)?.value,
      assignment_type: document.getElementById(`${prefix}Type`)?.value || defaultType || "homework",
      academic_year: document.getElementById(`${prefix}Year`)?.value,
      term: document.getElementById(`${prefix}Term`)?.value,
      week_number: document.getElementById(`${prefix}Week`)?.value,
      start_date: document.getElementById(`${prefix}Start`)?.value,
      due_date: document.getElementById(`${prefix}Due`)?.value,
      total_marks: document.getElementById(`${prefix}Marks`)?.value,
      instructions: document.getElementById(`${prefix}Instructions`)?.value,
      resource_attachments: resources
    };
  }

  function wireAssignmentForm(host, prefix, defaultType, state = {}) {
    let editId = state.editId || null;
    const previewEl = document.getElementById(`${prefix}Preview`);

    const loadTable = async () => {
      const tbody = host.querySelector("[data-asgn-list-body]");
      if (!tbody) return;
      const qs = defaultType ? `?type=${encodeURIComponent(defaultType)}` : "";
      try {
        const data = await api(`/api/assignments${qs}`);
        const rows = Array.isArray(data?.assignments) ? data.assignments : [];
        tbody.innerHTML = rows.length
          ? rows
              .map((r) => {
                const id = Number(r.id || 0);
                const st = String(r.status || "draft");
                return `<tr>
                  <td>${esc(r.title || "-")}</td>
                  <td>${esc(r.grade || "-")}</td>
                  <td>${esc(r.learning_area || "-")}</td>
                  <td><span class="imis-asgn-status imis-asgn-status--${escAttr(st)}">${esc(st)}</span></td>
                  <td>${esc(String(r.due_date || "").slice(0, 10) || "-")}</td>
                  <td class="table-actions-cell">
                    <button type="button" class="ax-btn ax-btn--view ax-btn--xs" data-asgn-row-view="${id}" data-keep-button-style="1">View</button>
                    <button type="button" class="ax-btn ax-btn--edit ax-btn--xs" data-asgn-row-edit="${id}" data-keep-button-style="1">Edit</button>
                    <button type="button" class="ax-btn ax-btn--delete ax-btn--xs" data-asgn-row-del="${id}" data-keep-button-style="1">Delete</button>
                  </td>
                </tr>`;
              })
              .join("")
          : `<tr><td colspan="6" class="small-note">No assignments yet.</td></tr>`;
      } catch (error) {
        tbody.innerHTML = `<tr><td colspan="6" class="small-note error">${esc(error.message)}</td></tr>`;
      }
    };

    const fillForm = (row) => {
      if (!row) return;
      editId = Number(row.id || 0);
      document.getElementById(`${prefix}Title`).value = row.title || "";
      document.getElementById(`${prefix}Code`).value = row.assignment_code || "";
      document.getElementById(`${prefix}Area`).value = row.learning_area || "";
      document.getElementById(`${prefix}Grade`).value = row.grade || "";
      document.getElementById(`${prefix}Stream`).value = row.stream || "";
      document.getElementById(`${prefix}Teacher`).value = row.teacher_name || "";
      if (document.getElementById(`${prefix}Type`)) document.getElementById(`${prefix}Type`).value = row.assignment_type || defaultType || "homework";
      document.getElementById(`${prefix}Year`).value = row.academic_year || "";
      document.getElementById(`${prefix}Term`).value = row.term || "";
      document.getElementById(`${prefix}Week`).value = row.week_number || "";
      document.getElementById(`${prefix}Start`).value = String(row.start_date || "").slice(0, 10);
      document.getElementById(`${prefix}Due`).value = String(row.due_date || "").slice(0, 10);
      document.getElementById(`${prefix}Marks`).value = row.total_marks || "";
      document.getElementById(`${prefix}Instructions`).value = row.instructions || "";
    };

    host.querySelectorAll("[data-asgn-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const action = btn.getAttribute("data-asgn-action");
        try {
          if (action === "save") {
            const payload = collectAssignmentPayload(prefix, defaultType);
            if (editId) {
              await api(`/api/assignments/${editId}`, { method: "PUT", body: JSON.stringify(payload) });
              notify("Assignment updated.", "success");
            } else {
              const result = await api("/api/assignments", { method: "POST", body: JSON.stringify(payload) });
              editId = Number(result.id || 0);
              notify(result.message || "Assignment saved.", "success");
            }
            await loadTable();
          } else if (action === "delete") {
            if (!editId || !window.confirm("Delete this assignment?")) return;
            await api(`/api/assignments/${editId}`, { method: "DELETE" });
            editId = null;
            notify("Assignment deleted.", "success");
            await loadTable();
          } else if (action === "preview") {
            const payload = collectAssignmentPayload(prefix, defaultType);
            if (previewEl) {
              previewEl.hidden = false;
              previewEl.textContent = JSON.stringify(payload, null, 2);
            }
            notify("Preview ready below form.", "info");
          } else if (action === "publish" || action === "unpublish") {
            if (!editId) return notify("Save the assignment first.", "warn");
            await api(`/api/assignments/${editId}/publish`, {
              method: "POST",
              body: JSON.stringify({ unpublish: action === "unpublish" })
            });
            notify(action === "publish" ? "Published." : "Unpublished.", "success");
            await loadTable();
          } else if (action === "duplicate") {
            if (!editId) return notify("Select an assignment to duplicate.", "warn");
            const result = await api(`/api/assignments/${editId}/duplicate`, { method: "POST", body: "{}" });
            notify(result.message || "Duplicated.", "success");
            await loadTable();
          } else if (action === "print") {
            window.print();
          } else if (action === "export") {
            const payload = collectAssignmentPayload(prefix, defaultType);
            if (typeof downloadTextFile === "function") {
              downloadTextFile("assignment-export.json", JSON.stringify(payload, null, 2), "application/json");
            }
            notify("Export downloaded.", "success");
          } else if (action === "edit") {
            notify("Load a row with Edit in the table, or save a new record first.", "info");
          }
        } catch (error) {
          notify(error.message || "Action failed.", "error");
        }
      });
    });

    host.addEventListener("click", async (evt) => {
      const viewBtn = evt.target.closest("[data-asgn-row-view]");
      const editBtn = evt.target.closest("[data-asgn-row-edit]");
      const delBtn = evt.target.closest("[data-asgn-row-del]");
      const rowId = Number(
        viewBtn?.getAttribute("data-asgn-row-view") ||
          editBtn?.getAttribute("data-asgn-row-edit") ||
          delBtn?.getAttribute("data-asgn-row-del") ||
          0
      );
      if (!rowId) return;
      if (delBtn) {
        if (!window.confirm("Delete assignment?")) return;
        try {
          await api(`/api/assignments/${rowId}`, { method: "DELETE" });
          notify("Deleted.", "success");
          if (editId === rowId) editId = null;
          await loadTable();
        } catch (error) {
          notify(error.message, "error");
        }
        return;
      }
      try {
        const row = await api(`/api/assignments/${rowId}`);
        if (viewBtn) {
          notify(`${row.title}\nGrade: ${row.grade || "-"} | Due: ${row.due_date || "-"}\n${row.instructions || ""}`, "info");
        } else if (editBtn) {
          fillForm(row);
          notify(`Editing assignment #${rowId}`, "info");
        }
      } catch (error) {
        notify(error.message, "error");
      }
    });

    loadTable();
  }

  async function renderDashboard(host) {
    host.innerHTML = `<div class="section-card-header hub-section-title"><h3>Assignment Dashboard</h3><p class="small-note">Overview of assignments, submissions, and workload.</p></div><div id="asgnDashboardMount"><p class="small-note">Loading…</p></div>`;
    const paint = (stats, demoNote = "") => {
      document.getElementById("asgnDashboardMount").innerHTML = `
        ${demoNote ? `<p class="small-note">${esc(demoNote)}</p>` : ""}
        <div class="imis-asgn-kpi-grid">
          ${kpiCard("Total", stats.total)}
          ${kpiCard("Active", stats.active, "active")}
          ${kpiCard("Completed", stats.completed, "done")}
          ${kpiCard("Pending", stats.pending, "pending")}
          ${kpiCard("Overdue", stats.overdue, "warn")}
          ${kpiCard("Submitted", stats.submitted, "done")}
          ${kpiCard("Unsubmitted", stats.unsubmitted, "warn")}
          ${kpiCard("Avg rate %", stats.avg_submission_rate)}
          ${kpiCard("Avg score", stats.avg_score)}
          ${kpiCard("Notes", stats.notes)}
          ${kpiCard("Holiday tasks", stats.holiday_tasks)}
          ${kpiCard("Projects", stats.projects)}
        </div>
        <div id="asgnChartsMount"></div>`;
      renderCharts(document.getElementById("asgnChartsMount"), stats);
    };
    try {
      const stats = await api("/api/assignments/dashboard");
      paint(stats);
    } catch (error) {
      if (isSsdPortal()) {
        paint(DEMO_DASHBOARD_STATS, "Demo dashboard preview — use Seed demo assignments in Assignment Centre to load live data.");
        notify("Assignments API unavailable — showing demo dashboard. Restart Node server if this persists.", "warn");
        return;
      }
      document.getElementById("asgnDashboardMount").innerHTML = `<p class="small-note error">${esc(error.message)}</p>`;
    }
  }

  function renderTypedList(host, focus, title) {
    const type = TYPE_MAP[focus]?.apiType;
    host.innerHTML = `<div class="section-card-header"><h3>${esc(title)}</h3></div>
      ${assignmentFormHtml(`asgn${focus}`)}
      <div class="dashboard-table-wrap"><table class="dashboard-table"><thead><tr><th>Title</th><th>Grade</th><th>Area</th><th>Status</th><th>Due</th><th>Actions</th></tr></thead><tbody data-asgn-list-body></tbody></table></div>`;
    if (type && document.getElementById(`asgn${focus}Type`)) document.getElementById(`asgn${focus}Type`).value = type;
    wireAssignmentForm(host, `asgn${focus}`, type);
  }

  async function renderNotesCentre(host) {
    host.innerHTML = `<div class="section-card-header"><h3>Learning Notes Centre</h3></div>
      <div class="reg-inline-row reg-inline-row--3">
        <div class="reg-field"><label>Grade</label><select id="asgnNoteGrade">${gradeOptionsHtml()}</select></div>
        <div class="reg-field"><label>Learning area</label><select id="asgnNoteArea">${learningAreaOptionsHtml()}</select></div>
        <div class="reg-field"><label>Topic</label><input id="asgnNoteTopic" /></div>
        <div class="reg-field"><label>Title *</label><input id="asgnNoteTitle" /></div>
        <div class="reg-field reg-field--grow"><label>Note body</label><textarea id="asgnNoteBody" rows="3"></textarea></div>
      </div>
      <div class="imis-toolbar-row" data-keep-button-style="1">
        <button type="button" id="asgnNoteSave" class="ax-btn ax-btn--save ax-btn--sm">Save</button>
        <button type="button" id="asgnNoteRefresh" class="ax-btn ax-btn--refresh ax-btn--sm">Refresh</button>
      </div>
      <div class="dashboard-table-wrap"><table class="dashboard-table"><thead><tr><th>Title</th><th>Grade</th><th>Area</th><th>Topic</th><th>Actions</th></tr></thead><tbody id="asgnNotesBody"></tbody></table></div>`;
    let editNoteId = null;
    const loadNotes = async () => {
      const grade = document.getElementById("asgnNoteGrade")?.value || "";
      const area = document.getElementById("asgnNoteArea")?.value || "";
      const qs = new URLSearchParams();
      if (grade) qs.set("grade", grade);
      if (area) qs.set("learning_area", area);
      const data = await api(`/api/assignments/notes?${qs.toString()}`);
      const rows = Array.isArray(data?.notes) ? data.notes : [];
      document.getElementById("asgnNotesBody").innerHTML = rows.length
        ? rows
            .map((r) => {
              const id = Number(r.id || 0);
              return `<tr><td>${esc(r.title)}</td><td>${esc(r.grade || "-")}</td><td>${esc(r.learning_area || "-")}</td><td>${esc(r.topic || "-")}</td>
                <td><button type="button" class="ax-btn ax-btn--edit ax-btn--xs" data-note-edit="${id}" data-keep-button-style="1">Edit</button>
                <button type="button" class="ax-btn ax-btn--delete ax-btn--xs" data-note-del="${id}" data-keep-button-style="1">Delete</button></td></tr>`;
            })
            .join("")
        : `<tr><td colspan="5" class="small-note">No notes.</td></tr>`;
    };
    document.getElementById("asgnNoteSave")?.addEventListener("click", async () => {
      const payload = {
        grade: document.getElementById("asgnNoteGrade")?.value,
        learning_area: document.getElementById("asgnNoteArea")?.value,
        topic: document.getElementById("asgnNoteTopic")?.value,
        title: document.getElementById("asgnNoteTitle")?.value,
        note_body: document.getElementById("asgnNoteBody")?.value
      };
      try {
        if (editNoteId) await api(`/api/assignments/notes/${editNoteId}`, { method: "PUT", body: JSON.stringify(payload) });
        else await api("/api/assignments/notes", { method: "POST", body: JSON.stringify(payload) });
        editNoteId = null;
        notify("Note saved.", "success");
        await loadNotes();
      } catch (error) {
        notify(error.message, "error");
      }
    });
    document.getElementById("asgnNoteRefresh")?.addEventListener("click", () => loadNotes().catch((e) => notify(e.message, "error")));
    host.addEventListener("click", async (evt) => {
      const editBtn = evt.target.closest("[data-note-edit]");
      const delBtn = evt.target.closest("[data-note-del]");
      if (delBtn) {
        const id = Number(delBtn.getAttribute("data-note-del") || 0);
        if (!window.confirm("Delete note?")) return;
        await api(`/api/assignments/notes/${id}`, { method: "DELETE" });
        await loadNotes();
        return;
      }
      if (editBtn) {
        const id = Number(editBtn.getAttribute("data-note-edit") || 0);
        const data = await api(`/api/assignments/notes?`);
        const row = (data.notes || []).find((n) => Number(n.id) === id);
        if (row) {
          editNoteId = id;
          document.getElementById("asgnNoteGrade").value = row.grade || "";
          document.getElementById("asgnNoteArea").value = row.learning_area || "";
          document.getElementById("asgnNoteTopic").value = row.topic || "";
          document.getElementById("asgnNoteTitle").value = row.title || "";
          document.getElementById("asgnNoteBody").value = row.note_body || "";
        }
      }
    });
    await loadNotes();
  }

  async function renderSubmissions(host, mode = "submit") {
    host.innerHTML = `<div class="section-card-header"><h3>${mode === "marking" ? "Assignment Marking Centre" : "Assignment Submissions"}</h3></div>
      <div class="reg-inline-row reg-inline-row--2">
        <div class="reg-field"><label>Assignment ID</label><input id="asgnSubAssignmentId" type="number" /></div>
        <div class="reg-field"><label>Learner name</label><input id="asgnSubLearner" /></div>
        <div class="reg-field reg-field--grow"><label>Answer / notes</label><textarea id="asgnSubAnswer" rows="2"></textarea></div>
        ${mode === "marking" ? `<div class="reg-field"><label>Score</label><input id="asgnSubScore" type="number" step="0.5" /></div>` : ""}
      </div>
      <div class="imis-toolbar-row" data-keep-button-style="1">
        <button type="button" id="asgnSubSave" class="ax-btn ax-btn--save ax-btn--sm">${mode === "marking" ? "Mark" : "Submit"}</button>
        <button type="button" id="asgnSubRefresh" class="ax-btn ax-btn--refresh ax-btn--sm">Refresh</button>
      </div>
      <div class="dashboard-table-wrap"><table class="dashboard-table"><thead><tr><th>Learner</th><th>Assignment</th><th>Status</th><th>Score</th><th>Submitted</th>${mode === "marking" ? "<th>Action</th>" : ""}</tr></thead><tbody id="asgnSubBody"></tbody></table></div>`;
    const loadSubs = async () => {
      const data = await api("/api/assignments/submissions");
      const rows = Array.isArray(data?.submissions) ? data.submissions : [];
      document.getElementById("asgnSubBody").innerHTML = rows.length
        ? rows
            .map((r) => {
              const st = String(r.status || "pending");
              const markBtn =
                mode === "marking"
                  ? `<td><button type="button" class="ax-btn ax-btn--process ax-btn--xs" data-mark-id="${Number(r.id)}" data-keep-button-style="1">Mark</button></td>`
                  : "";
              return `<tr class="imis-asgn-sub imis-asgn-sub--${escAttr(st)}">
                <td>${esc(r.learner_name || "-")}</td><td>${esc(r.assignment_title || r.assignment_id)}</td>
                <td><span class="imis-asgn-status imis-asgn-status--${escAttr(st)}">${esc(st)}</span></td>
                <td>${esc(r.score ?? "-")}</td><td>${esc(String(r.submitted_at || "").slice(0, 16))}</td>${markBtn}</tr>`;
            })
            .join("")
        : `<tr><td colspan="${mode === "marking" ? 6 : 5}" class="small-note">No submissions.</td></tr>`;
    };
    document.getElementById("asgnSubSave")?.addEventListener("click", async () => {
      try {
        if (mode === "marking") notify("Select Mark on a row, or use row action.", "info");
        else {
          await api("/api/assignments/submissions", {
            method: "POST",
            body: JSON.stringify({
              assignment_id: document.getElementById("asgnSubAssignmentId")?.value,
              learner_name: document.getElementById("asgnSubLearner")?.value,
              answer_text: document.getElementById("asgnSubAnswer")?.value,
              status: "submitted"
            })
          });
          notify("Submission recorded.", "success");
          await loadSubs();
        }
      } catch (error) {
        notify(error.message, "error");
      }
    });
    host.addEventListener("click", async (evt) => {
      const btn = evt.target.closest("[data-mark-id]");
      if (!btn) return;
      const id = Number(btn.getAttribute("data-mark-id") || 0);
      const score = document.getElementById("asgnSubScore")?.value;
      try {
        await api(`/api/assignments/submissions/${id}/mark`, {
          method: "PUT",
          body: JSON.stringify({ score, feedback: document.getElementById("asgnSubAnswer")?.value })
        });
        notify("Marked.", "success");
        await loadSubs();
      } catch (error) {
        notify(error.message, "error");
      }
    });
    document.getElementById("asgnSubRefresh")?.addEventListener("click", () => loadSubs().catch((e) => notify(e.message, "error")));
    await loadSubs();
  }

  async function renderReports(host) {
    const kinds = ["register", "missing", "grade", "teacher", "submission", "marking", "performance", "holiday"];
    host.innerHTML = `<div class="section-card-header"><h3>Assignment Reports</h3></div>
      <div class="reg-inline-row"><div class="reg-field"><label>Report</label>
        <select id="asgnReportKind">${kinds.map((k) => `<option value="${k}">${k.replace(/-/g, " ")}</option>`).join("")}</select>
      </div><button type="button" id="asgnReportRun" class="ax-btn ax-btn--process ax-btn--sm" data-keep-button-style="1">Generate</button>
      <button type="button" id="asgnReportPrint" class="ax-btn ax-btn--print ax-btn--sm" data-keep-button-style="1">Print</button></div>
      <div class="dashboard-table-wrap"><table class="dashboard-table"><thead id="asgnReportHead"></thead><tbody id="asgnReportBody"></tbody></table></div>`;
    document.getElementById("asgnReportRun")?.addEventListener("click", async () => {
      const kind = document.getElementById("asgnReportKind")?.value || "register";
      const data = await api(`/api/assignments/reports/${encodeURIComponent(kind)}`);
      const rows = Array.isArray(data?.rows) ? data.rows : [];
      const keys = rows[0] ? Object.keys(rows[0]) : ["message"];
      document.getElementById("asgnReportHead").innerHTML = `<tr>${keys.map((k) => `<th>${esc(k)}</th>`).join("")}</tr>`;
      document.getElementById("asgnReportBody").innerHTML = rows.length
        ? rows.map((r) => `<tr>${keys.map((k) => `<td>${esc(r[k] ?? "-")}</td>`).join("")}</tr>`).join("")
        : `<tr><td colspan="${keys.length}" class="small-note">No data.</td></tr>`;
    });
    document.getElementById("asgnReportPrint")?.addEventListener("click", () => window.print());
  }

  async function renderAnalytics(host) {
    host.innerHTML = `<div class="section-card-header"><h3>Assignment Analytics</h3></div><div id="asgnAnalyticsMount"><p class="small-note">Loading…</p></div>`;
    const stats = await api("/api/assignments/dashboard");
    document.getElementById("asgnAnalyticsMount").innerHTML = `
      <div class="imis-asgn-kpi-grid">${kpiCard("Submission rate %", stats.avg_submission_rate, "active")}${kpiCard("Average score", stats.avg_score)}${kpiCard("Overdue", stats.overdue, "warn")}</div>
      <div id="asgnAnalyticsCharts"></div>`;
    renderCharts(document.getElementById("asgnAnalyticsCharts"), stats);
  }

  async function renderTemplates(host) {
    host.innerHTML = `<div class="section-card-header"><h3>Assignment Templates</h3></div>
      <div class="reg-inline-row reg-inline-row--2">
        <div class="reg-field"><label>Name</label><input id="asgnTplName" /></div>
        <div class="reg-field"><label>Type</label>
          <select id="asgnTplType"><option value="homework">Homework</option><option value="weekend">Weekend</option><option value="mid-term">Mid-term</option><option value="holiday">Holiday</option><option value="project">Project</option><option value="research">Research</option></select>
        </div>
        <div class="reg-field reg-field--grow"><label>Body</label><textarea id="asgnTplBody" rows="4"></textarea></div>
      </div>
      <div class="imis-toolbar-row" data-keep-button-style="1">
        <button type="button" id="asgnTplSave" class="ax-btn ax-btn--save ax-btn--sm">Save</button>
        <button type="button" id="asgnTplPreview" class="ax-btn ax-btn--view ax-btn--sm">Preview</button>
        <button type="button" id="asgnTplPrint" class="ax-btn ax-btn--print ax-btn--sm">Print</button>
      </div>
      <div class="dashboard-table-wrap"><table class="dashboard-table"><thead><tr><th>Name</th><th>Type</th><th>Updated</th></tr></thead><tbody id="asgnTplBody"></tbody></table></div>`;
    const loadTpl = async () => {
      const data = await api("/api/assignments/templates");
      const rows = Array.isArray(data?.templates) ? data.templates : [];
      document.getElementById("asgnTplBody").innerHTML = rows
        .map((r) => `<tr><td>${esc(r.template_name)}</td><td>${esc(r.template_type)}</td><td>${esc(String(r.updated_at || "").slice(0, 10))}</td></tr>`)
        .join("") || `<tr><td colspan="3" class="small-note">No templates.</td></tr>`;
    };
    document.getElementById("asgnTplSave")?.addEventListener("click", async () => {
      await api("/api/assignments/templates", {
        method: "POST",
        body: JSON.stringify({
          template_name: document.getElementById("asgnTplName")?.value,
          template_type: document.getElementById("asgnTplType")?.value,
          body_html: document.getElementById("asgnTplBody")?.value
        })
      });
      notify("Template saved.", "success");
      await loadTpl();
    });
    document.getElementById("asgnTplPreview")?.addEventListener("click", () => notify(document.getElementById("asgnTplBody")?.value || "Empty template", "info"));
    document.getElementById("asgnTplPrint")?.addEventListener("click", () => window.print());
    await loadTpl();
  }

  async function renderAudit(host) {
    host.innerHTML = `<div class="section-card-header"><h3>Assignment Audit Trail</h3></div><div class="dashboard-table-wrap"><table class="dashboard-table"><thead><tr><th>When</th><th>Entity</th><th>Action</th><th>Detail</th></tr></thead><tbody id="asgnAuditBody"></tbody></table></div>`;
    const data = await api("/api/assignments/audit");
    const rows = Array.isArray(data?.audit) ? data.audit : [];
    document.getElementById("asgnAuditBody").innerHTML = rows.length
      ? rows
          .map(
            (r) => `<tr><td>${esc(String(r.created_at || "").slice(0, 19))}</td><td>${esc(r.entity_type)} #${esc(r.entity_id || "-")}</td><td>${esc(r.action)}</td><td>${esc(r.detail_json || "-")}</td></tr>`
          )
          .join("")
      : `<tr><td colspan="4" class="small-note">No audit entries yet.</td></tr>`;
  }

  function resolveFocus(options = {}) {
    const raw = String(options?.assignmentsFocus || options?.focus || "__empty__").toLowerCase();
    return TYPE_MAP[raw] ? raw : "__empty__";
  }

  async function renderAssignmentsSection(host, focus) {
    if (!host) return;
    const meta = TYPE_MAP[focus] || TYPE_MAP.__empty__;
    host.innerHTML = `<div class="aa-assign-section-host submodule-section-gold"></div>`;
    const inner = host.querySelector(".aa-assign-section-host") || host;

    if (focus === "notes") await renderNotesCentre(inner);
    else if (focus === "templates") await renderTemplates(inner);
    else if (focus === "audit") await renderAudit(inner);
    else if (focus === "demo") {
      inner.innerHTML = `<div class="section-card-header"><h3>Demo Data (SSD)</h3></div>
        <button type="button" id="asgnDemoSeed" class="ax-btn ax-btn--process ax-btn--sm" data-keep-button-style="1">Seed demo assignments</button>
        <p id="asgnDemoStatus" class="small-note"></p>`;
      inner.querySelector("#asgnDemoSeed")?.addEventListener("click", async () => {
        try {
          const result = await api("/api/assignments/demo-data", { method: "POST", body: "{}" });
          const st = inner.querySelector("#asgnDemoStatus");
          if (st) st.textContent = result.message || "Done.";
          notify(result.message, "success");
        } catch (error) {
          const st = inner.querySelector("#asgnDemoStatus");
          if (st) st.textContent = error.message;
          notify(error.message, "error");
        }
      });
    } else {
      renderTypedList(inner, focus, meta.title);
    }
    applyCompactIconButtons?.(inner);
  }

  async function renderAssignmentsHub(options = {}) {
    const focus = resolveFocus(options);
    const meta = TYPE_MAP[focus];
    currentModule = "assignments-hub";
    setActiveSidebarButton("assignments-hub");
    document.getElementById("moduleTitle").textContent = "Assignments & Learning Resources";
    document.getElementById("cards").innerHTML = "";
    const host = document.getElementById("formArea");
    if (!host) return;
    resetDataTable("");
    document.querySelector(".main-content .table-area")?.style && (document.querySelector(".main-content .table-area").style.display = "none");

    if (focus === "__empty__") {
      host.innerHTML = `<div class="module-header-card submodule-section-gold"><h3>Assignments & Learning Resources</h3><p class="small-note">Select a sub-module from the sidebar to open a workspace.</p></div>`;
      resetDataTable("Select a sub-module from the sidebar.");
      applyCompactIconButtons?.(host);
      return;
    }

    if (focus === "notes") await renderNotesCentre(host);
    else if (focus === "templates") await renderTemplates(host);
    else if (focus === "audit") await renderAudit(host);
    else if (focus === "demo") {
      host.innerHTML = `<div class="section-card-header"><h3>Demo Data (SSD)</h3></div>
        <button type="button" id="asgnDemoSeed" class="ax-btn ax-btn--process ax-btn--sm" data-keep-button-style="1">Seed demo assignments</button>
        <p id="asgnDemoStatus" class="small-note"></p>`;
      document.getElementById("asgnDemoSeed")?.addEventListener("click", async () => {
        try {
          const result = await api("/api/assignments/demo-data", { method: "POST", body: "{}" });
          document.getElementById("asgnDemoStatus").textContent = result.message || "Done.";
          notify(result.message, "success");
        } catch (error) {
          document.getElementById("asgnDemoStatus").textContent = error.message;
          notify(error.message, "error");
        }
      });
    } else {
      renderTypedList(host, focus, meta.title);
    }

    applyCompactIconButtons?.(host);
  }

  global.IMIS_ASSIGNMENTS_HUB = { renderAssignmentsHub, renderAssignmentsSection, resolveFocus, TYPE_MAP };
})(typeof window !== "undefined" ? window : globalThis);
