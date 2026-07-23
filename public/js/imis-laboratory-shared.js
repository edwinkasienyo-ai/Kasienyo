/**
 * Shared UI factory for IMIS Laboratory Resource Management (rev336).
 */
(function (global) {
  const API = "/api/laboratory";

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
    return `<div class="imis-vacancies-kpi-grid imis-standalone-kpi-grid imis-lab-kpi-grid">${keys
      .map(
        (k) =>
          `<div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${esc(stats[k.key] ?? k.fallback ?? 0)}${esc(k.suffix || "")}</span><span class="imis-vacancies-kpi__label">${esc(k.label)}</span></div>`
      )
      .join("")}</div>`;
  }

  function toolbarHtml(buttons = []) {
    return `<div class="imis-toolbar-row imis-standalone-toolbar" data-keep-button-style="1">${buttons
      .map((b) => `<button type="button" class="ax-btn ax-btn--${b.tone || "sm"} ax-btn--sm" id="${esc(b.id)}">${esc(b.label)}</button>`)
      .join("")}</div>`;
  }

  function outputBarHtml(prefix = "labOut") {
    return `<div class="imis-toolbar-row imis-lab-output-bar" data-keep-button-style="1">
      <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="${prefix}View">View</button>
      <button type="button" class="ax-btn ax-btn--print ax-btn--sm" id="${prefix}Print">Print</button>
      <button type="button" class="ax-btn ax-btn--save ax-btn--sm" id="${prefix}Download">Download</button>
    </div>`;
  }

  function wireOutputBar(host, prefix, title, getText) {
    host.querySelector(`#${prefix}Print`)?.addEventListener("click", () => window.print());
    host.querySelector(`#${prefix}View`)?.addEventListener("click", () => {
      const text = typeof getText === "function" ? getText() : title;
      alert(String(text).slice(0, 4000) || "No data.");
    });
    host.querySelector(`#${prefix}Download`)?.addEventListener("click", () => {
      const text = typeof getText === "function" ? getText() : title;
      const blob = new Blob([text], { type: "text/plain" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${String(title || "laboratory").replace(/\s+/g, "-").toLowerCase()}.txt`;
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }

  function tableHtml(columns, rows, rowFn) {
    return `<div class="imis-standalone-table-wrap imis-lab-table-wrap"><table class="dashboard-table"><thead><tr>${columns
      .map((c) => `<th>${esc(c)}</th>`)
      .join("")}</tr></thead><tbody>${rows.length ? rows.map((r, i) => rowFn(r, i)).join("") : `<tr><td colspan="${columns.length}">No records.</td></tr>`}</tbody></table></div>`;
  }

  function trendBars(trends, valueKey = "sessions") {
    if (!trends?.length) return `<p class="small-note">No trend data.</p>`;
    const max = Math.max(...trends.map((t) => Number(t[valueKey] || 0)), 1);
    return `<div class="imis-hub-trend-bars">${trends
      .map((t) => {
        const val = Number(t[valueKey] || 0);
        const pct = Math.max(4, Math.round((val / max) * 100));
        return `<div class="imis-hub-trend-bars__row"><span class="imis-hub-trend-bars__label">${esc(t.date)}</span><span class="imis-hub-trend-bars__track"><span class="imis-hub-trend-bars__fill imis-lab-trend-fill" style="width:${pct}%"></span></span><span class="imis-hub-trend-bars__val">${esc(val)}</span></div>`;
      })
      .join("")}</div>`;
  }

  function categoryChart(chart) {
    const segments = chart?.by_category || [];
    if (!segments.length) return `<p class="small-note">No category data.</p>`;
    const max = Math.max(...segments.map((s) => Number(s.value || 0)), 1);
    return `<div class="imis-lab-category-chart">${segments
      .map((s) => {
        const val = Number(s.value || 0);
        const pct = Math.max(4, Math.round((val / max) * 100));
        return `<div class="imis-lab-category-chart__row"><span class="imis-lab-category-chart__label">${esc(s.label)}</span><span class="imis-hub-trend-bars__track"><span class="imis-hub-trend-bars__fill imis-lab-chart-fill" style="width:${pct}%"></span></span><span class="imis-hub-trend-bars__val">${esc(val)}</span></div>`;
      })
      .join("")}</div>`;
  }

  function statusBadge(status) {
    const s = String(status || "").toLowerCase();
    const tone = s.includes("approved") || s.includes("available") || s.includes("active") || s.includes("received")
      ? "green"
      : s.includes("pending") || s.includes("amended") || s.includes("queued")
        ? "amber"
        : s.includes("reject") || s.includes("damaged") || s.includes("expired")
          ? "red"
          : "cyan";
    return `<span class="imis-lab-badge imis-lab-badge--${tone}">${esc(status || "—")}</span>`;
  }

  function panelHeader(title, subtitle) {
    return `<div class="section-card-header hub-section-title submodule-section-gold"><h3>${esc(title)}</h3><p class="small-note">${esc(subtitle || "")}</p></div>`;
  }

  function readableWrap(inner) {
    return `<div class="imis-standalone-readable imis-lab-readable">${inner}</div>`;
  }

  async function renderDashboard(host) {
    host.innerHTML = readableWrap(`${panelHeader("Laboratory Dashboard", "Resource KPIs, sessions, alerts, and category distribution.")}<div id="labDashMount"><p class="small-note">Loading…</p></div>`);
    const mount = host.querySelector("#labDashMount");
    try {
      const [stats, trends] = await Promise.all([api(`${API}/dashboard`), api(`${API}/trends?days=7`)]);
      mount.innerHTML = `
        ${stats.demo ? '<p class="small-note">Demo metrics shown when institution scope is unavailable.</p>' : ""}
        ${kpiGrid(stats, [
          { key: "total_resources", label: "Total resources" },
          { key: "available_resources", label: "Available (net>0)" },
          { key: "reserved_resources", label: "Reserved qty" },
          { key: "damaged_resources", label: "Damaged qty" },
          { key: "expired_resources", label: "Expired qty" },
          { key: "active_sessions", label: "Active sessions" },
          { key: "pending_requests", label: "Pending requests" },
          { key: "approved_requests", label: "Approved requests" },
          { key: "rejected_requests", label: "Rejected requests" },
          { key: "stock_alerts", label: "Stock alerts" },
          { key: "expiry_alerts", label: "Expiry alerts" },
          { key: "lesson_registers", label: "Lesson registers" }
        ])}
        <section class="dashboard-section imis-lab-chart-section"><h4>Resources by category</h4>${categoryChart(stats.chart)}</section>
        <section class="dashboard-section"><h4>7-day practical sessions</h4>${trendBars(trends.trends)}</section>`;
    } catch (e) {
      mount.innerHTML = `<p class="small-note">${esc(e.message)}</p>`;
    }
  }

  async function renderResourceRegister(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Laboratory Resource Register", "Master database — chemicals, apparatus, equipment, consumables.")}
      ${toolbarHtml([
        { id: "labResNew", label: "New resource", tone: "register" },
        { id: "labResRefresh", label: "Refresh", tone: "process" }
      ])}
      ${outputBarHtml("labRes")}
      <form id="labResForm" class="imis-lab-form" hidden>
        <label>Code<input name="resource_code" placeholder="CH-GL-001"></label>
        <label>Name<input name="resource_name" required></label>
        <label>Category<select name="category" id="labResCategory"></select></label>
        <label>Item type<select name="item_type" id="labResItemType"></select></label>
        <label>Unit<input name="unit_of_measure" placeholder="pcs / kg / L"></label>
        <label>Qty available<input type="number" name="quantity_available" min="0" step="0.01" value="0"></label>
        <label>Min qty<input type="number" name="minimum_quantity" min="0" step="0.01" value="0"></label>
        <label>Reorder level<input type="number" name="reorder_level" min="0" step="0.01" value="0"></label>
        <label>Storage<input name="storage_location"></label>
        <label>Condition<select name="condition_status"><option>Available</option><option>Maintenance</option><option>Damaged</option><option>Expired</option></select></label>
        <label>Supplier<input name="supplier"></label>
        <label>Date received<input type="date" name="date_received"></label>
        <label>Expiry<input type="date" name="expiry_date"></label>
        <label>Cost<input type="number" name="cost" min="0" step="0.01"></label>
        <label class="imis-lab-field--wide">Remarks<textarea name="remarks" rows="2"></textarea></label>
        <div class="imis-lab-field--wide imis-toolbar-row" data-keep-button-style="1">
          <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save resource</button>
          <button type="button" class="ax-btn ax-btn--sm" id="labResCancel">Cancel</button>
        </div>
      </form>
      <div id="labResTable"><p class="small-note">Loading…</p></div>`);

    const meta = await api(`${API}/meta`).catch(() => ({ categories: [], item_types: [] }));
    const catSel = host.querySelector("#labResCategory");
    const typeSel = host.querySelector("#labResItemType");
    (meta.categories || []).forEach((c) => catSel?.insertAdjacentHTML("beforeend", `<option value="${esc(c)}">${esc(c)}</option>`));
    (meta.item_types || []).forEach((t) => typeSel?.insertAdjacentHTML("beforeend", `<option value="${esc(t)}">${esc(t)}</option>`));

    const form = host.querySelector("#labResForm");
    async function load() {
      const data = await api(`${API}/resources`);
      const rows = data.rows || [];
      host.querySelector("#labResTable").innerHTML = tableHtml(
        ["Code", "Name", "Category", "Type", "Net", "Reserved", "Location", "Condition", "Expiry"],
        rows,
        (r) =>
          `<tr><td>${esc(r.resource_code)}</td><td>${esc(r.resource_name)}</td><td>${esc(r.category)}</td><td>${esc(r.item_type)}</td><td>${esc(r.net_available ?? "")}</td><td>${esc(r.qty_reserved)}</td><td>${esc(r.storage_location)}</td><td>${statusBadge(r.condition_status)}</td><td>${esc(r.expiry_date || "—")}</td></tr>`
      );
      wireOutputBar(host, "labRes", "resource-register", () => rows.map((r) => `${r.resource_code} | ${r.resource_name} | net ${r.net_available}`).join("\n"));
    }

    host.querySelector("#labResNew")?.addEventListener("click", () => form?.removeAttribute("hidden"));
    host.querySelector("#labResCancel")?.addEventListener("click", () => form?.setAttribute("hidden", ""));
    host.querySelector("#labResRefresh")?.addEventListener("click", load);
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form).entries());
      await api(`${API}/resources`, { method: "POST", body: JSON.stringify(body) });
      form.reset();
      form.setAttribute("hidden", "");
      await load();
    });
    await load();
  }

  async function renderPracticalRequests(host) {
    if (!host) return;
    try {
    host.innerHTML = readableWrap(`
      ${panelHeader("Practical Resource Requests", "Teachers submit; technicians approve, reject, amend, or reserve.")}
      ${toolbarHtml([
        { id: "labPracNew", label: "New request", tone: "register" },
        { id: "labPracRefresh", label: "Refresh", tone: "process" }
      ])}
      ${outputBarHtml("labPrac")}
      <form id="labPracForm" class="imis-lab-form" hidden>
        <label>Teacher<input name="teacher_name" required></label>
        <label>Grade<input name="grade" required></label>
        <label>Stream<input name="stream"></label>
        <label>Subject<input name="subject" required></label>
        <label>Topic<input name="topic" required></label>
        <label>Date<input type="date" name="session_date" value="${todayIso()}" required></label>
        <label>Time<input type="time" name="session_time" value="09:00"></label>
        <label>Learners<input type="number" name="learners_count" min="1" value="30"></label>
        <label class="imis-lab-field--wide">Resource (available only)<select name="line_resource_id" id="labPracResource"></select></label>
        <label>Qty needed<input type="number" name="line_qty" min="1" value="1"></label>
        <div class="imis-lab-field--wide imis-toolbar-row" data-keep-button-style="1">
          <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Submit request</button>
          <button type="button" class="ax-btn ax-btn--sm" id="labPracCancel">Cancel</button>
        </div>
      </form>
      <div id="labPracTable"><p class="small-note">Loading…</p></div>`);

    const form = host.querySelector("#labPracForm");
    async function loadResources() {
      const data = await api(`${API}/resources?available=1`);
      const sel = host.querySelector("#labPracResource");
      if (!sel) return;
      sel.innerHTML = (data.rows || []).map((r) => `<option value="${esc(r.id)}">${esc(r.resource_code)} — ${esc(r.resource_name)} (net ${esc(r.net_available)})</option>`).join("") || `<option value="">No available resources</option>`;
    }

    async function load() {
      const tableEl = host.querySelector("#labPracTable");
      if (!tableEl) return;
      try {
        const data = await api(`${API}/practical-requests`);
        const rows = data.rows || [];
        tableEl.innerHTML = tableHtml(
        ["Ref", "Teacher", "Grade", "Subject", "Topic", "Date", "Learners", "Status", "Actions"],
        rows,
        (r) => {
          const lines = (r.lines || []).map((l) => `${l.resource_code}×${l.quantity_requested}`).join(", ");
          return `<tr>
            <td>${esc(r.request_ref)}</td><td>${esc(r.teacher_name)}</td><td>${esc(r.grade)}/${esc(r.stream)}</td>
            <td>${esc(r.subject)}</td><td>${esc(r.topic)}<br><small>${esc(lines)}</small></td>
            <td>${esc(r.session_date)} ${esc(r.session_time || "")}</td><td>${esc(r.learners_count)}</td>
            <td>${statusBadge(r.status)}</td>
            <td class="imis-lab-actions">${r.status === "Pending" ? `
              <button type="button" class="ax-btn ax-btn--save ax-btn--sm" data-lab-approve="${esc(r.id)}">Approve</button>
              <button type="button" class="ax-btn ax-btn--sm" data-lab-reject="${esc(r.id)}">Reject</button>` : "—"}</td>
          </tr>`;
        }
      );
      host.querySelectorAll("[data-lab-approve]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await api(`${API}/practical-requests/${btn.getAttribute("data-lab-approve")}/approve`, { method: "POST" });
          await load();
        });
      });
      host.querySelectorAll("[data-lab-reject]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const notes = prompt("Rejection reason (optional):") || "";
          await api(`${API}/practical-requests/${btn.getAttribute("data-lab-reject")}/reject`, { method: "POST", body: JSON.stringify({ technician_notes: notes }) });
          await load();
        });
      });
      wireOutputBar(host, "labPrac", "practical-requests", () => rows.map((r) => `${r.request_ref} | ${r.status} | ${r.topic}`).join("\n"));
      } catch (e) {
        tableEl.innerHTML = `<p class="small-note">${esc(e.message || "Could not load practical requests.")}</p>`;
      }
    }

    host.querySelector("#labPracNew")?.addEventListener("click", async () => {
      await loadResources();
      form?.removeAttribute("hidden");
    });
    host.querySelector("#labPracCancel")?.addEventListener("click", () => form?.setAttribute("hidden", ""));
    host.querySelector("#labPracRefresh")?.addEventListener("click", load);
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(form).entries());
      const body = {
        teacher_name: fd.teacher_name,
        grade: fd.grade,
        stream: fd.stream,
        subject: fd.subject,
        topic: fd.topic,
        session_date: fd.session_date,
        session_time: fd.session_time,
        learners_count: fd.learners_count,
        lines: [{ resource_id: Number(fd.line_resource_id), quantity_requested: Number(fd.line_qty) || 1 }]
      };
      try {
        await api(`${API}/practical-requests`, { method: "POST", body: JSON.stringify(body) });
        form.reset();
        form.setAttribute("hidden", "");
        await load();
      } catch (err) {
        alert(err.message || "Could not submit request.");
      }
    });
    await load();
    } catch (err) {
      host.innerHTML = readableWrap(`<p class="small-note">${esc(err.message || "Could not open Practical Resource Requests.")}</p>`);
    }
  }

  async function renderStockMovements(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Stock Movement Register", "Issue, return, consumption, disposal, damage, transfer.")}
      ${toolbarHtml([
        { id: "labMoveNew", label: "Record movement", tone: "register" },
        { id: "labMoveRefresh", label: "Refresh", tone: "process" }
      ])}
      ${outputBarHtml("labMove")}
      <form id="labMoveForm" class="imis-lab-form" hidden>
        <label>Type<select name="movement_type"><option value="issue">Issue</option><option value="return">Return</option><option value="consumption">Consumption</option><option value="disposal">Disposal</option><option value="damage">Damage</option><option value="transfer">Transfer</option></select></label>
        <label>Resource<select name="resource_id" id="labMoveResource"></select></label>
        <label>Quantity<input type="number" name="quantity" min="0.01" step="0.01" value="1" required></label>
        <label>From location<input name="from_location"></label>
        <label>To location<input name="to_location"></label>
        <label>Issued to<input name="issued_to"></label>
        <label>Date<input type="date" name="movement_date" value="${todayIso()}"></label>
        <label class="imis-lab-field--wide">Remarks<textarea name="remarks" rows="2"></textarea></label>
        <div class="imis-lab-field--wide imis-toolbar-row" data-keep-button-style="1">
          <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save movement</button>
          <button type="button" class="ax-btn ax-btn--sm" id="labMoveCancel">Cancel</button>
        </div>
      </form>
      <div id="labMoveTable"><p class="small-note">Loading…</p></div>`);

    const form = host.querySelector("#labMoveForm");
    async function loadResources() {
      const data = await api(`${API}/resources`);
      const sel = host.querySelector("#labMoveResource");
      if (sel) sel.innerHTML = (data.rows || []).map((r) => `<option value="${esc(r.id)}">${esc(r.resource_code)} — ${esc(r.resource_name)}</option>`).join("");
    }

    async function load() {
      const data = await api(`${API}/stock-movements`);
      const rows = data.rows || [];
      host.querySelector("#labMoveTable").innerHTML = tableHtml(
        ["Ref", "Type", "Resource", "Qty", "From", "To", "Issued to", "Date"],
        rows,
        (r) =>
          `<tr><td>${esc(r.movement_ref)}</td><td>${esc(r.movement_type)}</td><td>${esc(r.resource_code)} ${esc(r.resource_name)}</td><td>${esc(r.quantity)}</td><td>${esc(r.from_location)}</td><td>${esc(r.to_location)}</td><td>${esc(r.issued_to)}</td><td>${esc(r.movement_date)}</td></tr>`
      );
      wireOutputBar(host, "labMove", "stock-movements", () => rows.map((r) => `${r.movement_ref} | ${r.movement_type} | ${r.resource_code}`).join("\n"));
    }

    host.querySelector("#labMoveNew")?.addEventListener("click", async () => {
      await loadResources();
      form?.removeAttribute("hidden");
    });
    host.querySelector("#labMoveCancel")?.addEventListener("click", () => form?.setAttribute("hidden", ""));
    host.querySelector("#labMoveRefresh")?.addEventListener("click", load);
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form).entries());
      body.resource_id = Number(body.resource_id);
      body.quantity = Number(body.quantity);
      await api(`${API}/stock-movements`, { method: "POST", body: JSON.stringify(body) });
      form.reset();
      form.setAttribute("hidden", "");
      await load();
    });
    await load();
  }

  async function renderExpiryAlerts(host) {
    host.innerHTML = readableWrap(`${panelHeader("Expiry Monitoring", "Chemicals and reagents nearing or past expiry.")}<div id="labExpMount"><p class="small-note">Loading…</p></div>`);
    const data = await api(`${API}/expiry-alerts?days=90`);
    host.querySelector("#labExpMount").innerHTML = tableHtml(
      ["Code", "Name", "Category", "Expiry", "Net qty", "Location"],
      data.rows || [],
      (r) =>
        `<tr><td>${esc(r.resource_code)}</td><td>${esc(r.resource_name)}</td><td>${esc(r.category)}</td><td>${esc(r.expiry_date)}</td><td>${esc(r.net_available)}</td><td>${esc(r.storage_location)}</td></tr>`
    );
  }

  async function renderProcurementQueue(host) {
    host.innerHTML = readableWrap(`${panelHeader("Procurement Auto-Queue", "Items auto-queued when stock falls below reorder level.")}<div id="labProcMount"><p class="small-note">Loading…</p></div>`);
    const data = await api(`${API}/procurement-queue`);
    host.querySelector("#labProcMount").innerHTML = tableHtml(
      ["Ref", "Resource", "Qty needed", "Priority", "Status", "Remarks"],
      data.rows || [],
      (r) =>
        `<tr><td>${esc(r.queue_ref)}</td><td>${esc(r.resource_code)} ${esc(r.resource_name)}</td><td>${esc(r.quantity_needed)}</td><td>${esc(r.priority)}</td><td>${statusBadge(r.status)}</td><td>${esc(r.remarks)}</td></tr>`
    );
  }

  async function renderGenericRegister(host, key, title, subtitle) {
    host.innerHTML = readableWrap(`
      ${panelHeader(title, subtitle)}
      ${toolbarHtml([
        { id: `labRegNew-${key}`, label: "New entry", tone: "register" },
        { id: `labRegRefresh-${key}`, label: "Refresh", tone: "process" }
      ])}
      ${outputBarHtml(`labReg-${key}`)}
      <form id="labRegForm-${key}" class="imis-lab-form" hidden>
        <label>Title<input name="title" required></label>
        <label>Person<input name="person_name"></label>
        <label>Location<input name="location"></label>
        <label>Date<input type="date" name="record_date" value="${todayIso()}"></label>
        <label>Status<input name="status" value="Active"></label>
        <label class="imis-lab-field--wide">Details<textarea name="details" rows="3"></textarea></label>
        <div class="imis-lab-field--wide imis-toolbar-row" data-keep-button-style="1">
          <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save</button>
          <button type="button" class="ax-btn ax-btn--sm" id="labRegCancel-${key}">Cancel</button>
        </div>
      </form>
      <div id="labRegTable-${key}"><p class="small-note">Loading…</p></div>`);

    const form = host.querySelector(`#labRegForm-${key}`);
    async function load() {
      const data = await api(`${API}/${key}`);
      const rows = data.rows || [];
      host.querySelector(`#labRegTable-${key}`).innerHTML = tableHtml(
        ["Ref", "Title", "Person", "Location", "Date", "Status"],
        rows,
        (r) =>
          `<tr><td>${esc(r.record_ref)}</td><td>${esc(r.title)}</td><td>${esc(r.person_name)}</td><td>${esc(r.location)}</td><td>${esc(r.record_date)}</td><td>${statusBadge(r.status)}</td></tr>`
      );
      wireOutputBar(host, `labReg-${key}`, key, () => rows.map((r) => `${r.record_ref} | ${r.title}`).join("\n"));
    }
    host.querySelector(`#labRegNew-${key}`)?.addEventListener("click", () => form?.removeAttribute("hidden"));
    host.querySelector(`#labRegCancel-${key}`)?.addEventListener("click", () => form?.setAttribute("hidden", ""));
    host.querySelector(`#labRegRefresh-${key}`)?.addEventListener("click", load);
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form).entries());
      await api(`${API}/${key}`, { method: "POST", body: JSON.stringify(body) });
      form.reset();
      form.setAttribute("hidden", "");
      await load();
    });
    await load();
  }

  async function renderSafetyDashboard(host) {
    host.innerHTML = readableWrap(`${panelHeader("Safety Dashboard", "Incidents, chemical safety, compliance.")}<div id="labSafeMount"><p class="small-note">Loading…</p></div>`);
    const data = await api(`${API}/safety-dashboard`);
    host.querySelector("#labSafeMount").innerHTML = `
      ${kpiGrid(data, [
        { key: "safety_incidents", label: "Safety incidents" },
        { key: "chemical_records", label: "Chemical safety records" },
        { key: "compliance_score", label: "Compliance score", suffix: "%" }
      ])}
      <ul class="imis-lab-alerts">${(data.alerts || []).map((a) => `<li>${esc(a)}</li>`).join("")}</ul>`;
  }

  async function renderCommandCenter(host) {
    host.innerHTML = readableWrap(`${panelHeader("Laboratory Command Center", "Operational overview and alerts.")}<div id="labCmdMount"><p class="small-note">Loading…</p></div>`);
    const data = await api(`${API}/command-center`);
    host.querySelector("#labCmdMount").innerHTML = `
      ${kpiGrid(data, [
        { key: "total_resources", label: "Total resources" },
        { key: "pending_requests", label: "Pending requests" },
        { key: "stock_alerts", label: "Stock alerts" },
        { key: "expiry_alerts", label: "Expiry alerts" }
      ])}
      <ul class="imis-lab-alerts">${(data.alerts || []).map((a) => `<li>${esc(a)}</li>`).join("")}</ul>`;
  }

  async function renderAuditTrail(host) {
    host.innerHTML = readableWrap(`${panelHeader("Laboratory Audit Trail", "All lab actions logged.")}<div id="labAuditMount"><p class="small-note">Loading…</p></div>`);
    const data = await api(`${API}/audit-trail`);
    host.querySelector("#labAuditMount").innerHTML = tableHtml(
      ["When", "Action", "Entity", "Ref", "Summary", "User"],
      data.rows || [],
      (r) =>
        `<tr><td>${esc(r.created_at)}</td><td>${esc(r.action_code)}</td><td>${esc(r.entity_type)}</td><td>${esc(r.entity_ref)}</td><td>${esc(r.summary)}</td><td>${esc(r.user_name || r.user_id)}</td></tr>`
    );
  }

  async function renderReports(host) {
    host.innerHTML = readableWrap(`${panelHeader("Laboratory Reports", "Print or download summary reports.")}${outputBarHtml("labReport")}<pre id="labReportText" class="imis-lab-report-pre">Loading…</pre>`);
    const data = await api(`${API}/reports/summary`);
    const text = data.summary || "No report data.";
    host.querySelector("#labReportText").textContent = text;
    wireOutputBar(host, "labReport", "laboratory-report", () => text);
  }

  async function renderLessonRegister(host) {
    host.innerHTML = readableWrap(`${panelHeader("Lesson Register", "Practical lesson activities database.")}<div id="labLessonMount"><p class="small-note">Loading…</p></div>`);
    const today = todayIso();
    const mount = host.querySelector("#labLessonMount");
    mount.innerHTML = `
      ${toolbarHtml([
        { id: "labLessonNew", label: "New entry", tone: "register" },
        { id: "labLessonRefresh", label: "Refresh", tone: "process" }
      ])}
      <form id="labLessonForm" class="imis-lab-form" hidden>
        <label>Date<input type="date" name="session_date" value="${today}" required></label>
        <label>Start time<input type="time" name="start_time" value="09:00" required></label>
        <label>Duration (min)<input type="number" name="duration_minutes" value="80" min="1"></label>
        <label>Grade<input name="grade" required></label>
        <label>Stream<input name="stream"></label>
        <label>Learning area<input name="learning_area"></label>
        <label class="imis-lab-field--wide">Experiment<input name="experiment_title" required></label>
        <label class="imis-lab-field--wide">Equipment<textarea name="equipment_required" rows="2" required></textarea></label>
        <label class="imis-lab-field--wide">Observations<textarea name="learner_observations" rows="2"></textarea></label>
        <label>Teacher<input name="teacher_name" required></label>
        <label>Lab room<input name="lab_room"></label>
        <label>Learners present<input type="number" name="learners_present" min="0"></label>
        <label>Request ref<input name="requisition_ref"></label>
        <label>Safety<select name="safety_checklist"><option>Completed</option><option>Partial</option><option>Not done</option></select></label>
        <label>Status<select name="session_status"><option>Completed</option><option>In progress</option><option>Cancelled</option></select></label>
        <div class="imis-lab-field--wide imis-toolbar-row" data-keep-button-style="1">
          <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save</button>
          <button type="button" class="ax-btn ax-btn--sm" id="labLessonCancel">Cancel</button>
        </div>
      </form>
      <div id="labLessonTable"></div>`;

    const form = host.querySelector("#labLessonForm");
    async function load() {
      const data = await api(`${API}/lesson-register`);
      const rows = data.rows || [];
      host.querySelector("#labLessonTable").innerHTML = tableHtml(
        ["Ref", "Date", "Time", "Grade", "Experiment", "Teacher", "Lab", "Present", "Status"],
        rows,
        (r) =>
          `<tr><td>${esc(r.register_ref)}</td><td>${esc(r.session_date)}</td><td>${esc(r.start_time)}</td><td>${esc(r.grade)}/${esc(r.stream)}</td><td>${esc(r.experiment_title)}</td><td>${esc(r.teacher_name)}</td><td>${esc(r.lab_room)}</td><td>${esc(r.learners_present)}</td><td>${statusBadge(r.session_status)}</td></tr>`
      );
    }
    host.querySelector("#labLessonNew")?.addEventListener("click", () => form?.removeAttribute("hidden"));
    host.querySelector("#labLessonCancel")?.addEventListener("click", () => form?.setAttribute("hidden", ""));
    host.querySelector("#labLessonRefresh")?.addEventListener("click", load);
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form).entries());
      await api(`${API}/lesson-register`, { method: "POST", body: JSON.stringify(body) });
      form.reset();
      form.setAttribute("hidden", "");
      await load();
    });
    await load();
  }

  async function renderEquipmentReceipts(host) {
    host.innerHTML = readableWrap(`${panelHeader("Equipment Receipt Register", "Record received procurement / request items.")}<div id="labReceiptMount"><p class="small-note">Loading…</p></div>`);
    const today = todayIso();
    const mount = host.querySelector("#labReceiptMount");
    mount.innerHTML = `
      ${toolbarHtml([
        { id: "labReceiptNew", label: "Record receipt", tone: "register" },
        { id: "labReceiptRefresh", label: "Refresh", tone: "process" }
      ])}
      <form id="labReceiptForm" class="imis-lab-form" hidden>
        <label>Reference (PQ/PRQ)<input name="requisition_ref" required placeholder="PQ-… or PRQ-…"></label>
        <label>Received date<input type="date" name="received_date" value="${today}" required></label>
        <label>Received by<input name="received_by" required></label>
        <label class="imis-lab-field--wide">Items<textarea name="items_received" rows="2" required></textarea></label>
        <label>Quantity<input type="number" name="quantity_received" min="1" value="1"></label>
        <label>Condition<select name="condition_on_receipt"><option>Good</option><option>Fair</option><option>Damaged</option></select></label>
        <label>Storage<input name="storage_location"></label>
        <label class="imis-lab-field--wide">Remarks<textarea name="remarks" rows="2"></textarea></label>
        <div class="imis-lab-field--wide imis-toolbar-row" data-keep-button-style="1">
          <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save receipt</button>
          <button type="button" class="ax-btn ax-btn--sm" id="labReceiptCancel">Cancel</button>
        </div>
      </form>
      <div id="labReceiptTable"></div>`;

    const form = host.querySelector("#labReceiptForm");
    async function load() {
      const data = await api(`${API}/equipment-receipts`);
      const rows = data.rows || [];
      host.querySelector("#labReceiptTable").innerHTML = tableHtml(
        ["Receipt", "Reference", "Date", "By", "Items", "Qty", "Condition", "Storage"],
        rows,
        (r) =>
          `<tr><td>${esc(r.receipt_ref)}</td><td>${esc(r.requisition_ref)}</td><td>${esc(r.received_date)}</td><td>${esc(r.received_by)}</td><td>${esc(r.items_received)}</td><td>${esc(r.quantity_received)}</td><td>${esc(r.condition_on_receipt)}</td><td>${esc(r.storage_location)}</td></tr>`
      );
    }
    host.querySelector("#labReceiptNew")?.addEventListener("click", () => form?.removeAttribute("hidden"));
    host.querySelector("#labReceiptCancel")?.addEventListener("click", () => form?.setAttribute("hidden", ""));
    host.querySelector("#labReceiptRefresh")?.addEventListener("click", load);
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form).entries());
      await api(`${API}/equipment-receipts`, { method: "POST", body: JSON.stringify(body) });
      form.reset();
      form.setAttribute("hidden", "");
      await load();
    });
    await load();
  }

  const GENERIC_REGISTERS = {
    "asset-lifecycle": ["Asset Lifecycle", "Acquisition, deployment, retirement tracking."],
    maintenance: ["Maintenance Register", "Preventive and corrective maintenance."],
    calibration: ["Calibration Register", "Instrument calibration schedules."],
    "chemical-safety": ["Chemical Safety Register", "MSDS, storage, handling protocols."],
    incidents: ["Incident Register", "Lab accidents and near-misses."],
    "access-register": ["Lab Access Register", "Who accessed labs and when."],
    "practical-attendance": ["Practical Attendance", "Learner attendance for practicals."],
    booking: ["Lab Booking", "Room and equipment bookings."],
    forecast: ["Demand Forecast", "Projected resource needs."],
    waste: ["Waste Disposal Register", "Chemical and biological waste."],
    budget: ["Lab Budget", "Budget lines and expenditure."],
    documents: ["Documents", "SOPs, manuals, certificates."],
    inspections: ["Inspections", "Safety and equipment inspections."]
  };

  const RENDERERS = {
    dashboard: renderDashboard,
    "command-center": renderCommandCenter,
    "resource-register": renderResourceRegister,
    "practical-requests": renderPracticalRequests,
    "stock-movements": renderStockMovements,
    "expiry-alerts": renderExpiryAlerts,
    "procurement-queue": renderProcurementQueue,
    "safety-dashboard": renderSafetyDashboard,
    "audit-trail": renderAuditTrail,
    reports: renderReports,
    "lesson-register": renderLessonRegister,
    "equipment-receipts": renderEquipmentReceipts
  };

  Object.entries(GENERIC_REGISTERS).forEach(([key, [title, subtitle]]) => {
    RENDERERS[key] = (host) => renderGenericRegister(host, key, title, subtitle);
  });

  function createLaboratoryHub(config) {
    const SUBMODULES = config.submodules;

    function resolveFocus(options = {}) {
      const raw = String(options?.[config.focusKey] || options?.focus || "resource-register").toLowerCase();
      if (SUBMODULES[raw]) return raw;
      return SUBMODULES["resource-register"] ? "resource-register" : Object.keys(SUBMODULES)[0] || "resource-register";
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

      const renderer = RENDERERS[focus];
      if (renderer) await renderer(host);
      else host.innerHTML = `<p class="small-note">Submodule "${esc(focus)}" not configured.</p>`;

      const subId = options?.[`${config.moduleId}SubId`] || options?.submoduleId || `${config.subIdPrefix || "lab"}-${focus}`;
      if (typeof global.injectHorizontalSubmoduleTabs === "function") global.injectHorizontalSubmoduleTabs(config.moduleId, subId);
      if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(host);
    }

    return { renderHub, resolveFocus, SUBMODULES, RENDERERS };
  }

  global.IMIS_LABORATORY_FACTORY = { createLaboratoryHub, RENDERERS, api, esc, kpiGrid, statusBadge, panelHeader, readableWrap };
})(typeof window !== "undefined" ? window : globalThis);
