/**
 * Shared factory for IMIS Staff Attendance & Workforce Management (rev338).
 */
(function (global) {
  const API = "/api/staff-workforce";
  const CLOCK_METHODS = ["fingerprint", "face", "RFID", "QR", "mobile", "web", "manual", "device import"];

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
    return `<div class="imis-vacancies-kpi-grid imis-standalone-kpi-grid imis-swm-kpi-grid">${keys
      .map(
        (k) =>
          `<div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${esc(stats[k.key] ?? k.fallback ?? 0)}${esc(k.suffix || "")}</span><span class="imis-vacancies-kpi__label">${esc(k.label)}</span></div>`
      )
      .join("")}</div>`;
  }

  function toolbarHtml(buttons = []) {
    return `<div class="imis-toolbar-row imis-standalone-toolbar imis-swm-toolbar" data-keep-button-style="1">${buttons
      .map(
        (b) =>
          `<button type="button" class="ax-btn ax-btn--${b.tone || "sm"} ax-btn--sm" id="${esc(b.id)}" title="${esc(b.label)}"><i class="fa-solid ${esc(b.icon || "fa-circle")}"></i> ${esc(b.label)}</button>`
      )
      .join("")}</div>`;
  }

  function outputBarHtml(prefix = "swmOut") {
    return `<div class="imis-toolbar-row imis-swm-output-bar" data-keep-button-style="1">
      <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="${prefix}View" title="View"><i class="fa-solid fa-eye"></i> View</button>
      <button type="button" class="ax-btn ax-btn--print ax-btn--sm" id="${prefix}Print" title="Print"><i class="fa-solid fa-print"></i> Print</button>
      <button type="button" class="ax-btn ax-btn--save ax-btn--sm" id="${prefix}Csv" title="CSV"><i class="fa-solid fa-file-csv"></i> CSV</button>
      <button type="button" class="ax-btn ax-btn--save ax-btn--sm" id="${prefix}Pdf" title="PDF"><i class="fa-solid fa-file-pdf"></i> PDF</button>
    </div>`;
  }

  function wireOutputBar(host, prefix, title, getQuery = () => "") {
    host.querySelector(`#${prefix}Print`)?.addEventListener("click", () => window.print());
    host.querySelector(`#${prefix}View`)?.addEventListener("click", () => {
      const text = host.querySelector(".imis-swm-table-wrap")?.innerText || title;
      alert(String(text).slice(0, 4000) || "No data.");
    });
    host.querySelector(`#${prefix}Csv`)?.addEventListener("click", () => {
      const q = getQuery();
      window.open(`${API}/reports/csv?${q}`, "_blank");
    });
    host.querySelector(`#${prefix}Pdf`)?.addEventListener("click", () => {
      const q = getQuery();
      window.open(`${API}/reports/pdf?${q}`, "_blank");
    });
  }

  function tableHtml(columns, rows, rowFn) {
    return `<div class="imis-standalone-table-wrap imis-swm-table-wrap"><table class="dashboard-table"><thead><tr>${columns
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
        return `<div class="imis-hub-trend-bars__row"><span class="imis-hub-trend-bars__label">${esc(t.date)}</span><span class="imis-hub-trend-bars__track"><span class="imis-hub-trend-bars__fill imis-swm-trend-fill" style="width:${pct}%"></span></span><span class="imis-hub-trend-bars__val">${esc(val)}</span></div>`;
      })
      .join("")}</div>`;
  }

  function statusBadge(status) {
    const s = String(status || "").toLowerCase();
    const tone = s.includes("present") || s.includes("approved") || s.includes("online")
      ? "green"
      : s.includes("late") || s.includes("pending") || s.includes("moderate")
        ? "amber"
        : s.includes("absent") || s.includes("reject") || s.includes("offline") || s.includes("high")
          ? "red"
          : s.includes("leave")
            ? "cyan"
            : "cyan";
    return `<span class="imis-swm-badge imis-swm-badge--${tone}">${esc(status || "—")}</span>`;
  }

  function panelHeader(title, subtitle) {
    return `<div class="section-card-header hub-section-title submodule-section-gold"><h3>${esc(title)}</h3><p class="small-note">${esc(subtitle || "")}</p></div>`;
  }

  function readableWrap(inner) {
    return `<div class="imis-standalone-readable imis-swm-readable">${inner}</div>`;
  }

  const DASHBOARD_KPIS = [
    { key: "teachers_present", label: "Teachers present" },
    { key: "teachers_expected", label: "Teachers expected" },
    { key: "support_present", label: "Support present" },
    { key: "support_expected", label: "Support expected" },
    { key: "total_present", label: "Total present" },
    { key: "total_absent", label: "Absent" },
    { key: "on_leave", label: "On leave" },
    { key: "late_today", label: "Late today" },
    { key: "attendance_rate", label: "Attendance rate", suffix: "%" },
    { key: "corrections_pending", label: "Pending corrections" },
    { key: "overtime_pending", label: "Pending overtime" },
    { key: "biometric_enrollment_rate", label: "Biometric enrolled", suffix: "%" },
    { key: "devices_online", label: "Devices online" },
    { key: "geofence_violations", label: "Geofence violations" }
  ];

  async function renderDashboard(host) {
    host.innerHTML = readableWrap(`${panelHeader("Attendance Dashboard", "Workforce KPIs, trends, and operational alerts.")}<div id="swmDashMount"><p class="small-note">Loading…</p></div>`);
    const mount = host.querySelector("#swmDashMount");
    try {
      const [stats, trends] = await Promise.all([api(`${API}/dashboard`), api(`${API}/trends?days=7`)]);
      mount.innerHTML = `
        ${stats.demo ? '<p class="small-note">Demo metrics when institution scope unavailable.</p>' : ""}
        ${kpiGrid(stats, DASHBOARD_KPIS)}
        <section class="dashboard-section"><h4>7-day staff present trend</h4>${trendBars(trends.trends)}</section>`;
    } catch (e) {
      mount.innerHTML = `<p class="small-note">${esc(e.message)}</p>`;
    }
  }

  function clockMethodOptions(selected = "manual") {
    return CLOCK_METHODS.map((m) => `<option value="${esc(m)}"${m === selected ? " selected" : ""}>${esc(m)}</option>`).join("");
  }

  async function renderClockPanel(host, category, title) {
    host.innerHTML = readableWrap(`
      ${panelHeader(title, "Record clock-in and clock-out with method selector and geofence validation.")}
      <form id="swmClockForm" class="imis-standalone-form imis-swm-clock-form">
        <div class="imis-swm-clock-row">
          <label>Staff name<input name="staff_name" required placeholder="Full name" /></label>
          <label>Staff ID<input name="staff_id" placeholder="TCH-001" /></label>
          <label>Method<select name="method">${clockMethodOptions("fingerprint")}</select></label>
          <label>Action<select name="event_type"><option value="clock_in">Clock In</option><option value="clock_out">Clock Out</option></select></label>
        </div>
        <div class="imis-swm-clock-row">
          <label>Date<input type="date" name="date" value="${todayIso()}" /></label>
          <label>Time<input type="time" name="time" /></label>
          <label>GPS Lat<input name="gps_lat" placeholder="-1.286389" /></label>
          <label>GPS Lng<input name="gps_lng" placeholder="36.817223" /></label>
        </div>
        <input type="hidden" name="staff_category" value="${esc(category)}" />
        ${toolbarHtml([
          { id: "swmClockSubmit", label: "Submit Clock", tone: "save", icon: "fa-clock" },
          { id: "swmClockRefresh", label: "Refresh List", tone: "process", icon: "fa-rotate" }
        ])}
      </form>
      ${outputBarHtml("swmClock")}
      <div id="swmClockTable"><p class="small-note">Loading today's register…</p></div>`);

    const form = host.querySelector("#swmClockForm");
    async function loadDaily() {
      const date = form.querySelector('[name="date"]')?.value || todayIso();
      const data = await api(`${API}/daily?date=${encodeURIComponent(date)}&category=${encodeURIComponent(category)}`);
      const rows = data.rows || [];
      host.querySelector("#swmClockTable").innerHTML = tableHtml(
        ["Staff", "ID", "In", "Out", "Status", "Late", "Hours", "Method"],
        rows,
        (r) =>
          `<tr><td>${esc(r.staff_name)}</td><td>${esc(r.staff_id)}</td><td>${esc(r.clock_in_time || "—")}</td><td>${esc(r.clock_out_time || "—")}</td><td>${statusBadge(r.status)}</td><td>${esc(r.late_minutes || 0)}</td><td>${esc(r.hours_worked || 0)}</td><td>${esc(r.method_primary || "—")}</td></tr>`
      );
      wireOutputBar(host, "swmClock", title, () => `date=${encodeURIComponent(date)}&category=${encodeURIComponent(category)}`);
    }

    host.querySelector("#swmClockSubmit")?.addEventListener("click", async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form).entries());
      try {
        const result = await api(`${API}/clock`, { method: "POST", body: JSON.stringify(body) });
        alert(result.message || "Clock recorded.");
        await loadDaily();
      } catch (err) {
        alert(err.message || "Clock failed.");
      }
    });
    host.querySelector("#swmClockRefresh")?.addEventListener("click", loadDaily);
    await loadDaily();
  }

  async function renderTeacherClock(host) {
    if (global.IMIS_BIOMETRIC_ATTENDANCE?.renderDailyClockPanel) {
      return global.IMIS_BIOMETRIC_ATTENDANCE.renderDailyClockPanel(host, { category: "Teacher", title: "Teacher Daily Clock-In & Clock-Out" });
    }
    if (global.IMIS_BIOMETRIC_ATTENDANCE?.renderClockPanel) {
      host.innerHTML = `<div id="swmBioTeacherClock"></div>`;
      return global.IMIS_BIOMETRIC_ATTENDANCE.renderClockPanel(host.querySelector("#swmBioTeacherClock"), { category: "Teacher" });
    }
    return renderClockPanel(host, "Teacher", "Teacher Daily Clock-In & Clock-Out");
  }

  async function renderSupportClock(host) {
    if (global.IMIS_BIOMETRIC_ATTENDANCE?.renderDailyClockPanel) {
      return global.IMIS_BIOMETRIC_ATTENDANCE.renderDailyClockPanel(host, { category: "Support Staff", title: "Support Staff Clock-In & Clock-Out" });
    }
    if (global.IMIS_BIOMETRIC_ATTENDANCE?.renderClockPanel) {
      host.innerHTML = `<div id="swmBioSupportClock"></div>`;
      return global.IMIS_BIOMETRIC_ATTENDANCE.renderClockPanel(host.querySelector("#swmBioSupportClock"), { category: "Support Staff" });
    }
    return renderClockPanel(host, "Support Staff", "Support Staff Clock-In & Clock-Out");
  }

  async function renderAttendanceDatabase(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Attendance Database", "Unified staff attendance records with millisecond-precision timestamps.")}
      <div class="imis-swm-filters">
        <label>Date <input type="date" id="swmDbDate" value="${todayIso()}" /></label>
        <label>Category <select id="swmDbCat"><option value="">All</option><option value="Teacher">Teacher</option><option value="Support Staff">Support Staff</option></select></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="swmDbRefresh"><i class="fa-solid fa-rotate"></i> Refresh</button>
      </div>
      ${outputBarHtml("swmDb")}
      <div id="swmDbTable"><p class="small-note">Loading…</p></div>`);

    async function load() {
      const date = host.querySelector("#swmDbDate")?.value || todayIso();
      const cat = host.querySelector("#swmDbCat")?.value || "";
      const params = new URLSearchParams({ date });
      if (cat) params.set("category", cat);
      const data = await api(`${API}/daily?${params}`);
      const rows = data.rows || [];
      host.querySelector("#swmDbTable").innerHTML = tableHtml(
        ["No", "Staff", "Category", "Date", "Clock In", "Clock Out", "Status", "Late", "OT", "Hours", "Method", "Geofence"],
        rows,
        (r, i) =>
          `<tr><td>${i + 1}</td><td>${esc(r.staff_name)}</td><td>${esc(r.staff_category)}</td><td>${esc(r.attendance_date || date)}</td><td>${esc(r.clock_in_time || "—")}</td><td>${esc(r.clock_out_time || "—")}</td><td>${statusBadge(r.status)}</td><td>${esc(r.late_minutes || 0)}</td><td>${esc(r.overtime_minutes || 0)}</td><td>${esc(r.hours_worked || 0)}</td><td>${esc(r.method_primary || "—")}</td><td>${r.geofence_ok ? "OK" : "Fail"}</td></tr>`
      );
      wireOutputBar(host, "swmDb", "Attendance Database", () => params.toString());
    }
    host.querySelector("#swmDbRefresh")?.addEventListener("click", load);
    await load();
  }

  async function renderBiometricCentre(host) {
    host.innerHTML = readableWrap(`${panelHeader("Biometric Management Centre", "Face enrollment, verification dashboard, and coverage.")}<div id="swmBioMount"><p class="small-note">Loading…</p></div>`);
    const mount = host.querySelector("#swmBioMount");
    if (global.IMIS_BIOMETRIC_DASHBOARD?.renderDashboard) {
      await global.IMIS_BIOMETRIC_DASHBOARD.renderDashboard(mount);
      return;
    }
    const data = await api(`${API}/biometric`);
    host.querySelector("#swmBioMount").innerHTML = `
      ${data.demo ? '<p class="small-note">Demo data</p>' : ""}
      ${kpiGrid(data, [
        { key: "enrolled", label: "Enrolled" },
        { key: "total", label: "Total staff" },
        { key: "enrollment_rate", label: "Enrollment rate", suffix: "%" }
      ])}
      ${tableHtml(["Staff", "ID", "Fingerprint", "Face", "RFID", "Status"], data.rows || [], (r) =>
        `<tr><td>${esc(r.staff_name)}</td><td>${esc(r.staff_id)}</td><td>${r.fingerprint_enrolled ? "Yes" : "No"}</td><td>${r.face_enrolled ? "Yes" : "No"}</td><td>${esc(r.rfid_card || "—")}</td><td>${statusBadge(r.status)}</td></tr>`
      )}`;
  }

  async function renderCommandCentre(host) {
    host.innerHTML = readableWrap(`${panelHeader("Attendance Command Centre", "Live clock event feed.")}<div id="swmCmdMount"><p class="small-note">Loading…</p></div>`);
    const data = await api(`${API}/command-centre`);
    const feed = data.feed || [];
    host.querySelector("#swmCmdMount").innerHTML = `
      ${data.demo ? '<p class="small-note">Live demo feed</p>' : ""}
      ${tableHtml(["Time", "Staff", "Category", "Event", "Method", "Geofence"], feed, (r) =>
        `<tr><td>${esc(r.event_time || "—")}</td><td>${esc(r.staff_name)}</td><td>${esc(r.staff_category)}</td><td>${esc(r.event_type)}</td><td>${esc(r.method)}</td><td>${r.geofence_valid ? statusBadge("OK") : statusBadge("Outside")}</td></tr>`
      )}
      ${toolbarHtml([{ id: "swmCmdRefresh", label: "Refresh Feed", tone: "process", icon: "fa-satellite-dish" }])}`;
    host.querySelector("#swmCmdRefresh")?.addEventListener("click", () => renderCommandCentre(host));
  }

  async function renderCorrections(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Attendance Corrections Centre", "Submit and approve attendance corrections.")}
      ${toolbarHtml([
        { id: "swmCorrRefresh", label: "Refresh", tone: "process", icon: "fa-rotate" },
        { id: "swmCorrNew", label: "New Request", tone: "register", icon: "fa-plus" }
      ])}
      <form id="swmCorrForm" class="imis-standalone-form imis-swm-corr-form" hidden>
        <label>Staff<input name="staff_name" required /></label>
        <label>Date<input type="date" name="attendance_date" value="${todayIso()}" /></label>
        <label>Field<select name="field_changed"><option value="clock_in_time">Clock In</option><option value="clock_out_time">Clock Out</option><option value="late_clock_in_allow">Late clock-in allowance (HOI)</option></select></label>
        <label>Original<input name="original_value" /></label>
        <label>Corrected<input name="corrected_value" /></label>
        <label>Reason<textarea name="reason"></textarea></label>
        <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Submit</button>
      </form>
      <div id="swmCorrTable"><p class="small-note">Loading…</p></div>`);

    const form = host.querySelector("#swmCorrForm");
    async function load() {
      const data = await api(`${API}/corrections`);
      const rows = data.rows || [];
      host.querySelector("#swmCorrTable").innerHTML = tableHtml(
        ["Ref", "Staff", "Date", "Field", "From", "To", "Reason", "Status", "Actions"],
        rows,
        (r) =>
          `<tr><td>${esc(r.correction_ref)}</td><td>${esc(r.staff_name)}</td><td>${esc(r.attendance_date)}</td><td>${esc(r.field_changed)}</td><td>${esc(r.original_value)}</td><td>${esc(r.corrected_value)}</td><td>${esc(r.reason)}</td><td>${statusBadge(r.status)}</td><td>${
            r.status === "Pending"
              ? `<button type="button" class="ax-btn ax-btn--save ax-btn--sm swm-corr-approve" data-id="${r.id}">Approve</button> <button type="button" class="ax-btn ax-btn--delete ax-btn--sm swm-corr-reject" data-id="${r.id}">Reject</button>`
              : "—"
          }</td></tr>`
      );
      host.querySelectorAll(".swm-corr-approve").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await api(`${API}/corrections/${btn.dataset.id}`, { method: "PATCH", body: JSON.stringify({ status: "Approved" }) });
          await load();
        });
      });
      host.querySelectorAll(".swm-corr-reject").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await api(`${API}/corrections/${btn.dataset.id}`, { method: "PATCH", body: JSON.stringify({ status: "Rejected" }) });
          await load();
        });
      });
    }
    host.querySelector("#swmCorrNew")?.addEventListener("click", () => form?.removeAttribute("hidden"));
    host.querySelector("#swmCorrRefresh")?.addEventListener("click", load);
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
    host.innerHTML = readableWrap(`${panelHeader("Workforce Analytics", "Category breakdown, lateness leaders, overtime, and AI risk scores.")}<div id="swmAnMount"><p class="small-note">Loading…</p></div>`);
    const [data, risk] = await Promise.all([api(`${API}/analytics`), api(`${API}/ai-risk`)]);
    const bars = (data.by_category || [])
      .map((s) => {
        const max = Math.max(...(data.by_category || []).map((x) => Number(x.value || 0)), 1);
        const pct = Math.max(4, Math.round((Number(s.value || 0) / max) * 100));
        return `<div class="imis-hub-trend-bars__row"><span class="imis-hub-trend-bars__label">${esc(s.label)}</span><span class="imis-hub-trend-bars__track"><span class="imis-hub-trend-bars__fill imis-swm-trend-fill" style="width:${pct}%"></span></span><span class="imis-hub-trend-bars__val">${esc(s.value)}</span></div>`;
      })
      .join("");
    host.querySelector("#swmAnMount").innerHTML = `
      ${data.demo ? '<p class="small-note">Demo analytics</p>' : ""}
      <section class="dashboard-section"><h4>Today by category & status</h4><div class="imis-hub-trend-bars">${bars || "<p class='small-note'>No data.</p>"}</div></section>
      <section class="dashboard-section"><h4>Overtime hours (pending + approved)</h4><p><strong>${esc(data.overtime_hours ?? 0)}</strong> hours</p></section>
      ${tableHtml(["Staff", "Late days", "Total late (min)"], data.late_leaders || [], (r) =>
        `<tr><td>${esc(r.staff_name)}</td><td>${esc(r.late_days ?? 0)}</td><td>${esc(r.total_late ?? 0)}</td></tr>`
      )}
      <section class="dashboard-section"><h4>AI attendance risk scores</h4>${tableHtml(["Staff", "Category", "Risk", "Trend", "Factors"], risk.riskScores || [], (r) =>
        `<tr><td>${esc(r.staff_name)}</td><td>${esc(r.staff_category)}</td><td>${statusBadge(String(r.risk_score))}</td><td>${esc(r.trend)}</td><td>${esc((r.factors || []).join(", "))}</td></tr>`
      )}</section>`;
  }

  async function renderDevices(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Device Monitoring Centre", "Biometric terminals, RFID readers, and sync status.")}
      ${toolbarHtml([{ id: "swmDevSync", label: "Sync Devices", tone: "process", icon: "fa-arrows-rotate" }])}
      <div id="swmDevMount"><p class="small-note">Loading…</p></div>`);
    async function load() {
      const data = await api(`${API}/devices`);
      host.querySelector("#swmDevMount").innerHTML = `
        ${kpiGrid({ online: data.online, offline: data.offline, total: data.total }, [
          { key: "online", label: "Online" },
          { key: "offline", label: "Offline" },
          { key: "total", label: "Total devices" }
        ])}
        ${tableHtml(["Code", "Name", "Location", "Type", "Status", "Battery", "Last Sync"], data.devices || [], (r) =>
          `<tr><td>${esc(r.device_code)}</td><td>${esc(r.device_name)}</td><td>${esc(r.location)}</td><td>${esc(r.device_type)}</td><td>${statusBadge(r.status)}</td><td>${esc(r.battery_pct)}%</td><td>${esc(r.last_sync_at || "—")}</td></tr>`
        )}`;
    }
    host.querySelector("#swmDevSync")?.addEventListener("click", async () => {
      await api(`${API}/devices/sync`, { method: "POST", body: JSON.stringify({}) });
      await load();
    });
    await load();
  }

  async function renderAudit(host) {
    host.innerHTML = readableWrap(`${panelHeader("Attendance Audit Centre", "Workforce attendance action audit trail.")}<div id="swmAuditMount"><p class="small-note">Loading…</p></div>`);
    const data = await api(`${API}/audit`);
    host.querySelector("#swmAuditMount").innerHTML = tableHtml(
      ["Action", "Summary", "User", "When"],
      data.rows || [],
      (r) => `<tr><td>${esc(r.action_code)}</td><td>${esc(r.summary)}</td><td>${esc(r.user_name || "—")}</td><td>${esc(r.created_at || "—")}</td></tr>`
    );
  }

  async function renderClockInOutManagement(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Clock In Clock Out Management", "Set institution-wide clock-in and clock-out times by category (teacher, support staff, learner).")}
      <form id="swmClockScheduleForm" class="imis-standalone-form imis-swm-clock-form">
        <section class="submodule-section-gold">
          <h4>Category</h4>
          <label>Staff / learner category
            <select name="category" id="swmClockScheduleCategory" required>
              <option value="">Select category…</option>
              <option value="Teacher">Teacher</option>
              <option value="Support Staff">Support Staff</option>
              <option value="Learner">Learner</option>
            </select>
          </label>
          <p id="swmClockScheduleStaffNote" class="small-note" hidden>Registered teachers and support staff from Users Profile &amp; Bio Data are linked to this schedule.</p>
        </section>
        <section id="swmClockScheduleTimeSections" class="submodule-section-gold" hidden>
          <h4>Time In</h4>
          <div class="imis-swm-clock-row">
            <label>Date<input type="date" name="effective_date" id="swmClockScheduleDate" value="${todayIso()}" /></label>
            <label>Time<input type="time" name="time_in" step="60" value="07:30" /></label>
            <label>Grace (minutes)<input type="number" name="time_in_grace_minutes" min="0" max="120" value="15" /></label>
          </div>
          <h4>Time Out</h4>
          <div class="imis-swm-clock-row">
            <label>Time<input type="time" name="time_out" step="60" value="16:00" /></label>
            <label>Grace (minutes)<input type="number" name="time_out_grace_minutes" min="0" max="120" value="5" /></label>
          </div>
          ${toolbarHtml([{ id: "swmClockScheduleSave", label: "Save Schedule", tone: "save", icon: "fa-floppy-disk" }])}
        </section>
      </form>
      <section class="submodule-section-gold">
        <h4>Saved clock schedules</h4>
        <div id="swmClockScheduleTable"><p class="small-note">Select a category to view schedules.</p></div>
      </section>`);

    const form = host.querySelector("#swmClockScheduleForm");
    const categoryEl = host.querySelector("#swmClockScheduleCategory");
    const timeSections = host.querySelector("#swmClockScheduleTimeSections");
    const staffNote = host.querySelector("#swmClockScheduleStaffNote");
    let editingId = null;

    async function loadSchedules() {
      const category = categoryEl?.value || "";
      if (!category) {
        host.querySelector("#swmClockScheduleTable").innerHTML = `<p class="small-note">Select a category to view schedules.</p>`;
        return;
      }
      const data = await api(`${API}/clock-schedules?category=${encodeURIComponent(category)}`);
      const rows = data.rows || [];
      host.querySelector("#swmClockScheduleTable").innerHTML = tableHtml(
        ["Category", "Date", "Time In", "In Grace", "Time Out", "Out Grace", "Actions"],
        rows,
        (r) =>
          `<tr><td>${esc(r.category)}</td><td>${esc(r.effective_date)}</td><td>${esc(r.time_in)}</td><td>${esc(r.time_in_grace_minutes || 0)}</td><td>${esc(r.time_out)}</td><td>${esc(r.time_out_grace_minutes || 0)}</td><td><button type="button" class="ax-btn ax-btn--process ax-btn--xs swm-sched-edit" data-id="${esc(r.id)}">Edit</button></td></tr>`
      );
      host.querySelectorAll(".swm-sched-edit").forEach((btn) => {
        btn.addEventListener("click", () => {
          const row = rows.find((x) => String(x.id) === String(btn.dataset.id));
          if (!row) return;
          editingId = row.id;
          form.querySelector('[name="effective_date"]').value = row.effective_date || todayIso();
          form.querySelector('[name="time_in"]').value = String(row.time_in || "").slice(0, 5);
          form.querySelector('[name="time_out"]').value = String(row.time_out || "").slice(0, 5);
          form.querySelector('[name="time_in_grace_minutes"]').value = row.time_in_grace_minutes ?? 15;
          form.querySelector('[name="time_out_grace_minutes"]').value = row.time_out_grace_minutes ?? 5;
        });
      });
    }

    categoryEl?.addEventListener("change", () => {
      const category = categoryEl.value || "";
      if (timeSections) timeSections.hidden = !category;
      if (staffNote) staffNote.hidden = !["Teacher", "Support Staff"].includes(category);
      editingId = null;
      void loadSchedules();
    });

    host.querySelector("#swmClockScheduleSave")?.addEventListener("click", async () => {
      const category = categoryEl?.value || "";
      if (!category) return alert("Select a category first.");
      const body = Object.fromEntries(new FormData(form).entries());
      body.category = category;
      try {
        if (editingId) {
          await api(`${API}/clock-schedules/${editingId}`, { method: "PATCH", body: JSON.stringify(body) });
          alert("Schedule updated.");
        } else {
          await api(`${API}/clock-schedules`, { method: "POST", body: JSON.stringify(body) });
          alert("Schedule saved.");
        }
        editingId = null;
        await loadSchedules();
      } catch (err) {
        alert(err.message || "Could not save schedule.");
      }
    });
  }

  const RENDERERS = {
    "clock-in-out-management": renderClockInOutManagement,
    "teacher-clock": renderTeacherClock,
    "support-clock": renderSupportClock,
    "attendance-database": renderAttendanceDatabase,
    "biometric-centre": renderBiometricCentre,
    "command-centre": renderCommandCentre,
    corrections: renderCorrections,
    analytics: renderAnalytics,
    devices: renderDevices,
    audit: renderAudit
  };

  function createStaffWorkforceHub(config) {
    const SUBMODULES = config.submodules;

    function resolveFocus(options = {}) {
      const raw = String(options?.[config.focusKey] || options?.focus || "__empty__").toLowerCase();
      return SUBMODULES[raw] ? raw : "__empty__";
    }

    async function renderHub(options = {}) {
      const focus = resolveFocus(options);
      global.currentModule = config.moduleId;
      if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton(config.moduleId);
      const titleEl = document.getElementById("moduleTitle");
      if (titleEl) titleEl.textContent = config.title;
      const cards = document.getElementById("cards");
      if (cards) cards.innerHTML = "";
      const host = document.getElementById("formArea");
      if (!host) return;
      if (typeof global.resetDataTable === "function") global.resetDataTable("");
      const tableArea = document.querySelector(".main-content .table-area");
      if (tableArea) tableArea.style.display = "none";

      if (focus === "__empty__") {
        host.innerHTML = `<div class="module-header-card submodule-section-gold"><h3>${esc(config.title)}</h3><p class="small-note">Select a sub-module from the sidebar to open a workspace.</p></div>`;
        if (typeof global.resetDataTable === "function") global.resetDataTable("Select a sub-module from the sidebar.");
        return;
      }

      const renderer = RENDERERS[focus];
      if (renderer) await renderer(host);
      else host.innerHTML = `<p class="small-note">Submodule "${esc(focus)}" not configured.</p>`;

      if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(host);
    }

    return { renderHub, resolveFocus, SUBMODULES, RENDERERS };
  }

  global.IMIS_STAFF_WORKFORCE_FACTORY = {
    createStaffWorkforceHub,
    RENDERERS,
    api,
    esc,
    kpiGrid,
    statusBadge,
    CLOCK_METHODS
  };
})(typeof window !== "undefined" ? window : globalThis);
