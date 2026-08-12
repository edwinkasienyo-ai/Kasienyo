/**
 * IMIS Examination Engine — Global Academic Context Bar (rev263).
 * Institution-keyed context persistence; calendar-driven term/week loaders.
 */
(function (global) {
  const STORAGE_KEY = "imis_exam_academic_context";
  const STORAGE_KEY_BY_INST = "imis_exam_academic_context_by_inst";
  const PERSIST_FIELDS = ["academic_year", "term", "week", "day", "week_anchor_monday", "week_anchor_number", "grade", "stream", "learning_area", "department", "assessment_session", "assessment_type", "term_manual", "calendar_applied", "period_mode", "month_day", "calendar_month"];
  const BOOL_PERSIST_FIELDS = new Set(["term_manual", "calendar_applied"]);
  const MANUAL_CONTEXT_SOURCES = new Set(["apply", "header-apply", "save", "reset", "calendar-save"]);
  const CORE_GROUP = "Core";
  const AUTO_CAL_TITLE = "Auto-updated every Monday / daily";
  const DEFAULT_TERMS = ["Term One", "Term Two", "Term Three"];
  const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  let _restoredInstitutionId = null;

  const CORE_EXAM_TABS = new Set([
    "dashboard", "configuration", "curriculum-mapping", "assessment-framework",
    "outcome-engine", "dashboard-integration", "settings",
    "workflow", "workflow-governance", "approval-matrix",
    "operations-center", "audit-center", "academic-audit-center"
  ]);

  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function escAttr(text) {
    return String(text ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;");
  }

  function buildAcademicYearOptions(activeYear) {
    const years = [];
    for (let y = 2017; y <= 2069; y += 1) {
      years.push(`${y}/${y + 1}`);
    }
    return years.map((label) => {
      const selected = label === activeYear ? " selected" : "";
      return `<option value="${escAttr(label)}"${selected}>${esc(label)}</option>`;
    }).join("");
  }

  function deriveAcademicYear(date = new Date()) {
    const y = date.getFullYear();
    return `${y}/${y + 1}`;
  }

  function deriveDefaultTerm(date = new Date()) {
    const m = date.getMonth();
    if (m <= 3) return "Term One";
    if (m <= 7) return "Term Two";
    return "Term Three";
  }

  function buildDefaultWeeks(maxWeek = 52) {
    const weeks = [];
    for (let w = 1; w <= maxWeek; w += 1) weeks.push(`Week ${w}`);
    return weeks;
  }

  function normalizeCalendarTerms(terms = []) {
    const list = Array.isArray(terms) ? terms.filter(Boolean) : [];
    return list.length ? list : [...DEFAULT_TERMS];
  }

  function normalizeCalendarWeeks(weeks = []) {
    const list = Array.isArray(weeks) ? weeks.filter(Boolean) : [];
    return list.length ? list : buildDefaultWeeks();
  }

  function firstMondayOnOrAfterJan1(year) {
    const d = new Date(year, 0, 1);
    const dow = d.getDay();
    if (dow !== 1) d.setDate(d.getDate() + (dow === 0 ? 1 : 8 - dow));
    return d;
  }

  function deriveSchoolWeek(date = new Date()) {
    const start = firstMondayOnOrAfterJan1(date.getFullYear());
    if (date < start) return "Week 1";
    const diffDays = Math.floor((date - start) / 86400000);
    return `Week ${Math.max(1, Math.floor(diffDays / 7) + 1)}`;
  }

  function parseWeekNumber(weekLabel) {
    const match = String(weekLabel || "").match(/(\d+)/);
    return match ? Math.max(1, Number(match[1])) : 1;
  }

  function mondayOfWeekContaining(date = new Date()) {
    const d = new Date(date);
    const dow = d.getDay();
    const shift = dow === 0 ? -6 : 1 - dow;
    d.setDate(d.getDate() + shift);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function parseLocalDate(value) {
    if (!value) return null;
    const parts = String(value).slice(0, 10).split("-").map(Number);
    if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
  }

  function stampWeekAnchor(ctx = {}, date = new Date()) {
    const monday = mondayOfWeekContaining(date);
    return {
      week_anchor_monday: deriveTodayDay(monday),
      week_anchor_number: parseWeekNumber(ctx.week)
    };
  }

  function deriveAutoWeekFromAnchor(ctx = {}, date = new Date()) {
    const currentMonday = mondayOfWeekContaining(date);
    let anchorMonday = parseLocalDate(ctx.week_anchor_monday);
    let anchorNum = Number(ctx.week_anchor_number);
    if (!anchorMonday || !Number.isFinite(anchorNum) || anchorNum < 1) {
      const refDate = parseLocalDate(ctx.day) || date;
      anchorMonday = mondayOfWeekContaining(refDate);
      anchorNum = parseWeekNumber(ctx.week);
    }
    const elapsed = Math.max(0, Math.floor((currentMonday - anchorMonday) / 604800000));
    return `Week ${Math.max(1, anchorNum + elapsed)}`;
  }

  function hasValidWeekAnchor(ctx = {}) {
    const anchorMonday = parseLocalDate(ctx.week_anchor_monday);
    const anchorNum = Number(ctx.week_anchor_number);
    return !!(anchorMonday && Number.isFinite(anchorNum) && anchorNum >= 1);
  }

  function computeLiveWeek(ctx = {}, date = new Date()) {
    if (hasValidWeekAnchor(ctx)) return deriveAutoWeekFromAnchor(ctx, date);
    return deriveSchoolWeek(date);
  }

  function deriveTodayDay(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function buildAutoCalendarPatch(ctx = {}, date = new Date()) {
    const week = computeLiveWeek(ctx, date);
    const patch = {
      week,
      day: deriveTodayDay(date)
    };
    if (week !== ctx.week || !hasValidWeekAnchor(ctx)) {
      Object.assign(patch, stampWeekAnchor({ week }, date));
    }
    if (ctx.calendar_applied || ctx.term_manual) {
      return patch;
    }
    patch.academic_year = deriveAcademicYear(date);
    if (!ctx.term_manual) patch.term = deriveDefaultTerm(date);
    return patch;
  }

  function syncAutoCalendarContext(options = {}) {
    const ctx = getContext({ skipRestore: options.skipRestore });
    const patch = buildAutoCalendarPatch(ctx);
    const changedKeys = Object.keys(patch).filter((k) => String(ctx[k] || "") !== String(patch[k] || ""));
    if (!changedKeys.length) return getContext();
    const weekOnlyTick = changedKeys.every((k) => k === "day" || k === "week" || k === "week_anchor_monday" || k === "week_anchor_number");
    const manualWeek = ctx.period_mode === "week" && ctx.calendar_applied && ctx.week;
    const nextPatch = { ...patch };
    if (manualWeek && patch.week && patch.week !== ctx.week) {
      if (!changedKeys.includes("week_anchor_monday")) {
        delete nextPatch.week;
        delete nextPatch.week_anchor_monday;
        delete nextPatch.week_anchor_number;
      }
    }
    if (weekOnlyTick && !options.forcePersist) {
      setContext(nextPatch, false);
      return getContext();
    }
    setContext(nextPatch, options.persist !== false);
    return getContext();
  }

  function defaultContext() {
    const now = new Date();
    const liveWeek = deriveSchoolWeek(now);
    const anchorNum = parseWeekNumber(liveWeek);
    return {
      institution: "",
      institution_id: null,
      academic_year: deriveAcademicYear(now),
      term: deriveDefaultTerm(now),
      week: liveWeek,
      day: deriveTodayDay(now),
      week_anchor_monday: deriveTodayDay(mondayOfWeekContaining(now)),
      week_anchor_number: anchorNum,
      term_manual: false,
      calendar_applied: false,
      period_mode: "term",
      month_day: String(now.getDate()),
      calendar_month: MONTH_NAMES[now.getMonth()] || "January",
      grade: "",
      stream: "",
      learning_area: "",
      department: "",
      assessment_session: "",
      assessment_type: "",
      current_user: "",
      current_role: "",
      date_time: now.toISOString(),
      engine_status: "Ready",
      date_from: "",
      date_to: ""
    };
  }

  function resolveInstitutionId() {
    return Number(
      global.dashboardSummaryInstitutionId
      || global.portalContext?.institution_id
      || global.IMIS_EXAM_ACADEMIC_CONTEXT?.institution_id
      || 0
    ) || 0;
  }

  function institutionStorageKey(instId = resolveInstitutionId()) {
    return instId > 0 ? String(instId) : "_global";
  }

  function readInstitutionContextMap() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_BY_INST);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function writeInstitutionContextMap(map) {
    try {
      localStorage.setItem(STORAGE_KEY_BY_INST, JSON.stringify(map || {}));
    } catch (_) { /* noop */ }
  }

  function migrateLegacyFlatStorage(map, instKey) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw || map[instKey]) return map;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return map;
      const next = { ...map, [instKey]: parsed };
      writeInstitutionContextMap(next);
      return next;
    } catch (_) {
      return map;
    }
  }

  function pickPersistedFields(ctx = {}) {
    const out = {};
    PERSIST_FIELDS.forEach((key) => {
      if (BOOL_PERSIST_FIELDS.has(key)) {
        if (ctx[key] === true) out[key] = true;
        return;
      }
      if (ctx[key] != null && String(ctx[key]).trim() !== "") out[key] = ctx[key];
    });
    if (ctx.institution_id != null) out.institution_id = ctx.institution_id;
    if (ctx.institution) out.institution = ctx.institution;
    return out;
  }

  function readStoredContext(instId = resolveInstitutionId()) {
    try {
      const instKey = institutionStorageKey(instId);
      let map = readInstitutionContextMap();
      map = migrateLegacyFlatStorage(map, instKey);
      const stored = map[instKey];
      if (stored && typeof stored === "object") return stored;
      if (instKey !== "_global" && map._global && typeof map._global === "object") return map._global;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function writeStoredContext(ctx, instId = resolveInstitutionId()) {
    const instKey = institutionStorageKey(instId);
    const map = migrateLegacyFlatStorage(readInstitutionContextMap(), instKey);
    map[instKey] = pickPersistedFields(ctx);
    writeInstitutionContextMap(map);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map[instKey]));
    } catch (_) { /* legacy mirror */ }
  }

  function restoreContextFromStorage(options = {}) {
    const instId = resolveInstitutionId();
    const stored = readStoredContext(instId);
    if (!stored) {
      _restoredInstitutionId = instId;
      return getContext({ skipRestore: true });
    }
    const next = { ...defaultContext(), ...getContext({ skipRestore: true }), ...stored };
    global.IMIS_EXAM_ACADEMIC_CONTEXT = next;
    _restoredInstitutionId = instId;
    if (!options.silent) syncGlobalHeaderFromContext();
    return next;
  }

  function getContext(options = {}) {
    const instId = resolveInstitutionId();
    if (!options.skipRestore && _restoredInstitutionId !== instId) {
      restoreContextFromStorage({ silent: true });
    }
    if (global.IMIS_EXAM_ACADEMIC_CONTEXT && typeof global.IMIS_EXAM_ACADEMIC_CONTEXT === "object") {
      return { ...defaultContext(), ...global.IMIS_EXAM_ACADEMIC_CONTEXT };
    }
    const stored = readStoredContext(instId);
    const ctx = { ...defaultContext(), ...(stored || {}) };
    global.IMIS_EXAM_ACADEMIC_CONTEXT = ctx;
    _restoredInstitutionId = instId;
    return ctx;
  }

  function setContext(patch = {}, persist = true) {
    const merged = { ...getContext(), ...patch };
    const auto = buildAutoCalendarPatch(merged);
    const next = {
      ...merged,
      week: auto.week,
      day: auto.day,
      date_time: new Date().toISOString()
    };
    global.IMIS_EXAM_ACADEMIC_CONTEXT = next;
    if (persist) writeStoredContext(next);
    return next;
  }

  function instQuery() {
    const inst = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || getContext().institution_id || 0);
    return inst ? `&institution_id=${inst}` : "";
  }

  function instQueryPrefix() {
    const q = instQuery();
    return q ? `?${q.slice(1)}` : "";
  }

  async function apiGet(path) {
    if (typeof request === "function") return request(path);
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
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
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body || {})
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  function buildDayOptions(selectedDay) {
    const days = [];
    const base = new Date();
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const label = d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
      const value = deriveTodayDay(d);
      days.push({ value, label });
    }
    return renderSelectOptions(days, selectedDay, "Day…");
  }

  function syncGlobalHeaderFromContext() {
    if (typeof global.syncPhase1HeaderContext === "function") {
      global.syncPhase1HeaderContext();
    }
  }

  function applyPeriodModeSelectState(termEl, weekEl, dayEl, monthEl, year, periodMode = "term") {
    const mode = String(periodMode || "term").toLowerCase();
    const yearReady = !!year;
    if (termEl) {
      termEl.disabled = !yearReady || mode !== "term";
      termEl.closest?.(".imis-header__ctx-field--term, .imis-exam-context-bar__field--term")?.classList.toggle("is-hidden", mode !== "term");
    }
    if (weekEl) {
      weekEl.disabled = !yearReady || mode !== "week";
      weekEl.closest?.(".imis-header__ctx-field--week, .imis-exam-context-bar__field--week")?.classList.toggle("is-hidden", mode !== "week");
      weekEl.title = mode === "week" ? AUTO_CAL_TITLE : "Switch period mode to Week to pick a week";
    }
    if (dayEl) {
      dayEl.disabled = !yearReady || mode !== "week";
      dayEl.closest?.(".imis-header__ctx-field--day, .imis-exam-context-bar__field--day")?.classList.toggle("is-hidden", mode !== "week");
      dayEl.title = mode === "week" ? AUTO_CAL_TITLE : "Switch period mode to Week to pick a day";
    }
    if (monthEl) {
      monthEl.disabled = !yearReady || mode !== "month";
      monthEl.hidden = mode !== "month";
      monthEl.closest?.(".imis-header__ctx-field--month, .imis-exam-context-bar__field--month")?.classList.toggle("is-hidden", mode !== "month");
    }
  }

  function buildMonthNameOptions(selectedMonth) {
    const sel = String(selectedMonth || "");
    return renderSelectOptions(MONTH_NAMES, sel, "Month…");
  }

  function buildMonthDayOptions(selectedDay, maxDay = 31) {
    const days = [];
    const sel = String(selectedDay || "");
    for (let d = 1; d <= maxDay; d += 1) {
      days.push({ value: String(d), label: String(d) });
    }
    return renderSelectOptions(days, sel, "Day of month…");
  }

  function buildApplyCalendarPatch(manualPatch = {}, date = new Date()) {
    const ctx = { ...getContext(), ...manualPatch };
    const mode = String(manualPatch.period_mode || ctx.period_mode || "term").toLowerCase();
    if (mode === "week" && manualPatch.week) {
      return {
        week: manualPatch.week,
        day: manualPatch.day || ctx.day || deriveTodayDay(date),
        ...stampWeekAnchor({ week: manualPatch.week }, date)
      };
    }
    const liveWeek = computeLiveWeek(ctx, date);
    return {
      week: liveWeek,
      day: deriveTodayDay(date),
      ...stampWeekAnchor({ week: liveWeek }, date)
    };
  }

  function applyCascadeState(bar) {
    if (!bar) return;
    const year = bar.querySelector("#examCtxYear")?.value || "";
    const term = bar.querySelector("#examCtxTerm")?.value || "";
    const week = bar.querySelector("#examCtxWeek")?.value || "";
    const day = bar.querySelector("#examCtxDay")?.value || "";
    const periodMode = bar.querySelector("#examCtxPeriodMode")?.value || getContext().period_mode || "term";
    const termEl = bar.querySelector("#examCtxTerm");
    const weekEl = bar.querySelector("#examCtxWeek");
    const dayEl = bar.querySelector("#examCtxDay");
    const monthEl = bar.querySelector("#examCtxMonthDay");
    const gradeEl = bar.querySelector("#examCtxGrade");
    const streamEl = bar.querySelector("#examCtxStream");
    const laEl = bar.querySelector("#examCtxLearningArea");
    if (termEl) termEl.disabled = !year;
    applyPeriodModeSelectState(termEl, weekEl, dayEl, monthEl, year, periodMode);
    if (gradeEl) gradeEl.disabled = !day && periodMode === "week";
    if (streamEl) streamEl.disabled = !gradeEl?.value;
    if (laEl) laEl.disabled = !gradeEl?.value;
    bar.classList.toggle("is-year-pending", !year);
    bar.classList.toggle("is-term-pending", year && !term);
    bar.classList.toggle("is-week-pending", term && periodMode === "week" && !week);
    bar.classList.toggle("is-day-pending", term && periodMode === "week" && week && !day);
  }

  function msUntilNextLocalMidnight(from = new Date()) {
    const next = new Date(from);
    next.setHours(24, 0, 0, 0);
    return Math.max(1000, next - from);
  }

  function scheduleCalendarAutoSync() {
    if (global._imisCtxMidnightTimer) {
      clearTimeout(global._imisCtxMidnightTimer);
      global._imisCtxMidnightTimer = null;
    }
    const tick = () => {
      const ctx = getContext();
      const patch = buildAutoCalendarPatch(ctx);
      const changedKeys = Object.keys(patch).filter((k) => String(ctx[k] || "") !== String(patch[k] || ""));
      if (changedKeys.length) {
        syncAutoCalendarContext({ persist: true, silent: true });
        if (!document.querySelector(".dashboard-analytics-panel--intel")) {
          syncHeaderSelectsFromContext();
        }
      }
      global._imisCtxMidnightTimer = setTimeout(tick, msUntilNextLocalMidnight());
    };
    global._imisCtxMidnightTimer = setTimeout(tick, msUntilNextLocalMidnight());
  }

  function msUntilNextMondayMidnight(from = new Date()) {
    const next = new Date(from);
    next.setHours(0, 0, 0, 0);
    const dow = next.getDay();
    const daysToMonday = dow === 0 ? 1 : dow === 1 ? 0 : 8 - dow;
    next.setDate(next.getDate() + daysToMonday);
    if (next <= from) next.setDate(next.getDate() + 7);
    return Math.max(1000, next - from);
  }

  function scheduleMondayWeekRollover() {
    if (global._imisCtxMondayArmed) return;
    global._imisCtxMondayArmed = true;
    const tick = () => {
      syncAutoCalendarContext({ persist: true, forcePersist: true });
      syncHeaderSelectsFromContext();
    };
    const armMondayTimeout = () => {
      if (global._imisCtxMondayTimeout) clearTimeout(global._imisCtxMondayTimeout);
      global._imisCtxMondayTimeout = setTimeout(() => {
        tick();
        armMondayTimeout();
      }, msUntilNextMondayMidnight());
    };
    armMondayTimeout();
  }

  function scheduleMidnightDayRollover() {
    scheduleCalendarAutoSync();
    scheduleMondayWeekRollover();
  }

  function publishContextChanged(source = "apply") {
    syncGlobalHeaderFromContext();
    if (!MANUAL_CONTEXT_SOURCES.has(String(source || ""))) return;
    const ctx = getContext();
    const bus = global.IMIS_EXAM_EVENT_BUS;
    if (bus?.publish) {
      bus.publish("EXAM_CONTEXT_CHANGED", { context: ctx, source });
    }
  }

  function isCoreModule(group, examTab) {
    if (group === CORE_GROUP) return true;
    return CORE_EXAM_TABS.has(String(examTab || "").trim());
  }

  function renderSelectOptions(items, selected, placeholder) {
    const list = Array.isArray(items) ? [...items] : [];
    const sel = String(selected || "");
    const itemVal = (item) => String(typeof item === "string" ? item : (item.value || item.id || item.label || ""));
    if (sel && !list.some((item) => itemVal(item) === sel)) {
      list.unshift(sel);
    }
    let html = `<option value="">${esc(placeholder || "Select…")}</option>`;
    list.forEach((item) => {
      const val = typeof item === "string" ? item : (item.value || item.id || item.label || "");
      const lbl = typeof item === "string" ? item : (item.label || item.name || val);
      const active = String(val) === sel ? " selected" : "";
      html += `<option value="${escAttr(val)}"${active}>${esc(lbl)}</option>`;
    });
    return html;
  }

  function renderContextBar(ctx, options = {}) {
    const c = { ...defaultContext(), ...ctx };
    const opts = options.options || {};
    const yearOpts = buildAcademicYearOptions(c.academic_year);
    const instTitle = escAttr(c.institution || "Institution");
    const instDisplay = escAttr(c.institution || "");

    return `<section class="imis-exam-context-bar submodule-section-gold" id="imisExamContextBar" aria-label="Academic context">
      <div class="imis-exam-context-bar__scroll imis-exam-context-bar__scroll--primary">
        <label class="imis-exam-context-bar__field" title="Academic Year">
          <span>Year</span>
          <select id="examCtxYear" name="academic_year">${yearOpts}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="Term">
          <span>Term</span>
          <select id="examCtxTerm" name="term" disabled>${renderSelectOptions(opts.terms, c.term, "Term…")}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="${escAttr(AUTO_CAL_TITLE)}">
          <span>Week</span>
          <select id="examCtxWeek" name="week" disabled title="${escAttr(AUTO_CAL_TITLE)}">${renderSelectOptions(opts.weeks, c.week, "Week…")}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="${escAttr(AUTO_CAL_TITLE)}">
          <span>Day</span>
          <select id="examCtxDay" name="day" disabled title="${escAttr(AUTO_CAL_TITLE)}">${buildDayOptions(c.day)}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="Grade">
          <span>Grade</span>
          <select id="examCtxGrade" name="grade" disabled>${renderSelectOptions(opts.grades, c.grade, "Grade…")}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="Stream">
          <span>Stream</span>
          <select id="examCtxStream" name="stream">${renderSelectOptions(opts.streams, c.stream, "Stream…")}</select>
        </label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm imis-exam-context-bar__apply" id="examCtxApply">Apply</button>
      </div>
      <div class="imis-exam-context-bar__more" id="examCtxMoreRow" hidden>
        <label class="imis-exam-context-bar__field imis-exam-context-bar__field--institution" title="${instTitle}">
          <span>Institution</span>
          <input type="text" id="examCtxInstitution" name="institution" value="${instDisplay}" readonly title="${instTitle}" />
        </label>
        <label class="imis-exam-context-bar__field" title="Period granularity">
          <span>Period</span>
          <select id="examCtxPeriodMode" name="period_mode">
            <option value="term"${c.period_mode === "term" ? " selected" : ""}>Term</option>
            <option value="week"${c.period_mode === "week" ? " selected" : ""}>Week</option>
            <option value="month"${c.period_mode === "month" ? " selected" : ""}>Month</option>
          </select>
        </label>
        <label class="imis-exam-context-bar__field imis-exam-context-bar__field--month" title="Day of month">
          <span>Month Day</span>
          <select id="examCtxMonthDay" name="month_day" disabled>${buildMonthDayOptions(c.month_day)}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="Learning Area">
          <span>Learning Area</span>
          <select id="examCtxLearningArea" name="learning_area">${renderSelectOptions(opts.learning_areas, c.learning_area, "Learning area…")}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="Department">
          <span>Department</span>
          <select id="examCtxDepartment" name="department">${renderSelectOptions(opts.departments, c.department, "Department…")}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="Assessment Session">
          <span>Session</span>
          <select id="examCtxSession" name="assessment_session">${renderSelectOptions(opts.assessment_sessions, c.assessment_session, "Session…")}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="Assessment Type">
          <span>Type</span>
          <select id="examCtxType" name="assessment_type">${renderSelectOptions(opts.assessment_types, c.assessment_type, "Type…")}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="Current User">
          <span>User</span>
          <input type="text" id="examCtxUser" name="current_user" value="${escAttr(c.current_user)}" readonly />
        </label>
        <label class="imis-exam-context-bar__field" title="Current Role">
          <span>Role</span>
          <input type="text" id="examCtxRole" name="current_role" value="${escAttr(c.current_role)}" readonly />
        </label>
      </div>
      <div class="imis-exam-context-bar__actions">
        <button type="button" class="ax-btn ax-btn--sm" id="examCtxMoreToggle" aria-expanded="false">More filters</button>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" id="examCtxSave">Save</button>
        <button type="button" class="ax-btn ax-btn--sm" id="examCtxReset">Reset</button>
        <button type="button" class="ax-btn ax-btn--sm" id="examCtxRefresh">Refresh</button>
      </div>
    </section>`;
  }

  /** Dashboard-only: compact single-row filters (no Year→Stream). */
  function renderDashboardFilterBar(ctx, options = {}) {
    const c = { ...defaultContext(), ...ctx };
    const opts = options.options || {};
    return `<section class="imis-exam-context-bar imis-exam-context-bar--dashboard submodule-section-gold" id="imisExamContextBar" aria-label="Exam dashboard filters">
      <div class="imis-exam-context-bar__row imis-exam-context-bar__row--single">
        <label class="imis-exam-context-bar__field" title="Period granularity">
          <span>Period</span>
          <select id="examCtxPeriodMode" name="period_mode">
            <option value="term"${c.period_mode === "term" ? " selected" : ""}>Term</option>
            <option value="week"${c.period_mode === "week" ? " selected" : ""}>Week</option>
            <option value="month"${c.period_mode === "month" ? " selected" : ""}>Month</option>
          </select>
        </label>
        <label class="imis-exam-context-bar__field" title="Learning Area">
          <span>Learning Area</span>
          <select id="examCtxLearningArea" name="learning_area">${renderSelectOptions(opts.learning_areas, c.learning_area, "All areas…")}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="Department">
          <span>Department</span>
          <select id="examCtxDepartment" name="department">${renderSelectOptions(opts.departments, c.department, "All depts…")}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="Assessment Session">
          <span>Session</span>
          <select id="examCtxSession" name="assessment_session">${renderSelectOptions(opts.assessment_sessions, c.assessment_session, "All sessions…")}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="Assessment Type">
          <span>Type</span>
          <select id="examCtxType" name="assessment_type">${renderSelectOptions(opts.assessment_types, c.assessment_type, "All types…")}</select>
        </label>
        <label class="imis-exam-context-bar__field" title="Workflow status">
          <span>Status</span>
          <select id="examCtxDashStatus" name="dashboard_status">
            <option value="">All</option>
            <option value="draft">Draft</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="released">Released</option>
          </select>
        </label>
        <button type="button" class="ax-btn ax-btn--sm" id="examCtxMoreToggle" aria-expanded="false">More filters</button>
        <span class="imis-exam-context-bar__more-inline" id="examCtxMoreInline" hidden>
          <label class="imis-exam-context-bar__field" title="Institution"><span>Institution</span>
            <input type="text" id="examCtxInstitution" name="institution" value="${escAttr(c.institution || "")}" readonly /></label>
          <label class="imis-exam-context-bar__field" title="User"><span>User</span>
            <input type="text" id="examCtxUser" name="current_user" value="${escAttr(c.current_user)}" readonly /></label>
          <label class="imis-exam-context-bar__field" title="Role"><span>Role</span>
            <input type="text" id="examCtxRole" name="current_role" value="${escAttr(c.current_role)}" readonly /></label>
        </span>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" id="examCtxSave">Save</button>
        <button type="button" class="ax-btn ax-btn--sm" id="examCtxReset">Reset</button>
        <button type="button" class="ax-btn ax-btn--sm" id="examCtxRefresh">Refresh</button>
      </div>
    </section>`;
  }

  function readBarValues(root) {
    const bar = root?.querySelector("#imisExamContextBar") || root;
    if (!bar) return getContext();
    const pick = (id) => bar.querySelector(id)?.value ?? "";
    const base = bar.classList.contains("imis-exam-context-bar--dashboard") ? getContext() : {};
    return {
      ...base,
      institution: pick("#examCtxInstitution") || base.institution,
      academic_year: pick("#examCtxYear") || base.academic_year,
      term: pick("#examCtxTerm") || base.term,
      period_mode: pick("#examCtxPeriodMode") || base.period_mode || "term",
      week: pick("#examCtxWeek") || base.week,
      day: pick("#examCtxDay") || base.day,
      month_day: pick("#examCtxMonthDay") || base.month_day,
      grade: pick("#examCtxGrade") || base.grade,
      stream: pick("#examCtxStream") || base.stream,
      learning_area: pick("#examCtxLearningArea"),
      department: pick("#examCtxDepartment"),
      assessment_session: pick("#examCtxSession"),
      assessment_type: pick("#examCtxType"),
      current_user: pick("#examCtxUser") || base.current_user,
      current_role: pick("#examCtxRole") || base.current_role,
      engine_status: getContext().engine_status || "Ready"
    };
  }

  function fillSelect(el, items, selected, placeholder) {
    if (!el) return;
    el.innerHTML = renderSelectOptions(items, selected, placeholder);
  }

  function buildApiPath(path, extra = {}) {
    const params = new URLSearchParams();
    const inst = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || getContext().institution_id || 0);
    if (inst) params.set("institution_id", String(inst));
    Object.entries(extra).forEach(([k, v]) => {
      if (v != null && String(v).trim() !== "") params.set(k, String(v));
    });
    const qs = params.toString();
    return qs ? `${path}?${qs}` : path;
  }

  async function loadContextOptions(grade) {
    return apiGet(buildApiPath("/api/exam-engine/context/options", grade ? { grade } : {}));
  }

  async function loadAcademicCalendar(year) {
    return apiGet(buildApiPath("/api/exam-engine/academic-calendar", year ? { academic_year: year } : {}));
  }

  async function hydrateBarOptions(root, ctx) {
    const bar = root?.querySelector("#imisExamContextBar");
    if (!bar) return;
    try {
      const [opts, cal] = await Promise.all([
        loadContextOptions(ctx.grade),
        loadAcademicCalendar(ctx.academic_year)
      ]);
      fillSelect(bar.querySelector("#examCtxTerm"), normalizeCalendarTerms(cal.terms || opts.terms), ctx.term, "Term…");
      const liveWeek = computeLiveWeek(ctx);
      fillSelect(bar.querySelector("#examCtxWeek"), normalizeCalendarWeeks(cal.weeks || opts.weeks), ctx.week || liveWeek, "Week…");
      fillSelect(bar.querySelector("#examCtxGrade"), opts.grades, ctx.grade, "Grade…");
      fillSelect(bar.querySelector("#examCtxStream"), opts.streams, ctx.stream, "Stream…");
      fillSelect(bar.querySelector("#examCtxLearningArea"), opts.learning_areas, ctx.learning_area, "Learning area…");
      fillSelect(bar.querySelector("#examCtxDepartment"), opts.departments, ctx.department, "Department…");
      fillSelect(bar.querySelector("#examCtxSession"), opts.assessment_sessions, ctx.assessment_session, "Session…");
      fillSelect(bar.querySelector("#examCtxType"), opts.assessment_types, ctx.assessment_type, "Type…");
      if (opts.active_academic_year) {
        const yearEl = bar.querySelector("#examCtxYear");
        const savedYear = getContext().academic_year;
        if (yearEl && !savedYear && !ctx.academic_year) yearEl.value = opts.active_academic_year;
      }
      if (opts.institution_name) {
        const instEl = bar.querySelector("#examCtxInstitution");
        if (instEl) {
          instEl.value = opts.institution_name;
          instEl.title = opts.institution_name;
          instEl.closest(".imis-exam-context-bar__field--institution")?.setAttribute("title", opts.institution_name);
        }
      }
    } catch (_) {
      if (typeof global.imisNotify === "function") {
        global.imisNotify("Context options unavailable — using defaults.", "warn");
      }
    }
  }

  function ctxNotify(message, tone = "info") {
    if (typeof global.imisNotify === "function") {
      global.imisNotify(message, tone);
      return;
    }
    if (tone === "error") global.alert?.(message);
  }

  function wireContextBar(root, hooks = {}) {
    const bar = root?.querySelector("#imisExamContextBar");
    if (!bar || bar.dataset.ctxWired === "1") return;
    bar.dataset.ctxWired = "1";

    bar.querySelector("#examCtxMoreToggle")?.addEventListener("click", () => {
      const more = bar.querySelector("#examCtxMoreRow") || bar.querySelector("#examCtxMoreInline");
      const btn = bar.querySelector("#examCtxMoreToggle");
      if (!more || !btn) return;
      const open = more.hidden;
      more.hidden = !open;
      bar.classList.toggle("is-more-open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.textContent = open ? "Fewer filters" : "More filters";
    });

    const applyFromBar = (source) => {
      const raw = readBarValues(bar);
      const manual = {
        academic_year: raw.academic_year,
        term: raw.term,
        period_mode: raw.period_mode || "term",
        week: raw.week,
        day: raw.day,
        month_day: raw.month_day,
        term_manual: Boolean(raw.term),
        calendar_applied: source === "apply" || source === "save",
        grade: raw.grade,
        stream: raw.stream,
        learning_area: raw.learning_area,
        department: raw.department,
        assessment_session: raw.assessment_session,
        assessment_type: raw.assessment_type
      };
      const values = { ...manual, ...buildApplyCalendarPatch(manual) };
      const persist = source === "apply" || source === "save";
      setContext(values, persist);
      ctxNotify(source === "save" ? "Context saved" : "Context applied", "success");
      publishContextChanged(source);
      if (hooks.onApply) hooks.onApply(getContext(), source);
    };

    bar.querySelector("#examCtxApply")?.addEventListener("click", () => applyFromBar("apply"));
    bar.querySelector("#examCtxSave")?.addEventListener("click", async () => {
      const values = readBarValues(bar);
      setContext(values, true);
      try {
        await apiPost(buildApiPath("/api/exam-engine/context"), values);
        ctxNotify("Context saved to server", "success");
      } catch (_) {
        ctxNotify("Context saved locally", "info");
      }
      publishContextChanged("save");
      if (hooks.onSave) hooks.onSave(getContext());
    });
    bar.querySelector("#examCtxReset")?.addEventListener("click", async () => {
      const fresh = { ...defaultContext(), term_manual: false, calendar_applied: false };
      try {
        const opts = await loadContextOptions();
        fresh.institution = opts.institution_name || fresh.institution;
        fresh.academic_year = opts.active_academic_year || fresh.academic_year;
        fresh.current_user = opts.current_user || fresh.current_user;
        fresh.current_role = opts.current_role || fresh.current_role;
        fresh.institution_id = opts.institution_id || null;
      } catch (_) { /* defaults */ }
      setContext(fresh, true);
      const host = root.closest(".imis-exam-os") || root;
      const repl = host.querySelector("#imisExamContextBar");
      if (repl) {
        const isDash = repl.classList.contains("imis-exam-context-bar--dashboard");
        repl.outerHTML = isDash
          ? renderDashboardFilterBar(fresh, { options: {} })
          : renderContextBar(fresh, { options: {} });
        delete bar.dataset.ctxWired;
        wireContextBar(root, hooks);
        void hydrateBarOptions(root, fresh);
      }
      publishContextChanged("reset");
      if (hooks.onReset) hooks.onReset(getContext());
    });
    bar.querySelector("#examCtxRefresh")?.addEventListener("click", async () => {
      ctxNotify("Refreshing context options…", "info");
      await hydrateBarOptions(root, getContext());
      ctxNotify("Context refreshed", "success");
      syncGlobalHeaderFromContext();
      if (hooks.onRefresh) hooks.onRefresh(getContext());
    });

    bar.querySelector("#examCtxYear")?.addEventListener("change", async (e) => {
      const year = e.target.value;
      setContext({ academic_year: year, term: "", week: "", day: "" }, false);
      const termEl = bar.querySelector("#examCtxTerm");
      const weekEl = bar.querySelector("#examCtxWeek");
      const dayEl = bar.querySelector("#examCtxDay");
      if (termEl) termEl.disabled = !year;
      let cal = {};
      try {
        cal = await loadAcademicCalendar(year);
      } catch (_) { /* noop */ }
      fillSelect(termEl, normalizeCalendarTerms(cal.terms), "", "Term…");
      fillSelect(weekEl, [], "", "Week…");
      if (dayEl) dayEl.innerHTML = buildDayOptions("");
      applyCascadeState(bar);
    });

    bar.querySelector("#examCtxTerm")?.addEventListener("change", async (e) => {
      const term = e.target.value;
      const ctxNow = getContext();
      const liveWeek = computeLiveWeek({ ...ctxNow, term });
      setContext({ term, week: liveWeek, day: deriveTodayDay(), term_manual: !!term, ...stampWeekAnchor({ week: liveWeek }) }, false);
      try {
        const cal = await loadAcademicCalendar(getContext().academic_year);
        fillSelect(bar.querySelector("#examCtxWeek"), normalizeCalendarWeeks(cal.weeks), liveWeek, "Week…");
      } catch (_) {
        fillSelect(bar.querySelector("#examCtxWeek"), buildDefaultWeeks(), liveWeek, "Week…");
      }
      applyCascadeState(bar);
    });

    bar.querySelector("#examCtxPeriodMode")?.addEventListener("change", (e) => {
      setContext({ period_mode: e.target.value || "term" }, false);
      applyCascadeState(bar);
    });

    bar.querySelector("#examCtxWeek")?.addEventListener("change", (e) => {
      const week = e.target.value;
      if (!week) return;
      setContext({ week, ...stampWeekAnchor({ week }) }, false);
      applyCascadeState(bar);
    });

    bar.querySelector("#examCtxGrade")?.addEventListener("change", async (e) => {
      const grade = e.target.value;
      setContext({ grade }, false);
      try {
        const opts = await loadContextOptions(grade);
        fillSelect(bar.querySelector("#examCtxStream"), opts.streams, "", "Stream…");
        fillSelect(bar.querySelector("#examCtxLearningArea"), opts.learning_areas, "", "Learning area…");
      } catch (_) { /* noop */ }
      applyCascadeState(bar);
    });

    applyCascadeState(bar);
    scheduleMidnightDayRollover();
  }

  async function initContextForShell(root, spec, hooks = {}) {
    if (!isCoreModule(spec?.group, spec?.examTab)) return "";
    restoreContextFromStorage({ silent: true });
    syncAutoCalendarContext({ persist: true });
    let ctx = getContext();
    const storedPersisted = pickPersistedFields(ctx);
    try {
      const [opts, saved] = await Promise.all([
        loadContextOptions(ctx.grade).catch(() => ({})),
        apiGet(buildApiPath("/api/exam-engine/context")).catch(() => null)
      ]);
      const serverCtx = saved?.context && typeof saved.context === "object" ? saved.context : {};
      const mergedPersisted = { ...serverCtx, ...storedPersisted };
      const fillIfEmpty = (key, value) => {
        if (mergedPersisted[key] != null && String(mergedPersisted[key]).trim() !== "") return mergedPersisted[key];
        return value;
      };
      ctx = setContext({
        institution: opts.institution_name || ctx.institution || global.portalContext?.institution_name || "",
        institution_id: opts.institution_id || ctx.institution_id,
        current_user: opts.current_user || ctx.current_user || global.portalContext?.user_name || "",
        current_role: opts.current_role || ctx.current_role || global.portalContext?.role || "",
        academic_year: fillIfEmpty("academic_year", opts.active_academic_year || deriveAcademicYear()),
        term: fillIfEmpty("term", ""),
        week: fillIfEmpty("week", computeLiveWeek({ ...ctx, term: fillIfEmpty("term", "") })),
        day: fillIfEmpty("day", deriveTodayDay()),
        period_mode: fillIfEmpty("period_mode", "term"),
        month_day: fillIfEmpty("month_day", String(new Date().getDate())),
        grade: fillIfEmpty("grade", ""),
        stream: fillIfEmpty("stream", ""),
        learning_area: fillIfEmpty("learning_area", ""),
        department: fillIfEmpty("department", ""),
        assessment_session: fillIfEmpty("assessment_session", ""),
        assessment_type: fillIfEmpty("assessment_type", "")
      }, false);
      const html = renderContextBar(ctx, { options: opts });
      requestAnimationFrame(() => {
        wireContextBar(root, hooks);
        void hydrateBarOptions(root, ctx);
      });
      return html;
    } catch (_) {
      return renderContextBar(ctx);
    }
  }

  function subscribeContextRefresh(handler) {
    const bus = global.IMIS_EXAM_EVENT_BUS;
    if (!bus?.subscribe) return () => {};
    return bus.subscribe("EXAM_CONTEXT_CHANGED", handler);
  }

  function renderHeaderContextBar(ctx) {
    const c = { ...defaultContext(), ...ctx };
    const yearOpts = buildAcademicYearOptions(c.academic_year || deriveAcademicYear());
    const periodMode = String(c.period_mode || "term").toLowerCase();
    return `<div class="imis-header__context imis-header__context--interactive imis-header__context--compact" id="imisHeaderContextBar">
      <label class="imis-header__ctx-field" title="Academic Year">
        <span class="imis-header__ctx-label">Year</span>
        <select id="headerCtxYear" class="imis-header__ctx-select" aria-label="Academic year">${yearOpts}</select>
      </label>
      <label class="imis-header__ctx-field" title="Period mode">
        <span class="imis-header__ctx-label">Period</span>
        <select id="headerCtxPeriodMode" class="imis-header__ctx-select" aria-label="Period mode">
          <option value="term"${periodMode === "term" ? " selected" : ""}>Term</option>
          <option value="week"${periodMode === "week" ? " selected" : ""}>Week</option>
          <option value="month"${periodMode === "month" ? " selected" : ""}>Month</option>
        </select>
      </label>
      <label class="imis-header__ctx-field imis-header__ctx-field--term${periodMode === "term" ? "" : " is-hidden"}" title="Term">
        <span class="imis-header__ctx-label">Term</span>
        <select id="headerCtxTerm" class="imis-header__ctx-select" aria-label="Term" disabled>
          <option value="">Term…</option>
        </select>
      </label>
      <label class="imis-header__ctx-field imis-header__ctx-field--week${periodMode === "week" ? "" : " is-hidden"}" title="${escAttr(AUTO_CAL_TITLE)}">
        <span class="imis-header__ctx-label">Week</span>
        <select id="headerCtxWeek" class="imis-header__ctx-select" aria-label="Week" disabled title="${escAttr(AUTO_CAL_TITLE)}">
          <option value="">Week…</option>
        </select>
      </label>
      <label class="imis-header__ctx-field imis-header__ctx-field--month${periodMode === "month" ? "" : " is-hidden"}" title="Calendar month">
        <span class="imis-header__ctx-label">Month</span>
        <select id="headerCtxMonth" class="imis-header__ctx-select" aria-label="Month" disabled>
          ${buildMonthNameOptions(c.calendar_month || MONTH_NAMES[new Date().getMonth()])}
        </select>
      </label>
      <label class="imis-header__ctx-field imis-header__ctx-field--day${periodMode === "week" ? "" : " is-hidden"}" title="${escAttr(AUTO_CAL_TITLE)}">
        <span class="imis-header__ctx-label">Day</span>
        <select id="headerCtxDay" class="imis-header__ctx-select" aria-label="Day" disabled title="${escAttr(AUTO_CAL_TITLE)}">
          ${buildDayOptions(c.day)}
        </select>
      </label>
      <button type="button" class="imis-header__ctx-apply imis-header__ctx-apply--inline" id="headerCtxApply" title="Apply academic context">Apply</button>
    </div>`;
  }

  function readHeaderBarValues(bar) {
    if (!bar) return {};
    const pick = (id) => bar.querySelector(id)?.value ?? "";
    return {
      academic_year: pick("#headerCtxYear"),
      term: pick("#headerCtxTerm"),
      period_mode: pick("#headerCtxPeriodMode") || "term",
      week: pick("#headerCtxWeek"),
      day: pick("#headerCtxDay"),
      calendar_month: pick("#headerCtxMonth"),
      month_day: pick("#headerCtxMonthDay")
    };
  }

  function applyHeaderCascadeState(bar) {
    if (!bar) return;
    const year = bar.querySelector("#headerCtxYear")?.value || "";
    const term = bar.querySelector("#headerCtxTerm")?.value || "";
    const week = bar.querySelector("#headerCtxWeek")?.value || "";
    const day = bar.querySelector("#headerCtxDay")?.value || "";
    const periodMode = bar.querySelector("#headerCtxPeriodMode")?.value || getContext().period_mode || "term";
    const termEl = bar.querySelector("#headerCtxTerm");
    const weekEl = bar.querySelector("#headerCtxWeek");
    const dayEl = bar.querySelector("#headerCtxDay");
    const monthEl = bar.querySelector("#headerCtxMonth") || bar.querySelector("#headerCtxMonthDay");
    if (termEl) termEl.disabled = !year;
    applyPeriodModeSelectState(termEl, weekEl, dayEl, monthEl, year, periodMode);
    bar.classList.toggle("is-year-pending", !year);
    bar.classList.toggle("is-term-pending", year && periodMode === "term" && !term);
    bar.classList.toggle("is-week-pending", year && periodMode === "week" && !week);
    bar.classList.toggle("is-day-pending", year && periodMode === "week" && week && !day);
    bar.classList.toggle("is-month-pending", year && periodMode === "month" && !bar.querySelector("#headerCtxMonth")?.value);
  }

  async function hydrateHeaderBarOptions(bar, ctx) {
    if (!bar) return;
    const year = ctx.academic_year || bar.querySelector("#headerCtxYear")?.value || deriveAcademicYear();
    let cal = {};
    try {
      cal = await loadAcademicCalendar(year);
    } catch (_) {
      cal = {};
    }
    const terms = normalizeCalendarTerms(cal.terms);
    const weeks = normalizeCalendarWeeks(cal.weeks);
    fillSelect(bar.querySelector("#headerCtxTerm"), terms, ctx.term || deriveDefaultTerm(), "Term…");
    const liveWeek = computeLiveWeek(ctx);
    fillSelect(bar.querySelector("#headerCtxWeek"), weeks, ctx.week || liveWeek, "Week…");
    const monthEl = bar.querySelector("#headerCtxMonth");
    if (monthEl) monthEl.innerHTML = buildMonthNameOptions(ctx.calendar_month || MONTH_NAMES[new Date().getMonth()]);
    if (ctx.day) {
      const dayEl = bar.querySelector("#headerCtxDay");
      if (dayEl) dayEl.innerHTML = buildDayOptions(ctx.day);
    }
    applyHeaderCascadeState(bar);
  }

  function syncHeaderSelectsFromContext() {
    const bar = document.getElementById("imisHeaderContextBar");
    if (!bar) return;
    const ctx = getContext();
    const yearEl = bar.querySelector("#headerCtxYear");
    const termEl = bar.querySelector("#headerCtxTerm");
    const weekEl = bar.querySelector("#headerCtxWeek");
    const dayEl = bar.querySelector("#headerCtxDay");
    const periodEl = bar.querySelector("#headerCtxPeriodMode");
    const monthEl = bar.querySelector("#headerCtxMonth") || bar.querySelector("#headerCtxMonthDay");
    if (yearEl && ctx.academic_year) yearEl.value = ctx.academic_year;
    if (termEl && ctx.term) termEl.value = ctx.term;
    if (periodEl && ctx.period_mode) periodEl.value = ctx.period_mode;
    if (weekEl && ctx.week) weekEl.value = ctx.week;
    if (dayEl && ctx.day) dayEl.value = ctx.day;
    if (monthEl && ctx.calendar_month) monthEl.value = ctx.calendar_month;
    applyHeaderCascadeState(bar);
  }

  function applyHeaderContext() {
    const bar = document.getElementById("imisHeaderContextBar");
    const raw = readHeaderBarValues(bar);
    const manual = {
      academic_year: raw.academic_year,
      term: raw.term,
      period_mode: raw.period_mode || "term",
      week: raw.week,
      day: raw.day,
      calendar_month: raw.calendar_month,
      month_day: raw.month_day,
      term_manual: Boolean(raw.term),
      calendar_applied: true
    };
    setContext({ ...manual, ...buildApplyCalendarPatch(manual) }, true);
    sessionStorage.setItem('imis_calendar_saved', '1');
    sessionStorage.setItem('imis_calendar_saved_at', new Date().toISOString());
    if (typeof global.imisNotify === 'function') global.imisNotify('Saved successfully.', 'success');
    else alert('Saved successfully.');
    window.dispatchEvent(new CustomEvent('imis-calendar-saved', { detail: manual }));
    if (window.IMIS_NATIONAL_FILTERS?.syncFromCalendarContext) {
      window.IMIS_NATIONAL_FILTERS.syncFromCalendarContext();
    }
    publishContextChanged("header-apply");
    syncHeaderSelectsFromContext();
  }

  function wireHeaderApplyButton() {
    const btn = document.getElementById("headerCtxApply");
    if (!btn || btn.dataset.headerApplyWired === "1") return;
    btn.dataset.headerApplyWired = "1";
    btn.addEventListener("click", () => applyHeaderContext());
  }

  function wireHeaderContextBar(bar) {
    if (!bar || bar.dataset.headerCtxWired === "1") return;
    bar.dataset.headerCtxWired = "1";

    bar.querySelector("#headerCtxYear")?.addEventListener("change", async (e) => {
      const year = e.target.value;
      setContext({ academic_year: year, term: "", week: "", day: "" }, false);
      let cal = {};
      try {
        cal = await loadAcademicCalendar(year);
      } catch (_) { /* noop */ }
      fillSelect(bar.querySelector("#headerCtxTerm"), normalizeCalendarTerms(cal.terms), "", "Term…");
      fillSelect(bar.querySelector("#headerCtxWeek"), [], "", "Week…");
      const dayEl = bar.querySelector("#headerCtxDay");
      if (dayEl) dayEl.innerHTML = buildDayOptions("");
      applyHeaderCascadeState(bar);
    });

    bar.querySelector("#headerCtxTerm")?.addEventListener("change", async (e) => {
      const term = e.target.value;
      const ctxNow = getContext();
      const liveWeek = computeLiveWeek({ ...ctxNow, term });
      setContext({ term, week: liveWeek, day: deriveTodayDay(), term_manual: !!term, ...stampWeekAnchor({ week: liveWeek }) }, false);
      try {
        const cal = await loadAcademicCalendar(getContext().academic_year);
        fillSelect(bar.querySelector("#headerCtxWeek"), normalizeCalendarWeeks(cal.weeks), liveWeek, "Week…");
      } catch (_) {
        fillSelect(bar.querySelector("#headerCtxWeek"), buildDefaultWeeks(), liveWeek, "Week…");
      }
      applyHeaderCascadeState(bar);
    });

    bar.querySelector("#headerCtxPeriodMode")?.addEventListener("change", (e) => {
      setContext({ period_mode: e.target.value || "term" }, false);
      applyHeaderCascadeState(bar);
    });

    bar.querySelector("#headerCtxWeek")?.addEventListener("change", (e) => {
      const week = e.target.value;
      if (!week) return;
      setContext({ week, ...stampWeekAnchor({ week }) }, false);
      applyHeaderCascadeState(bar);
    });

  }

  async function mountGlobalHeaderContext() {
    const mount = document.getElementById("imisHeaderContextMount");
    if (!mount) return;
    restoreContextFromStorage({ silent: true });
    syncAutoCalendarContext({ persist: true });
    const ctx = getContext();
    if (mount.dataset.mounted !== "1") {
      mount.dataset.mounted = "1";
      mount.innerHTML = renderHeaderContextBar(ctx);
      wireHeaderContextBar(document.getElementById("imisHeaderContextBar"));
      wireHeaderApplyButton();
      subscribeContextRefresh(() => syncHeaderSelectsFromContext());
    } else {
      wireHeaderApplyButton();
    }
    scheduleMidnightDayRollover();
    const bar = document.getElementById("imisHeaderContextBar");
    await hydrateHeaderBarOptions(bar, getContext());
    syncHeaderSelectsFromContext();
  }

  function bootGlobalHeaderContext() {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => { void mountGlobalHeaderContext(); }, { once: true });
    } else {
      void mountGlobalHeaderContext();
    }
  }

  const MODULE_FILTER_KEY = "imis_module_data_filter";

  function readModuleFilter() {
    if (global.IMIS_MODULE_DATA_FILTER && typeof global.IMIS_MODULE_DATA_FILTER === "object") {
      return { ...global.IMIS_MODULE_DATA_FILTER };
    }
    try {
      const raw = sessionStorage.getItem(MODULE_FILTER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (_) { /* noop */ }
    return { processed: false, academic_year: "", term: "", scope: "" };
  }

  function writeModuleFilter(filter = {}) {
    const next = { processed: false, academic_year: "", term: "", scope: "", ...filter };
    global.IMIS_MODULE_DATA_FILTER = next;
    try {
      sessionStorage.setItem(MODULE_FILTER_KEY, JSON.stringify(next));
    } catch (_) { /* noop */ }
    return next;
  }

  const DASHBOARD_FILTER_SCOPES = new Set([
    "institution", "enterprise", "moe", "tsc", "teacher", "parent", "bom", "finance", "hr",
    "learner", "support-staff", "service-provider", "county", "principal", "compliance", "risk"
  ]);

  function isDashboardFilterScope(scope = "") {
    return DASHBOARD_FILTER_SCOPES.has(String(scope || "").trim());
  }

  function stripSubmoduleFilterChrome(root) {
    const area = root || document.getElementById("formArea");
    if (!area) return;
    area.querySelectorAll("[data-module-filter-bar]").forEach((bar) => {
      if (!bar.closest(".dash-intel-command-center")) bar.remove();
    });
  }

  function renderModuleFilterBar(options = {}) {
    const scope = String(options.scope || "");
    const ctx = getContext();
    const mod = readModuleFilter();
    const useMod = mod.processed && (!mod.scope || mod.scope === scope);
    const activeYear = useMod ? (mod.academic_year || ctx.academic_year) : ctx.academic_year;
    const activeTerm = useMod ? (mod.term || ctx.term) : ctx.term;
    const yearOpts = buildAcademicYearOptions(activeYear || deriveAcademicYear());
    const termList = ["Term 1", "Term 2", "Term 3"];
    const termOpts = termList.map((t) => {
      const selected = t === activeTerm ? " selected" : "";
      return `<option value="${escAttr(t)}"${selected}>${esc(t)}</option>`;
    }).join("");
    const dashboardScope = isDashboardFilterScope(scope);
    const applyLabel = dashboardScope ? "Apply" : "Processed";
    const hint = dashboardScope
      ? ""
      : useMod
        ? `Processed: ${esc(mod.academic_year || "—")} · ${esc(mod.term || "—")}`
        : `Default: header ${esc(ctx.academic_year || "—")} · ${esc(ctx.term || "—")} · ${esc(ctx.week || "—")}`;
    const hintHtml = hint
      ? `<span class="imis-module-filter-bar__hint">${hint}</span>`
      : `<span class="imis-module-filter-bar__hint imis-module-filter-bar__hint--hidden" hidden aria-hidden="true"></span>`;
    return `<section class="imis-module-filter-bar${dashboardScope ? " imis-module-filter-bar--dashboard" : ""}" data-module-filter-bar data-module-filter-scope="${escAttr(scope)}">
      <label class="imis-module-filter-bar__field"><span>Academic Year</span>
        <select data-module-filter-year class="imis-module-filter-bar__select" aria-label="Module academic year">${yearOpts}</select>
      </label>
      <label class="imis-module-filter-bar__field"><span>Term</span>
        <select data-module-filter-term class="imis-module-filter-bar__select" aria-label="Module term">
          <option value="">Term…</option>${termOpts}
        </select>
      </label>
      <button type="button" class="imis-module-filter-bar__process" data-module-filter-processed>${esc(applyLabel)}</button>
      ${hintHtml}
    </section>`;
  }

  function wireModuleFilterBar(root, scope = "") {
    const bar = root?.querySelector?.("[data-module-filter-bar]") || root;
    if (!bar?.querySelector || bar.dataset.moduleFilterWired === "1") return;
    if (!bar.matches?.("[data-module-filter-bar]")) return;
    bar.dataset.moduleFilterWired = "1";
    const ctx = getContext();
    void (async () => {
      try {
        const yearEl = bar.querySelector("[data-module-filter-year]");
        const termEl = bar.querySelector("[data-module-filter-term]");
        const year = yearEl?.value || ctx.academic_year;
        const cal = await loadAcademicCalendar(year);
        const mod = readModuleFilter();
        const selTerm = mod.processed && mod.scope === scope ? mod.term : ctx.term;
        fillSelect(termEl, cal.terms?.length ? cal.terms : ["Term 1", "Term 2", "Term 3"], selTerm, "Term…");
      } catch (_) { /* optional calendar */ }
    })();
    bar.querySelector("[data-module-filter-year]")?.addEventListener("change", async (e) => {
      try {
        const cal = await loadAcademicCalendar(e.target.value);
        fillSelect(bar.querySelector("[data-module-filter-term]"), cal.terms || ["Term 1", "Term 2", "Term 3"], "", "Term…");
      } catch (_) { /* noop */ }
    });
    bar.querySelector("[data-module-filter-processed]")?.addEventListener("click", () => {
      const academic_year = bar.querySelector("[data-module-filter-year]")?.value || getContext().academic_year;
      const term = bar.querySelector("[data-module-filter-term]")?.value || "";
      writeModuleFilter({ processed: true, academic_year, term, scope });
      const hint = bar.querySelector(".imis-module-filter-bar__hint");
      const dashboardScope = isDashboardFilterScope(scope);
      if (hint && !dashboardScope) hint.textContent = `Processed: ${academic_year} · ${term || "—"}`;
      if (typeof global.syncDashboardPerfYear === "function") global.syncDashboardPerfYear(academic_year);
      const intelPanel = document.getElementById("dashboardAnalyticsPanel")?.querySelector(".dash-intel-command-center");
      if (intelPanel) {
        try {
          global.dispatchEvent(new CustomEvent("imis-module-filter-processed", { detail: { academic_year, term, scope } }));
        } catch (_) { /* noop */ }
        return;
      }
      const dashScope = scope && !String(scope).startsWith("dashboard") ? global.currentDashboardScope : scope;
      const mappedScope = String(dashScope || "").replace(/^dashboard-/, "") || global.currentDashboardScope || "institution";
      if (typeof global.loadDashboard === "function") {
        void global.loadDashboard({ scope: mappedScope, silent: true, skipAutoRefresh: true });
      }
      try {
        global.dispatchEvent(new CustomEvent("imis-module-filter-processed", { detail: { academic_year, term, scope } }));
      } catch (_) { /* noop */ }
    });
  }

  function mountModuleFilterInContainer(container, scope = "module") {
    if (!container || container.querySelector("[data-module-filter-bar]")) return;
    container.insertAdjacentHTML("afterbegin", renderModuleFilterBar({ scope }));
    wireModuleFilterBar(container, scope);
  }

  function watchFormAreaForModuleFilter() {
    /* Dashboard-only filter bars are rendered inside dash-intel-command-center; never inject into submodules. */
  }

  global.IMIS_MODULE_DATA_FILTER = readModuleFilter();

  restoreContextFromStorage({ silent: true });
  syncAutoCalendarContext({ persist: true });
  scheduleMidnightDayRollover();
  global.IMIS_EXAM_ACADEMIC_CONTEXT = getContext();
  global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE = {
    version: "rev296",
    STORAGE_KEY,
    STORAGE_KEY_BY_INST,
    CORE_EXAM_TABS,
    defaultContext,
    getContext,
    setContext,
    restoreContextFromStorage,
    resolveInstitutionId,
    isCoreModule,
    renderContextBar,
    renderDashboardFilterBar,
    wireContextBar,
    initContextForShell,
    hydrateBarOptions,
    loadContextOptions,
    loadAcademicCalendar,
    publishContextChanged,
    subscribeContextRefresh,
    buildAcademicYearOptions,
    syncGlobalHeaderFromContext,
    applyCascadeState,
    mountGlobalHeaderContext,
    syncHeaderSelectsFromContext,
    wireHeaderApplyButton,
    syncAutoCalendarContext,
    computeLiveWeek,
    scheduleMondayWeekRollover,
    deriveAcademicYear,
    deriveDefaultTerm,
    deriveSchoolWeek,
    renderModuleFilterBar,
    wireModuleFilterBar,
    mountModuleFilterInContainer,
    readModuleFilter,
    writeModuleFilter,
    stripSubmoduleFilterChrome,
    isDashboardFilterScope
  };

  bootGlobalHeaderContext();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", watchFormAreaForModuleFilter, { once: true });
  } else {
    watchFormAreaForModuleFilter();
  }
})(typeof window !== "undefined" ? window : globalThis);
