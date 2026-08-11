"use strict";

/**
 * Misconduct & Indiscipline Track — rev147 enterprise hub.
 */
(function initMisconductTrackHub(global) {
  const TABS = [
    { id: "register", label: "Register", icon: "📝" },
    { id: "incidents", label: "Database", icon: "📋" },
    { id: "catalogue", label: "Catalogue", icon: "📚" },
    { id: "stats", label: "Stats", icon: "📊" }
  ];

  const INVESTIGATION_STATUS_OPTIONS = [
    { value: "under_investigation", label: "Under investigation" },
    { value: "pending_investigation", label: "Pending investigation" },
    { value: "closed", label: "Closed" },
    { value: "under_review", label: "Under review" }
  ];

  const REPORT_METHODS = [
    "Direct observation",
    "Learner report",
    "Parent/guardian report",
    "Staff report",
    "Anonymous tip",
    "CCTV / digital evidence",
    "Other"
  ];

  const STATUS_OPTIONS = ["open", "under_review", "resolved", "closed"];

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function apiRequest(path, options = {}) {
    if (typeof global.request === "function") {
      return global.request(path, options);
    }
    const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
    const res = await fetch(path, {
      ...options,
      credentials: "same-origin",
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

  function severityBadge(severity) {
    const key = String(severity || "moderate").toLowerCase();
    return `<span class="misconduct-severity misconduct-severity--${escapeHtml(key)}">${escapeHtml(key)}</span>`;
  }

  async function renderMisconductTrackHub(container, options = {}) {
    if (!container) return;
    if (typeof global.ensureEnterpriseActionsCss === "function") global.ensureEnterpriseActionsCss();

    let activeTab = options.tab || "register";
    let offences = [];
    let incidents = [];
    let stats = null;
    let learners = [];
    let initError = "";

    const loadOffences = async () => {
      const data = await apiRequest("/api/misconduct/offences");
      offences = Array.isArray(data?.rows) ? data.rows : [];
    };

    const loadIncidents = async (filters = {}) => {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.set(key, String(value));
      });
      const qs = params.toString();
      const data = await apiRequest(`/api/misconduct/incidents${qs ? `?${qs}` : ""}`);
      incidents = Array.isArray(data?.rows) ? data.rows : [];
    };

    const loadStats = async () => {
      stats = await apiRequest("/api/misconduct/stats");
    };

    const loadLearners = async (search = "") => {
      const data = await apiRequest(`/api/admission/learners?limit=400&search=${encodeURIComponent(search)}`);
      learners = Array.isArray(data) ? data : Array.isArray(data?.rows) ? data.rows : [];
    };

    const offenceOptions = () =>
      offences
        .map(
          (o) =>
            `<option value="${Number(o.id)}" data-name="${escapeHtml(o.offence_name)}" data-severity="${escapeHtml(o.severity || "moderate")}">${escapeHtml(o.offence_name)}</option>`
        )
        .join("");

    const learnerOptions = () =>
      learners
        .map(
          (l) =>
            `<option value="${Number(l.id)}" data-grade="${escapeHtml(l.grade || "")}" data-stream="${escapeHtml(l.stream || "")}" data-name="${escapeHtml(l.full_name || "")}">${escapeHtml(l.full_name || "-")} (${escapeHtml(l.admission_number || "-")})</option>`
        )
        .join("");

    const showInitBanner = () => {
      const banner = container.querySelector("#misconductInitBanner");
      if (!banner) return;
      if (initError) {
        banner.hidden = false;
        banner.className = "form-notice error";
        banner.textContent = initError;
      } else {
        banner.hidden = true;
        banner.textContent = "";
      }
    };

    const gradeLadder = () => {
      const ladder = global.INSTITUTION_GRADE_LADDER;
      return Array.isArray(ladder) && ladder.length ? ladder : [];
    };

    const uniqueGradesFromLearners = () => {
      const set = new Set(gradeLadder());
      learners.forEach((l) => {
        const g = String(l.grade || l.form_name || "").trim();
        if (g) set.add(g);
      });
      return Array.from(set).sort((a, b) => {
        const ladder = gradeLadder();
        const ai = ladder.indexOf(a);
        const bi = ladder.indexOf(b);
        if (ai >= 0 && bi >= 0) return ai - bi;
        return String(a).localeCompare(String(b));
      });
    };

    const streamsForGrade = (gradeVal) => {
      const set = new Set();
      learners.forEach((l) => {
        const g = String(l.grade || l.form_name || "").trim();
        if (gradeVal && g !== gradeVal) return;
        const s = String(l.stream || "").trim();
        if (s) set.add(s);
      });
      return Array.from(set).sort();
    };

    const paintRegisterTab = async () => {
      const pane = container.querySelector("#misconductTabPane");
      if (!pane) return;
      const today = new Date().toISOString().slice(0, 10);
      try {
        await loadLearners("");
      } catch (_err) {
        /* learners may load on cascade */
      }
      pane.innerHTML = `
        <div class="dashboard-section misconduct-panel">
          <h4>Register New Incident</h4>
          <p class="small-note">Grade → stream → learner → offence → date/time → location → report → investigation.</p>
          <div class="reg-inline-row reg-inline-row--wrap misconduct-cascade-row">
            <div class="reg-field"><label>Grade / Form</label><select id="mcGradeSelect"><option value="">Select grade/form</option></select></div>
            <div class="reg-field"><label>Stream</label><select id="mcStreamSelect"><option value="">Select stream</option></select></div>
            <div class="reg-field reg-field--grow"><label>Learner *</label><select id="mcLearnerId"><option value="">Select learner</option></select></div>
            <div class="reg-field"><label>Offence alleged *</label><select id="mcOffenceId"><option value="">Select offence</option>${offenceOptions()}</select></div>
            <div class="reg-field reg-field--grow" id="mcSpecifyOffenceWrap" hidden><label>Specify the offence</label>
              <input id="mcSpecifyOffence" placeholder="Describe the specific indiscipline conduct" />
            </div>
          </div>
          <div class="reg-inline-row reg-inline-row--wrap misconduct-cascade-row">
            <div class="reg-field"><label>Date *</label><input id="mcIncidentDate" type="date" value="${escapeHtml(today)}" /></div>
            <div class="reg-field"><label>Time</label><input id="mcIncidentTime" type="time" /></div>
            <div class="reg-field reg-field--grow"><label>Where offence was committed</label><input id="mcLocation" placeholder="e.g. Classroom, playground" /></div>
            <div class="reg-field"><label>How reported</label>
              <select id="mcReportMethod">
                <option value="">Select method</option>
                ${REPORT_METHODS.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join("")}
              </select>
            </div>
            <div class="reg-field"><label>Reported to whom</label><input id="mcReportedTo" placeholder="Staff / office" /></div>
          </div>
          <div class="reg-inline-row reg-inline-row--wrap misconduct-cascade-row">
            <div class="reg-field"><label>Investigation status</label>
              <select id="mcInvestigationStatus">
                <option value="">Select status</option>
                ${INVESTIGATION_STATUS_OPTIONS.map((o) => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`).join("")}
              </select>
            </div>
            <div class="reg-field" id="mcExpectedClosureWrap" hidden><label>Investigation expected closure</label>
              <input id="mcExpectedClosure" type="date" />
            </div>
            <div class="reg-field reg-field--grow" id="mcPendingNoteWrap" hidden><label>Pending investigation note</label>
              <input id="mcPendingNote" placeholder="Reason pending / awaiting statements" />
            </div>
            <div class="reg-field"><label>Incident status</label>
              <select id="mcStatus">${STATUS_OPTIONS.map((s) => `<option value="${s}">${escapeHtml(s.replace(/_/g, " "))}</option>`).join("")}</select>
            </div>
            <div class="reg-field reg-field--grow"><label>Investigation outcome</label><textarea id="mcInvestigationOutcome" rows="2" placeholder="Findings and resolution notes"></textarea></div>
          </div>
          <div class="reg-inline-row reg-inline-row--2 misconduct-cascade-row">
            <div class="reg-field reg-field--grow"><label>Action taken</label><textarea id="mcActionTaken" rows="2" placeholder="Disciplinary action"></textarea></div>
            <div class="reg-field"><label>Action by</label><input id="mcActionTakenBy" placeholder="Staff name / role" /></div>
          </div>
          <input id="mcGrade" type="hidden" />
          <input id="mcStream" type="hidden" />
          <div class="iim-actions-row misconduct-actions">
            <button type="button" class="iim-action-btn success" id="mcSaveIncidentBtn">Save incident</button>
          </div>
          <p id="mcRegisterStatus" class="small-note"></p>
        </div>`;

      const learnerSelect = pane.querySelector("#mcLearnerId");
      const gradeSelect = pane.querySelector("#mcGradeSelect");
      const streamSelect = pane.querySelector("#mcStreamSelect");
      const gradeEl = pane.querySelector("#mcGrade");
      const streamEl = pane.querySelector("#mcStream");

      const paintGradeOptions = () => {
        const grades = uniqueGradesFromLearners();
        gradeSelect.innerHTML =
          '<option value="">Select grade/form</option>' +
          grades.map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join("");
      };

      const paintStreamOptions = () => {
        const gradeVal = String(gradeSelect?.value || "").trim();
        const streams = streamsForGrade(gradeVal);
        streamSelect.innerHTML =
          '<option value="">Select stream</option>' +
          streams.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
        if (gradeEl) gradeEl.value = gradeVal;
      };

      const paintLearnerOptions = () => {
        const gradeVal = String(gradeSelect?.value || "").trim();
        const streamVal = String(streamSelect?.value || "").trim();
        const filtered = learners.filter((l) => {
          const g = String(l.grade || l.form_name || "").trim();
          const s = String(l.stream || "").trim();
          if (gradeVal && g !== gradeVal) return false;
          if (streamVal && s !== streamVal) return false;
          return true;
        });
        learnerSelect.innerHTML =
          '<option value="">Select learner</option>' +
          filtered
            .map(
              (l) =>
                `<option value="${Number(l.id)}" data-grade="${escapeHtml(l.grade || l.form_name || "")}" data-stream="${escapeHtml(l.stream || "")}" data-name="${escapeHtml(l.full_name || "")}">${escapeHtml(l.full_name || "-")} (${escapeHtml(l.admission_number || "-")})</option>`
            )
            .join("");
        if (streamEl) streamEl.value = streamVal;
      };

      paintGradeOptions();
      paintStreamOptions();
      paintLearnerOptions();

      const invStatusEl = pane.querySelector("#mcInvestigationStatus");
      const closureWrap = pane.querySelector("#mcExpectedClosureWrap");
      const pendingWrap = pane.querySelector("#mcPendingNoteWrap");
      const syncInvestigationUi = () => {
        const v = String(invStatusEl?.value || "");
        if (closureWrap) closureWrap.hidden = v !== "under_investigation";
        if (pendingWrap) pendingWrap.hidden = v !== "pending_investigation";
      };
      invStatusEl?.addEventListener("change", syncInvestigationUi);
      syncInvestigationUi();

      const offenceSelect = pane.querySelector("#mcOffenceId");
      const specifyWrap = pane.querySelector("#mcSpecifyOffenceWrap");
      const specifyInput = pane.querySelector("#mcSpecifyOffence");
      const boardOffencePattern = /indiscipline|board of management|categorized as indiscipline/i;
      const syncSpecifyOffenceUi = () => {
        const opt = offenceSelect?.selectedOptions?.[0];
        const name = String(opt?.dataset?.name || opt?.textContent || "").trim();
        const show = boardOffencePattern.test(name);
        if (specifyWrap) specifyWrap.hidden = !show;
        if (!show && specifyInput) specifyInput.value = "";
      };
      offenceSelect?.addEventListener("change", syncSpecifyOffenceUi);
      syncSpecifyOffenceUi();

      gradeSelect?.addEventListener("change", () => {
        paintStreamOptions();
        paintLearnerOptions();
      });
      streamSelect?.addEventListener("change", () => {
        paintLearnerOptions();
      });
      learnerSelect?.addEventListener("change", () => {
        const opt = learnerSelect.selectedOptions[0];
        if (!opt) return;
        if (gradeEl) gradeEl.value = opt.dataset.grade || gradeSelect?.value || "";
        if (streamEl) streamEl.value = opt.dataset.stream || streamSelect?.value || "";
      });

      const statusEl = pane.querySelector("#mcRegisterStatus");
      if (statusEl) statusEl.textContent = learners.length ? `${learners.length} learner(s) ready.` : "No learners loaded for this institution.";

      pane.querySelector("#mcSaveIncidentBtn")?.addEventListener("click", async () => {
        const statusEl = pane.querySelector("#mcRegisterStatus");
        const offenceSelectEl = pane.querySelector("#mcOffenceId");
        const offenceOpt = offenceSelectEl?.selectedOptions[0];
        const learnerOpt = learnerSelect?.selectedOptions[0];
        const offenceName = offenceOpt?.dataset?.name || offenceOpt?.textContent || "";
        const specifyText = String(pane.querySelector("#mcSpecifyOffence")?.value || "").trim();
        const payload = {
          learner_id: Number(learnerSelect?.value || 0) || null,
          learner_name: learnerOpt?.dataset?.name || "",
          grade: String(gradeEl?.value || "").trim(),
          stream: String(streamEl?.value || "").trim(),
          offence_id: Number(offenceSelectEl?.value || 0) || null,
          offence_name: specifyText ? `${offenceName}: ${specifyText}` : offenceName,
          incident_date: String(pane.querySelector("#mcIncidentDate")?.value || "").trim(),
          incident_time: String(pane.querySelector("#mcIncidentTime")?.value || "").trim(),
          location: String(pane.querySelector("#mcLocation")?.value || "").trim(),
          report_method: String(pane.querySelector("#mcReportMethod")?.value || "").trim(),
          reported_to: String(pane.querySelector("#mcReportedTo")?.value || "").trim(),
          investigated: ["under_investigation", "closed", "under_review"].includes(
            String(pane.querySelector("#mcInvestigationStatus")?.value || "")
          ),
          investigation_outcome: [
            String(pane.querySelector("#mcInvestigationStatus")?.value || "").trim()
              ? `Investigation status: ${String(pane.querySelector("#mcInvestigationStatus")?.selectedOptions?.[0]?.textContent || "").trim()}`
              : "",
            String(pane.querySelector("#mcExpectedClosure")?.value || "").trim()
              ? `Expected closure: ${String(pane.querySelector("#mcExpectedClosure")?.value || "").trim()}`
              : "",
            String(pane.querySelector("#mcPendingNote")?.value || "").trim()
              ? `Pending note: ${String(pane.querySelector("#mcPendingNote")?.value || "").trim()}`
              : "",
            String(pane.querySelector("#mcInvestigationOutcome")?.value || "").trim()
          ]
            .filter(Boolean)
            .join("\n"),
          action_taken: String(pane.querySelector("#mcActionTaken")?.value || "").trim(),
          action_taken_by: String(pane.querySelector("#mcActionTakenBy")?.value || "").trim(),
          status: String(pane.querySelector("#mcStatus")?.value || "open"),
          severity: offenceOpt?.dataset?.severity || "moderate"
        };
        try {
          await apiRequest("/api/misconduct/incidents", { method: "POST", body: JSON.stringify(payload) });
          if (statusEl) statusEl.textContent = "Incident recorded successfully.";
          await loadIncidents();
        } catch (err) {
          if (statusEl) statusEl.textContent = err.message;
        }
      });
    };

    const paintIncidentsTab = () => {
      const pane = container.querySelector("#misconductTabPane");
      if (!pane) return;
      pane.innerHTML = `
        <div class="dashboard-section misconduct-panel">
          <h4>Incident Register</h4>
          <div class="form-grid misconduct-form-grid misconduct-form-grid--filters">
            <label>Grade</label><input id="mcFilterGrade" placeholder="All grades" />
            <label>Stream</label><input id="mcFilterStream" placeholder="All streams" />
            <label>Offence</label><input id="mcFilterOffence" placeholder="Search offence" />
            <label>Status</label>
            <select id="mcFilterStatus"><option value="">All</option>${STATUS_OPTIONS.map((s) => `<option value="${s}">${escapeHtml(s)}</option>`).join("")}</select>
            <label>From</label><input id="mcFilterFrom" type="date" />
            <label>To</label><input id="mcFilterTo" type="date" />
          </div>
          <div class="iim-actions-row misconduct-actions">
            <button type="button" class="iim-action-btn" id="mcFilterBtn">Apply filters</button>
            <button type="button" class="iim-action-btn" id="mcRefreshIncidentsBtn">Refresh</button>
          </div>
          <div id="mcIncidentList" class="dashboard-table-wrap"></div>
        </div>`;

      const renderList = () => {
        const listEl = pane.querySelector("#mcIncidentList");
        if (!listEl) return;
        if (!incidents.length) {
          listEl.innerHTML = `<p class="small-note">No data entered yet.</p>`;
          return;
        }
        listEl.innerHTML = `
          <table class="dashboard-table misconduct-table">
            <thead>
              <tr>
                <th>Date</th><th>Learner</th><th>Grade</th><th>Offence</th><th>Severity</th><th>Status</th><th>Action</th><th></th>
              </tr>
            </thead>
            <tbody>
              ${incidents
                .map(
                  (row) => `<tr data-id="${Number(row.id)}">
                <td>${escapeHtml(String(row.incident_date || "-"))}</td>
                <td>${escapeHtml(row.resolved_learner_name || row.learner_name || "-")}</td>
                <td>${escapeHtml(row.grade || "-")} ${escapeHtml(row.stream || "")}</td>
                <td>${escapeHtml(row.offence_name || "-")}</td>
                <td>${severityBadge(row.severity)}</td>
                <td>${escapeHtml(String(row.status || "open"))}</td>
                <td>${escapeHtml(String(row.action_taken || "-").slice(0, 60))}${String(row.action_taken || "").length > 60 ? "…" : ""}</td>
                <td><button type="button" class="iim-action-btn misconduct-delete-btn" data-delete-id="${Number(row.id)}">Delete</button></td>
              </tr>`
                )
                .join("")}
            </tbody>
          </table>`;
        listEl.querySelectorAll("[data-delete-id]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const id = btn.getAttribute("data-delete-id");
            if (!id || !global.confirm("Remove this incident record?")) return;
            try {
              await apiRequest(`/api/misconduct/incidents/${id}`, { method: "DELETE" });
              await loadIncidents(readFilters());
              renderList();
            } catch (err) {
              alert(err.message);
            }
          });
        });
      };

      const readFilters = () => ({
        grade: String(pane.querySelector("#mcFilterGrade")?.value || "").trim(),
        stream: String(pane.querySelector("#mcFilterStream")?.value || "").trim(),
        offence: String(pane.querySelector("#mcFilterOffence")?.value || "").trim(),
        status: String(pane.querySelector("#mcFilterStatus")?.value || "").trim(),
        date_from: String(pane.querySelector("#mcFilterFrom")?.value || "").trim(),
        date_to: String(pane.querySelector("#mcFilterTo")?.value || "").trim()
      });

      const refresh = async () => {
        await loadIncidents(readFilters());
        renderList();
      };

      pane.querySelector("#mcFilterBtn")?.addEventListener("click", refresh);
      pane.querySelector("#mcRefreshIncidentsBtn")?.addEventListener("click", refresh);
      renderList();
    };

    const paintCatalogueTab = () => {
      const pane = container.querySelector("#misconductTabPane");
      if (!pane) return;
      pane.innerHTML = `
        <div class="dashboard-section misconduct-panel">
          <h4>Offence Catalogue</h4>
          <p class="small-note">System defaults plus institution uploads. CSV format: <code>offence_code,offence_name,severity,sort_order</code></p>
          <div class="form-grid misconduct-form-grid">
            <label>Upload CSV</label>
            <textarea id="mcCsvUpload" rows="5" placeholder="physical-fights,Physical fights,major,1"></textarea>
          </div>
          <div class="iim-actions-row misconduct-actions">
            <button type="button" class="iim-action-btn success" id="mcUploadOffencesBtn">Upload offences</button>
            <button type="button" class="iim-action-btn" id="mcReloadOffencesBtn">Reload list</button>
          </div>
          <p id="mcCatalogueStatus" class="small-note"></p>
          <div id="mcOffenceList" class="dashboard-table-wrap"></div>
        </div>`;

      const renderOffences = () => {
        const listEl = pane.querySelector("#mcOffenceList");
        if (!listEl) return;
        listEl.innerHTML = `
          <table class="dashboard-table misconduct-table">
            <thead><tr><th>Code</th><th>Offence</th><th>Severity</th><th>Scope</th></tr></thead>
            <tbody>
              ${offences
                .map(
                  (o) => `<tr>
                <td>${escapeHtml(o.offence_code || "-")}</td>
                <td>${escapeHtml(o.offence_name || "-")}</td>
                <td>${severityBadge(o.severity)}</td>
                <td>${o.institution_id ? "Institution" : "System default"}</td>
              </tr>`
                )
                .join("")}
            </tbody>
          </table>`;
      };

      pane.querySelector("#mcUploadOffencesBtn")?.addEventListener("click", async () => {
        const statusEl = pane.querySelector("#mcCatalogueStatus");
        const csv = String(pane.querySelector("#mcCsvUpload")?.value || "").trim();
        try {
          const result = await apiRequest("/api/misconduct/offences/upload", {
            method: "POST",
            body: JSON.stringify({ csv })
          });
          if (statusEl) {
            statusEl.textContent = `${result.message || "Uploaded."} Inserted: ${result.inserted || 0}, updated: ${result.updated || 0}.`;
          }
          await loadOffences();
          renderOffences();
        } catch (err) {
          if (statusEl) statusEl.textContent = err.message;
        }
      });

      pane.querySelector("#mcReloadOffencesBtn")?.addEventListener("click", async () => {
        await loadOffences();
        renderOffences();
      });

      renderOffences();
    };

    const paintStatsTab = () => {
      const pane = container.querySelector("#misconductTabPane");
      if (!pane) return;
      const totals = stats?.totals || {};
      const byOffence = Array.isArray(stats?.byOffence) ? stats.byOffence : [];
      const gradeSummary = stats?.gradeSummary || { grades: [], totalIncidents: 0 };
      pane.innerHTML = `
        <div class="dashboard-section misconduct-panel">
          <h4>Summary Statistics</h4>
          <div class="misconduct-stats-grid">
            <div class="misconduct-stat-card"><span>Total incidents</span><strong>${escapeHtml(String(totals.total || 0))}</strong></div>
            <div class="misconduct-stat-card"><span>Open</span><strong>${escapeHtml(String(totals.open_count || 0))}</strong></div>
            <div class="misconduct-stat-card"><span>Under review</span><strong>${escapeHtml(String(totals.under_review_count || 0))}</strong></div>
            <div class="misconduct-stat-card"><span>Critical</span><strong>${escapeHtml(String(totals.critical_count || 0))}</strong></div>
            <div class="misconduct-stat-card"><span>Investigated</span><strong>${escapeHtml(String(totals.investigated_count || 0))}</strong></div>
          </div>
          <h4 class="misconduct-subheading">By grade (recorded incidents)</h4>
          <div class="population-level-row population-level-row--misconduct">
            ${(gradeSummary.grades || [])
              .map(
                (g, index) => `<div class="misconduct-grade-chip" style="--chip-color:${escapeHtml(global.chartColorAt ? global.chartColorAt(index) : "#f59e0b")}">
              <span class="misconduct-grade-chip__label">${escapeHtml(g.grade || "-")}</span>
              <span class="misconduct-grade-chip__count">${escapeHtml(String(g.total || 0))} incident(s)</span>
              <div class="misconduct-severity-bar" aria-hidden="true">
                <span class="misconduct-severity-bar__minor" style="flex:${Number(g.minor || 0)}"></span>
                <span class="misconduct-severity-bar__moderate" style="flex:${Number(g.moderate || 0)}"></span>
                <span class="misconduct-severity-bar__major" style="flex:${Number(g.major || 0)}"></span>
                <span class="misconduct-severity-bar__critical" style="flex:${Number(g.critical || 0)}"></span>
              </div>
            </div>`
              )
              .join("") || '<p class="small-note">No grade-level incidents recorded yet.</p>'}
          </div>
          <h4 class="misconduct-subheading">Top offences</h4>
          <table class="dashboard-table misconduct-table">
            <thead><tr><th>Offence</th><th>Count</th></tr></thead>
            <tbody>
              ${byOffence.map((row) => `<tr><td>${escapeHtml(row.offence_name || "-")}</td><td>${escapeHtml(String(row.total || 0))}</td></tr>`).join("") || "<tr><td colspan=\"2\">No data yet.</td></tr>"}
            </tbody>
          </table>
        </div>`;
    };

    const paintActiveTab = async () => {
      const pane = container.querySelector("#misconductTabPane");
      if (pane) pane.innerHTML = `<p class="small-note">Loading tab…</p>`;
      try {
        if (activeTab === "register") {
          await paintRegisterTab();
        } else if (activeTab === "incidents" || activeTab === "database") {
          await loadIncidents();
          if (!incidents.length) {
            if (pane) pane.innerHTML = `<div class="dashboard-section misconduct-panel"><h4>Misconduct &amp; Indiscipline Database</h4><p class="small-note">No data entered yet.</p></div>`;
          } else {
            paintIncidentsTab();
          }
        } else if (activeTab === "catalogue") {
          try {
            await loadOffences();
          } catch (err) {
            initError = err.message;
            showInitBanner();
          }
          paintCatalogueTab();
        } else if (activeTab === "stats") {
          await loadStats();
          paintStatsTab();
        }
      } catch (err) {
        if (pane) {
          pane.innerHTML = `<p class="small-note error">${escapeHtml(err.message)}</p>`;
        }
      }
    };

    container.innerHTML = `
      ${options.aaEmbed ? "" : `<div class="module-header-card misconduct-header submodule-section-gold">
        <h3>Misconduct &amp; Indiscipline Track</h3>
        <p class="small-note">Record incidents, browse the discipline database, manage offence catalogue, and view statistics.</p>
      </div>`}
      <p id="misconductInitBanner" class="form-notice" hidden></p>
      ${options.aaSingleTab ? "" : `<div class="submodule-tab-bar misconduct-tab-row imis-inline-icon-toolbar" role="tablist" aria-label="Misconduct sub-modules" data-keep-button-style="1">
        ${TABS.map(
          (tab) =>
            `<button type="button" role="tab" class="submodule-tab-chip${tab.id === activeTab ? " is-active" : ""}" data-mc-tab="${escapeHtml(tab.id)}" title="${escapeHtml(tab.label)}" aria-selected="${tab.id === activeTab ? "true" : "false"}" data-keep-button-style="1">
              <span class="submodule-tab-icon" aria-hidden="true">${tab.icon || "▪"}</span>
              <span class="submodule-tab-label">${escapeHtml(tab.label)}</span>
            </button>`
        ).join("")}
      </div>`}
      <div id="misconductTabPane"></div>`;

    if (!options.aaSingleTab) {
      container.querySelectorAll("[data-mc-tab]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          activeTab = btn.getAttribute("data-mc-tab") || "register";
          container.querySelectorAll("[data-mc-tab]").forEach((b) => b.classList.toggle("is-active", b === btn));
          await paintActiveTab();
        });
      });
    }

    try {
      await loadOffences();
    } catch (err) {
      initError = err.message;
    }
    showInitBanner();
    await paintActiveTab();
  }

  global.renderMisconductTrackHub = renderMisconductTrackHub;
})(typeof window !== "undefined" ? window : globalThis);
