/**
 * Shared institution / academic year / term filters for MoE & TSC national dashboards.
 */
const IMIS_NATIONAL_FILTERS = (() => {
  const PREFIX = {
    moe: 'imis_moe',
    tsc: 'imis_tsc'
  };

  const ACADEMIC_YEAR_START = 2017;
  const ACADEMIC_YEAR_END = 2069;
  const TERM_OPTIONS = ['Term One', 'Term Two', 'Term Three'];
  /** Dashboard operational data exists from 2026/2027 onward only. */
  const DASHBOARD_DATA_MIN_START_YEAR = 2026;

  const academicYearStartYear = (label = '') => {
    const m = String(label || '').trim().match(/^(\d{4})/);
    return m ? Number(m[1]) : null;
  };

  const academicYearHasDashboardData = (academicYear = '') => {
    const start = academicYearStartYear(academicYear);
    if (!start) return true;
    return start >= DASHBOARD_DATA_MIN_START_YEAR;
  };

  const emptyYearMessage = (academicYear, termName, institutionName = '') =>
    `No data available for ${academicYear || 'selected year'}${termName ? `, ${termName}` : ''}${institutionName ? `, ${institutionName}` : ''}. Records in this system begin from 2026/2027.`;

  const getDefaultAcademicYear = () => {
    const ctx = window.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE?.getContext?.()
      || window.IMIS_EXAM_ACADEMIC_CONTEXT
      || window.portalContext || {};
    const fromCtx = String(ctx.academic_year || ctx.academicYear || '').trim();
    if (fromCtx.includes('/') && academicYearHasDashboardData(fromCtx)) return fromCtx;
    return `${DASHBOARD_DATA_MIN_START_YEAR}/${DASHBOARD_DATA_MIN_START_YEAR + 1}`;
  };

  const sanitizeAcademicYear = (year = '') => {
    const label = String(year || '').trim();
    if (label && academicYearHasDashboardData(label)) return label;
    return `${DASHBOARD_DATA_MIN_START_YEAR}/${DASHBOARD_DATA_MIN_START_YEAR + 1}`;
  };

  const normalizeTermLabel = (term) => {
    const t = String(term || '').trim().toLowerCase();
    if (t.includes('three') || t === 'term 3' || t === '3') return 'Term Three';
    if (t.includes('two') || t === 'term 2' || t === '2') return 'Term Two';
    if (t.includes('one') || t === 'term 1' || t === '1') return 'Term One';
    return String(term || 'Term One').trim() || 'Term One';
  };

  const getDefaultTerm = () => {
    const ctx = window.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE?.getContext?.()
      || window.IMIS_EXAM_ACADEMIC_CONTEXT
      || window.portalContext || {};
    return normalizeTermLabel(ctx.term || ctx.term_name || 'Term One');
  };

  const syncFromCalendarContext = () => {
    const ctx = window.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE?.getContext?.()
      || window.IMIS_EXAM_ACADEMIC_CONTEXT || {};
    if (!ctx.academic_year && !ctx.term) return;
    ['moe', 'tsc'].forEach((key) => {
      setFilters(key, {
        academic_year: ctx.academic_year || getDefaultAcademicYear(),
        term_name: normalizeTermLabel(ctx.term || ctx.term_name || getDefaultTerm())
      });
    });
    window.IMIS_DASH_HUB?.invalidate?.();
  };

  const buildAcademicYearOptions = (selected = '') => {
    const safeSelected = sanitizeAcademicYear(selected);
    const years = [];
    for (let start = Math.max(ACADEMIC_YEAR_START, DASHBOARD_DATA_MIN_START_YEAR); start <= ACADEMIC_YEAR_END; start += 1) {
      years.push(`${start}/${start + 1}`);
    }
    return years.map((y) => {
      const sel = y === safeSelected ? ' selected' : '';
      return `<option value="${y}"${sel}>${y}</option>`;
    }).join('');
  };

  const buildTermOptions = (selected = '') => {
    return TERM_OPTIONS.map((t) => {
      const sel = t === selected ? ' selected' : '';
      return `<option value="${t}"${sel}>${t}</option>`;
    }).join('');
  };

  const getFilters = (moduleKey) => {
    const p = PREFIX[moduleKey] || PREFIX.moe;
    const instId = Number(sessionStorage.getItem(`${p}_institution_id`) || 0);
    const storedYear = sessionStorage.getItem(`${p}_academic_year`) || '';
    const academicYear = sanitizeAcademicYear(storedYear || getDefaultAcademicYear());
    if (storedYear && storedYear !== academicYear) {
      sessionStorage.setItem(`${p}_academic_year`, academicYear);
    }
    return {
      institution_id: instId > 0 ? instId : '',
      institution_name: sessionStorage.getItem(`${p}_institution_name`) || '',
      academic_year: academicYear,
      term_name: sessionStorage.getItem(`${p}_term_name`) || getDefaultTerm()
    };
  };

  const setFilters = (moduleKey, partial = {}) => {
    const p = PREFIX[moduleKey] || PREFIX.moe;
    if (partial.institution_id !== undefined) {
      const id = Number(partial.institution_id || 0);
      if (id > 0) {
        sessionStorage.setItem(`${p}_institution_id`, String(id));
        if (partial.institution_name) {
          sessionStorage.setItem(`${p}_institution_name`, partial.institution_name);
        }
      } else {
        sessionStorage.removeItem(`${p}_institution_id`);
        sessionStorage.removeItem(`${p}_institution_name`);
      }
    }
    if (partial.academic_year) {
      sessionStorage.setItem(`${p}_academic_year`, sanitizeAcademicYear(partial.academic_year));
    }
    if (partial.term_name) sessionStorage.setItem(`${p}_term_name`, partial.term_name);
  };

  const apiParams = (moduleKey) => {
    const f = getFilters(moduleKey);
    const params = {
      academic_year: f.academic_year,
      term_name: f.term_name
    };
    if (f.institution_id) params.institution_id = f.institution_id;
    return params;
  };

  const renderPickerBar = (moduleKey, ids) => {
    const f = getFilters(moduleKey);
    const accent = moduleKey === 'tsc' ? '#ffa500' : '#4ecdc4';
    return `
      <div class="imis-ent-picker imis-national-picker" data-module="${moduleKey}">
        <label for="${ids.instSelect}"><i class="fa fa-building"></i> Institution</label>
        <select id="${ids.instSelect}" aria-label="Select institution">
          <option value="">— All institutions (national view) —</option>
        </select>
        <input type="search" id="${ids.instFilter}" placeholder="Filter institutions…" aria-label="Filter institutions" />
        <label for="${ids.yearSelect}"><i class="fa fa-calendar"></i> Academic Year</label>
        <select id="${ids.yearSelect}" aria-label="Select academic year">
          ${buildAcademicYearOptions(f.academic_year)}
        </select>
        <label for="${ids.termSelect}"><i class="fa fa-book"></i> Term</label>
        <select id="${ids.termSelect}" aria-label="Select term">
          ${buildTermOptions(f.term_name)}
        </select>
        <span id="${ids.instCount}" class="imis-pill" style="background:rgba(255,255,255,0.08);color:${accent};">—</span>
      </div>
      <div id="${ids.noData}" class="imis-national-no-data" style="display:none;"></div>
    `;
  };

  const populateInstitutionSelect = async (moduleKey, selectId, filterInputId, countId) => {
    const select = document.getElementById(selectId);
    const countEl = document.getElementById(countId);
    if (!select) return [];
    const query = document.getElementById(filterInputId)?.value?.trim() || '';
    select.innerHTML = '<option value="">Loading institutions…</option>';
    const result = await IMIS_DATA.getInstitutionList(query);
    const items = result?.items || [];
    const selectedId = getFilters(moduleKey).institution_id;
    select.innerHTML = '<option value="">— All institutions (national view) —</option>' +
      items.map((i) => {
        const label = `${i.name || 'Unnamed'}${i.code ? ' (' + i.code + ')' : ''}${i.county ? ' · ' + i.county : ''}`;
        const sel = Number(selectedId) === Number(i.id) ? ' selected' : '';
        return `<option value="${i.id}" data-name="${(i.name || '').replace(/"/g, '&quot;')}"${sel}>${label}</option>`;
      }).join('');
    if (countEl) {
      countEl.textContent = items.length
        ? `${items.length} institution${items.length === 1 ? '' : 's'}`
        : '0 institutions';
    }
    return items;
  };

  const bindPickerEvents = (moduleKey, ids, onChange) => {
    const reload = () => {
      window.IMIS_DASH_HUB?.invalidate?.();
      if (typeof onChange === 'function') void onChange();
    };
    let filterTimer = null;

    document.getElementById(ids.instSelect)?.addEventListener('change', (e) => {
      const id = Number(e.target.value) || 0;
      const opt = e.target.selectedOptions[0];
      setFilters(moduleKey, {
        institution_id: id,
        institution_name: id ? (opt?.dataset?.name || opt?.textContent || '') : ''
      });
      reload();
    });

    document.getElementById(ids.instFilter)?.addEventListener('input', (e) => {
      clearTimeout(filterTimer);
      filterTimer = setTimeout(() => {
        void populateInstitutionSelect(moduleKey, ids.instSelect, ids.instFilter, ids.instCount);
      }, 300);
    });

    document.getElementById(ids.yearSelect)?.addEventListener('change', (e) => {
      setFilters(moduleKey, { academic_year: e.target.value });
      reload();
    });

    document.getElementById(ids.termSelect)?.addEventListener('change', (e) => {
      setFilters(moduleKey, { term_name: e.target.value });
      reload();
    });
  };

  const showNoData = (elementId, message) => {
    const el = document.getElementById(elementId);
    if (!el) return;
    if (!message) {
      el.style.display = 'none';
      el.innerHTML = '';
      return;
    }
    el.style.display = 'block';
    el.innerHTML = `<i class="fa fa-info-circle"></i> ${message}`;
  };

  const syncHeaderLabels = (moduleKey, ids) => {
    const f = getFilters(moduleKey);
    const yearEl = document.getElementById(ids.headerYear);
    const termEl = document.getElementById(ids.headerTerm);
    if (yearEl) yearEl.textContent = f.academic_year || '—';
    if (termEl) termEl.textContent = f.term_name || '—';
  };

  const reloadAllDashboardPanels = () => {
    window.IMIS_DASH_HUB?.invalidate?.();
    if (window.MOE_DASHBOARD?.loadPanels) void MOE_DASHBOARD.loadPanels();
    if (window.TSC_DASHBOARD?.loadPanels) void TSC_DASHBOARD.loadPanels();
    if (window.INSTITUTION_DASHBOARD?.loadMoEPanels) void INSTITUTION_DASHBOARD.loadMoEPanels();
  };

  return {
    TERM_OPTIONS,
    DASHBOARD_DATA_MIN_START_YEAR,
    academicYearStartYear,
    academicYearHasDashboardData,
    emptyYearMessage,
    reloadAllDashboardPanels,
    getFilters,
    setFilters,
    apiParams,
    renderPickerBar,
    populateInstitutionSelect,
    bindPickerEvents,
    showNoData,
    syncHeaderLabels,
    getDefaultAcademicYear,
    getDefaultTerm,
    normalizeTermLabel,
    sanitizeAcademicYear,
    syncFromCalendarContext
  };
})();

if (typeof window !== 'undefined') {
  IMIS_NATIONAL_FILTERS.syncFromCalendarContext?.();
  window.IMIS_EXAM_EVENT_BUS?.subscribe?.('EXAM_CONTEXT_CHANGED', () => {
    IMIS_NATIONAL_FILTERS.syncFromCalendarContext?.();
    IMIS_NATIONAL_FILTERS.reloadAllDashboardPanels?.();
  });
  window.addEventListener('imis-calendar-saved', () => {
    IMIS_NATIONAL_FILTERS.syncFromCalendarContext?.();
    IMIS_NATIONAL_FILTERS.reloadAllDashboardPanels?.();
  });
}
