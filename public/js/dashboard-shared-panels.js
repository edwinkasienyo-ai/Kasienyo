/**
 * Shared dashboard panel renderers — MoE / TSC / Institution use the same live shapes.
 */
const IMIS_DASH_SHARED = {
  _shortLa(la) {
    const key = String(la || "").trim();
    if (/english/i.test(key)) return key.includes("/") ? "Eng" : "English";
    if (/kiswahili/i.test(key)) return key.includes("/") ? "Kis" : "Kiswahili";
    if (/mathematic/i.test(key)) return "Math";
    if (/integrated/i.test(key)) return "Int Sci";
    if (/agriculture/i.test(key)) return "AGR";
    if (/social/i.test(key)) return "SST";
    if (/religious|cre\b/i.test(key)) return "RE";
    if (/creative/i.test(key)) return "CRT";
    if (/pre-technical/i.test(key)) return "PT";
    return key.split(" ")[0];
  },

  _laChip(r, esc, self) {
    const count = Number(r.teachers || 0);
    return `<span class="moe-la-inline-chip" title="${esc(r.la)}">
      <span class="moe-la-inline-label">${esc(self._shortLa(r.la))}</span>
      <span class="moe-la-inline-count">${count}</span>
    </span>`;
  },

  _laRowHtml(items, esc, self, colsClass) {
    if (!items.length) return "";
    return `<div class="moe-la-inline-row ${colsClass}">${items.map((r) => self._laChip(r, esc, self)).join("")}</div>`;
  },

  renderLaRatioGrid(data, ids = {}) {
    const prefix = ids.prefix || "moe";
    const sections = data?.coverageSections || [];
    if (!sections.length) {
      return '<div class="imis-loading">No learning area coverage data</div>';
    }
    const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const iconBar = window.IMIS_NATIONAL_PANELS?.renderIconBar
      ? window.IMIS_NATIONAL_PANELS.renderIconBar(prefix, "la-ratio")
      : "";
    const blocks = sections.map((section) => {
      const levelUpper = esc(String(section.level || "").toUpperCase());
      const mode = esc(section.mode || "ALL learning areas");
      const totalTeachers = Number(
        section.teachers
        ?? (section.items || []).reduce((a, i) => a + Number(i.teachers || 0), 0)
      );
      const header = `<div class="moe-la-level-head"><strong>${levelUpper}</strong> · ${mode} — ${totalTeachers.toLocaleString()}</div>`;
      const items = section.items || [];
      const isJss = items.length > 1 && items[0]?.la !== "ALL";
      if (isJss) {
        const row1 = items.slice(0, 5);
        const row2 = items.slice(5, 9);
        return `<div class="moe-la-section">${header}
          ${this._laRowHtml(row1, esc, this, "moe-la-inline-row--5")}
          ${row2.length ? this._laRowHtml(row2, esc, this, "moe-la-inline-row--4") : ""}
        </div>`;
      }
      const count = Number(items[0]?.teachers ?? totalTeachers);
      return `<div class="moe-la-section">${header}<div class="moe-la-inline-row">
        <span class="moe-la-inline-chip moe-la-inline-chip--all"><span class="moe-la-inline-label">ALL learning areas</span><span class="moe-la-inline-count">${count}</span></span>
      </div></div>`;
    }).join("");
    const footer = `<div class="moe-h-sub" style="margin-top:8px;">TLR ${IMIS_DATA.safe(data.teacherLearnerRatio, "—")} · ${IMIS_DATA.safe(data.teachers, 0).toLocaleString()} TSC teachers · ${IMIS_DATA.safe(data.learners, 0).toLocaleString()} learners</div>`;
    return `<div class="moe-panel-toolbar">${iconBar}</div>${blocks}${footer}`;
  },

  renderLeaveRegister(leave, V, ids = {}) {
    const prefix = ids.prefix || "moe";
    const iconBar = window.IMIS_NATIONAL_PANELS?.renderIconBar
      ? window.IMIS_NATIONAL_PANELS.renderIconBar(prefix, "leave")
      : "";
    const breakdown = leave?.leaveTypeBreakdown || [];
    const chips = breakdown.map((r) =>
      `<span class="moe-leave-chip">${String(r.type || "Leave").replace(/</g, "&lt;")} <strong>${Number(r.count || 0)}</strong></span>`
    ).join("");
    const list = (leave?.items || []).slice(0, 20).map((r) =>
      V.statRow(r.name, `${r.leaveType || "Leave"} · ${r.startDate || "—"} → ${r.endDate || "—"}`, "#74b9ff")
    ).join("");
    const inline = chips
      ? `<div class="moe-leave-inline">${chips}</div>`
      : '<div class="imis-loading">No leave records in HR module</div>';
    return `<div class="moe-panel-toolbar">${iconBar}</div>
      ${inline}
      <div class="moe-member-head" style="color:#74b9ff;margin-top:8px;">Active / recent leave · Recovery: ${leave?.recoveryPlanModule || "HR Leave Management"}</div>
      ${list || '<div class="imis-loading">No individual leave rows</div>'}`;
  },

  renderEstablishmentRows(establishment, V, ids = {}) {
    const prefix = ids.prefix || "moe";
    const iconBar = window.IMIS_NATIONAL_PANELS?.renderIconBar
      ? window.IMIS_NATIONAL_PANELS.renderIconBar(prefix, "establishment")
      : "";
    if (!establishment?.rows?.length) {
      return `${iconBar}<div class="imis-loading">No establishment data — register teachers with level/category in Teacher Bio Data</div>`;
    }
    const rows = establishment.rows.map((r) =>
      V.statRow(String(r.level || "").toUpperCase(), `♂ ${r.male} · ♀ ${r.female} · Total ${r.total}`, "#d4a8ff")
    ).join("");
    return `<div class="moe-panel-toolbar">${iconBar}</div>${rows}`;
  },

  populateTeacherSelect(teachers, opts = {}) {
    const sel = document.getElementById(opts.selectId || "tsc-teacher-select");
    const note = document.getElementById(opts.noteId || "tsc-teacher-select-note");
    if (!sel) return;
    const current = opts.selectedId ?? null;
    const list = Array.isArray(teachers) ? teachers : [];
    const showAll = opts.institutionScoped !== false;
    const filtered = showAll
      ? list
      : list.filter((t) => String(t.tscNumber || t.tsc_number || "").trim());
    sel.innerHTML = `<option value="">— Select teacher${showAll ? "" : " with TSC number"} —</option>` +
      filtered.map((t) => {
        const tsc = String(t.tscNumber || t.tsc_number || "").trim();
        const label = tsc
          ? `${(t.name || "Teacher").replace(/</g, "&lt;")} · TSC ${tsc.replace(/</g, "&lt;")}`
          : `${(t.name || "Teacher").replace(/</g, "&lt;")} · No TSC #`;
        return `<option value="${t.id}">${label}</option>`;
      }).join("");
    if (note) {
      note.textContent = filtered.length
        ? `${filtered.length} teacher(s) in this institution`
        : "No teachers registered — add teachers in Teacher Bio Data / Lesson Allocations";
    }
    if (current && [...sel.options].some((o) => Number(o.value) === Number(current))) {
      sel.value = String(current);
    }
  },

  bindPanelExports(panel, config = {}) {
    window.IMIS_NATIONAL_PANELS?.bindPanelExports?.(panel, config);
  }
};
