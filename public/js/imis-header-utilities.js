/**
 * IMIS header utilities — live calendar, messages, AI assistant flyouts.
 */
(function (global) {
  const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function fmtDate(value) {
    if (!value) return "—";
    try {
      return new Date(value).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });
    } catch (_) {
      return String(value);
    }
  }

  async function apiGet(path) {
    if (typeof request === "function") return request(path);
    const token = String(
      (typeof global.getDashboardAuthToken === "function" ? global.getDashboardAuthToken() : "")
      || global.localStorage?.getItem("token")
      || global.localStorage?.getItem("imis_token")
      || ""
    ).trim();
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  async function apiPost(path, body) {
    if (typeof request === "function") {
      return request(path, { method: "POST", body: JSON.stringify(body || {}) });
    }
    const token = String(
      (typeof global.getDashboardAuthToken === "function" ? global.getDashboardAuthToken() : "")
      || global.localStorage?.getItem("token")
      || global.localStorage?.getItem("imis_token")
      || ""
    ).trim();
    const res = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify(body || {})
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  function ctxModule() {
    return global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE || null;
  }

  function getContext() {
    const mod = ctxModule();
    if (mod?.getContext) return mod.getContext();
    return global.IMIS_EXAM_ACADEMIC_CONTEXT || {};
  }

  function deriveAcademicYear(date = new Date()) {
    const mod = ctxModule();
    if (mod?.deriveAcademicYear) return mod.deriveAcademicYear(date);
    const y = date.getFullYear();
    return `${y}/${y + 1}`;
  }

  function buildYearOptions(selected) {
    const mod = ctxModule();
    if (mod?.buildAcademicYearOptions) return mod.buildAcademicYearOptions(selected);
    let html = "";
    for (let y = 2017; y <= 2069; y += 1) {
      const label = `${y}/${y + 1}`;
      html += `<option value="${esc(label)}"${label === selected ? " selected" : ""}>${esc(label)}</option>`;
    }
    return html;
  }

  function buildMonthOptions(selectedMonth) {
    return MONTHS.map((m, i) => {
      const sel = i === selectedMonth ? " selected" : "";
      return `<option value="${i}"${sel}>${esc(m)}</option>`;
    }).join("");
  }

  function buildYearNavOptions(centerYear, span = 12) {
    const now = new Date().getFullYear();
    const start = Math.min(now - span, centerYear - span);
    const end = Math.max(now + span, centerYear + span);
    let html = "";
    for (let y = start; y <= end; y += 1) {
      html += `<option value="${y}"${y === centerYear ? " selected" : ""}>${y}</option>`;
    }
    return html;
  }

  function calendarState() {
    if (!global.__imisCalState) {
      const today = new Date();
      global.__imisCalState = {
        viewYear: today.getFullYear(),
        viewMonth: today.getMonth(),
        selectedDate: new Date(today.getFullYear(), today.getMonth(), today.getDate())
      };
    }
    return global.__imisCalState;
  }

  function renderCalendarGrid(year, month, selectedDate) {
    const first = new Date(year, month, 1);
    const startDow = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
    const selKey = selectedDate
      ? `${selectedDate.getFullYear()}-${selectedDate.getMonth()}-${selectedDate.getDate()}`
      : "";
    let cells = "";
    for (let i = 0; i < startDow; i += 1) {
      cells += `<span class="imis-cal-cell--pad" aria-hidden="true"></span>`;
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const key = `${year}-${month}-${d}`;
      const classes = ["imis-cal-cell--day"];
      if (key === todayKey) classes.push("is-today");
      if (key === selKey) classes.push("is-selected");
      cells += `<button type="button" class="${classes.join(" ")}" data-imis-cal-day="${year}-${month + 1}-${d}">${d}</button>`;
    }
    return cells;
  }

  function renderInteractiveCalendarHtml() {
    const st = calendarState();
    const ctx = getContext();
    const academicYear = ctx.academic_year || deriveAcademicYear(st.selectedDate || new Date());
    const term = ctx.term || "—";
    const week = ctx.week || "—";
    const selectedLabel = st.selectedDate
      ? st.selectedDate.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })
      : "—";
    return `<div class="imis-interactive-calendar imis-interactive-calendar--gold" data-imis-cal-root="1">
      <div class="imis-cal-nav">
        <button type="button" class="imis-cal-nav-btn" data-imis-cal-prev aria-label="Previous month">‹</button>
        <select class="imis-cal-select" data-imis-cal-month aria-label="Month">${buildMonthOptions(st.viewMonth)}</select>
        <select class="imis-cal-select" data-imis-cal-year aria-label="Year">${buildYearNavOptions(st.viewYear)}</select>
        <button type="button" class="imis-cal-nav-btn" data-imis-cal-next aria-label="Next month">›</button>
        <button type="button" class="imis-cal-nav-btn imis-cal-nav-btn--today" data-imis-cal-today title="Go to today">●</button>
      </div>
      <div class="imis-cal-weekdays">${WEEKDAYS.map((d) => `<span>${d}</span>`).join("")}</div>
      <div class="imis-cal-grid" data-imis-cal-grid>${renderCalendarGrid(st.viewYear, st.viewMonth, st.selectedDate)}</div>
      <p class="imis-cal-selected"><strong>Selected:</strong> <span data-imis-cal-selected-label>${esc(selectedLabel)}</span></p>
      <div class="imis-cal-academic-panel">
        <div class="imis-cal-academic-panel__display">
          <div class="imis-cal-academic-panel__chip"><em>Year</em><strong data-imis-cal-chip-year>${esc(academicYear)}</strong></div>
          <div class="imis-cal-academic-panel__chip"><em>Term</em><strong data-imis-cal-chip-term>${esc(term)}</strong></div>
          <div class="imis-cal-academic-panel__chip"><em>Week</em><strong data-imis-cal-chip-week>${esc(week)}</strong></div>
        </div>
        <div class="imis-cal-academic-panel__controls">
          <label>Academic year<select data-imis-cal-academic-year>${buildYearOptions(academicYear)}</select></label>
          <label>Term<select data-imis-cal-term><option value="">Select term…</option></select></label>
          <label>Week<select data-imis-cal-week><option value="">Select week…</option></select></label>
          <button type="button" class="imis-cal-academic-panel__save" data-imis-cal-save title="Save academic context"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Save</button>
        </div>
      </div>
    </div>`;
  }

  function syncCalendarChipLabels(ctx) {
    document.querySelectorAll("[data-imis-cal-chip-year]").forEach((el) => {
      el.textContent = ctx.academic_year || "—";
    });
    document.querySelectorAll("[data-imis-cal-chip-term]").forEach((el) => {
      el.textContent = ctx.term || "—";
    });
    document.querySelectorAll("[data-imis-cal-chip-week]").forEach((el) => {
      el.textContent = ctx.week || "—";
    });
  }

  function refreshCalendarGrid(root) {
    const st = calendarState();
    const grid = root.querySelector("[data-imis-cal-grid]");
    if (grid) grid.innerHTML = renderCalendarGrid(st.viewYear, st.viewMonth, st.selectedDate);
    const label = root.querySelector("[data-imis-cal-selected-label]");
    if (label && st.selectedDate) {
      label.textContent = st.selectedDate.toLocaleDateString(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
      });
    }
    const monthSel = root.querySelector("[data-imis-cal-month]");
    const yearSel = root.querySelector("[data-imis-cal-year]");
    if (monthSel) monthSel.value = String(st.viewMonth);
    if (yearSel) yearSel.innerHTML = buildYearNavOptions(st.viewYear);
  }

  async function hydrateCalendarAcademicSelects(root) {
    const mod = ctxModule();
    const ctx = getContext();
    const yearEl = root.querySelector("[data-imis-cal-academic-year]");
    const termEl = root.querySelector("[data-imis-cal-term]");
    const weekEl = root.querySelector("[data-imis-cal-week]");
    if (!yearEl || !termEl || !weekEl) return;
    const year = yearEl.value || ctx.academic_year || deriveAcademicYear();
    let terms = ["Term 1", "Term 2", "Term 3"];
    let weeks = [];
    try {
      if (mod?.loadAcademicCalendar) {
        const cal = await mod.loadAcademicCalendar(year);
        if (Array.isArray(cal?.terms) && cal.terms.length) terms = cal.terms;
        if (Array.isArray(cal?.weeks) && cal.weeks.length) weeks = cal.weeks;
      }
    } catch (_) {
      /* defaults */
    }
    if (!weeks.length) {
      for (let w = 1; w <= 52; w += 1) weeks.push(`Week ${w}`);
    }
    termEl.innerHTML = `<option value="">Select term…</option>${terms
      .map((t) => `<option value="${esc(t)}"${t === ctx.term ? " selected" : ""}>${esc(t)}</option>`)
      .join("")}`;
    weekEl.innerHTML = `<option value="">Select week…</option>${weeks
      .map((w) => `<option value="${esc(w)}"${w === ctx.week ? " selected" : ""}>${esc(w)}</option>`)
      .join("")}`;
  }

  function wireInteractiveCalendar(root) {
    if (!root || root.dataset.imisCalWired === "1") return;
    root.dataset.imisCalWired = "1";
    const st = calendarState();

    root.addEventListener("click", (event) => {
      const dayBtn = event.target.closest("[data-imis-cal-day]");
      if (dayBtn) {
        const parts = String(dayBtn.getAttribute("data-imis-cal-day") || "").split("-").map(Number);
        if (parts.length === 3) {
          st.selectedDate = new Date(parts[0], parts[1] - 1, parts[2]);
          refreshCalendarGrid(root);
        }
        return;
      }
      if (event.target.closest("[data-imis-cal-prev]")) {
        if (st.viewMonth === 0) {
          st.viewMonth = 11;
          st.viewYear -= 1;
        } else st.viewMonth -= 1;
        refreshCalendarGrid(root);
        return;
      }
      if (event.target.closest("[data-imis-cal-next]")) {
        if (st.viewMonth === 11) {
          st.viewMonth = 0;
          st.viewYear += 1;
        } else st.viewMonth += 1;
        refreshCalendarGrid(root);
        return;
      }
      if (event.target.closest("[data-imis-cal-today]")) {
        const now = new Date();
        st.viewYear = now.getFullYear();
        st.viewMonth = now.getMonth();
        st.selectedDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        refreshCalendarGrid(root);
        return;
      }
      if (event.target.closest("[data-imis-cal-save]")) {
        void saveCalendarContext(root);
      }
    });

    root.addEventListener("change", (event) => {
      if (event.target.matches("[data-imis-cal-month]")) {
        st.viewMonth = Number(event.target.value);
        refreshCalendarGrid(root);
      } else if (event.target.matches("[data-imis-cal-year]")) {
        st.viewYear = Number(event.target.value);
        refreshCalendarGrid(root);
      } else if (event.target.matches("[data-imis-cal-academic-year]")) {
        void hydrateCalendarAcademicSelects(root);
      }
    });

    void hydrateCalendarAcademicSelects(root);
  }

  async function saveCalendarContext(root) {
    const mod = ctxModule();
    const year = root.querySelector("[data-imis-cal-academic-year]")?.value || "";
    const term = root.querySelector("[data-imis-cal-term]")?.value || "";
    const week = root.querySelector("[data-imis-cal-week]")?.value || "";
    const instId = Number(
      global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || getContext().institution_id || 0
    );
    const patch = {
      academic_year: year,
      term,
      week,
      calendar_applied: true,
      term_manual: Boolean(term),
      ...(instId ? { institution_id: instId } : {})
    };
    if (mod?.setContext) mod.setContext(patch, true);
    else global.IMIS_EXAM_ACADEMIC_CONTEXT = { ...getContext(), ...patch };
    const apiPath =
      typeof mod?.buildApiPath === "function"
        ? mod.buildApiPath("/api/exam-engine/context")
        : instId
          ? `/api/exam-engine/context?institution_id=${instId}`
          : "/api/exam-engine/context";
    try {
      if (mod?.loadAcademicCalendar && year) await mod.loadAcademicCalendar(year);
      await apiPost(apiPath, patch);
      sessionStorage.setItem("imis_calendar_saved", "1");
      sessionStorage.setItem("imis_calendar_saved_at", new Date().toISOString());
      if (global.imisNotify) global.imisNotify("Saved successfully.", "success");
      else alert("Saved successfully.");
      window.dispatchEvent(new CustomEvent("imis-calendar-saved", { detail: patch }));
    } catch (err) {
      global.imisNotify?.(err?.message || "Could not save calendar to server — saved on this device only.", "warn");
    }
    if (mod?.syncGlobalHeaderFromContext) mod.syncGlobalHeaderFromContext();
    if (window.IMIS_NATIONAL_FILTERS?.syncFromCalendarContext) {
      window.IMIS_NATIONAL_FILTERS.syncFromCalendarContext();
    }
    if (mod?.publishContextChanged) mod.publishContextChanged("calendar-save");
    if (window.IMIS_DASH_HUB?.invalidate) window.IMIS_DASH_HUB.invalidate();
    syncCalendarChipLabels(getContext());
  }

  function mountCalendarIn(root) {
    if (!root) return;
    root.innerHTML = renderInteractiveCalendarHtml();
    wireInteractiveCalendar(root.querySelector("[data-imis-cal-root]") || root);
  }

  async function fetchMessages() {
    const sources = [
      "/api/dashboard/announcements?limit=25",
      "/api/enterprise-communication/messages?limit=25",
      "/api/comms/messages?limit=25"
    ];
    for (const path of sources) {
      try {
        const data = await apiGet(path);
        const items = Array.isArray(data?.items) ? data.items : [];
        if (items.length) return { items, source: path };
      } catch (_) {
        /* try next */
      }
    }
    return { items: [], source: null };
  }

  function renderMessagesHtml(items) {
    if (!items.length) {
      return `<div class="imis-messages-flyout">
        <p class="imis-right-pane__empty">No messages have been sent yet. Official notices and SMS broadcasts will appear here when your institution sends them.</p>
        <button type="button" class="imis-right-pane__link-btn" data-imis-open-module="communication-messages">Open Messages module</button>
      </div>`;
    }
    return `<ul class="imis-right-list imis-right-list--messages" role="list">
      ${items
        .slice(0, 30)
        .map((row) => {
          const title = row.title || row.subject || row.channel || "Message";
          const body = String(row.body || row.message_text || row.content || "").slice(0, 160);
          const when = row.sent_at || row.created_at || row.createdAt || null;
          const status = row.status || row.priority || row.audience || "";
          return `<li class="imis-right-list__item" role="listitem">
            <div class="imis-right-list__static">
              <strong class="imis-right-list__title">${esc(title)}</strong>
              <span class="imis-right-list__meta">${esc(status)}${when ? ` · ${esc(fmtDate(when))}` : ""}</span>
              ${body ? `<p class="imis-right-list__body">${esc(body)}</p>` : ""}
            </div>
          </li>`;
        })
        .join("")}
    </ul>
    <button type="button" class="imis-right-pane__link-btn" data-imis-open-module="communication-messages">Open Messages module</button>`;
  }

  function bindOpenModule(root) {
    root?.querySelectorAll("[data-imis-open-module]").forEach((btn) => {
      if (btn.dataset.imisWired === "1") return;
      btn.dataset.imisWired = "1";
      btn.addEventListener("click", () => {
        const mod = btn.getAttribute("data-imis-open-module");
        if (mod && typeof global.openModule === "function") global.openModule(mod);
        setFlyoutOpen(false);
      });
    });
  }

  function renderAiFlyoutHtml() {
    return `<div class="imis-ai-flyout" data-imis-ai-root="1">
      <div class="imis-ai-flyout__messages" id="imisAiFlyoutMessages" role="log" aria-live="polite">
        <div class="imis-ai-flyout__msg imis-ai-flyout__msg--ai">Ask about IMIS navigation, assessments, admissions, or any operational question. I understand your module access and institution scope.</div>
      </div>
      <div class="imis-ai-flyout__input-row">
        <textarea id="imisAiFlyoutInput" rows="3" placeholder="Type your question…" aria-label="Question for AI assistant"></textarea>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm imis-ai-flyout__process" id="imisAiFlyoutProcess" data-keep-button-style="1">Process</button>
      </div>
    </div>`;
  }

  function wireAiFlyout(root) {
    const messagesEl = root.querySelector("#imisAiFlyoutMessages");
    const inputEl = root.querySelector("#imisAiFlyoutInput");
    const sendBtn = root.querySelector("#imisAiFlyoutProcess");
    if (!messagesEl || !inputEl || !sendBtn || sendBtn.dataset.imisAiWired === "1") return;
    sendBtn.dataset.imisAiWired = "1";

    const append = (role, text) => {
      const node = document.createElement("div");
      node.className = `imis-ai-flyout__msg imis-ai-flyout__msg--${role}`;
      node.textContent = text;
      messagesEl.appendChild(node);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    };

    const submit = async () => {
      const prompt = String(inputEl.value || "").trim();
      if (!prompt) return;
      append("user", prompt);
      append("ai", "Analyzing your question…");
      const pending = messagesEl.lastElementChild;
      inputEl.value = "";
      sendBtn.disabled = true;
      try {
        const response = await apiPost("/api/dashboard/assistant", { prompt });
        if (pending) pending.textContent = String(response?.answer || "No response from assistant.");
      } catch (err) {
        if (pending) {
          pending.textContent = String(err?.message || "Could not reach AI Assistant. Check your connection.");
        }
      } finally {
        sendBtn.disabled = false;
        inputEl.focus();
      }
    };

    sendBtn.addEventListener("click", submit);
    inputEl.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        submit();
      }
    });
    window.setTimeout(() => inputEl.focus(), 80);
  }

  function setFlyoutOpen(open) {
    if (typeof global.IMIS_PHASE1?.setUtilityFlyoutOpen === "function") {
      global.IMIS_PHASE1.setUtilityFlyoutOpen(Boolean(open));
      return;
    }
    const flyout = document.getElementById("imisHeaderUtilityFlyout");
    if (flyout) flyout.hidden = !open;
  }

  function openFlyout(title, bodyHtml, wireFn) {
    const flyout = document.getElementById("imisHeaderUtilityFlyout");
    const titleEl = document.getElementById("imisHeaderUtilityFlyoutTitle");
    const bodyEl = document.getElementById("imisHeaderUtilityFlyoutBody");
    if (!flyout || !titleEl || !bodyEl) return false;
    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    flyout.hidden = false;
    setFlyoutOpen(true);
    const notifFlyout = document.getElementById("imisNotificationsFlyout");
    if (notifFlyout) notifFlyout.hidden = true;
    if (typeof global.IMIS_PHASE1?.setRightPanelOpen === "function") {
      global.IMIS_PHASE1.setRightPanelOpen(false);
    }
    wireFn?.(bodyEl);
    bindOpenModule(bodyEl);
    return true;
  }

  function openCalendarFlyout() {
    openFlyout("Calendar", renderInteractiveCalendarHtml(), (bodyEl) => {
      wireInteractiveCalendar(bodyEl.querySelector("[data-imis-cal-root]") || bodyEl);
    });
  }

  async function openMessagesFlyout() {
    const { items } = await fetchMessages();
    openFlyout("Messages", renderMessagesHtml(items));
  }

  function openAiFlyout() {
    openFlyout("AI Assistant", renderAiFlyoutHtml(), (bodyEl) => {
      wireAiFlyout(bodyEl.querySelector("[data-imis-ai-root]") || bodyEl);
    });
    if (typeof global.__imisInitDashboardAssistant === "function") {
      void global.__imisInitDashboardAssistant();
    }
  }

  global.IMIS_HEADER_UTILS = {
    renderInteractiveCalendarHtml,
    mountCalendarIn,
    wireInteractiveCalendar,
    renderMessagesHtml,
    fetchMessages,
    openCalendarFlyout,
    openMessagesFlyout,
    openAiFlyout
  };
})(typeof window !== "undefined" ? window : globalThis);
