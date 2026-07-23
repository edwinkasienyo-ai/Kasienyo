/**
 * IMIS Exam Planning — Curriculum Design (strand / sub-strand builder)
 */
(function (global) {
  const REV = "rev321";
  const TAB = "exam-planning-curriculum";
  const META = () => global.IMIS_EXAM_CURRICULUM_META || {};
  const NEW = () => META().NEW || "__new__";

  let state = {
    levels: [],
    levelOrder: [],
    draft: emptyDraft(),
    strandCount: 0,
    strands: [],
    activeStrand: 0,
    existingEntries: [],
    entriesLoaded: false
  };
  if (typeof META().applyLevels === "function") META().applyLevels(state, null);

  function emptyDraft() {
    return { level_key: "", grade: "", learning_area: "" };
  }

  function emptyStrand() {
    return { subCount: 0, rows: [] };
  }

  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div");
    d.textContent = String(t ?? "");
    return d.innerHTML;
  }
  function escAttr(t) {
    return esc(t).replace(/"/g, "&quot;");
  }
  function api(path, opts) {
    return META().api ? META().api(path, opts) : Promise.reject(new Error("API unavailable"));
  }

  function levelByKey(k) {
    return META().levelByKey?.(state.levels, k) || state.levels.find((l) => l.key === k) || null;
  }
  function gradesForLevel(k) {
    return META().gradesForLevel?.(state.levels, k) || levelByKey(k)?.grades || [];
  }
  function lasForLevel(k) {
    return META().lasForLevel?.(state.levels, k) || levelByKey(k)?.learning_areas || [];
  }

  function readFieldValue(root, key) {
    const sel = root.querySelector(`[data-curr-field="${key}"]`);
    const custom = root.querySelector(`[data-curr-new="${key}"]`);
    if (!sel) return "";
    if (sel.value === NEW()) return String(custom?.value || "").trim();
    return String(sel.value || custom?.value || "").trim();
  }

  function readDraft(root) {
    return {
      level_key: readFieldValue(root, "level_key"),
      grade: readFieldValue(root, "grade"),
      learning_area: readFieldValue(root, "learning_area")
    };
  }

  function rowPayload(draft, strand, subStrand, entryId) {
    let levelKey = String(draft.level_key || "").trim();
    let levelLabel = levelByKey(levelKey)?.label || "";
    if (levelKey && !levelLabel) {
      const match = state.levels.find((l) => l.key === levelKey || l.label.toLowerCase() === levelKey.toLowerCase());
      if (match) {
        levelKey = match.key;
        levelLabel = match.label;
      }
    }
    if (!levelKey && draft.grade) {
      const lv = META().resolveLevelForGrade?.(draft.grade, /^form/i.test(draft.grade) ? draft.grade : null);
      if (lv?.key) {
        levelKey = lv.key;
        levelLabel = lv.label;
      }
    }
    const gf = String(draft.grade || "").trim();
    const isForm = /^form/i.test(gf);
    const body = {
      level_key: levelKey,
      level_label: levelLabel,
      grade: isForm ? null : (gf || null),
      form_name: isForm ? gf : null,
      learning_area: String(draft.learning_area || "").trim(),
      strand: String(strand || "").trim() || "—",
      sub_strand: String(subStrand || "").trim() || null,
      exam_registered: 1
    };
    if (entryId) body.id = entryId;
    return body;
  }

  function renderSelect(label, key, items, val, valueKey) {
    const opts = (items || [])
      .map((item) => {
        const v = valueKey ? item[valueKey] : item;
        const t = valueKey ? item.label : item;
        return `<option value="${escAttr(v)}"${val === v ? " selected" : ""}>${esc(t)}</option>`;
      })
      .join("");
    return `<label class="imis-exam-curr-field imis-exam-curr-field--design">${esc(label)}
      <select data-curr-field="${escAttr(key)}" data-curr-select="${escAttr(key)}">
        <option value="">Select</option>${opts}<option value="${NEW()}">+ New…</option>
      </select>
      <input type="text" class="imis-exam-curr-new-input is-hidden" data-curr-new="${escAttr(key)}" placeholder="Type ${escAttr(label)}" />
    </label>`;
  }

  function groupExistingByStrand(entries) {
    const map = new Map();
    (entries || []).forEach((e) => {
      const strand = String(e.strand || "—").trim() || "—";
      if (!map.has(strand)) map.set(strand, []);
      map.get(strand).push(e);
    });
    return map;
  }

  function buildStrandsFromExisting(entries) {
    const grouped = groupExistingByStrand(entries);
    const names = [...grouped.keys()].sort((a, b) => a.localeCompare(b));
    if (!names.length) return { count: 0, strands: [] };
    const strands = names.map((strandName) => {
      const subs = grouped.get(strandName) || [];
      return {
        subCount: subs.length,
        rows: subs.map((e) => ({
          id: e.id,
          strand: e.strand || strandName,
          sub_strand: e.sub_strand || ""
        }))
      };
    });
    return { count: strands.length, strands };
  }

  function ensureStrandRows(strand, count) {
    const n = Math.max(0, Math.min(40, Number(count) || 0));
    strand.subCount = n;
    while (strand.rows.length < n) {
      strand.rows.push({ id: null, strand: "", sub_strand: "" });
    }
    if (strand.rows.length > n) strand.rows.length = n;
    return strand;
  }

  function renderSubStrandTable(strandIdx) {
    const strand = state.strands[strandIdx];
    if (!strand || !strand.subCount) {
      return `<p class="imis-exam-curr-hint">Enter the number of sub-strands above and click <strong>Apply sub-strands</strong>, or use <strong>+ Sub-strand</strong> to add rows.</p>`;
    }
    const head = `<div class="imis-exam-curr-row imis-exam-curr-row--head imis-exam-curr-row--design">
      <span class="imis-exam-curr-row__num">#</span>
      <span class="imis-exam-curr-row__cell imis-exam-curr-row__cell--strand">Strand</span>
      <span class="imis-exam-curr-row__cell imis-exam-curr-row__cell--substrand">Sub-strand</span>
      <span class="imis-exam-curr-row__actions">Save</span>
    </div>`;
    const rows = strand.rows
      .map((row, i) => {
        const saved = row.id ? `<span class="imis-exam-curr-saved-tag" title="Saved in database">Saved</span>` : "";
        return `<div class="imis-exam-curr-row imis-exam-curr-row--data imis-exam-curr-row--design" data-curr-strand-idx="${strandIdx}" data-curr-sub-idx="${i}">
          <span class="imis-exam-curr-row__num">${i + 1} ${saved}</span>
          <span class="imis-exam-curr-row__cell imis-exam-curr-row__cell--strand">
            <input type="text" data-curr-strand-name value="${escAttr(row.strand || "")}" placeholder="Strand name" />
          </span>
          <span class="imis-exam-curr-row__cell imis-exam-curr-row__cell--substrand">
            <input type="text" data-curr-sub-name value="${escAttr(row.sub_strand || "")}" placeholder="Sub-strand name" />
          </span>
          <span class="imis-exam-curr-row__actions imis-exam-curr-icon-actions">
            <button type="button" class="imis-exam-curr-icon-btn" data-curr-row-save title="Save this row"><i class="fa-solid fa-floppy-disk"></i></button>
          </span>
        </div>`;
      })
      .join("");
    return `${head}${rows}`;
  }

  function renderStrandBuilder() {
    const d = state.draft;
    if (!d.learning_area) {
      return `<p class="imis-exam-curr-hint">Select a learning area to configure strands and sub-strands.</p>`;
    }
    const existingCount = state.existingEntries.length;
    const existingNote = state.entriesLoaded
      ? (existingCount
        ? `<p class="imis-exam-curr-status imis-exam-curr-status--ok"><i class="fa-solid fa-circle-check"></i> ${existingCount} saved row(s) loaded — edit below or add more.</p>`
        : `<p class="imis-exam-curr-status">No saved strands yet for this learning area.</p>`)
      : `<p class="imis-exam-curr-status"><i class="fa-solid fa-spinner fa-spin"></i> Loading saved curriculum…</p>`;

    const strandTabs = state.strands
      .map((s, i) => {
        const active = i === state.activeStrand ? " is-active" : "";
        const label = s.rows[0]?.strand || `Strand ${i + 1}`;
        return `<button type="button" class="imis-exam-curr-strand-tab${active}" data-curr-strand-tab="${i}">${esc(label || `Strand ${i + 1}`)} (${s.subCount || 0})</button>`;
      })
      .join("");

    const activeStrand = state.strands[state.activeStrand];
    const subCountVal = activeStrand?.subCount || 0;

    return `${existingNote}
      <div class="imis-exam-curr-strand-setup imis-exam-curr-form__row imis-exam-curr-form__row--design">
        <label class="imis-exam-curr-field imis-exam-curr-field--design">No. of strands
          <input type="number" min="1" max="30" data-curr-strand-count value="${escAttr(String(state.strandCount || ""))}" placeholder="e.g. 3" />
        </label>
        <button type="button" class="imis-exam-curr-btn imis-exam-curr-btn--apply" data-curr-apply-strands>Apply strands</button>
        <button type="button" class="imis-exam-curr-btn" data-curr-add-strand title="Add another strand">+ Strand</button>
        <button type="button" class="imis-exam-curr-icon-btn imis-exam-curr-icon-btn--inline" data-curr-form-save title="Save all rows"><i class="fa-solid fa-floppy-disk"></i></button>
      </div>
      ${state.strands.length ? `<div class="imis-exam-curr-strand-tabs ex-h-scroll-row">${strandTabs}</div>` : ""}
      ${state.strands.length ? `<div class="imis-exam-curr-sub-setup imis-exam-curr-form__row imis-exam-curr-form__row--design">
        <label class="imis-exam-curr-field imis-exam-curr-field--design">Sub-strands (Strand ${state.activeStrand + 1})
          <input type="number" min="1" max="40" data-curr-sub-count value="${escAttr(String(subCountVal || ""))}" placeholder="e.g. 8" />
        </label>
        <button type="button" class="imis-exam-curr-btn imis-exam-curr-btn--apply" data-curr-apply-subs>Apply sub-strands</button>
        <button type="button" class="imis-exam-curr-btn" data-curr-add-sub title="Add another sub-strand row">+ Sub-strand</button>
        <button type="button" class="imis-exam-curr-icon-btn imis-exam-curr-icon-btn--inline" data-curr-form-save title="Save all rows"><i class="fa-solid fa-floppy-disk"></i></button>
      </div>` : ""}
      ${state.strands.length ? `<div class="imis-exam-curr-sub-table">${renderSubStrandTable(state.activeStrand)}</div>` : ""}
      ${state.strands.length ? `<div class="imis-exam-curr-save-row">
        <button type="button" class="imis-exam-curr-btn imis-exam-curr-btn--save" data-curr-form-save><i class="fa-solid fa-floppy-disk"></i> Save to Curriculum Database</button>
      </div>` : ""}`;
  }

  function renderForm() {
    const d = state.draft;
    const levelItems = state.levelOrder.map((k) => levelByKey(k)).filter(Boolean);
    return `<section class="imis-exam-curr-form imis-exam-curr-form--add-only imis-exam-curr-form--design">
      <div class="imis-exam-curr-form__row imis-exam-curr-form__row--entry imis-exam-curr-form__row--design imis-exam-curr-form__row--filters">
        ${renderSelect("CBC Level", "level_key", levelItems, d.level_key, "key")}
        ${renderSelect("Grade/Form", "grade", gradesForLevel(d.level_key), d.grade)}
        ${renderSelect("Learning Area", "learning_area", lasForLevel(d.level_key), d.learning_area)}
      </div>
      <div class="imis-exam-curr-builder" data-curr-builder>${renderStrandBuilder()}</div>
    </section>`;
  }

  function showFlash(host, type, msg) {
    META().showFlash?.(host, type, msg);
  }

  function renderShell() {
    return `<div class="imis-exam-planning-curriculum imis-exam-curr-horizontal imis-exam-curr-add-only">${renderForm()}</div>`;
  }

  async function loadLevels() {
    try {
      const data = await api([
        "/api/exam-engine/planning/curriculum/levels",
        "/api/exam-engine/curriculum-design/levels"
      ]);
      META().applyLevels?.(state, data);
    } catch (_) {
      META().applyLevels?.(state, null);
    }
  }

  async function loadEntriesForDraft(draft) {
    state.entriesLoaded = false;
    state.existingEntries = [];
    if (!draft.learning_area || (!draft.level_key && !draft.grade)) {
      state.entriesLoaded = true;
      return;
    }
    const params = [];
    if (draft.grade) params.push(`grade=${encodeURIComponent(draft.grade)}`);
    if (draft.level_key) params.push(`level_key=${encodeURIComponent(draft.level_key)}`);
    const q = META().instQ(params.join("&"));
    try {
      let data;
      try {
        data = await api(`/api/exam-engine/planning/curriculum/entries${q}`);
      } catch (e) {
        if (!/not found/i.test(String(e.message || ""))) throw e;
        data = await api(`/api/exam-engine/curriculum-design/entries${q}`);
      }
      const items = Array.isArray(data.items) ? data.items : [];
      state.existingEntries = items.filter((e) => String(e.learning_area || "").trim() === String(draft.learning_area || "").trim());
    } catch (_) {
      state.existingEntries = [];
    }
    state.entriesLoaded = true;
    const built = buildStrandsFromExisting(state.existingEntries);
    if (built.count) {
      state.strandCount = built.count;
      state.strands = built.strands;
      state.activeStrand = 0;
    }
  }

  function syncStrandRowsFromDom(host, strandIdx) {
    const strand = state.strands[strandIdx];
    if (!strand) return;
    host.querySelectorAll(`[data-curr-strand-idx="${strandIdx}"]`).forEach((rowEl, i) => {
      if (!strand.rows[i]) strand.rows[i] = { id: null, strand: "", sub_strand: "" };
      strand.rows[i].strand = rowEl.querySelector("[data-curr-strand-name]")?.value || strand.rows[i].strand || "";
      strand.rows[i].sub_strand = rowEl.querySelector("[data-curr-sub-name]")?.value || "";
    });
  }

  function toggleNewInput(host, key) {
    const sel = host.querySelector(`[data-curr-select="${key}"]`);
    const inp = host.querySelector(`[data-curr-new="${key}"]`);
    if (!sel || !inp) return;
    const show = sel.value === NEW();
    inp.classList.toggle("is-hidden", !show);
    if (show) inp.focus();
  }

  function repaintBuilder(host) {
    const builder = host.querySelector("[data-curr-builder]");
    if (builder) builder.innerHTML = renderStrandBuilder();
  }

  function repaintFilters(host) {
    const formHost = host.querySelector(".imis-exam-curr-form__row--filters");
    if (formHost) {
      const d = state.draft;
      const levelItems = state.levelOrder.map((k) => levelByKey(k)).filter(Boolean);
      formHost.outerHTML = `<div class="imis-exam-curr-form__row imis-exam-curr-form__row--entry imis-exam-curr-form__row--design imis-exam-curr-form__row--filters">
        ${renderSelect("CBC Level", "level_key", levelItems, d.level_key, "key")}
        ${renderSelect("Grade/Form", "grade", gradesForLevel(d.level_key), d.grade)}
        ${renderSelect("Learning Area", "learning_area", lasForLevel(d.level_key), d.learning_area)}
      </div>`;
    }
    repaintBuilder(host);
  }

  async function saveEntry(row) {
    const q = META().instQ();
    const body = rowPayload(row, row.strand, row.sub_strand);
    if (row.id) {
      try {
        await api(`/api/exam-engine/planning/curriculum/entries/${row.id}${q}`, { method: "PUT", body });
        return { id: row.id, ...body };
      } catch (e) {
        if (!/not found/i.test(String(e.message || ""))) throw e;
      }
    }
    try {
      const res = await api(`/api/exam-engine/planning/curriculum/entries${q}`, { method: "POST", body });
      return res?.entry || res || body;
    } catch (e) {
      if (!/not found/i.test(String(e.message || ""))) throw e;
      const res = await api(`/api/exam-engine/curriculum-design/entries${q}`, { method: "POST", body });
      return res?.entry || res || body;
    }
  }

  async function saveAllEntries(host, root) {
    state.draft = readDraft(host);
    if (!state.draft.level_key && !state.draft.grade) {
      showFlash(host, "error", "Select or type CBC Level and Grade/Form.");
      return false;
    }
    if (!state.draft.learning_area) {
      showFlash(host, "error", "Select or type a Learning Area.");
      return false;
    }
    if (!state.strands.length) {
      showFlash(host, "error", "Apply strand count and fill sub-strand rows first.");
      return false;
    }

    syncStrandRowsFromDom(host, state.activeStrand);
    const toSave = [];
    state.strands.forEach((strand, si) => {
      syncStrandRowsFromDom(host, si);
      strand.rows.forEach((row) => {
        const strandName = String(row.strand || `Strand ${si + 1}`).trim();
        const subName = String(row.sub_strand || "").trim();
        if (!subName) return;
        toSave.push({ ...state.draft, strand: strandName, sub_strand: subName, id: row.id || null });
      });
    });
    if (!toSave.length) {
      showFlash(host, "error", "Enter at least one sub-strand name.");
      return false;
    }

    let saved = 0;
    for (const row of toSave) {
      await saveEntry(row);
      saved += 1;
    }
    await loadEntriesForDraft(state.draft);
    host.innerHTML = renderShell();
    host.dataset.currWired = "";
    wire(root || host.closest(".imis-exam-phase-standalone") || host.parentElement || host);
    showFlash(host, "success", `Saved ${saved} curriculum row(s) to the database.`);
    global.IMIS_EXAM_EVENT_BUS?.publish?.("EXAM_CURRICULUM_ADDED", {});
    return true;
  }

  async function saveSingleRow(host, rowEl) {
    const strandIdx = Number(rowEl.getAttribute("data-curr-strand-idx") || state.activeStrand);
    const subIdx = Number(rowEl.getAttribute("data-curr-sub-idx") || 0);
    state.draft = readDraft(host);
    if (!state.draft.level_key && !state.draft.grade) {
      showFlash(host, "error", "Select or type CBC Level and Grade/Form.");
      return;
    }
    if (!state.draft.learning_area) {
      showFlash(host, "error", "Select or type a Learning Area.");
      return;
    }
    syncStrandRowsFromDom(host, strandIdx);
    const strand = state.strands[strandIdx];
    const row = strand?.rows?.[subIdx];
    if (!row) return;
    const strandName = String(row.strand || `Strand ${strandIdx + 1}`).trim();
    const subName = String(row.sub_strand || "").trim();
    if (!subName) {
      showFlash(host, "error", "Enter a sub-strand name before saving.");
      return;
    }
    try {
      const payload = { ...state.draft, strand: strandName, sub_strand: subName, id: row.id || null };
      const saved = await saveEntry(payload);
      if (saved?.id) row.id = saved.id;
      await loadEntriesForDraft(state.draft);
      repaintBuilder(host);
      showFlash(host, "success", "Sub-strand saved.");
      global.IMIS_EXAM_EVENT_BUS?.publish?.("EXAM_CURRICULUM_ADDED", {});
    } catch (e) {
      showFlash(host, "error", e.message || "Could not save row. Please try again.");
    }
  }

  function ensureStarterStrands() {
    if (state.strands.length) return;
    const starter = emptyStrand();
    ensureStrandRows(starter, 1);
    starter.rows[0].strand = "Strand 1";
    state.strands = [starter];
    state.strandCount = 1;
    state.activeStrand = 0;
  }

  function wire(root) {
    const host = root.querySelector(".imis-exam-planning-curriculum") || root;
    if (host.dataset.currWired === "1") return;
    host.dataset.currWired = "1";

    host.addEventListener("change", async (ev) => {
      const sel = ev.target.closest("[data-curr-select]");
      if (!sel) return;
      const key = sel.dataset.currSelect;
      toggleNewInput(host, key);
      if (key === "level_key" && sel.value !== NEW()) {
        state.draft = readDraft(host);
        state.draft.grade = "";
        state.draft.learning_area = "";
        state.strandCount = 0;
        state.strands = [];
        state.existingEntries = [];
        repaintFilters(host);
      }
      if (key === "learning_area" && sel.value && sel.value !== NEW()) {
        state.draft = readDraft(host);
        state.strandCount = 0;
        state.strands = [];
        state.activeStrand = 0;
        repaintBuilder(host);
        await loadEntriesForDraft(state.draft);
        if (!state.strands.length) ensureStarterStrands();
        repaintBuilder(host);
      }
    });

    host.addEventListener("click", async (ev) => {
      const tabBtn = ev.target.closest("[data-curr-strand-tab]");
      if (tabBtn) {
        syncStrandRowsFromDom(host, state.activeStrand);
        state.activeStrand = Number(tabBtn.getAttribute("data-curr-strand-tab") || 0);
        repaintBuilder(host);
        return;
      }

      if (ev.target.closest("[data-curr-apply-strands]")) {
        state.draft = readDraft(host);
        if (!state.draft.learning_area) {
          showFlash(host, "error", "Select a learning area first.");
          return;
        }
        const count = Math.max(1, Math.min(30, Number(host.querySelector("[data-curr-strand-count]")?.value || state.strandCount) || 0));
        if (!count) {
          showFlash(host, "error", "Enter the number of strands.");
          return;
        }
        syncStrandRowsFromDom(host, state.activeStrand);
        while (state.strands.length < count) state.strands.push(emptyStrand());
        state.strandCount = count;
        state.strands.length = count;
        state.activeStrand = 0;
        repaintBuilder(host);
        return;
      }

      if (ev.target.closest("[data-curr-add-strand]")) {
        state.strands.push(emptyStrand());
        state.strandCount = state.strands.length;
        state.activeStrand = state.strands.length - 1;
        repaintBuilder(host);
        return;
      }

      if (ev.target.closest("[data-curr-apply-subs]")) {
        const idx = state.activeStrand;
        const strand = state.strands[idx];
        if (!strand) return;
        const count = Math.max(1, Math.min(40, Number(host.querySelector("[data-curr-sub-count]")?.value || 0) || 0));
        if (!count) {
          showFlash(host, "error", "Enter the number of sub-strands for this strand.");
          return;
        }
        ensureStrandRows(strand, count);
        const defaultStrand = strand.rows[0]?.strand || `Strand ${idx + 1}`;
        strand.rows.forEach((r) => {
          if (!r.strand) r.strand = defaultStrand;
        });
        repaintBuilder(host);
        return;
      }

      if (ev.target.closest("[data-curr-add-sub]")) {
        const idx = state.activeStrand;
        const strand = state.strands[idx];
        if (!strand) return;
        syncStrandRowsFromDom(host, idx);
        ensureStrandRows(strand, (strand.subCount || strand.rows.length) + 1);
        repaintBuilder(host);
        return;
      }

      if (ev.target.closest("[data-curr-row-save]")) {
        const rowEl = ev.target.closest("[data-curr-strand-idx]");
        if (rowEl) await saveSingleRow(host, rowEl);
        return;
      }

      if (!ev.target.closest("[data-curr-form-save]")) return;

      try {
        await saveAllEntries(host, root);
      } catch (e) {
        showFlash(host, "error", e.message || "Could not save entries. Please try again.");
      }
    });
  }

  async function init(root) {
    await loadLevels();
    const el = root.querySelector(".imis-exam-planning-curriculum") || root;
    if (el.classList.contains("imis-exam-planning-curriculum")) el.outerHTML = renderShell();
    else el.innerHTML = renderShell();
    wire(root);
  }

  global.IMIS_EXAM_PLANNING_CURRICULUM = {
    REV,
    TAB,
    render: () => renderShell(),
    wire: (root) => init(root),
    hasTab: (t) => t === TAB,
    getRegisteredLearningAreas: async (grade, levelKey) => {
      const params = [];
      if (grade) params.push(`grade=${encodeURIComponent(grade)}`);
      if (levelKey) params.push(`level_key=${encodeURIComponent(levelKey)}`);
      const q = META().instQ(params.join("&"));
      try {
        const data = await api([
          `/api/exam-engine/planning/curriculum/registered${q}`,
          `/api/exam-engine/curriculum-design/registered${q}`
        ]);
        return (data.items || []).map((r) => r.learning_area).filter(Boolean);
      } catch (_) {
        return [];
      }
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
