/**
 * Shared factory for IMIS Attendance Ecosystem hubs (rev334).
 */
(function (global) {
  const API = "/api/attendance-ecosystem";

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
    return `<div class="imis-vacancies-kpi-grid imis-standalone-kpi-grid imis-attendance-kpi-grid">${keys
      .map(
        (k) =>
          `<div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${esc(stats[k.key] ?? k.fallback ?? 0)}${esc(k.suffix || "")}</span><span class="imis-vacancies-kpi__label">${esc(k.label)}</span></div>`
      )
      .join("")}</div>`;
  }

  function toolbarHtml(buttons = []) {
    return `<div class="imis-toolbar-row imis-standalone-toolbar" data-keep-button-style="1">${buttons
      .map((b) => `<button type="button" class="ax-btn ax-btn--${b.tone || "sm"} ax-btn--sm" id="${esc(b.id)}" title="${esc(b.label)}">${esc(b.label)}</button>`)
      .join("")}</div>`;
  }

  function outputBarHtml(prefix = "attOut") {
    return `<div class="imis-toolbar-row imis-attendance-output-bar" data-keep-button-style="1">
      <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="${prefix}View">View</button>
      <button type="button" class="ax-btn ax-btn--print ax-btn--sm" id="${prefix}Print">Print</button>
      <button type="button" class="ax-btn ax-btn--save ax-btn--sm" id="${prefix}Download">Download</button>
    </div>`;
  }

  function wireOutputBar(host, prefix, title, getText) {
    host.querySelector(`#${prefix}Print`)?.addEventListener("click", () => window.print());
    host.querySelector(`#${prefix}View`)?.addEventListener("click", () => {
      const text = typeof getText === "function" ? getText() : host.querySelector(".imis-attendance-table-wrap")?.textContent || title;
      alert(String(text).slice(0, 4000) || "No data to view.");
    });
    host.querySelector(`#${prefix}Download`)?.addEventListener("click", () => {
      const text = typeof getText === "function" ? getText() : host.querySelector(".imis-attendance-table-wrap")?.textContent || title;
      const blob = new Blob([text], { type: "text/plain" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${String(title || "attendance").replace(/\s+/g, "-").toLowerCase()}.txt`;
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }

  function tableHtml(columns, rows, rowFn) {
    return `<div class="imis-standalone-table-wrap imis-attendance-table-wrap"><table class="dashboard-table"><thead><tr>${columns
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
        return `<div class="imis-hub-trend-bars__row"><span class="imis-hub-trend-bars__label">${esc(t.date)}</span><span class="imis-hub-trend-bars__track"><span class="imis-hub-trend-bars__fill" style="width:${pct}%"></span></span><span class="imis-hub-trend-bars__val">${esc(val)}</span></div>`;
      })
      .join("")}</div>`;
  }

  function donutChart(segments, title) {
    const total = segments.reduce((s, x) => s + Number(x.enrolled || x.value || 0), 0) || 1;
    const colors = ["#20b875", "#0891b2", "#f59e0b", "#6366f1"];
    let offset = 0;
    const slices = segments
      .map((seg, i) => {
        const val = Number(seg.enrolled ?? seg.value ?? 0);
        const pct = (val / total) * 100;
        const dash = `${pct} ${100 - pct}`;
        const slice = `<circle r="16" cx="20" cy="20" fill="transparent" stroke="${colors[i % colors.length]}" stroke-width="8" stroke-dasharray="${dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 20 20)"></circle>`;
        offset += pct;
        return slice;
      })
      .join("");
    const legend = segments
      .map(
        (seg, i) =>
          `<div class="imis-attendance-donut-legend__item"><span class="imis-attendance-donut-legend__swatch" style="background:${colors[i % colors.length]}"></span>${esc(seg.label)}: ${esc(seg.enrolled ?? seg.value ?? 0)}/${esc(seg.total ?? total)}</div>`
      )
      .join("");
    return `<div class="imis-attendance-donut-wrap"><svg viewBox="0 0 40 40" class="imis-attendance-donut" role="img" aria-label="${esc(title)}">${slices}<circle r="10" cx="20" cy="20" fill="var(--card-bg,#fff)"></circle></svg><div class="imis-attendance-donut-legend">${legend}</div></div>`;
  }

  function statusBadge(status) {
    const s = String(status || "").toLowerCase();
    const tone = s.includes("present") || s.includes("compliant") || s.includes("approved") || s.includes("online")
      ? "green"
      : s.includes("late") || s.includes("pending")
        ? "amber"
        : s.includes("absent") || s.includes("offline") || s.includes("reject")
          ? "red"
          : "cyan";
    return `<span class="imis-attendance-badge imis-attendance-badge--${tone}">${esc(status || "—")}</span>`;
  }

  async function renderCommandCenter(host) {
    host.innerHTML = `<div class="section-card-header hub-section-title submodule-section-gold"><h3>Attendance Command Center</h3><p class="small-note">Real-time KPIs, today stats, and trends.</p></div><div id="attCmdMount"><p class="small-note">Loading…</p></div>`;
    const mount = host.querySelector("#attCmdMount");
    try {
      const [stats, trends] = await Promise.all([api(`${API}/dashboard`), api(`${API}/trends?days=7`)]);
      mount.innerHTML = `
        ${stats.demo ? '<p class="small-note">Demo metrics (SSD)</p>' : ""}
        ${kpiGrid(stats, [
          { key: "learners_present", label: "Learners present" },
          { key: "learners_absent", label: "Learners absent" },
          { key: "attendance_rate", label: "Attendance rate", suffix: "%" },
          { key: "late_count", label: "Late today" },
          { key: "teachers_present", label: "Teachers present" },
          { key: "biometric_rate", label: "Biometric rate", suffix: "%" },
          { key: "devices_online", label: "Devices online" },
          { key: "pending_workflows", label: "Pending workflows" },
          { key: "open_exceptions", label: "Open exceptions" },
          { key: "visitors_today", label: "Visitors today" }
        ])}
        <section class="dashboard-section"><h4>7-day present trend</h4>${trendBars(trends.trends)}</section>`;
    } catch (e) {
      mount.innerHTML = `<p class="small-note">Using demo data — ${esc(e.message)}</p>${kpiGrid(
        { learners_present: 842, learners_absent: 38, attendance_rate: 95.7, late_count: 24, teachers_present: 42, biometric_rate: 78, devices_online: 5, pending_workflows: 7, open_exceptions: 3, visitors_today: 4 },
        [
          { key: "learners_present", label: "Learners present" },
          { key: "learners_absent", label: "Learners absent" },
          { key: "attendance_rate", label: "Rate", suffix: "%" },
          { key: "late_count", label: "Late" }
        ]
      )}`;
    }
    host.querySelector("#attCmdRefresh")?.addEventListener("click", () => renderCommandCenter(host));
  }

  async function renderClassRegister(host) {
    const date = todayIso();
    host.innerHTML = `
      <div class="section-card-header hub-section-title submodule-section-gold"><h3>Class Attendance Register</h3><p class="small-note">Daily class register with biometric and manual marks.</p></div>
      <div class="imis-attendance-filters">
        <label>Date <input type="date" id="attClassDate" value="${date}" /></label>
        <label>Grade <input type="text" id="attClassGrade" placeholder="All grades" /></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="attClassRefresh">Refresh</button>
      </div>
      ${outputBarHtml("attClass")}
      <div id="attClassTable"><p class="small-note">Loading…</p></div>`;

    async function load() {
      const d = host.querySelector("#attClassDate")?.value || date;
      const grade = host.querySelector("#attClassGrade")?.value || "";
      const params = new URLSearchParams({ date: d });
      if (grade) params.set("grade", grade);
      const data = await api(`${API}/class-register?${params}`);
      const rows = data.rows || [];
      host.querySelector("#attClassTable").innerHTML = tableHtml(
        ["No", "Photo", "LSIN", "Admission No", "Name", "Grade", "Stream", "Date", "Time In", "Time Out", "Status", "Method", "Remarks"],
        rows,
        (r, i) =>
          `<tr>
            <td>${i + 1}</td>
            <td>${r.photo_url ? `<img src="${esc(r.photo_url)}" alt="" class="imis-attendance-thumb" />` : '<span class="imis-attendance-thumb imis-attendance-thumb--placeholder">👤</span>'}</td>
            <td>${esc(r.lsin)}</td><td>${esc(r.admission_no)}</td><td>${esc(r.person_name)}</td>
            <td>${esc(r.grade)}</td><td>${esc(r.stream)}</td><td>${esc(r.register_date || d)}</td>
            <td>${esc(r.time_in)}</td><td>${esc(r.time_out)}</td><td>${statusBadge(r.status)}</td>
            <td>${esc(r.method)}</td><td>${esc(r.remarks)}</td>
          </tr>`
      );
      wireOutputBar(host, "attClass", "class-register", () => rows.map((r, i) => `${i + 1}. ${r.person_name} | ${r.status} | ${r.register_date || d}`).join("\n"));
    }

    host.querySelector("#attClassRefresh")?.addEventListener("click", load);
    await load();
  }

  async function renderLessonRegister(host) {
    host.innerHTML = `
      <div class="section-card-header hub-section-title submodule-section-gold"><h3>Lesson Attendance Register</h3><p class="small-note">Timetable-linked lesson attendance.</p></div>
      <div class="imis-attendance-filters"><label>Date <input type="date" id="attLessonDate" value="${todayIso()}" /></label><button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="attLessonRefresh">Refresh</button></div>
      ${outputBarHtml("attLesson")}
      <div id="attLessonTable"><p class="small-note">Loading…</p></div>`;

    async function load() {
      const d = host.querySelector("#attLessonDate")?.value || todayIso();
      const data = await api(`${API}/lesson-register?date=${encodeURIComponent(d)}`);
      const rows = data.rows || [];
      host.querySelector("#attLessonTable").innerHTML = tableHtml(
        ["No", "Name", "Grade", "Stream", "Subject", "Period", "Teacher", "Room", "Date", "Time In", "Status", "Method", "Remarks"],
        rows,
        (r, i) =>
          `<tr><td>${i + 1}</td><td>${esc(r.person_name)}</td><td>${esc(r.grade)}</td><td>${esc(r.stream)}</td><td>${esc(r.subject)}</td><td>${esc(r.lesson_period)}</td><td>${esc(r.teacher_name)}</td><td>${esc(r.room)}</td><td>${esc(r.register_date || d)}</td><td>${esc(r.time_in)}</td><td>${statusBadge(r.status)}</td><td>${esc(r.method || "Manual")}</td><td>${esc(r.remarks)}</td></tr>`
      );
      wireOutputBar(host, "attLesson", "lesson-register", () => rows.map((r) => `${r.person_name} | ${r.subject} ${r.lesson_period} | ${r.status}`).join("\n"));
    }
    host.querySelector("#attLessonRefresh")?.addEventListener("click", load);
    await load();
  }

  async function renderTeacherLesson(host) {
    host.innerHTML = `<div class="section-card-header hub-section-title submodule-section-gold"><h3>Teacher Lesson Attendance</h3><p class="small-note">Teacher compliance for lesson marking.</p></div><div id="attTeachMount"><p class="small-note">Loading…</p></div>`;
    const data = await api(`${API}/teacher-lesson?date=${todayIso()}`);
    const rows = data.rows || [];
    host.querySelector("#attTeachMount").innerHTML = tableHtml(
      ["Teacher", "Subject", "Grade", "Stream", "Period", "Marked At", "Compliance", "Present", "Expected"],
      rows,
      (r) =>
        `<tr><td>${esc(r.teacher_name)}</td><td>${esc(r.subject)}</td><td>${esc(r.grade)}</td><td>${esc(r.stream)}</td><td>${esc(r.lesson_period)}</td><td>${esc(r.marked_at || "—")}</td><td>${statusBadge(r.compliance_status)}</td><td>${esc(r.learners_present)}</td><td>${esc(r.learners_expected)}</td></tr>`
    );
  }

  async function renderBiometric(host) {
    host.innerHTML = `<div class="section-card-header hub-section-title submodule-section-gold"><h3>Biometric Compliance Dashboard</h3><p class="small-note">Enrollment stats and coverage.</p></div><div id="attBioMount"><p class="small-note">Loading…</p></div>`;
    const data = await api(`${API}/biometric/dashboard`);
    host.querySelector("#attBioMount").innerHTML = `
      ${data.demo ? '<p class="small-note">Demo data</p>' : ""}
      ${kpiGrid(data, [
        { key: "enrolled", label: "Enrolled" },
        { key: "total", label: "Total persons" },
        { key: "enrollment_rate", label: "Enrollment rate", suffix: "%" }
      ])}
      ${donutChart(data.segments || [], "Biometric enrollment")}`;
  }

  async function renderDevices(host) {
    host.innerHTML = `<div class="section-card-header hub-section-title submodule-section-gold"><h3>Device Operations Dashboard</h3><p class="small-note">Device health and sync status.</p></div><div id="attDevMount"><p class="small-note">Loading…</p></div>`;
    const data = await api(`${API}/devices/dashboard`);
    host.querySelector("#attDevMount").innerHTML = `
      ${kpiGrid({ online: data.online, offline: data.offline, total: data.total }, [
        { key: "online", label: "Online" },
        { key: "offline", label: "Offline" },
        { key: "total", label: "Total devices" }
      ])}
      ${tableHtml(["Code", "Name", "Location", "Type", "Status", "Battery", "Last Sync"], data.devices || [], (r) =>
        `<tr><td>${esc(r.device_code)}</td><td>${esc(r.device_name)}</td><td>${esc(r.location)}</td><td>${esc(r.device_type)}</td><td>${statusBadge(r.status)}</td><td>${esc(r.battery_pct)}%</td><td>${esc(r.last_sync_at || "—")}</td></tr>`
      )}`;
  }

  async function renderVisitors(host) {
    host.innerHTML = `
      <div class="section-card-header hub-section-title submodule-section-gold"><h3>Visitor Attendance Management</h3><p class="small-note">Visitor register — check-in, check-out, CRUD.</p></div>
      ${toolbarHtml([
        { id: "attVisNew", label: "Check In Visitor", tone: "register" },
        { id: "attVisRefresh", label: "Refresh", tone: "process" }
      ])}
      <form id="attVisForm" class="imis-standalone-form" hidden>
        <label>Visitor name<input name="visitor_name" required /></label>
        <label>ID number<input name="id_number" /></label>
        <label>Phone<input name="phone" /></label>
        <label>Purpose<input name="purpose" /></label>
        <label>Host<input name="host_name" /></label>
        <div class="imis-toolbar-row" data-keep-button-style="1"><button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save</button><button type="button" id="attVisCancel" class="ax-btn ax-btn--sm">Cancel</button></div>
      </form>
      <div id="attVisTable"><p class="small-note">Loading…</p></div>`;

    const form = host.querySelector("#attVisForm");
    async function load() {
      const data = await api(`${API}/visitors`);
      const rows = data.rows || [];
      host.querySelector("#attVisTable").innerHTML = tableHtml(
        ["Name", "ID", "Phone", "Purpose", "Host", "Date", "In", "Out", "Badge", "Status", "Actions"],
        rows,
        (r) =>
          `<tr><td>${esc(r.visitor_name)}</td><td>${esc(r.id_number)}</td><td>${esc(r.phone)}</td><td>${esc(r.purpose)}</td><td>${esc(r.host_name)}</td><td>${esc(r.visit_date)}</td><td>${esc(r.time_in)}</td><td>${esc(r.time_out || "—")}</td><td>${esc(r.badge_no)}</td><td>${statusBadge(r.status)}</td><td>
            ${r.status === "Checked In" ? `<button type="button" class="ax-btn ax-btn--process ax-btn--sm att-vis-checkout" data-id="${r.id}">Check Out</button>` : ""}
            <button type="button" class="ax-btn ax-btn--delete ax-btn--sm att-vis-delete" data-id="${r.id}">Archive</button>
          </td></tr>`
      );
      host.querySelectorAll(".att-vis-checkout").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await api(`${API}/visitors/${btn.dataset.id}/checkout`, { method: "PATCH" });
          await load();
        });
      });
      host.querySelectorAll(".att-vis-delete").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!window.confirm("Archive this visitor record?")) return;
          await api(`${API}/visitors/${btn.dataset.id}`, { method: "DELETE" });
          await load();
        });
      });
    }
    host.querySelector("#attVisNew")?.addEventListener("click", () => form?.removeAttribute("hidden"));
    host.querySelector("#attVisCancel")?.addEventListener("click", () => form?.setAttribute("hidden", ""));
    host.querySelector("#attVisRefresh")?.addEventListener("click", load);
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form).entries());
      await api(`${API}/visitors`, { method: "POST", body: JSON.stringify(body) });
      form.reset();
      form.setAttribute("hidden", "");
      await load();
    });
    await load();
  }

  async function renderWorkflow(host) {
    host.innerHTML = `<div class="section-card-header hub-section-title submodule-section-gold"><h3>Attendance Workflow Center</h3><p class="small-note">Pending approvals and attendance workflows.</p></div><div id="attWfMount"><p class="small-note">Loading…</p></div>`;
    async function load() {
      const data = await api(`${API}/workflow?status=Pending`);
      const rows = data.rows || [];
      host.querySelector("#attWfMount").innerHTML = tableHtml(
        ["Ref", "Type", "Subject", "Requested By", "Priority", "Status", "Actions"],
        rows,
        (r) =>
          `<tr><td>${esc(r.workflow_ref)}</td><td>${esc(r.workflow_type)}</td><td>${esc(r.subject_name)}</td><td>${esc(r.requested_by)}</td><td>${statusBadge(r.priority)}</td><td>${statusBadge(r.status)}</td><td>
            <button type="button" class="ax-btn ax-btn--save ax-btn--sm att-wf-approve" data-id="${r.id}">Approve</button>
            <button type="button" class="ax-btn ax-btn--delete ax-btn--sm att-wf-reject" data-id="${r.id}">Reject</button>
          </td></tr>`
      );
      host.querySelectorAll(".att-wf-approve").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await api(`${API}/workflow/${btn.dataset.id}`, { method: "PATCH", body: JSON.stringify({ status: "Approved" }) });
          await load();
        });
      });
      host.querySelectorAll(".att-wf-reject").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await api(`${API}/workflow/${btn.dataset.id}`, { method: "PATCH", body: JSON.stringify({ status: "Rejected" }) });
          await load();
        });
      });
    }
    await load();
  }

  async function renderExceptions(host) {
    host.innerHTML = `
      <div class="section-card-header hub-section-title submodule-section-gold"><h3>Attendance Exceptions Management</h3><p class="small-note">Correction workflow for attendance exceptions.</p></div>
      ${toolbarHtml([
        { id: "attExcNew", label: "New Exception", tone: "register" },
        { id: "attExcRefresh", label: "Refresh", tone: "process" }
      ])}
      <form id="attExcForm" class="imis-standalone-form" hidden>
        <label>Person<input name="person_name" required /></label>
        <label>LSIN<input name="lsin" /></label>
        <label>Original status<input name="original_status" /></label>
        <label>Corrected status<input name="corrected_status" /></label>
        <label>Reason<textarea name="reason"></textarea></label>
        <div class="imis-toolbar-row" data-keep-button-style="1"><button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Submit</button><button type="button" id="attExcCancel" class="ax-btn ax-btn--sm">Cancel</button></div>
      </form>
      <div id="attExcTable"><p class="small-note">Loading…</p></div>`;
    const form = host.querySelector("#attExcForm");
    async function load() {
      const data = await api(`${API}/exceptions`);
      const rows = data.rows || [];
      host.querySelector("#attExcTable").innerHTML = tableHtml(
        ["Ref", "Person", "LSIN", "Type", "From", "To", "Reason", "Status", "Actions"],
        rows,
        (r) =>
          `<tr><td>${esc(r.exception_ref)}</td><td>${esc(r.person_name)}</td><td>${esc(r.lsin)}</td><td>${esc(r.register_type)}</td><td>${esc(r.original_status)}</td><td>${esc(r.corrected_status)}</td><td>${esc(r.reason)}</td><td>${statusBadge(r.status)}</td><td>
            ${r.status === "Pending" ? `<button type="button" class="ax-btn ax-btn--save ax-btn--sm att-exc-approve" data-id="${r.id}">Approve</button><button type="button" class="ax-btn ax-btn--delete ax-btn--sm att-exc-reject" data-id="${r.id}">Reject</button>` : "—"}
          </td></tr>`
      );
      host.querySelectorAll(".att-exc-approve").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await api(`${API}/exceptions/${btn.dataset.id}`, { method: "PATCH", body: JSON.stringify({ status: "Approved" }) });
          await load();
        });
      });
      host.querySelectorAll(".att-exc-reject").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await api(`${API}/exceptions/${btn.dataset.id}`, { method: "PATCH", body: JSON.stringify({ status: "Rejected" }) });
          await load();
        });
      });
    }
    host.querySelector("#attExcNew")?.addEventListener("click", () => form?.removeAttribute("hidden"));
    host.querySelector("#attExcCancel")?.addEventListener("click", () => form?.setAttribute("hidden", ""));
    host.querySelector("#attExcRefresh")?.addEventListener("click", load);
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form).entries());
      await api(`${API}/exceptions`, { method: "POST", body: JSON.stringify(body) });
      form.reset();
      form.setAttribute("hidden", "");
      await load();
    });
    await load();
  }

  async function renderCompactRegister(host, registerType, title, contextLabel) {
    host.innerHTML = `
      <div class="section-card-header hub-section-title submodule-section-gold"><h3>${esc(title)}</h3><p class="small-note">Compact attendance register.</p></div>
      <div class="imis-attendance-filters"><label>Date <input type="date" id="attSpecDate" value="${todayIso()}" /></label><button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="attSpecRefresh">Refresh</button></div>
      ${outputBarHtml("attSpec")}
      <div id="attSpecTable"><p class="small-note">Loading…</p></div>`;
    async function load() {
      const d = host.querySelector("#attSpecDate")?.value || todayIso();
      const data = await api(`${API}/registers/${encodeURIComponent(registerType)}?date=${encodeURIComponent(d)}`);
      const rows = data.rows || [];
      host.querySelector("#attSpecTable").innerHTML = tableHtml(
        ["No", "Name", "LSIN", "Grade", "Stream", contextLabel || "Context", "Date", "Time In", "Status", "Remarks"],
        rows,
        (r, i) =>
          `<tr><td>${i + 1}</td><td>${esc(r.person_name)}</td><td>${esc(r.lsin)}</td><td>${esc(r.grade)}</td><td>${esc(r.stream)}</td><td>${esc(r.context_label)}</td><td>${esc(r.register_date || d)}</td><td>${esc(r.time_in)}</td><td>${statusBadge(r.status)}</td><td>${esc(r.remarks)}</td></tr>`
      );
      wireOutputBar(host, "attSpec", registerType, () => rows.map((r) => `${r.person_name} | ${r.context_label} | ${r.status}`).join("\n"));
    }
    host.querySelector("#attSpecRefresh")?.addEventListener("click", load);
    await load();
  }

  async function renderGovernance(host, panel) {
    host.innerHTML = `<div class="section-card-header hub-section-title submodule-section-gold"><h3>Governance</h3><p class="small-note">Loading…</p></div><div id="attGovMount"></div>`;
    const data = await api(`${API}/governance/${encodeURIComponent(panel)}`);
    const mount = host.querySelector("#attGovMount");
    const titleEl = host.querySelector("h3");
    if (titleEl) titleEl.textContent = data.title || panel;
    const subtitle = host.querySelector(".small-note");
    if (subtitle) subtitle.textContent = data.demo ? "Working UI with demo governance metrics." : "Live governance metrics.";
    mount.innerHTML = `
      ${kpiGrid(Object.fromEntries((data.kpis || []).map((k) => [k.key, k.value])), (data.kpis || []).map((k) => ({ key: k.key, label: k.label })))}
      ${(data.alerts || []).length ? `<ul class="imis-attendance-alerts">${data.alerts.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
      ${panel === "ai-intelligence" && data.riskScores?.length ? tableHtml(["Name", "LSIN", "Risk Score", "Trend"], data.riskScores, (r) => `<tr><td>${esc(r.person_name)}</td><td>${esc(r.lsin)}</td><td>${statusBadge(String(r.risk_score))}</td><td>${esc(r.trend)}</td></tr>`) : ""}
      ${panel === "parent-notifications" ? `<form id="attParentConfig" class="imis-standalone-form"><label>SMS on absence<input type="checkbox" name="sms_absence" checked /></label><label>Daily summary<input type="checkbox" name="daily_summary" /></label><label>Threshold (days)<input type="number" name="threshold" value="3" /></label><button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save Config</button></form>` : ""}`;
    if (panel === "parent-notifications") {
      host.querySelector("#attParentConfig")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target).entries());
        body.sms_absence = Boolean(body.sms_absence);
        body.daily_summary = Boolean(body.daily_summary);
        await api(`${API}/governance/parent-notifications/config`, { method: "PATCH", body: JSON.stringify(body) });
        alert("Notification settings saved.");
      });
    }
  }

  const RENDERERS = {
    "command-center": renderCommandCenter,
    "class-register": renderClassRegister,
    "lesson-register": renderLessonRegister,
    "teacher-lesson": renderTeacherLesson,
    biometric: renderBiometric,
    devices: renderDevices,
    visitors: renderVisitors,
    workflow: renderWorkflow,
    exceptions: renderExceptions,
    "register-subject": (h) => renderCompactRegister(h, "subject", "Subject Attendance Register", "Subject/Period"),
    "register-homeroom": (h) => renderCompactRegister(h, "homeroom", "Homeroom Attendance Register", "Homeroom"),
    "register-cbc": (h) => renderCompactRegister(h, "cbc-activity", "CBC Activity Attendance Register", "Activity"),
    "register-club": (h) => renderCompactRegister(h, "club", "Club Attendance Register", "Club"),
    "register-sports": (h) => renderCompactRegister(h, "sports", "Sports Attendance Register", "Session"),
    "register-assembly": (h) => renderCompactRegister(h, "assembly", "Assembly Attendance Register", "Assembly"),
    "register-examination": (h) => renderCompactRegister(h, "examination", "Examination Attendance Register", "Exam"),
    "register-trip": (h) => renderCompactRegister(h, "educational-trip", "Educational Trip Attendance Register", "Trip"),
    "gov-compliance": (h) => renderGovernance(h, "compliance"),
    "gov-forensics": (h) => renderGovernance(h, "forensics"),
    "gov-fraud": (h) => renderGovernance(h, "fraud"),
    "gov-executive": (h) => renderGovernance(h, "executive"),
    "gov-geofencing": (h) => renderGovernance(h, "geofencing"),
    "gov-recovery": (h) => renderGovernance(h, "recovery"),
    "gov-substitute": (h) => renderGovernance(h, "substitute"),
    "gov-parent-notifications": (h) => renderGovernance(h, "parent-notifications"),
    "gov-ai-intelligence": (h) => renderGovernance(h, "ai-intelligence")
  };

  function createAttendanceEcosystemHub(config) {
    const SUBMODULES = config.submodules;

    function resolveFocus(options = {}) {
      const raw = String(options?.[config.focusKey] || options?.focus || "command-center").toLowerCase();
      return SUBMODULES[raw] ? raw : "command-center";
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
          <div class="card stats-card metric-emphasis"><h4>${esc(config.title)}</h4><p>${esc(SUBMODULES[focus]?.title || focus)}</p></div>
          <div class="card stats-card"><h4>Section</h4><p>${esc(focus)}</p></div>`;
      }
      const host = document.getElementById("formArea");
      if (!host) return;
      if (typeof global.resetDataTable === "function") global.resetDataTable("");
      const tableArea = document.querySelector(".main-content .table-area");
      if (tableArea) tableArea.style.display = "none";

      const renderer = RENDERERS[focus];
      if (renderer) {
        await renderer(host);
      } else {
        host.innerHTML = `<p class="small-note">Submodule "${esc(focus)}" not configured.</p>`;
      }

      const subId =
        options?.[`${config.moduleId}SubId`] ||
        options?.submoduleId ||
        `${config.subIdPrefix || "att"}-${focus}`;
      if (typeof global.injectHorizontalSubmoduleTabs === "function") {
        global.injectHorizontalSubmoduleTabs(config.moduleId, subId);
      }
      if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(host);
    }

    return { renderHub, resolveFocus, SUBMODULES };
  }

  global.IMIS_ATTENDANCE_ECOSYSTEM_FACTORY = { createAttendanceEcosystemHub, RENDERERS, api, esc, kpiGrid, statusBadge };
})(typeof window !== "undefined" ? window : globalThis);
