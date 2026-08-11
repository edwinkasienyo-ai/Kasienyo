/**
 * IMIS Exam Planning — Curriculum Database (Rev 314 — horizontal rows)
 */
(function (global) {
  const REV = "rev319";
  const TAB = "exam-planning-curriculum-database";
  const META = () => global.IMIS_EXAM_CURRICULUM_META || {};

  let state = {
    levels: [], levelOrder: [], entries: [],
    editingId: null, loadError: null, syncDone: false,
    flashMsg: null, flashType: null,
    filters: { level: "", grade: "", learningArea: "", search: "" }
  };
  let refreshInflight = null;

  if (META().applyLevels) META().applyLevels(state, null);

  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div"); d.textContent = String(t ?? ""); return d.innerHTML;
  }
  function escAttr(t) { return esc(t).replace(/"/g, "&quot;"); }
  function api(path, opts) { return META().api ? META().api(path, opts) : Promise.reject(new Error("API unavailable")); }

  function gradeLabel(e) { return e.grade || e.form_name || "—"; }
  function levelByKey(k) { return META().levelByKey?.(state.levels, k) || state.levels.find((l) => l.key === k) || null; }
  function gradesForLevel(k) { return META().gradesForLevel?.(state.levels, k) || levelByKey(k)?.grades || []; }
  function lasForLevel(k) { return META().lasForLevel?.(state.levels, k) || levelByKey(k)?.learning_areas || []; }

  function entriesFor(levelKey, grade, la) {
    const q = String(state.filters.search || "").trim().toLowerCase();
    return state.entries.filter((e) => {
      const entryLevel = e.level_key || META().resolveLevelForGrade?.(e.grade, e.form_name)?.key || "";
      if (levelKey && entryLevel !== levelKey) return false;
      if (gradeLabel(e) !== grade) return false;
      if (String(e.learning_area || "").trim() !== la) return false;
      if (!q) return true;
      const hay = `${e.strand || ""} ${e.sub_strand || ""} ${e.learning_area || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }

  function allGradesForFilter() {
    if (state.filters.level) return gradesForLevel(state.filters.level);
    const set = new Set();
    state.levelOrder.forEach((k) => gradesForLevel(k).forEach((g) => set.add(g)));
    return [...set];
  }

  function allLasForFilter() {
    if (state.filters.level) return lasForLevel(state.filters.level);
    const set = new Set();
    state.levelOrder.forEach((k) => lasForLevel(k).forEach((la) => set.add(la)));
    return [...set].sort((a, b) => a.localeCompare(b));
  }

  function buildFilterBar() {
    const f = state.filters;
    const levelOpts =
      `<option value="">All levels</option>` +
      state.levelOrder
        .map((k) => {
          const lv = levelByKey(k);
          return `<option value="${escAttr(k)}"${f.level === k ? " selected" : ""}>${esc(lv?.label || k)}</option>`;
        })
        .join("");
    const gradeOpts =
      `<option value="">All grades</option>` +
      allGradesForFilter()
        .map((g) => `<option value="${escAttr(g)}"${f.grade === g ? " selected" : ""}>${esc(g)}</option>`)
        .join("");
    const laOpts =
      `<option value="">All learning areas</option>` +
      allLasForFilter()
        .map((la) => `<option value="${escAttr(la)}"${f.learningArea === la ? " selected" : ""}>${esc(la)}</option>`)
        .join("");
    const syncBtn =
      !state.loadError && state.levelOrder.length
        ? `<button type="button" class="imis-exam-curr-sync-btn imis-exam-curr-sync-btn--compact" data-db-sync title="Sync catalog"><i class="fa-solid fa-rotate"></i><span>Sync</span></button>`
        : "";
    return `<div class="imis-exam-curr-db-filterbar">
      <label class="imis-exam-curr-db-filter"><span>Level</span><select data-db-filter-level aria-label="Filter by level">${levelOpts}</select></label>
      <label class="imis-exam-curr-db-filter"><span>Grade</span><select data-db-filter-grade aria-label="Filter by grade">${gradeOpts}</select></label>
      <label class="imis-exam-curr-db-filter"><span>Learning area</span><select data-db-filter-la aria-label="Filter by learning area">${laOpts}</select></label>
      <label class="imis-exam-curr-db-filter imis-exam-curr-db-filter--search"><span>Search</span><input type="search" data-db-filter-search placeholder="Strand or sub-strand" value="${escAttr(f.search)}" aria-label="Search curriculum" /><button type="button" class="imis-exam-curr-search-btn" data-db-filter-go title="Search"><i class="fa-solid fa-magnifying-glass"></i></button></label>
      ${syncBtn}
    </div>`;
  }

  function groupByStrand(entries) {
    const map = {};
    (entries || []).forEach((e) => {
      const s = String(e.strand || "—").trim() || "—";
      if (!map[s]) map[s] = [];
      map[s].push(e);
    });
    return map;
  }

  function renderRowHeader() {
    return `<div class="imis-exam-curr-row imis-exam-curr-row--head">
      <span class="imis-exam-curr-row__num">#</span>
      <span class="imis-exam-curr-row__cell imis-exam-curr-row__cell--strand">Strand</span>
      <span class="imis-exam-curr-row__cell imis-exam-curr-row__cell--substrand">Sub-strand</span>
      <span class="imis-exam-curr-row__actions">Actions</span>
    </div>`;
  }

  function readInline(row) {
    const out = {};
    row.querySelectorAll("[data-db-text]").forEach((el) => { out[el.dataset.dbText] = el.value; });
    return out;
  }

  function renderRow(entry, num, strandLabel, editing) {
    const style = `--curr-border:${levelByKey(entry.level_key)?.colors?.border || "#f5a623"}`;
    if (editing) {
      return `<div class="imis-exam-curr-row imis-exam-curr-row--edit imis-exam-curr-row--data" data-entry-id="${esc(String(entry.id))}" style="${style}">
        <span class="imis-exam-curr-row__num">${num}</span>
        <span class="imis-exam-curr-row__cell imis-exam-curr-row__cell--strand"><input type="text" data-db-text="strand" value="${escAttr(entry.strand || strandLabel || "")}" /></span>
        <span class="imis-exam-curr-row__cell imis-exam-curr-row__cell--substrand"><input type="text" data-db-text="sub_strand" value="${escAttr(entry.sub_strand || "")}" /></span>
        <span class="imis-exam-curr-row__actions imis-exam-curr-icon-actions">
          <button type="button" class="imis-exam-curr-icon-btn" data-db-save title="Save"><i class="fa-solid fa-floppy-disk"></i></button>
          <button type="button" class="imis-exam-curr-icon-btn" data-db-cancel title="Cancel"><i class="fa-solid fa-xmark"></i></button>
        </span>
      </div>`;
    }
    return `<div class="imis-exam-curr-row imis-exam-curr-row--data" data-entry-id="${esc(String(entry.id))}" style="${style}">
      <span class="imis-exam-curr-row__num">${num}</span>
      <span class="imis-exam-curr-row__cell imis-exam-curr-row__cell--strand">${esc(entry.strand || strandLabel || "—")}</span>
      <span class="imis-exam-curr-row__cell imis-exam-curr-row__cell--substrand">${esc(entry.sub_strand || "—")}</span>
      <span class="imis-exam-curr-row__actions imis-exam-curr-icon-actions">
        <button type="button" class="imis-exam-curr-icon-btn" data-db-save title="Save"><i class="fa-solid fa-floppy-disk"></i></button>
        <button type="button" class="imis-exam-curr-icon-btn" data-db-edit title="Edit"><i class="fa-solid fa-pen"></i></button>
        <button type="button" class="imis-exam-curr-icon-btn imis-exam-curr-icon-btn--danger" data-db-delete title="Delete"><i class="fa-solid fa-trash"></i></button>
      </span>
    </div>`;
  }

  function renderLaBand(levelKey, grade, la, colors) {
    const entries = entriesFor(levelKey, grade, la);
    const strands = groupByStrand(entries);
    let strandNames = Object.keys(strands).sort((a, b) => {
      if (a === "—") return 1;
      if (b === "—") return -1;
      return a.localeCompare(b);
    });
    if (!strandNames.length) {
      strandNames = ["—"];
      strands["—"] = [{
        id: null,
        level_key: levelKey,
        grade: /^form/i.test(grade) ? null : grade,
        form_name: /^form/i.test(grade) ? grade : null,
        learning_area: la,
        strand: "—",
        sub_strand: null
      }];
    }
    let rowNum = 0;
    const rows = [];
    strandNames.forEach((strandName) => {
      const subs = strands[strandName];
      subs.forEach((entry) => {
        if (!entry.id) return;
        rowNum += 1;
        rows.push(renderRow(entry, rowNum, strandName, state.editingId === entry.id));
      });
    });
    if (!rows.length && entries.length) {
      entries.forEach((entry) => {
        if (!entry.id) return;
        rowNum += 1;
        rows.push(renderRow(entry, rowNum, entry.strand || "—", state.editingId === entry.id));
      });
    }
    if (!rows.length) {
      rows.push(`<div class="imis-exam-curr-row imis-exam-curr-row--empty"><span class="imis-exam-curr-row__cell">No strands yet — add in Curriculum Design or click Edit after sync.</span></div>`);
    }
    return `<section class="imis-exam-curr-la-band" style="--curr-border:${colors.border || "#f5a623"}">
      <h4 class="imis-exam-curr-la-band__title">${esc(la)}</h4>
      <div class="imis-exam-curr-rows-scroll"><div class="imis-exam-curr-rows">${renderRowHeader()}${rows.join("")}</div></div>
    </section>`;
  }

  function showFlash(host, type, msg) {
    META().showFlash?.(host, type, msg);
  }

  function renderGradeBand(levelKey, grade, colors) {
    if (state.filters.grade && state.filters.grade !== grade) return "";
    const las = lasForLevel(levelKey).filter((la) => !state.filters.learningArea || state.filters.learningArea === la);
    if (!las.length) return "";
    const laHtml = las.map((la) => renderLaBand(levelKey, grade, la, colors)).filter(Boolean).join("");
    if (!laHtml.trim()) return "";
    const style = `--curr-bg:${colors.bg || "#b45309"};--curr-fg:${colors.fg || "#fff"};--curr-border:${colors.border || "#fde68a"}`;
    return `<section class="imis-exam-curr-grade-band imis-exam-curr-grade-band--${escAttr(levelKey)}" style="${style}">
      <h3 class="imis-exam-curr-grade-band__title">${esc(grade)}</h3>
      <div class="imis-exam-curr-grade-band__las">${laHtml}</div>
    </section>`;
  }

  function renderLevelGroup(levelKey) {
    if (state.filters.level && state.filters.level !== levelKey) return "";
    const lv = levelByKey(levelKey) || { label: levelKey, colors: {} };
    const colors = lv.colors || {};
    const grades = gradesForLevel(levelKey);
    const body = grades.map((g) => renderGradeBand(levelKey, g, colors)).filter(Boolean).join("");
    if (!body.trim()) return "";
    const count = state.entries.filter((e) => e.level_key === levelKey).length;
    return `<section class="imis-exam-curr-level-group imis-exam-curr-level-group--${escAttr(levelKey)}" style="--curr-bg:${colors.bg || "#92400e"};--curr-fg:${colors.fg || "#fff"};--curr-border:${colors.border || "#f5a623"}">
      <h2 class="imis-exam-curr-level-group__title">${esc(lv.label || levelKey)} <span class="imis-exam-curr-level-group__count">${count}</span></h2>
      <div class="imis-exam-curr-level-group__body">${body}</div>
    </section>`;
  }

  function renderGroups() {
    const keys = [...state.levelOrder];
    state.entries.forEach((e) => {
      const k = e.level_key || "unknown";
      if (k && !keys.includes(k)) keys.push(k);
    });
    const html = keys.filter((k) => levelByKey(k)).map((k) => renderLevelGroup(k)).filter(Boolean).join("");
    return html || `<p class="imis-exam-curr-hint">No curriculum rows match the current filters.</p>`;
  }

  function renderShell() {
    const hasStructure = state.levelOrder.length > 0;
    const listHtml = state.loadError
      ? `<p class="imis-exam-curr-hint imis-exam-curr-hint--error">${esc(state.loadError)}</p>
         <p class="imis-exam-curr-hint">If this says <strong>API endpoint not found</strong>, stop every Node process, run <code>npm start</code> once, and open the URL shown in the terminal (not an old :5080 instance).</p>
         <button type="button" class="imis-exam-curr-sync-btn" data-db-retry>Retry load</button>`
      : hasStructure
        ? renderGroups()
        : `<p class="imis-exam-curr-hint">Please wait…</p>`;
    const filterBar = hasStructure && !state.loadError ? buildFilterBar() : "";
    const flash = state.flashMsg
      ? `<div class="imis-exam-curr-flash imis-exam-curr-flash--${state.flashType || "success"}" data-curr-flash>${esc(state.flashMsg)}</div>`
      : "";
    return `<div class="imis-exam-planning-curriculum-db imis-exam-curr-horizontal aa-curr-db-shell">
      <div class="aa-curr-db-header">
        <h3><i class="fa fa-database"></i> Curriculum Database</h3>
        <p class="small-note">Browse strands and sub-strands by level, grade and learning area. Filter below, then expand a grade band to view or edit rows.</p>
      </div>
      ${flash}
      ${filterBar}
      <div class="aa-curr-db-body" data-db-list>${listHtml}</div>
    </div>`;
  }

  async function loadLevels() {
    try {
      const data = await api("/api/exam-engine/planning/curriculum/levels");
      META().applyLevels?.(state, data);
    } catch (e) {
      if (!/not found/i.test(String(e.message || ""))) {
        try {
          const data = await api("/api/exam-engine/curriculum-design/levels");
          META().applyLevels?.(state, data);
          return;
        } catch (_2) { /* fallback */ }
      }
      META().applyLevels?.(state, null);
    }
  }

  function normalizeEntries(items) {
    const enrich = META().enrichEntry || ((e) => e);
    return (items || []).map((e) => enrich({ ...e }));
  }

  async function loadEntries() {
    state.loadError = null;
    try {
      const data = await api(`/api/exam-engine/planning/curriculum/entries${META().instQ()}`);
      state.entries = normalizeEntries(data.items || []);
      return;
    } catch (e) {
      if (/not found/i.test(String(e.message || ""))) {
        try {
          const data = await api(`/api/exam-engine/curriculum-design/entries${META().instQ()}`);
          state.entries = normalizeEntries(data.items || []);
          return;
        } catch (e2) {
          state.loadError = e2.message || "Could not load entries.";
        }
      } else {
        state.loadError = e.message || "Could not load entries.";
      }
    }
    if (!state.entries.length) state.entries = [];
  }

  async function syncSystem() {
    const q = META().instQ();
    try {
      await api(`/api/exam-engine/planning/curriculum/database/sync-system${q}`, { method: "POST", body: {} });
      return true;
    } catch (e) {
      if (/not found/i.test(String(e.message || ""))) {
        try {
          await api(`/api/exam-engine/curriculum-design/database/sync-system${q}`, { method: "POST", body: {} });
          return true;
        } catch (e2) {
          throw e2;
        }
      }
      throw e;
    }
  }

  function payloadFromRow(entry, inline) {
    const lv = levelByKey(entry.level_key) || {};
    const gf = gradeLabel(entry);
    const isForm = /^form/i.test(gf);
    return {
      id: entry.id,
      level_key: entry.level_key,
      level_label: lv.label || entry.level_label,
      grade: isForm ? null : gf,
      form_name: isForm ? gf : null,
      learning_area: String(entry.learning_area || "").trim(),
      strand: String(inline.strand ?? entry.strand ?? "—").trim() || "—",
      sub_strand: inline.sub_strand ?? entry.sub_strand,
      exam_registered: 1
    };
  }

  async function doRefresh(root, options = {}) {
    await loadLevels();
    await loadEntries();
    if (!state.entries.length && !state.syncDone && options.allowSync) {
      state.syncDone = true;
      try {
        await syncSystem();
        await loadEntries();
      } catch (e) {
        state.loadError = e.message || "Sync failed.";
      }
    }
    const host = root.querySelector(".imis-exam-planning-curriculum-db") || root;
    if (host.classList.contains("imis-exam-planning-curriculum-db")) {
      host.dataset.dbWired = "";
      host.outerHTML = renderShell();
    } else {
      root.innerHTML = renderShell();
    }
    wire(root);
  }

  async function refresh(root, options = {}) {
    if (refreshInflight) return refreshInflight;
    const opts = { allowSync: options.allowSync !== false };
    refreshInflight = doRefresh(root, opts).finally(() => { refreshInflight = null; });
    return refreshInflight;
  }

  function wire(root) {
    const host = root.querySelector(".imis-exam-planning-curriculum-db") || root;
    if (host.dataset.dbWired === "1") return;
    host.dataset.dbWired = "1";

    const applyFiltersAndRepaint = () => {
      const list = host.querySelector("[data-db-list]");
      if (list) list.innerHTML = renderGroups();
    };

    host.addEventListener("change", (ev) => {
      if (ev.target.matches("[data-db-filter-level]")) {
        state.filters.level = ev.target.value || "";
        state.filters.grade = "";
        state.filters.learningArea = "";
        const bar = host.querySelector(".imis-exam-curr-db-filterbar");
        if (bar) bar.outerHTML = buildFilterBar();
        applyFiltersAndRepaint();
        return;
      }
      if (ev.target.matches("[data-db-filter-grade]")) {
        state.filters.grade = ev.target.value || "";
        applyFiltersAndRepaint();
        return;
      }
      if (ev.target.matches("[data-db-filter-la]")) {
        state.filters.learningArea = ev.target.value || "";
        applyFiltersAndRepaint();
      }
    });

    host.addEventListener("keydown", (ev) => {
      if (ev.target.matches("[data-db-filter-search]") && ev.key === "Enter") {
        state.filters.search = ev.target.value || "";
        applyFiltersAndRepaint();
      }
    });

    host.addEventListener("click", async (ev) => {
      if (ev.target.closest("[data-db-filter-go]")) {
        state.filters.search = host.querySelector("[data-db-filter-search]")?.value || "";
        applyFiltersAndRepaint();
        return;
      }
      if (ev.target.closest("[data-db-retry]")) {
        state.loadError = null;
        state.syncDone = false;
        await refresh(root, { allowSync: true });
        return;
      }
      if (ev.target.closest("[data-db-sync]")) {
        state.loadError = null;
        try {
          await syncSystem();
          await loadEntries();
          state.flashType = "success";
          state.flashMsg = "Catalog synced successfully.";
          const list = host.querySelector("[data-db-list]");
          if (list) list.innerHTML = renderGroups();
          showFlash(host, "success", "Catalog synced successfully.");
        } catch (e) {
          showFlash(host, "error", e.message || "Sync failed. Wait a minute and try again.");
        }
        return;
      }

      const row = ev.target.closest("[data-entry-id]");
      const id = Number(row?.dataset.entryId || 0);
      const entry = id ? state.entries.find((e) => Number(e.id) === id) : null;

      if (ev.target.closest("[data-db-cancel]")) {
        state.editingId = null;
        const list = host.querySelector("[data-db-list]");
        if (list) list.innerHTML = renderGroups();
        return;
      }

      if (ev.target.closest("[data-db-edit]") && entry) {
        state.editingId = entry.id;
        const list = host.querySelector("[data-db-list]");
        if (list) list.innerHTML = renderGroups();
        return;
      }

      if (ev.target.closest("[data-db-delete]") && entry) {
        if (!window.confirm("Delete this curriculum record?")) return;
        try {
          await api(`/api/exam-engine/planning/curriculum/entries/${entry.id}${META().instQ()}`, { method: "DELETE" });
          state.flashType = "success";
          state.flashMsg = "Deleted successfully.";
          await refresh(root, { allowSync: false });
          showFlash(root.querySelector(".imis-exam-planning-curriculum-db") || host, "success", "Deleted successfully.");
        } catch (e) {
          showFlash(host, "error", e.message || "Delete failed.");
        }
        return;
      }

      if (ev.target.closest("[data-db-save]") && entry) {
        const inline = row ? readInline(row) : {};
        try {
          await api(`/api/exam-engine/planning/curriculum/entries/${entry.id}${META().instQ()}`, {
            method: "PUT",
            body: payloadFromRow(entry, inline)
          });
          state.editingId = null;
          state.flashType = "success";
          state.flashMsg = "Saved successfully.";
          await refresh(root, { allowSync: false });
          showFlash(root.querySelector(".imis-exam-planning-curriculum-db") || host, "success", "Saved successfully.");
        } catch (e) {
          showFlash(host, "error", e.message || "Save failed.");
        }
      }
    });

    global.IMIS_EXAM_EVENT_BUS?.subscribe?.("EXAM_CURRICULUM_ADDED", () => {
      void refresh(root, { allowSync: false });
    });
  }

  global.IMIS_EXAM_PLANNING_CURRICULUM_DB = {
    REV, TAB,
    render: () => renderShell(),
    wire: (root) => refresh(root.querySelector(".imis-exam-phase-standalone") || root),
    hasTab: (t) => t === TAB
  };
})(typeof window !== "undefined" ? window : globalThis);
