/**
 * Shared national/institution dashboard panels — BoM/PA, finance, discipline, assets, learners register.
 * All dashboards read the same APIs via IMIS_DASH_HUB.loadNationalPanels().
 */
const IMIS_NATIONAL_PANELS = (() => {
  const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

  function normalizeTermLabel(term) {
    const t = String(term || '').trim().toLowerCase();
    if (t.includes('three') || t === 'term 3' || t === '3') return 'Term Three';
    if (t.includes('two') || t === 'term 2' || t === '2') return 'Term Two';
    if (t.includes('one') || t === 'term 1' || t === '1') return 'Term One';
    return String(term || 'Term One').trim() || 'Term One';
  }

  function normalizeTermForCapitation(term) {
    const n = normalizeTermLabel(term);
    if (n === 'Term Three') return 'Term 3';
    if (n === 'Term Two') return 'Term 2';
    return 'Term 1';
  }

  function getCalendarContext() {
    const ctx = window.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE?.getContext?.()
      || window.IMIS_EXAM_ACADEMIC_CONTEXT || {};
    const saved = ctx.calendar_applied === true
      || sessionStorage.getItem('imis_calendar_saved') === '1';
    return {
      academic_year: ctx.academic_year
        || IMIS_NATIONAL_FILTERS?.getDefaultAcademicYear?.()
        || `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`,
      term_name: normalizeTermLabel(ctx.term || ctx.term_name || IMIS_NATIONAL_FILTERS?.getDefaultTerm?.() || 'Term One'),
      week: ctx.week || '',
      day: ctx.day || '',
      saved
    };
  }

  function savedCalendarBanner(prefix) {
    const cal = getCalendarContext();
    if (!cal.saved) return '';
    return `<div class="moe-cal-saved-banner" id="${prefix}-cal-sync-note"><i class="fa fa-check-circle"></i> Saved successfully — synced with academic calendar (${esc(cal.academic_year)} · ${esc(cal.term_name)})</div>`;
  }

  function actorRole() {
    const raw = window.portalContext?.role || sessionStorage.getItem('imis_role') || document.body?.dataset?.role || '';
    return String(raw).toUpperCase().replace(/\s+/g, '_');
  }

  function canUploadInstitutionAssets() {
    const r = actorRole();
    return [
      'SUPER_SYSTEM_DEVELOPER', 'SYSTEM_DEVELOPER', 'ADMIN',
      'HEAD_OF_INSTITUTION', 'HEAD_OF_INSTITUTION_2', 'ICT_MANAGER'
    ].includes(r);
  }

  function isMinistryOversightRole() {
    return ['MOD', 'TSC'].includes(actorRole());
  }

  function resolveInstitutionId(prefix) {
    if (prefix.startsWith('inst')) {
      return Number(sessionStorage.getItem('imis_institution_id') || window.portalContext?.institution_id || 0);
    }
    const portalKey = prefix.startsWith('tsc') ? 'tsc' : 'moe';
    return IMIS_NATIONAL_FILTERS?.getFilters?.(portalKey)?.institution_id
      || Number(window.dashboardSummaryInstitutionId || window.dashboardInstitutionOverride || 0)
      || Number(sessionStorage.getItem('imis_ssd_institution_id') || sessionStorage.getItem('imis_institution_id') || 0);
  }

  function authToken() {
    if (typeof window.getDashboardAuthToken === 'function') {
      const t = window.getDashboardAuthToken();
      if (t) return t;
    }
    return localStorage.getItem('token')
      || sessionStorage.getItem('imis_token')
      || localStorage.getItem('imis_token') || '';
  }

  async function fetchAuthBlob(path) {
    const token = authToken();
    if (!token) throw new Error('Authentication token is required.');
    let scopedPath = path;
    if (!/[?&]institution_id=/.test(path)) {
      const instId = Number(
        path.includes('moe') || path.includes('tsc')
          ? resolveInstitutionId(path.includes('tsc') ? 'tsc' : 'moe')
          : resolveInstitutionId('inst')
      );
      if (instId > 0) {
        scopedPath = `${path}${path.includes('?') ? '&' : '?'}institution_id=${instId}`;
      }
    }
    const res = await fetch(scopedPath, {
      credentials: 'same-origin',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/pdf, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/octet-stream, */*'
      }
    });
    if (!res.ok) {
      let msg = 'Export failed';
      try {
        const err = await res.json();
        msg = err.error || err.message || msg;
      } catch (_) {
        const raw = await res.text().catch(() => '');
        if (raw) msg = raw.slice(0, 200);
      }
      throw new Error(msg);
    }
    return res.blob();
  }

  async function openAuthView(path) {
    const blob = await fetchAuthBlob(path);
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  }

  async function printAuthView(path) {
    const blob = await fetchAuthBlob(path);
    const url = URL.createObjectURL(blob);
    const w = window.open(url, '_blank', 'noopener,noreferrer');
    if (w) {
      w.addEventListener('load', () => { try { w.print(); } catch (_) { /* ignore */ } });
    }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  }

  async function downloadAuthUrl(path, filename) {
    if (typeof window.downloadWithAuth === 'function') {
      await window.downloadWithAuth(path, filename);
      return;
    }
    const blob = await fetchAuthBlob(path);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function renderIconBar(prefix, kind, extra = '') {
    return `<div class="moe-icon-bar" data-export-prefix="${esc(prefix)}" data-export-kind="${esc(kind)}" ${extra}>
      <button type="button" class="moe-icon-btn" data-panel-action="view" title="View"><i class="fa fa-eye"></i></button>
      <button type="button" class="moe-icon-btn" data-panel-action="print" title="Print"><i class="fa fa-print"></i></button>
      <button type="button" class="moe-icon-btn" data-panel-action="download" title="Download"><i class="fa fa-download"></i></button>
    </div>`;
  }

  function buildExportPath(kind, prefix, params = {}) {
    const instId = params.institution_id || resolveInstitutionId(prefix);
    const cal = getCalendarContext();
    const qs = new URLSearchParams();
    if (instId) qs.set('institution_id', String(instId));
    if (params.academic_year || cal.academic_year) qs.set('academic_year', params.academic_year || cal.academic_year);
    if (params.term_name || cal.term_name) qs.set('term_name', params.term_name || cal.term_name);
    if (params.grade || params.grade_form) {
      qs.set('grade_form', params.grade_form || params.grade);
      qs.set('grade', params.grade_form || params.grade);
      qs.set('scope', params.scope || (params.stream ? 'stream' : 'gradeform'));
    }
    if (params.stream) qs.set('stream', params.stream);
    if (params.register_type) qs.set('register_type', params.register_type);
    if (params.format) qs.set('format', params.format);
    const map = {
      bom: '/api/moe/dashboard/export/bom/pdf',
      discipline: '/api/moe/dashboard/export/discipline/pdf',
      'daily-register': '/api/moe/dashboard/export/daily-register/pdf',
      'learners-register': params.format === 'excel'
        ? '/api/admission/learners/export/excel'
        : '/api/admission/learners/export/pdf',
      'inst-register': '/api/moe/dashboard/export/inst-register/pdf',
      leave: '/api/moe/dashboard/export/leave/pdf',
      establishment: '/api/moe/dashboard/export/establishment/pdf',
      'la-ratio': '/api/moe/dashboard/export/la-ratio/pdf',
      teachers: '/api/moe/dashboard/export/teachers/pdf'
    };
    const base = map[kind] || `/api/moe/dashboard/export/${kind}/pdf`;
    return `${base}?${qs.toString()}`;
  }

  function bindPanelExports(panel, config = {}) {
    const prefix = config.prefix || 'moe';
    const kind = config.kind || '';
    panel?.querySelectorAll('[data-panel-action]').forEach((btn) => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', async () => {
        const bar = btn.closest('[data-export-kind]');
        const exportKind = bar?.getAttribute('data-export-kind') || kind;
        const exportPrefix = bar?.getAttribute('data-export-prefix') || prefix;
        const action = btn.getAttribute('data-panel-action');
        try {
          const params = { ...config.params };
          if (exportKind === 'learners-register') {
            params.academic_year = document.getElementById(`${exportPrefix}-lr-year`)?.value?.trim() || params.academic_year;
            params.term_name = document.getElementById(`${exportPrefix}-lr-term`)?.value?.trim() || params.term_name;
            const gradeVal = document.getElementById(`${exportPrefix}-lr-grade`)?.value?.trim() || '';
            const streamVal = document.getElementById(`${exportPrefix}-lr-stream`)?.value?.trim() || '';
            params.grade = gradeVal;
            params.grade_form = gradeVal;
            params.stream = streamVal;
            params.scope = gradeVal ? (streamVal ? 'stream' : 'gradeform') : 'whole';
          }
          if (exportKind === 'daily-register') {
            params.grade = document.getElementById(`${exportPrefix}-dr-grade`)?.value?.trim() || '';
            params.stream = document.getElementById(`${exportPrefix}-dr-stream`)?.value?.trim() || '';
          }
          const pdfPath = buildExportPath(exportKind, exportPrefix, params);
          if (action === 'view') {
            await openAuthView(pdfPath);
            return;
          }
          if (action === 'print') {
            await printAuthView(`${pdfPath}${pdfPath.includes('?') ? '&' : '?'}print=1`);
            return;
          }
          if (action === 'download') {
            const ext = exportKind === 'learners-register' && config.downloadFormat === 'excel' ? 'xlsx' : 'pdf';
            if (exportKind === 'learners-register' && config.downloadFormat === 'excel') {
              await downloadAuthUrl(buildExportPath(exportKind, exportPrefix, { ...params, format: 'excel' }), 'learners-register.xlsx');
            } else {
              await downloadAuthUrl(pdfPath, `${exportKind}.${ext}`);
            }
          }
        } catch (err) {
          alert(err.message || 'Export failed.');
        }
      });
    });
  }

  function memberTable(list, emptyLabel) {
    if (!list.length) {
      return `<div class="imis-loading" style="padding:8px 0;">${esc(emptyLabel)}</div>`;
    }
    const body = list.map((m) => `<tr>
      <td>${esc(m.name)}</td>
      <td>${esc(m.position || m.role || '—')}</td>
      <td>${esc(m.phone || '—')}</td>
    </tr>`).join('');
    return `<div class="moe-table-wrap"><table class="moe-data-table moe-bom-pa-table">
      <thead><tr><th>Name</th><th>Position</th><th>Mobile Number</th></tr></thead>
      <tbody>${body}</tbody>
    </table></div>`;
  }

  /** Source: GET /api/moe/dashboard/bom-compliance */
  function renderBomPaMembers(bom, ids = {}) {
    if (!bom) return '<div class="imis-loading">No BoM / PA data</div>';
    const prefix = ids.prefix || 'moe';
    const bomList = (bom.bomMemberList || []).slice(0, 100).map((m) => ({
      name: m.name,
      position: m.role || m.position,
      phone: m.phone
    }));
    const paList = (bom.paMemberList || []).slice(0, 100).map((m) => ({
      name: m.name,
      position: m.role || m.position,
      phone: m.phone
    }));
    return `<div class="moe-panel-toolbar">${renderIconBar(prefix, 'bom')}</div>
    <div class="moe-bom-pa-split">
      <div class="moe-bom-pa-box">
        <div class="moe-member-head" style="color:#f5d060;">BoM Members (${bomList.length})</div>
        ${memberTable(bomList, 'No BoM members registered')}
      </div>
      <div class="moe-bom-pa-box">
        <div class="moe-member-head" style="color:#6ee89a;">PA Members (${paList.length})</div>
        ${memberTable(paList, 'No PA members registered')}
      </div>
    </div>`;
  }

  function offenceSeverityColor(severity, count) {
    if (Number(count) > 0) {
      const s = String(severity || '').toLowerCase();
      if (s.includes('critical') || s.includes('severe') || s.includes('high')) return '#ff4040';
      if (s.includes('medium') || s.includes('moderate')) return '#ffbb45';
      return '#ff7070';
    }
    const s = String(severity || '').toLowerCase();
    if (s.includes('critical') || s.includes('severe') || s.includes('high')) return '#8a4545';
    if (s.includes('medium') || s.includes('moderate')) return '#8a7040';
    return '#6ee89a';
  }

  /** Source: GET /api/moe/dashboard/discipline */
  function renderDisciplineOffences(data, filters = {}, ids = {}) {
    const prefix = ids.prefix || 'moe';
    const summary = Array.isArray(data?.offenceSummary) ? data.offenceSummary : [];
    if (!summary.length) {
      const msg = filters.institution_id
        ? 'No offence catalogue loaded for this institution.'
        : 'Select an institution to view misconduct offences.';
      return `<div class="imis-loading">${esc(msg)}</div>`;
    }
    const rows = summary.map((item) => {
      const color = offenceSeverityColor(item.severity, item.count);
      return `<tr>
        <td>${esc(item.offence_name)}</td>
        <td style="text-align:center;color:${color};font-size:9px;">${esc(item.severity || '—')}</td>
        <td style="text-align:right;font-weight:700;color:${color};">${Number(item.count || 0).toLocaleString()}</td>
      </tr>`;
    }).join('');
    return `<div class="moe-panel-toolbar">${renderIconBar(prefix, 'discipline')}</div>
    <div class="moe-table-wrap"><table class="moe-data-table moe-offence-table">
      <thead><tr><th>Offence</th><th style="text-align:center;">Severity</th><th style="text-align:right;">Cases</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <p class="moe-source-note">Source: Misconduct Register — counts update when offences are recorded.</p>`;
  }

  /** Source: GET /api/moe/dashboard/finance-records (finance_session_sync) */
  function renderFinanceRecords(data, filters = {}, ids = {}) {
    const prefix = ids.prefix || 'moe';
    const cal = getCalendarContext();
    const year = esc(data?.academic_year_label || filters.academic_year || cal.academic_year || '—');
    const term = esc(data?.term_name || filters.term_name || cal.term_name || '—');
    const capitation = Number(data?.capitation_received || 0);
    const accounts = Array.isArray(data?.accounts) ? data.accounts : [];
    const accountBlocks = accounts.length
      ? accounts.map((acct) => {
          const rows = (acct.items || []).map((vh) => `<tr>
            <td>${esc(acct.account_label)}</td>
            <td style="text-align:center;">${esc(String(vh.sno || ''))}</td>
            <td>${esc(vh.label || vh.name)}</td>
            <td style="text-align:right;">${vh.amount != null && Number(vh.amount) ? `KES ${Number(vh.amount).toLocaleString()}` : '—'}</td>
          </tr>`).join('');
          const total = Number(acct.total || 0);
          return `<div class="moe-cap-account-block">
            <h5>${esc(acct.account_label)}</h5>
            ${acct.description ? `<p class="moe-source-note">${esc(acct.description)}</p>` : ''}
            <div class="moe-table-wrap"><table class="moe-data-table moe-data-table--dark">
              <thead><tr><th>Account</th><th>S/No.</th><th>Item Description</th><th style="text-align:right;">Disbursed to School (KES)</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="4" class="moe-empty-cell">No vote heads configured.</td></tr>'}</tbody>
              <tfoot><tr><th colspan="3" style="text-align:right;">Account Total</th><th style="text-align:right;">${total ? `KES ${total.toLocaleString()}` : '—'}</th></tr></tfoot>
            </table></div>
          </div>`;
        }).join('')
      : '<p class="moe-empty-cell">Capitation vote head template not loaded.</p>';
    const enterNote = canUploadInstitutionAssets()
      ? `<button type="button" class="moe-asset-btn" data-finance-enter="1" title="Open Capitation Upload"><i class="fa fa-pen"></i> Enter / Upload Capitation</button>`
      : `<span class="moe-source-note">Read-only — institutions enter capitation via Finance &amp; Procurement → Capitation Upload.</span>`;
    return `<div class="moe-finance-panel">
      ${savedCalendarBanner(prefix)}
      <div class="moe-finance-summary">
        <div><span class="stat-label">Academic Year</span><strong>${year}</strong></div>
        <div><span class="stat-label">Term</span><strong>${term}</strong></div>
        <div><span class="stat-label">Total Capitation Received</span><strong style="color:#6ee89a;">KES ${capitation.toLocaleString()}</strong></div>
      </div>
      ${accountBlocks}
      <div class="moe-asset-actions">${enterNote}</div>
      <p class="moe-source-note">MoE FDJSE capitation — Tuition, Operations &amp; Infrastructure accounts · Disbursed to schools only.</p>
    </div>`;
  }

  function bindFinanceEnter(panel) {
    panel?.querySelector('[data-finance-enter]')?.addEventListener('click', () => {
      if (typeof window.openModule === 'function') {
        void window.openModule('finance-capitation-upload');
      }
    });
  }

  function termSelected(current, option) {
    return normalizeTermLabel(current) === normalizeTermLabel(option) ? 'selected' : '';
  }

  /** Source: learners table via /api/admission/learners/export/* */
  function renderLearnersMasterRegister(ids = {}, filters = {}) {
    const prefix = ids.prefix || 'moe';
    const cal = getCalendarContext();
    const year = esc(filters.academic_year || cal.academic_year || '');
    const term = normalizeTermLabel(filters.term_name || filters.term || cal.term_name);
    const grades = ['Full Register', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9'];
    const gradeOptions = grades.map((g) => `<option value="${esc(g === 'Full Register' ? '' : g)}">${esc(g)}</option>`).join('');
    return `<div class="moe-learners-register-panel" id="${prefix}-learners-register-panel">
      <div class="moe-finance-summary">
        <label class="stat-label" for="${prefix}-lr-year">Academic Year</label>
        <input id="${prefix}-lr-year" class="imis-select" style="max-width:140px;" value="${year}" placeholder="2026/2027" />
        <label class="stat-label" for="${prefix}-lr-term">Term</label>
        <select id="${prefix}-lr-term" class="imis-select" style="max-width:140px;">
          <option ${termSelected(term, 'Term One')}>Term One</option>
          <option ${termSelected(term, 'Term Two')}>Term Two</option>
          <option ${termSelected(term, 'Term Three')}>Term Three</option>
        </select>
        <label class="stat-label" for="${prefix}-lr-grade">Grade</label>
        <select id="${prefix}-lr-grade" class="imis-select" style="max-width:160px;">${gradeOptions}</select>
        <label class="stat-label" for="${prefix}-lr-stream">Stream</label>
        <select id="${prefix}-lr-stream" class="imis-select" style="max-width:140px;"><option value="">All</option></select>
      </div>
      <div id="${prefix}-lr-status" class="moe-source-note" style="margin:6px 0;">Select filters then View, Print or Download.</div>
      <div class="moe-icon-bar" style="margin-top:8px;" data-export-prefix="${prefix}" data-export-kind="learners-register">
        <button type="button" class="moe-icon-btn" data-panel-action="view" title="View"><i class="fa fa-eye"></i></button>
        <button type="button" class="moe-icon-btn" data-panel-action="print" title="Print"><i class="fa fa-print"></i></button>
        <button type="button" class="moe-icon-btn" data-lr-dl="pdf" title="Download PDF"><i class="fa fa-file-pdf"></i></button>
        <button type="button" class="moe-icon-btn" data-lr-dl="excel" title="Download Excel"><i class="fa fa-file-excel"></i></button>
      </div>
      <p class="moe-source-note">Exports show selected grade/stream in the document header. Empty filters return the full institution register.</p>
    </div>`;
  }

  function buildLearnersRegisterUrl(prefix, format) {
    const year = document.getElementById(`${prefix}-lr-year`)?.value?.trim() || '';
    const term = document.getElementById(`${prefix}-lr-term`)?.value?.trim() || getCalendarContext().term_name;
    const grade = document.getElementById(`${prefix}-lr-grade`)?.value?.trim() || '';
    const stream = document.getElementById(`${prefix}-lr-stream`)?.value?.trim() || '';
    const instId = resolveInstitutionId(prefix);
    const params = new URLSearchParams();
    if (year) params.set('academic_year', year);
    if (term) params.set('term', term);
    if (grade) {
      params.set('grade_form', grade);
      params.set('grade', grade);
      params.set('scope', stream ? 'stream' : 'gradeform');
    }
    if (stream) params.set('stream', stream);
    if (instId) params.set('institution_id', String(instId));
    const base = format === 'excel'
      ? '/api/admission/learners/export/excel'
      : '/api/admission/learners/export/pdf';
    return `${base}?${params.toString()}`;
  }

  async function refreshLearnersRegisterStreams(prefix) {
    const grade = document.getElementById(`${prefix}-lr-grade`)?.value?.trim() || '';
    const streamEl = document.getElementById(`${prefix}-lr-stream`);
    if (!streamEl) return;
    streamEl.innerHTML = '<option value="">All</option>';
    if (!grade) return;
    const instId = resolveInstitutionId(prefix);
    try {
      const qs = new URLSearchParams({ grade });
      if (instId) qs.set('institution_id', String(instId));
      const payload = await (typeof request === 'function' ? request(`/api/institutions/streams?${qs}`) : fetch(`/api/institutions/streams?${qs}`).then((r) => r.json()));
      const streams = Array.isArray(payload?.streams) ? payload.streams : [];
      streams.forEach((row) => {
        const name = String(row?.stream_name || row?.stream || '').trim();
        if (!name) return;
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        streamEl.appendChild(opt);
      });
    } catch (_) {
      /* no streams */
    }
  }

  async function previewLearnersRegister(prefix) {
    const statusEl = document.getElementById(`${prefix}-lr-status`);
    const instId = resolveInstitutionId(prefix);
    if (!instId) {
      if (statusEl) statusEl.textContent = 'Select an institution to preview learner counts.';
      return;
    }
    const url = buildLearnersRegisterUrl(prefix, 'pdf').replace('/export/pdf', '/register-count');
    try {
      const data = await (typeof request === 'function' ? request(url) : fetch(url).then((r) => r.json()));
      const grade = document.getElementById(`${prefix}-lr-grade`)?.value?.trim() || 'All grades';
      const stream = document.getElementById(`${prefix}-lr-stream`)?.value?.trim() || '';
      const count = Number(data?.count || 0);
      if (statusEl) {
        statusEl.textContent = count
          ? `${count.toLocaleString()} learner(s) — ${grade}${stream ? ` · Stream ${stream}` : ''}`
          : `No learners found for ${grade}${stream ? ` · Stream ${stream}` : ''} in this institution.`;
      }
    } catch (_) {
      if (statusEl) statusEl.textContent = 'Could not preview register count.';
    }
  }

  function bindLearnersRegister(panel) {
    const prefix = panel?.querySelector('[data-export-prefix]')?.getAttribute('data-export-prefix') || 'moe';
    bindPanelExports(panel, { prefix, kind: 'learners-register' });
    panel?.querySelector(`#${prefix}-lr-grade`)?.addEventListener('change', () => {
      void refreshLearnersRegisterStreams(prefix);
      void previewLearnersRegister(prefix);
    });
    panel?.querySelector(`#${prefix}-lr-stream`)?.addEventListener('change', () => void previewLearnersRegister(prefix));
    panel?.querySelector(`#${prefix}-lr-year`)?.addEventListener('change', () => void previewLearnersRegister(prefix));
    panel?.querySelector(`#${prefix}-lr-term`)?.addEventListener('change', () => void previewLearnersRegister(prefix));
    void refreshLearnersRegisterStreams(prefix);
    void previewLearnersRegister(prefix);
    panel?.querySelectorAll('[data-lr-dl]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const fmt = btn.getAttribute('data-lr-dl');
        try {
          await downloadAuthUrl(buildLearnersRegisterUrl(prefix, fmt), fmt === 'excel' ? 'learners-register.xlsx' : 'learners-register.pdf');
        } catch (err) {
          alert(err.message || 'Download failed.');
        }
      });
    });
  }

  function renderRegisterDocActions(prefix, registerType, doc) {
    const hasDoc = doc && doc.id;
    if (!hasDoc) {
      return `<div class="moe-icon-bar moe-icon-bar--muted" title="No upload yet">
        <span class="moe-icon-btn moe-icon-btn--disabled"><i class="fa fa-eye"></i></span>
        <span class="moe-icon-btn moe-icon-btn--disabled"><i class="fa fa-print"></i></span>
        <span class="moe-icon-btn moe-icon-btn--disabled"><i class="fa fa-download"></i></span>
      </div>`;
    }
    return `<div class="moe-icon-bar" data-export-prefix="${esc(prefix)}" data-export-kind="inst-register" data-register-type="${esc(registerType)}">
      <button type="button" class="moe-icon-btn" data-reg-action="view" data-reg-id="${doc.id}" title="View"><i class="fa fa-eye"></i></button>
      <button type="button" class="moe-icon-btn" data-reg-action="print" data-reg-id="${doc.id}" title="Print"><i class="fa fa-print"></i></button>
      <button type="button" class="moe-icon-btn" data-reg-action="download" data-reg-id="${doc.id}" title="Download"><i class="fa fa-download"></i></button>
    </div>`;
  }

  /** Source: GET /api/moe/dashboard/assets */
  function renderInstitutionAssets(data, options = {}) {
    const prefix = options.prefix || 'moe';
    const instId = options.institutionId || resolveInstitutionId(prefix);
    const showUpload = options.showUpload != null ? options.showUpload : (canUploadInstitutionAssets() && !isMinistryOversightRole());
    const plan = data?.strategicPlan;
    const planPath = plan?.downloadUrl
      ? `${plan.downloadUrl}${plan.downloadUrl.includes('?') ? '&' : '?'}inline=1`
      : '';
    const planIcons = plan?.downloadUrl
      ? `<div class="moe-icon-bar" data-export-prefix="${prefix}" data-export-kind="strategic-plan" data-plan-url="${esc(plan.downloadUrl)}">
           <button type="button" class="moe-icon-btn" data-plan-action="view" title="View"><i class="fa fa-eye"></i></button>
           <button type="button" class="moe-icon-btn" data-plan-action="print" title="Print"><i class="fa fa-print"></i></button>
           <button type="button" class="moe-icon-btn" data-plan-action="download" title="Download"><i class="fa fa-download"></i></button>
         </div>`
      : `<div class="moe-icon-bar moe-icon-bar--muted"><span class="moe-icon-btn moe-icon-btn--disabled"><i class="fa fa-eye"></i></span><span class="moe-icon-btn moe-icon-btn--disabled"><i class="fa fa-print"></i></span><span class="moe-icon-btn moe-icon-btn--disabled"><i class="fa fa-download"></i></span></div>`;
    const uploadInput = showUpload && instId
      ? `<label class="moe-asset-btn" style="cursor:pointer;margin:0;">
           <i class="fa fa-upload"></i> Upload
           <input type="file" id="moe-strategic-upload" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg" style="display:none;">
         </label>`
      : '';
    const planHtml = `<div class="moe-asset-plan-box">
      <div class="moe-asset-item-head"><strong style="color:#f5d060;">Strategic Plan</strong> ${uploadInput}</div>
      ${planIcons}
      ${plan ? `<div class="moe-h-sub">Uploaded: ${esc(plan.fileName)} · ${esc(String(plan.uploadedAt || '').slice(0, 10))}</div>` : '<div class="moe-h-sub">No strategic plan uploaded</div>'}
      <div id="moe-strategic-status" style="font-size:10px;margin-top:4px;"></div>
    </div>`;

    const registerTypes = Array.isArray(data?.registerTypes) ? data.registerTypes : [];
    const registerBlocks = registerTypes.map((rt) => `<div class="moe-asset-item-box">
      <div class="moe-asset-item-head"><strong>${esc(rt.label || rt.register_type)}</strong>
        <span class="moe-h-sub">${Number(rt.count || 0) > 0 ? `${rt.count} file(s)` : '0 uploaded'}</span></div>
      ${renderRegisterDocActions(prefix, rt.label || rt.register_type, rt.latest)}
    </div>`).join('');

    const rows = Array.isArray(data?.rows) ? data.rows : [];
    const assetBlocks = rows.map((r) => {
      const detail = encodeURIComponent(JSON.stringify(r));
      return `<div class="moe-asset-item-box">
        <div class="moe-asset-item-head"><strong>${esc(r.name || 'Asset')}</strong> <span class="moe-h-sub">${esc(r.category || '')}</span></div>
        <div class="moe-h-sub">${esc(r.location || '—')} · Qty ${r.qty_available != null ? Number(r.qty_available).toLocaleString() : '—'}</div>
        <div class="moe-icon-bar" data-asset-detail="${detail}">
          <button type="button" class="moe-icon-btn" data-asset-view="1" title="View"><i class="fa fa-eye"></i></button>
          <button type="button" class="moe-icon-btn" data-asset-print="1" title="Print"><i class="fa fa-print"></i></button>
          <button type="button" class="moe-icon-btn" data-asset-download-row="1" title="Download"><i class="fa fa-download"></i></button>
        </div>
      </div>`;
    }).join('');

    if (!registerBlocks && !assetBlocks && !plan) {
      return `${planHtml}<div class="imis-loading">${esc(data?.message || 'No assets registered.')}</div>`;
    }

    return `${planHtml}
      ${registerBlocks ? `<div class="moe-member-head" style="color:#ffbb45;margin:8px 0 4px;">Institution Register &amp; Records</div><div class="moe-asset-list">${registerBlocks}</div>` : ''}
      ${assetBlocks ? `<div class="moe-member-head" style="color:#ffbb45;margin:8px 0 4px;">Lab &amp; ICT Assets</div><div class="moe-asset-list">${assetBlocks}</div>` : ''}`;
  }

  function renderDailyRegisterToolbar(prefix, attData = {}) {
    const grades = ['Full Register', 'All Grades', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9'];
    const streams = ['All Streams', 'Main'];
    const attRows = attData?.rows || [];
    attRows.forEach((r) => {
      const s = r.stream && r.stream !== '—' ? r.stream : null;
      if (s && !streams.includes(s)) streams.push(s);
    });
    const gradeOpts = grades.map((g) => `<option value="${esc(g === 'Full Register' || g === 'All Grades' ? '' : g)}">${esc(g)}</option>`).join('');
    const streamOpts = streams.map((s) => `<option value="${esc(s === 'All Streams' ? '' : s)}">${esc(s)}</option>`).join('');
    return `<div class="moe-daily-register-toolbar" id="${prefix}-daily-register-toolbar">
      <label class="stat-label" for="${prefix}-dr-grade">Grade</label>
      <select id="${prefix}-dr-grade" class="imis-select" style="max-width:130px;">${gradeOpts}</select>
      <label class="stat-label" for="${prefix}-dr-stream">Stream</label>
      <select id="${prefix}-dr-stream" class="imis-select" style="max-width:120px;">${streamOpts}</select>
      ${renderIconBar(prefix, 'daily-register')}
    </div>`;
  }

  async function uploadStrategicPlan(inputEl, panel, options = {}) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    const instId = options.institutionId || resolveInstitutionId('moe');
    if (!instId) {
      alert('Select an institution before uploading.');
      return;
    }
    const statusEl = panel?.querySelector('#moe-strategic-status') || document.getElementById('moe-strategic-status');
    if (statusEl) statusEl.textContent = 'Uploading…';
    const token = authToken();
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('institution_id', String(instId));
      const res = await fetch('/api/moe/dashboard/strategic-plan/upload', {
        method: 'POST',
        credentials: 'same-origin',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || data.error || 'Upload failed');
      if (statusEl) statusEl.textContent = data.message || 'Uploaded successfully.';
      if (typeof options.onUploaded === 'function') await options.onUploaded();
    } catch (err) {
      if (statusEl) statusEl.textContent = '';
      alert(err.message || 'Upload failed');
    } finally {
      if (inputEl) inputEl.value = '';
    }
  }

  function bindStrategicUpload(panel, options = {}) {
    const input = panel?.querySelector('#moe-strategic-upload');
    if (!input || input.dataset.bound) return;
    input.dataset.bound = '1';
    input.addEventListener('change', () => {
      void uploadStrategicPlan(input, panel, options);
    });
  }

  function bindAssetRowActions(panel) {
    panel?.querySelectorAll('[data-plan-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const bar = btn.closest('[data-plan-url]');
        const url = bar?.getAttribute('data-plan-url');
        if (!url) return;
        const action = btn.getAttribute('data-plan-action');
        try {
          if (action === 'view') await openAuthView(url);
          else if (action === 'print') await printAuthView(`${url}${url.includes('?') ? '&' : '?'}print=1`);
          else if (action === 'download') await downloadAuthUrl(url, 'strategic-plan.pdf');
        } catch (err) {
          alert(err.message || 'Action failed.');
        }
      });
    });
    panel?.querySelectorAll('[data-reg-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const bar = btn.closest('[data-register-type]');
        const regType = bar?.getAttribute('data-register-type') || '';
        const instId = resolveInstitutionId(bar?.getAttribute('data-export-prefix') || 'moe');
        const action = btn.getAttribute('data-reg-action');
        const path = `/api/moe/dashboard/export/inst-register/pdf?institution_id=${instId}&register_type=${encodeURIComponent(regType)}`;
        try {
          if (action === 'view') await openAuthView(path);
          else if (action === 'print') await printAuthView(`${path}&print=1`);
          else await downloadAuthUrl(path, 'institution-register.pdf');
        } catch (err) {
          alert(err.message || 'Register export failed.');
        }
      });
    });
    panel?.querySelectorAll('[data-asset-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        try {
          const row = JSON.parse(decodeURIComponent(btn.closest('[data-asset-detail]')?.getAttribute('data-asset-detail') || '{}'));
          const w = window.open('', '_blank', 'noopener,noreferrer,width=720,height=640');
          if (!w) return;
          w.document.write(`<html><head><title>Asset</title><style>body{font-family:sans-serif;padding:16px;background:#1a1a2e;color:#eee;}</style></head><body><pre>${esc(JSON.stringify(row, null, 2))}</pre></body></html>`);
          w.document.close();
        } catch (_) {
          alert('Asset details unavailable.');
        }
      });
    });
    panel?.querySelectorAll('[data-asset-print]').forEach((btn) => {
      btn.addEventListener('click', () => {
        try {
          const row = JSON.parse(decodeURIComponent(btn.closest('[data-asset-detail]')?.getAttribute('data-asset-detail') || '{}'));
          const w = window.open('', '_blank', 'noopener,noreferrer,width=720,height=640');
          if (!w) return;
          w.document.write(`<html><head><title>Asset</title></head><body><pre>${esc(JSON.stringify(row, null, 2))}</pre></body></html>`);
          w.document.close();
          w.print();
        } catch (_) { /* ignore */ }
      });
    });
    panel?.querySelectorAll('[data-asset-download-row]').forEach((btn) => {
      btn.addEventListener('click', () => {
        try {
          const row = JSON.parse(decodeURIComponent(btn.closest('[data-asset-detail]')?.getAttribute('data-asset-detail') || '{}'));
          const blob = new Blob([JSON.stringify(row, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `asset-${row.code || 'record'}.json`;
          a.click();
          URL.revokeObjectURL(url);
        } catch (_) { /* ignore */ }
      });
    });
  }

  function bindBomPa(panel, config = {}) {
    bindPanelExports(panel, { prefix: config.prefix || 'moe', kind: 'bom', params: config.params || {} });
  }

  function bindDiscipline(panel, config = {}) {
    bindPanelExports(panel, { prefix: config.prefix || 'moe', kind: 'discipline', params: config.params || {} });
  }

  function bindDailyRegister(panel, config = {}) {
    bindPanelExports(panel, { prefix: config.prefix || 'moe', kind: 'daily-register', params: config.params || {} });
  }

  return {
    actorRole,
    canUploadInstitutionAssets,
    isMinistryOversightRole,
    getCalendarContext,
    normalizeTermLabel,
    normalizeTermForCapitation,
    renderBomPaMembers,
    renderDisciplineOffences,
    renderFinanceRecords,
    renderLearnersMasterRegister,
    renderInstitutionAssets,
    renderDailyRegisterToolbar,
    renderIconBar,
    bindFinanceEnter,
    bindLearnersRegister,
    bindAssetRowActions,
    bindStrategicUpload,
    bindPanelExports,
    bindBomPa,
    bindDiscipline,
    bindDailyRegister,
    openAuthView,
    printAuthView,
    downloadAuthUrl,
    buildLearnersRegisterUrl,
    buildExportPath
  };
})();

if (typeof window !== 'undefined') window.IMIS_NATIONAL_PANELS = IMIS_NATIONAL_PANELS;
