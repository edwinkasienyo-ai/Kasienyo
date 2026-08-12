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
    const iconBar = window.IMIS_NATIONAL_PANELS?.renderIconBar
      ? window.IMIS_NATIONAL_PANELS.renderIconBar(prefix, "la-ratio")
      : "";
    const sections = data?.coverageSections || [];
    if (!sections.length) {
      return `<div class="moe-panel-toolbar moe-inline-toolbar">${iconBar}</div><div class="imis-loading">No learning area coverage data — register teachers in Teacher Bio Data / Lesson Allocations</div>`;
    }
    const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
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
        const chunks = [];
        for (let i = 0; i < items.length; i += 4) {
          chunks.push(items.slice(i, i + 4));
        }
        return `<div class="moe-la-section">${header}
          ${chunks.map((chunk) => this._laRowHtml(chunk, esc, this, "moe-la-inline-row--4")).join("")}
        </div>`;
      }
      const count = Number(items[0]?.teachers ?? totalTeachers);
      return `<div class="moe-la-section">${header}<div class="moe-la-inline-row">
        <span class="moe-la-inline-chip moe-la-inline-chip--all"><span class="moe-la-inline-label">ALL learning areas</span><span class="moe-la-inline-count">${count}</span></span>
      </div></div>`;
    }).join("");
    const footer = `<div class="moe-h-sub" style="margin-top:8px;">TLR ${IMIS_DATA.safe(data.teacherLearnerRatio, "—")} · ${IMIS_DATA.safe(data.teachers, 0).toLocaleString()} TSC teachers · ${IMIS_DATA.safe(data.learners, 0).toLocaleString()} learners</div>`;
    return `<div class="moe-panel-toolbar moe-inline-toolbar">${iconBar}</div>${blocks}${footer}`;
  },

  renderLeaveRegister(leave, V, ids = {}) {
    const prefix = ids.prefix || "moe";
    const iconBar = window.IMIS_NATIONAL_PANELS?.renderIconBar
      ? window.IMIS_NATIONAL_PANELS.renderIconBar(prefix, "leave", 'class="moe-icon-bar moe-icon-bar--sm"')
      : "";
    const breakdown = leave?.leaveTypeBreakdown || [];
    const items = Array.isArray(leave?.items) ? leave.items : [];
    const byType = new Map();
    items.forEach((r) => {
      const type = String(r.leaveType || r.type || "Leave").trim();
      if (!byType.has(type)) byType.set(type, []);
      byType.get(type).push(r);
    });
    const types = breakdown.length
      ? breakdown.map((r) => String(r.type || "Leave"))
      : ["Annual Leave", "Sick Leave", "Maternity Leave", "Paternity Leave", "Study Leave", "Compassionate Leave", "Unpaid Leave", "Other Leave"];
    const blocks = types.map((type) => {
      const count = breakdown.find((r) => r.type === type)?.count ?? byType.get(type)?.length ?? 0;
      const names = (byType.get(type) || []).slice(0, 8).map((r) =>
        `<div class="moe-leave-name">${String(r.name || "—").replace(/</g, "&lt;")}</div>`
      ).join("");
      return `<div class="moe-leave-type-block">
        <div class="moe-leave-type-head"><strong>${String(type).replace(/</g, "&lt;")}</strong> <span class="moe-leave-count">${Number(count || 0)}</span></div>
        ${names || '<div class="moe-leave-name moe-leave-name--empty">No staff on this leave type</div>'}
      </div>`;
    }).join("");
    return `<div class="moe-leave-toolbar moe-inline-toolbar">
      ${iconBar}
    </div>
    <div class="moe-leave-type-grid">${blocks}</div>
    <div class="moe-member-head" style="color:#74b9ff;margin-top:8px;">Recovery: ${leave?.recoveryPlanModule || "HR Leave Management → Lesson Recovery Plan"}</div>`;
  },

  renderEstablishmentRows(establishment, V, ids = {}) {
    const prefix = ids.prefix || "moe";
    const iconBar = window.IMIS_NATIONAL_PANELS?.renderIconBar
      ? window.IMIS_NATIONAL_PANELS.renderIconBar(prefix, "establishment", 'class="moe-icon-bar moe-icon-bar--sm"')
      : "";
    const rows = (establishment?.rows || []).filter((r) => Number(r.total || 0) > 0);
    if (!rows.length) {
      return `${iconBar}<div class="imis-loading">No establishment data — register teachers with level/category in Teacher Bio Data</div>`;
    }
    const body = rows.map((r) =>
      V.statRow(String(r.level || "").toUpperCase(), `♂ ${r.male} · ♀ ${r.female} · Total ${r.total}`, "#d4a8ff")
    ).join("");
    return `<div class="moe-panel-toolbar moe-inline-toolbar">${iconBar}</div>${body}`;
  },

  _gradeSortKey(grade = "") {
    const g = String(grade || "").toLowerCase();
    const m = g.match(/(\d+)/);
    if (/pp\s*1|pre.?primary\s*1/.test(g)) return 0.5;
    if (/pp\s*2|pre.?primary\s*2/.test(g)) return 1.5;
    if (/play|nursery|pre/.test(g)) return 0;
    if (m) return Number(m[1]);
    if (/grade\s*1|class\s*1/.test(g)) return 1;
    return 99;
  },

  renderGradeStreamGrid(grid) {
    if (!grid || !grid.length) {
      return '<div class="imis-loading">No enrollment data for selected scope</div>';
    }
    const byGrade = {};
    grid.forEach((row) => {
      const grade = row.grade || "Unassigned";
      if (!byGrade[grade]) byGrade[grade] = { streams: [], total: 0, male: 0, female: 0 };
      byGrade[grade].streams.push(row);
      byGrade[grade].total += Number(row.total || 0);
      byGrade[grade].male += Number(row.male || 0);
      byGrade[grade].female += Number(row.female || 0);
    });
    const grades = Object.keys(byGrade).sort((a, b) => this._gradeSortKey(a) - this._gradeSortKey(b) || a.localeCompare(b));
    const cols = grades.map((grade) => {
      const g = byGrade[grade];
      const streamRows = g.streams
        .sort((a, b) => String(a.stream).localeCompare(String(b.stream)))
        .map((s) => {
          const streamLabel = s.stream && s.stream !== "—" ? s.stream : "Main";
          return `<div class="moe-h-cell moe-h-stream">
            <div class="moe-h-stream-name">${String(streamLabel).replace(/</g, "&lt;")}</div>
            <div class="moe-h-num">${Number(s.total || 0).toLocaleString()}</div>
            <div class="moe-h-sub">♂ ${Number(s.male || 0).toLocaleString()} · ♀ ${Number(s.female || 0).toLocaleString()}</div>
          </div>`;
        }).join("");
      return `<div class="moe-h-col"><div class="moe-h-grade">${String(grade).replace(/</g, "&lt;")}</div>${streamRows}<div class="moe-h-total">Total ${g.total.toLocaleString()}</div></div>`;
    }).join("");
    return `<div class="moe-h-grid">${cols}</div>`;
  },

  populateTeacherSelect(teachers, opts = {}) {
    const sel = document.getElementById(opts.selectId || "tsc-teacher-select");
    const note = document.getElementById(opts.noteId || "tsc-teacher-select-note");
    if (!sel) return;
    const current = opts.selectedId ?? null;
    const list = Array.isArray(teachers) ? teachers : [];
    const filtered = opts.relaxTsc
      ? list
      : list.filter((t) => String(t.tscNumber || t.tsc_number || "").trim());
    sel.innerHTML = `<option value="">— Select teacher with TSC number —</option>` +
      filtered.map((t) => {
        const tsc = String(t.tscNumber || t.tsc_number || "").trim();
        const idVal = t.id != null ? String(t.id) : "";
        const label = tsc
          ? `${(t.name || "Teacher").replace(/</g, "&lt;")} · TSC ${tsc.replace(/</g, "&lt;")}`
          : `${(t.name || "Teacher").replace(/</g, "&lt;")} · No TSC #`;
        return `<option value="${idVal}">${label}</option>`;
      }).join("");
    if (note) {
      note.textContent = filtered.length
        ? `${filtered.length} TSC registered teacher(s) with valid TSC numbers.`
        : "No teachers registered — add teachers in Teacher Bio Data / Lesson Allocations";
    }
    if (current && [...sel.options].some((o) => String(o.value) === String(current))) {
      sel.value = String(current);
    }
  },

  bindPanelExports(panel, config = {}) {
    window.IMIS_NATIONAL_PANELS?.bindPanelExports?.(panel, config);
  }
};
