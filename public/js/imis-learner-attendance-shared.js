/**
 * Shared factory for IMIS Learner Attendance & Daily Register Management (rev339).
 */
(function (global) {
  const API = "/api/learner-attendance";
  const CLOCK_METHODS = ["fingerprint", "face", "RFID", "QR", "mobile", "manual"];
  const COCUR_TYPES = ["club", "sports", "assembly", "CBC activity", "trip"];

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

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function kpiGrid(stats, keys) {
    return `<div class="imis-vacancies-kpi-grid imis-standalone-kpi-grid imis-lam-kpi-grid">${keys
      .map(
        (k) =>
          `<div class="imis-vacancies-kpi imis-lam-kpi"><span class="imis-vacancies-kpi__value">${esc(stats[k.key] ?? k.fallback ?? 0)}${esc(k.suffix || "")}</span><span class="imis-vacancies-kpi__label">${esc(k.label)}</span></div>`
      )
      .join("")}</div>`;
  }

  function toolbarHtml(buttons = []) {
    return `<div class="imis-toolbar-row imis-standalone-toolbar imis-lam-toolbar" data-keep-button-style="1">${buttons
      .map(
        (b) =>
          `<button type="button" class="ax-btn ax-btn--${b.tone || "sm"} ax-btn--sm" id="${esc(b.id)}" title="${esc(b.label)}"><i class="fa-solid ${esc(b.icon || "fa-circle")}"></i> ${esc(b.label)}</button>`
      )
      .join("")}</div>`;
  }

  function outputBarHtml(prefix = "lamOut") {
    return `<div class="imis-toolbar-row imis-lam-output-bar" data-keep-button-style="1">
      <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="${prefix}View" title="View"><i class="fa-solid fa-eye"></i> View</button>
      <button type="button" class="ax-btn ax-btn--print ax-btn--sm" id="${prefix}Print" title="Print"><i class="fa-solid fa-print"></i> Print</button>
      <button type="button" class="ax-btn ax-btn--save ax-btn--sm" id="${prefix}Csv" title="CSV"><i class="fa-solid fa-file-csv"></i> CSV</button>
      <button type="button" class="ax-btn ax-btn--save ax-btn--sm" id="${prefix}Pdf" title="PDF"><i class="fa-solid fa-file-pdf"></i> PDF</button>
    </div>`;
  }

  function wireOutputBar(host, prefix, title, getQuery = () => "") {
    const downloadReport = async (format, filename) => {
      const path = `${API}/reports/${format}?${getQuery()}`;
      try {
        if (typeof downloadWithAuth === "function") {
          await downloadWithAuth(path, filename);
          return;
        }
        if (typeof request === "function") {
          const blob = await fetch(path, {
            credentials: "same-origin",
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token") || localStorage.getItem("imis_token") || ""}`,
              Accept: format === "pdf" ? "application/pdf" : "text/csv"
            }
          }).then(async (res) => {
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || `Export failed (${res.status})`);
            }
            return res.blob();
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          a.click();
          URL.revokeObjectURL(url);
          return;
        }
        window.open(path, "_blank");
      } catch (err) {
        alert(err.message || "Export failed.");
      }
    };
    host.querySelector(`#${prefix}Print`)?.addEventListener("click", () => window.print());
    host.querySelector(`#${prefix}View`)?.addEventListener("click", () => {
      const text = host.querySelector(".imis-lam-table-wrap")?.innerText || title;
      alert(String(text).slice(0, 4000) || "No data.");
    });
    host.querySelector(`#${prefix}Csv`)?.addEventListener("click", () => {
      void downloadReport("csv", `${title.replace(/\s+/g, "-").toLowerCase()}.csv`);
    });
    host.querySelector(`#${prefix}Pdf`)?.addEventListener("click", () => {
      void downloadReport("pdf", `${title.replace(/\s+/g, "-").toLowerCase()}.pdf`);
    });
  }

  function classTeacherPortalScope() {
    const ctx = global.portalContext || {};
    const role = String(ctx.role || ctx.user_role || "").toUpperCase().replace(/\s+/g, "_");
    if (role !== "CLASS_TEACHER") return null;
    const grade = String(ctx.assigned_grade || "").trim();
    if (!grade) return null;
    return {
      grade,
      stream: String(ctx.assigned_stream || "").trim()
    };
  }

  function tableHtml(columns, rows, rowFn) {
    return `<div class="imis-standalone-table-wrap imis-lam-table-wrap"><table class="dashboard-table"><thead><tr>${columns
      .map((c) => `<th>${esc(c)}</th>`)
      .join("")}</tr></thead><tbody>${rows.length ? rows.map((r, i) => rowFn(r, i)).join("") : `<tr><td colspan="${columns.length}">No records.</td></tr>`}</tbody></table></div>`;
  }

  function trendBars(trends) {
    if (!trends?.length) return `<p class="small-note">No trend data.</p>`;
    const max = Math.max(...trends.map((t) => Number(t.present || 0)), 1);
    return `<div class="imis-hub-trend-bars">${trends
      .map((t) => {
        const val = Number(t.present || 0);
        const pct = Math.max(4, Math.round((val / max) * 100));
        return `<div class="imis-hub-trend-bars__row"><span class="imis-hub-trend-bars__label">${esc(t.date)}</span><span class="imis-hub-trend-bars__track"><span class="imis-hub-trend-bars__fill imis-lam-trend-fill" style="width:${pct}%"></span></span><span class="imis-hub-trend-bars__val">${esc(val)}</span></div>`;
      })
      .join("")}</div>`;
  }

  function statusBadge(status) {
    const s = String(status || "").toLowerCase();
    const tone = s.includes("present") || s.includes("approved") || s.includes("sent") || s.includes("online")
      ? "green"
      : s.includes("late") || s.includes("pending") || s.includes("moderate")
        ? "amber"
        : s.includes("absent") || s.includes("reject") || s.includes("high")
          ? "red"
          : s.includes("excused")
            ? "cyan"
            : "cyan";
    return `<span class="imis-lam-badge imis-lam-badge--${tone}">${esc(status || "—")}</span>`;
  }

  function panelHeader(title, subtitle) {
    return `<div class="section-card-header hub-section-title submodule-section-gold imis-lam-panel-header"><h3>${esc(title)}</h3><p class="small-note">${esc(subtitle || "")}</p></div>`;
  }

  function readableWrap(inner) {
    return `<div class="imis-standalone-readable imis-lam-readable">${inner}</div>`;
  }

  function photoCell(url, name) {
    if (url) return `<img src="${esc(url)}" alt="" class="imis-lam-photo" width="32" height="32" />`;
    const initials = String(name || "?")
      .split(" ")
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
    return `<span class="imis-lam-photo imis-lam-photo--placeholder">${esc(initials)}</span>`;
  }

  function clockMethodOptions(selected = "manual") {
    return CLOCK_METHODS.map((m) => `<option value="${esc(m)}"${m === selected ? " selected" : ""}>${esc(m)}</option>`).join("");
  }

  const DASHBOARD_KPIS = [
    { key: "learners_present", label: "Learners present" },
    { key: "learners_expected", label: "Learners expected" },
    { key: "total_absent", label: "Absent" },
    { key: "excused", label: "Excused" },
    { key: "late_today", label: "Late today" },
    { key: "attendance_rate", label: "Attendance rate", suffix: "%" },
    { key: "corrections_pending", label: "Pending corrections" },
    { key: "parent_notifications_sent", label: "Parent alerts sent" },
    { key: "parent_notifications_pending", label: "Parent alerts pending" },
    { key: "biometric_enrollment_rate", label: "Biometric enrolled", suffix: "%" },
    { key: "geofence_violations", label: "Geofence violations" }
  ];

  async function renderDashboard(host) {
    host.innerHTML = readableWrap(`${panelHeader("Attendance Dashboard", "Learner KPIs, trends, and operational alerts.")}<div id="lamDashMount"><p class="small-note">Loading…</p></div>`);
    const mount = host.querySelector("#lamDashMount");
    try {
      const [stats, trends] = await Promise.all([api(`${API}/dashboard`), api(`${API}/trends?days=7`)]);
      mount.innerHTML = `
        ${stats.demo ? '<p class="small-note">Demo metrics when institution scope unavailable.</p>' : ""}
        ${kpiGrid(stats, DASHBOARD_KPIS)}
        <section class="dashboard-section imis-lam-section"><h4>7-day learner present trend</h4>${trendBars(trends.trends)}</section>`;
    } catch (e) {
      mount.innerHTML = `<p class="small-note">${esc(e.message)}</p>`;
    }
  }

  async function renderDailyRegister(host) {
    const ctScope = classTeacherPortalScope();
    host.innerHTML = readableWrap(`
      ${panelHeader("Daily Register", "No, Photo, LSIN, Admission, Name, Gender, Grade, Stream, Status, Time In/Out, Method, Remarks.")}
      ${ctScope ? `<p class="small-note">Class teacher scope: <strong>${esc(ctScope.grade)}</strong>${ctScope.stream ? ` · Stream <strong>${esc(ctScope.stream)}</strong>` : ""}</p>` : ""}
      <div class="imis-lam-filters">
        <label>Date <input type="date" id="lamDrDate" value="${todayIso()}" /></label>
        <label>Grade <select id="lamDrGrade"><option value="">All</option>${["Grade 1","Grade 2","Grade 3","Grade 4","Grade 5","Grade 6","Grade 7","Grade 8","Grade 9"].map((g) => `<option value="${g}">${g}</option>`).join("")}</select></label>
        <label>Stream <select id="lamDrStream"><option value="">All</option><option>A</option><option>B</option><option>C</option><option>D</option></select></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="lamDrRefresh"><i class="fa-solid fa-rotate"></i> Refresh</button>
      </div>
      <form id="lamClockForm" class="imis-standalone-form imis-lam-clock-form">
        <div class="imis-lam-clock-row">
          <label>Learner name<input name="learner_name" required placeholder="Full name" /></label>
          <label>LSIN<input name="lsin" placeholder="LSN-0001" /></label>
          <label>Method<select name="method">${clockMethodOptions("fingerprint")}</select></label>
          <label>Action<select name="event_type"><option value="clock_in">Clock In</option><option value="clock_out">Clock Out</option></select></label>
        </div>
        <div class="imis-lam-clock-row">
          <label>Grade<select name="grade"><option value="">—</option>${["Grade 1","Grade 2","Grade 3","Grade 4","Grade 5","Grade 6","Grade 7","Grade 8"].map((g) => `<option>${g}</option>`).join("")}</select></label>
          <label>Stream<select name="stream"><option value="">—</option><option>A</option><option>B</option><option>C</option><option>D</option></select></label>
          <label>GPS Lat<input name="gps_lat" placeholder="-1.286389" /></label>
          <label>GPS Lng<input name="gps_lng" placeholder="36.817223" /></label>
        </div>
        ${toolbarHtml([{ id: "lamClockSubmit", label: "Clock", tone: "save", icon: "fa-clock" }])}
      </form>
      ${outputBarHtml("lamDr")}
      <div id="lamDrTable"><p class="small-note">Loading register…</p></div>`);

    const form = host.querySelector("#lamClockForm");
    const gradeEl = host.querySelector("#lamDrGrade");
    const streamEl = host.querySelector("#lamDrStream");
    if (ctScope && gradeEl) {
      gradeEl.value = ctScope.grade;
      gradeEl.disabled = true;
      if (ctScope.stream && streamEl) {
        streamEl.value = ctScope.stream;
        streamEl.disabled = true;
      }
    }
    const roleKey = String(global.portalContext?.role || global.portalContext?.user_role || "")
      .toUpperCase()
      .replace(/\s+/g, "_");
    const adminRoles = new Set([
      "SYSTEM_DEVELOPER",
      "ADMIN",
      "HEAD_OF_INSTITUTION",
      "DEPUTY_HEAD_OF_INSTITUTION",
      "ICT_MANAGER",
      "SYSTEM_ADMINISTRATOR"
    ]);
    const canMarkRegister = adminRoles.has(roleKey) || roleKey === "CLASS_TEACHER";
    if (!canMarkRegister && form) form.style.display = "none";

    async function load() {
      const date = host.querySelector("#lamDrDate")?.value || todayIso();
      const grade = host.querySelector("#lamDrGrade")?.value || "";
      const stream = host.querySelector("#lamDrStream")?.value || "";
      const params = new URLSearchParams({ date });
      if (grade) params.set("grade", grade);
      if (stream) params.set("stream", stream);
      const data = await api(`${API}/daily-register?${params}`);
      const rows = data.rows || [];
      host.querySelector("#lamDrTable").innerHTML = tableHtml(
        ["No", "Photo", "LSIN", "Admission", "Name", "Gender", "Grade", "Stream", "Status", "Time In", "Time Out", "Method", "Remarks"],
        rows,
        (r, i) =>
          `<tr><td>${esc(r.row_no || i + 1)}</td><td>${photoCell(r.photo_url, r.learner_name)}</td><td>${esc(r.lsin)}</td><td>${esc(r.admission_no || "—")}</td><td>${esc(r.learner_name)}</td><td>${esc(r.gender || "—")}</td><td>${esc(r.grade || "—")}</td><td>${esc(r.stream || "—")}</td><td>${statusBadge(r.status)}</td><td>${esc(r.time_in || "—")}</td><td>${esc(r.time_out || "—")}</td><td>${esc(r.method || "—")}</td><td>${esc(r.remarks || "—")}</td></tr>`
      );
      wireOutputBar(host, "lamDr", "Daily Register", () => params.toString());
    }

    host.querySelector("#lamClockSubmit")?.addEventListener("click", async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form).entries());
      body.date = host.querySelector("#lamDrDate")?.value || todayIso();
      try {
        const result = await api(`${API}/clock`, { method: "POST", body: JSON.stringify(body) });
        alert(result.message || "Clock recorded.");
        await load();
      } catch (err) {
        alert(err.message || "Clock failed.");
      }
    });
    host.querySelector("#lamDrRefresh")?.addEventListener("click", load);
    await load();
  }

  async function renderAttendanceDatabase(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Learner Attendance Database", "Unified learner attendance records across grades and streams.")}
      <div class="imis-lam-filters">
        <label>Date <input type="date" id="lamDbDate" value="${todayIso()}" /></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="lamDbRefresh"><i class="fa-solid fa-rotate"></i> Refresh</button>
      </div>
      ${outputBarHtml("lamDb")}
      <div id="lamDbTable"><p class="small-note">Loading…</p></div>`);

    async function load() {
      const date = host.querySelector("#lamDbDate")?.value || todayIso();
      const data = await api(`${API}/attendance-database?date=${encodeURIComponent(date)}`);
      const rows = data.rows || [];
      host.querySelector("#lamDbTable").innerHTML = tableHtml(
        ["No", "LSIN", "Name", "Grade", "Stream", "Date", "In", "Out", "Status", "Late", "Method", "Geofence"],
        rows,
        (r, i) =>
          `<tr><td>${i + 1}</td><td>${esc(r.lsin)}</td><td>${esc(r.learner_name)}</td><td>${esc(r.grade)}</td><td>${esc(r.stream)}</td><td>${esc(r.register_date || date)}</td><td>${esc(r.time_in || "—")}</td><td>${esc(r.time_out || "—")}</td><td>${statusBadge(r.status)}</td><td>${esc(r.late_minutes || 0)}</td><td>${esc(r.method || "—")}</td><td>${r.geofence_valid !== 0 ? "OK" : "Fail"}</td></tr>`
      );
      wireOutputBar(host, "lamDb", "attendance-database", () => `date=${encodeURIComponent(date)}`);
    }
    host.querySelector("#lamDbRefresh")?.addEventListener("click", load);
    await load();
  }

  async function renderLessonAttendance(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Lesson Attendance Register", "Period-by-period learner lesson attendance.")}
      <div class="imis-lam-filters">
        <label>Date <input type="date" id="lamLessonDate" value="${todayIso()}" /></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="lamLessonRefresh"><i class="fa-solid fa-rotate"></i> Refresh</button>
      </div>
      ${outputBarHtml("lamLesson")}
      <div id="lamLessonTable"><p class="small-note">Loading…</p></div>`);

    async function load() {
      const date = host.querySelector("#lamLessonDate")?.value || todayIso();
      const data = await api(`${API}/lesson-attendance?date=${encodeURIComponent(date)}`);
      host.querySelector("#lamLessonTable").innerHTML = tableHtml(
        ["LSIN", "Learner", "Grade", "Stream", "Subject", "Period", "Teacher", "Time In", "Status", "Method"],
        data.rows || [],
        (r) =>
          `<tr><td>${esc(r.lsin)}</td><td>${esc(r.learner_name)}</td><td>${esc(r.grade)}</td><td>${esc(r.stream)}</td><td>${esc(r.subject)}</td><td>${esc(r.lesson_period)}</td><td>${esc(r.teacher_name || "—")}</td><td>${esc(r.time_in || "—")}</td><td>${statusBadge(r.status)}</td><td>${esc(r.method || "—")}</td></tr>`
      );
      wireOutputBar(host, "lamLesson", "lesson-attendance", () => `date=${encodeURIComponent(date)}&type=lesson-attendance`);
    }
    host.querySelector("#lamLessonRefresh")?.addEventListener("click", load);
    await load();
  }

  async function renderExamAttendance(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Examination Attendance", "Exam session attendance by room and paper.")}
      <div class="imis-lam-filters">
        <label>Date <input type="date" id="lamExamDate" value="${todayIso()}" /></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="lamExamRefresh"><i class="fa-solid fa-rotate"></i> Refresh</button>
      </div>
      ${outputBarHtml("lamExam")}
      <div id="lamExamTable"><p class="small-note">Loading…</p></div>`);

    async function load() {
      const date = host.querySelector("#lamExamDate")?.value || todayIso();
      const data = await api(`${API}/exam-attendance?date=${encodeURIComponent(date)}`);
      host.querySelector("#lamExamTable").innerHTML = tableHtml(
        ["LSIN", "Learner", "Grade", "Stream", "Exam", "Paper", "Room", "Time In", "Status", "Method"],
        data.rows || [],
        (r) =>
          `<tr><td>${esc(r.lsin)}</td><td>${esc(r.learner_name)}</td><td>${esc(r.grade)}</td><td>${esc(r.stream)}</td><td>${esc(r.exam_name)}</td><td>${esc(r.paper_code || "—")}</td><td>${esc(r.room || "—")}</td><td>${esc(r.time_in || "—")}</td><td>${statusBadge(r.status)}</td><td>${esc(r.method || "—")}</td></tr>`
      );
      wireOutputBar(host, "lamExam", "exam-attendance", () => `date=${encodeURIComponent(date)}`);
    }
    host.querySelector("#lamExamRefresh")?.addEventListener("click", load);
    await load();
  }

  async function renderCocurricular(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Co-Curricular Attendance", "Club, sports, assembly, CBC activity, and trip registers.")}
      <div class="imis-lam-filters">
        <label>Date <input type="date" id="lamCocoDate" value="${todayIso()}" /></label>
        <label>Activity <select id="lamCocoType"><option value="">All</option>${COCUR_TYPES.map((t) => `<option value="${t}">${t}</option>`).join("")}</select></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="lamCocoRefresh"><i class="fa-solid fa-rotate"></i> Refresh</button>
      </div>
      ${outputBarHtml("lamCoco")}
      <div id="lamCocoTable"><p class="small-note">Loading…</p></div>`);

    async function load() {
      const date = host.querySelector("#lamCocoDate")?.value || todayIso();
      const activityType = host.querySelector("#lamCocoType")?.value || "";
      const params = new URLSearchParams({ date });
      if (activityType) params.set("activity_type", activityType);
      const data = await api(`${API}/cocurricular?${params}`);
      host.querySelector("#lamCocoTable").innerHTML = tableHtml(
        ["Type", "Activity", "LSIN", "Learner", "Grade", "Stream", "Time In", "Status", "Method"],
        data.rows || [],
        (r) =>
          `<tr><td>${esc(r.activity_type)}</td><td>${esc(r.activity_name || "—")}</td><td>${esc(r.lsin)}</td><td>${esc(r.learner_name)}</td><td>${esc(r.grade)}</td><td>${esc(r.stream)}</td><td>${esc(r.time_in || "—")}</td><td>${statusBadge(r.status)}</td><td>${esc(r.method || "—")}</td></tr>`
      );
      wireOutputBar(host, "lamCoco", "cocurricular", () => params.toString());
    }
    host.querySelector("#lamCocoRefresh")?.addEventListener("click", load);
    await load();
  }

  async function renderBiometricCentre(host) {
    host.innerHTML = readableWrap(`${panelHeader("Biometric Attendance Centre", "Learner fingerprint, face, RFID, and QR enrollment.")}<div id="lamBioMount"><p class="small-note">Loading…</p></div>`);
    const data = await api(`${API}/biometric`);
    host.querySelector("#lamBioMount").innerHTML = `
      ${data.demo ? '<p class="small-note">Demo data</p>' : ""}
      ${kpiGrid(data, [
        { key: "enrolled", label: "Enrolled" },
        { key: "total", label: "Total learners" },
        { key: "enrollment_rate", label: "Enrollment rate", suffix: "%" }
      ])}
      ${tableHtml(["Learner", "LSIN", "Grade", "Fingerprint", "Face", "RFID", "QR", "Status"], data.rows || [], (r) =>
        `<tr><td>${esc(r.learner_name)}</td><td>${esc(r.lsin)}</td><td>${esc(r.grade || "—")}</td><td>${r.fingerprint_enrolled ? "Yes" : "No"}</td><td>${r.face_enrolled ? "Yes" : "No"}</td><td>${esc(r.rfid_card || "—")}</td><td>${esc(r.qr_code || "—")}</td><td>${statusBadge(r.status)}</td></tr>`
      )}`;
  }

  async function renderCommandCentre(host) {
    host.innerHTML = readableWrap(`${panelHeader("Attendance Command Centre", "Live learner clock event feed.")}<div id="lamCmdMount"><p class="small-note">Loading…</p></div>`);
    const data = await api(`${API}/command-centre`);
    host.querySelector("#lamCmdMount").innerHTML = `
      ${data.demo ? '<p class="small-note">Live demo feed</p>' : ""}
      ${tableHtml(["Time", "Learner", "LSIN", "Event", "Method", "Geofence"], data.feed || [], (r) =>
        `<tr><td>${esc(r.event_time || "—")}</td><td>${esc(r.learner_name)}</td><td>${esc(r.lsin || "—")}</td><td>${esc(r.event_type)}</td><td>${esc(r.method || "—")}</td><td>${r.geofence_valid ? statusBadge("OK") : statusBadge("Outside")}</td></tr>`
      )}
      ${toolbarHtml([{ id: "lamCmdRefresh", label: "Refresh Feed", tone: "process", icon: "fa-satellite-dish" }])}`;
    host.querySelector("#lamCmdRefresh")?.addEventListener("click", () => renderCommandCentre(host));
  }

  async function renderParentNotifications(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Parent Notification Centre", "Absence and lateness alerts to parents via SMS/email.")}
      ${toolbarHtml([{ id: "lamParentRefresh", label: "Refresh", tone: "process", icon: "fa-rotate" }])}
      <div id="lamParentTable"><p class="small-note">Loading…</p></div>`);

    async function load() {
      const data = await api(`${API}/parent-notifications`);
      host.querySelector("#lamParentTable").innerHTML = tableHtml(
        ["Ref", "Learner", "LSIN", "Channel", "Trigger", "Message", "Status", "Date", "Actions"],
        data.rows || [],
        (r) =>
          `<tr><td>${esc(r.notification_ref)}</td><td>${esc(r.learner_name)}</td><td>${esc(r.lsin)}</td><td>${esc(r.channel)}</td><td>${esc(r.trigger_type)}</td><td>${esc(String(r.message_body || "").slice(0, 60))}</td><td>${statusBadge(r.status)}</td><td>${esc(r.register_date || "—")}</td><td>${
            r.status === "Pending" ? `<button type="button" class="ax-btn ax-btn--save ax-btn--sm lam-parent-send" data-id="${r.id}">Send</button>` : "—"
          }</td></tr>`
      );
      host.querySelectorAll(".lam-parent-send").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await api(`${API}/parent-notifications/send`, { method: "POST", body: JSON.stringify({ id: btn.dataset.id }) });
          await load();
        });
      });
    }
    host.querySelector("#lamParentRefresh")?.addEventListener("click", load);
    await load();
  }

  async function renderCorrections(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Attendance Corrections Centre", "Submit and approve learner attendance corrections.")}
      ${toolbarHtml([
        { id: "lamCorrRefresh", label: "Refresh", tone: "process", icon: "fa-rotate" },
        { id: "lamCorrNew", label: "New Request", tone: "register", icon: "fa-plus" }
      ])}
      <form id="lamCorrForm" class="imis-standalone-form imis-lam-corr-form" hidden>
        <label>Learner<input name="learner_name" required /></label>
        <label>LSIN<input name="lsin" /></label>
        <label>Date<input type="date" name="register_date" value="${todayIso()}" /></label>
        <label>Field<select name="field_changed"><option value="time_in">Time In</option><option value="time_out">Time Out</option><option value="status">Status</option></select></label>
        <label>Original<input name="original_value" /></label>
        <label>Corrected<input name="corrected_value" /></label>
        <label>Reason<textarea name="reason"></textarea></label>
        <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Submit</button>
      </form>
      <div id="lamCorrTable"><p class="small-note">Loading…</p></div>`);

    const form = host.querySelector("#lamCorrForm");
    async function load() {
      const data = await api(`${API}/corrections`);
      host.querySelector("#lamCorrTable").innerHTML = tableHtml(
        ["Ref", "Learner", "LSIN", "Date", "Field", "From", "To", "Reason", "Status", "Actions"],
        data.rows || [],
        (r) =>
          `<tr><td>${esc(r.correction_ref)}</td><td>${esc(r.learner_name)}</td><td>${esc(r.lsin)}</td><td>${esc(r.register_date)}</td><td>${esc(r.field_changed)}</td><td>${esc(r.original_value)}</td><td>${esc(r.corrected_value)}</td><td>${esc(r.reason)}</td><td>${statusBadge(r.status)}</td><td>${
            r.status === "Pending"
              ? `<button type="button" class="ax-btn ax-btn--save ax-btn--sm lam-corr-approve" data-id="${r.id}">Approve</button> <button type="button" class="ax-btn ax-btn--delete ax-btn--sm lam-corr-reject" data-id="${r.id}">Reject</button>`
              : "—"
          }</td></tr>`
      );
      host.querySelectorAll(".lam-corr-approve").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await api(`${API}/corrections/${btn.dataset.id}`, { method: "PATCH", body: JSON.stringify({ status: "Approved" }) });
          await load();
        });
      });
      host.querySelectorAll(".lam-corr-reject").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await api(`${API}/corrections/${btn.dataset.id}`, { method: "PATCH", body: JSON.stringify({ status: "Rejected" }) });
          await load();
        });
      });
    }
    host.querySelector("#lamCorrNew")?.addEventListener("click", () => form?.removeAttribute("hidden"));
    host.querySelector("#lamCorrRefresh")?.addEventListener("click", load);
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form).entries());
      await api(`${API}/corrections`, { method: "POST", body: JSON.stringify(body) });
      form.reset();
      form.setAttribute("hidden", "");
      await load();
    });
    await load();
  }

  async function renderAnalytics(host) {
    host.innerHTML = readableWrap(`${panelHeader("Attendance Analytics", "Grade breakdown, chronic absenteeism, and AI risk scores.")}<div id="lamAnMount"><p class="small-note">Loading…</p></div>`);
    const [data, risk] = await Promise.all([api(`${API}/analytics`), api(`${API}/ai-risk`)]);
    const gradeBars = (data.by_grade || [])
      .map((s) => {
        const max = Math.max(...(data.by_grade || []).map((x) => Number(x.value || 0)), 1);
        const pct = Math.max(4, Math.round((Number(s.value || 0) / max) * 100));
        return `<div class="imis-hub-trend-bars__row"><span class="imis-hub-trend-bars__label">${esc(s.label)}</span><span class="imis-hub-trend-bars__track"><span class="imis-hub-trend-bars__fill imis-lam-trend-fill" style="width:${pct}%"></span></span><span class="imis-hub-trend-bars__val">${esc(s.value)}</span></div>`;
      })
      .join("");
    host.querySelector("#lamAnMount").innerHTML = `
      ${data.demo ? '<p class="small-note">Demo analytics</p>' : ""}
      <section class="dashboard-section imis-lam-section"><h4>Present by grade</h4><div class="imis-hub-trend-bars">${gradeBars || "<p class='small-note'>No data.</p>"}</div></section>
      ${tableHtml(["Status", "Count"], data.by_status || [], (r) => `<tr><td>${statusBadge(r.label)}</td><td>${esc(r.value)}</td></tr>`)}
      <section class="dashboard-section imis-lam-section"><h4>Chronic absentees</h4>${tableHtml(["Learner", "LSIN", "Absence days"], data.chronic_absentees || [], (r) =>
        `<tr><td>${esc(r.learner_name)}</td><td>${esc(r.lsin)}</td><td>${esc(r.absence_days ?? 0)}</td></tr>`
      )}</section>
      <section class="dashboard-section imis-lam-section"><h4>AI attendance risk scores</h4>${tableHtml(["Learner", "Grade", "Stream", "Risk", "Trend", "Factors"], risk.riskScores || [], (r) =>
        `<tr><td>${esc(r.learner_name)}</td><td>${esc(r.grade || "—")}</td><td>${esc(r.stream || "—")}</td><td>${statusBadge(String(r.risk_score))}</td><td>${esc(r.trend)}</td><td>${esc((r.factors || []).join(", "))}</td></tr>`
      )}</section>`;
  }

  async function renderAudit(host) {
    host.innerHTML = readableWrap(`${panelHeader("Attendance Audit Centre", "Learner attendance action audit trail.")}<div id="lamAuditMount"><p class="small-note">Loading…</p></div>`);
    const data = await api(`${API}/audit`);
    host.querySelector("#lamAuditMount").innerHTML = tableHtml(
      ["Action", "Summary", "User", "When"],
      data.rows || [],
      (r) => `<tr><td>${esc(r.action_code)}</td><td>${esc(r.summary)}</td><td>${esc(r.user_name || "—")}</td><td>${esc(r.created_at || "—")}</td></tr>`
    );
  }

  async function renderVisitorsDigitalRegister(host) {
    const renderFn = global.IMIS_ATTENDANCE_ECOSYSTEM_FACTORY?.RENDERERS?.visitors;
    if (typeof renderFn === "function") {
      await renderFn(host);
      const title = host.querySelector(".hub-section-title h3");
      if (title) title.textContent = "Visitors Digital Register";
      const note = host.querySelector(".hub-section-title .small-note");
      if (note) note.textContent = "Check in today's visitors — data feeds the Institution Dashboard (Visitors Today).";
      return;
    }
    host.innerHTML = `<p class="small-note">Visitors register requires attendance ecosystem scripts. Reload the page or contact support.</p>`;
  }

  const RENDERERS = {
    "lam-dashboard": renderDashboard,
    "daily-register": renderDailyRegister,
    "attendance-database": renderAttendanceDatabase,
    "lesson-attendance": renderLessonAttendance,
    "exam-attendance": renderExamAttendance,
    cocurricular: renderCocurricular,
    "biometric-centre": renderBiometricCentre,
    "command-centre": renderCommandCentre,
    "parent-notifications": renderParentNotifications,
    corrections: renderCorrections,
    analytics: renderAnalytics,
    audit: renderAudit,
    "visitors-digital-register": renderVisitorsDigitalRegister
  };

  function createLearnerAttendanceHub(config) {
    const SUBMODULES = config.submodules;

    function resolveFocus(options = {}) {
      const raw = String(options?.[config.focusKey] || options?.focus || "lam-dashboard").toLowerCase();
      return SUBMODULES[raw] ? raw : "lam-dashboard";
    }

    async function renderHub(options = {}) {
      const focus = resolveFocus(options);
      global.currentModule = config.moduleId;
      if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton(config.moduleId);
      const titleEl = document.getElementById("moduleTitle");
      if (titleEl) titleEl.textContent = config.title;
      const cards = document.getElementById("cards");
      if (cards) {
        cards.innerHTML = `
          <div class="card stats-card metric-emphasis imis-lam-card"><h4>${esc(config.title)}</h4><p>${esc(SUBMODULES[focus]?.title || focus)}</p></div>
          <div class="card stats-card imis-lam-card"><h4>Section</h4><p>${esc(SUBMODULES[focus]?.subtitle || focus)}</p></div>`;
      }
      const host = document.getElementById("formArea");
      if (!host) return;
      if (typeof global.resetDataTable === "function") global.resetDataTable("");
      const tableArea = document.querySelector(".main-content .table-area");
      if (tableArea) tableArea.style.display = "none";

      const renderer = RENDERERS[focus];
      if (renderer) await renderer(host);
      else host.innerHTML = `<p class="small-note">Submodule "${esc(focus)}" not configured.</p>`;

      const subId = options?.[`${config.moduleId}SubId`] || options?.submoduleId || `lam-${focus}`;
      if (typeof global.injectHorizontalSubmoduleTabs === "function") global.injectHorizontalSubmoduleTabs(config.moduleId, subId);
      if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(host);
    }

    return { renderHub, resolveFocus, SUBMODULES, RENDERERS };
  }

  global.IMIS_LEARNER_ATTENDANCE_FACTORY = {
    createLearnerAttendanceHub,
    RENDERERS,
    api,
    esc,
    kpiGrid,
    statusBadge,
    CLOCK_METHODS
  };
})(typeof window !== "undefined" ? window : globalThis);
