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

  function buildAcademicYearOptions(selected = '') {
    const years = [];
    for (let y = 2017; y <= 2069; y += 1) years.push(`${y}/${y + 1}`);
    const sel = String(selected || '').trim();
    return years.map((y) => `<option value="${esc(y)}"${y === sel ? ' selected' : ''}>${esc(y)}</option>`).join('');
  }

  function formatCapitationAmount(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return 'KES 0';
    return `KES ${n.toLocaleString()}`;
  }

  async function ensureLetterheadScript() {
    if (window.IMIS_INSTITUTION_LETTERHEAD) return window.IMIS_INSTITUTION_LETTERHEAD;
    await new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-imis-letterhead="1"]');
      if (existing) {
        existing.addEventListener('load', resolve, { once: true });
        existing.addEventListener('error', reject, { once: true });
        return;
      }
      const s = document.createElement('script');
      s.src = '/js/imis-institution-letterhead.js?v=634-dash-governance-parity';
      s.dataset.imisLetterhead = '1';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return window.IMIS_INSTITUTION_LETTERHEAD;
  }

  async function openClientLetterheadDocument(options = {}) {
    const lh = await ensureLetterheadScript();
    const portal = window.portalContext || {};
    const instId = options.institutionId || resolveInstitutionId(options.prefix || 'inst');
    let qrDataUrl = '';
    try {
      const ref = `DOC-${instId || 0}-${Date.now()}`;
      const token = authToken();
      const resp = await fetch('/api/admission/documents/qr-dataurl', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ reference: ref })
      });
      const data = await resp.json().catch(() => ({}));
      qrDataUrl = data.dataUrl || data.qrDataUrl || '';
    } catch (_) { /* optional QR */ }
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(options.documentTitle || 'Document')}</title>
      <style>${lh.letterheadPrintStyles()}</style></head><body>
      <div class="iml-page"><div class="page">
        ${lh.buildLetterheadHtml({
          ...portal,
          institution_id: instId,
          documentTitle: options.documentTitle || 'Institution Document',
          qrDataUrl,
          serialNo: options.serialNo || `DOC-${instId || 0}-${Date.now()}`
        })}
        <div style="padding:12px 0;font-family:Arial,sans-serif;font-size:12px;color:#0f172a;">${options.bodyHtml || ''}</div>
      </div></div></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const w = window.open(url, '_blank', 'noopener,noreferrer,width=860,height=720');
    if (!w) {
      URL.revokeObjectURL(url);
      throw new Error('Allow pop-ups to view this document.');
    }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
    return w;
  }

  function bomPositionRank(position = '') {
    const s = String(position || '').toLowerCase();
    if (s.includes('chair') && !s.includes('vice')) return 0;
    if (s.includes('vice')) return 1;
    if (s.includes('secretary')) return 2;
    if (s.includes('treasurer')) return 3;
    if (s.includes('member')) return 4;
    if (s.includes('co-opt') || s.includes('coopt')) return 5;
    return 6;
  }

  function sortMemberList(list = []) {
    return [...list].sort(
      (a, b) =>
        bomPositionRank(a.position || a.role) - bomPositionRank(b.position || b.role)
        || String(a.name || '').localeCompare(String(b.name || ''))
    );
  }

  function renderIconBar(prefix, kind, extra = '') {
    const extraAttr = extra && !String(extra).includes('=') ? extra : '';
    const extraHtml = String(extra).includes('=') ? extra : '';
    return `<div class="moe-icon-bar moe-icon-bar--sm" data-export-prefix="${esc(prefix)}" data-export-kind="${esc(kind)}" ${extraAttr}${extraHtml ? ` ${extraHtml}` : ''}>
      <button type="button" class="moe-icon-btn moe-icon-btn--sm" data-panel-action="view" title="View"><i class="fa fa-eye"></i></button>
      <button type="button" class="moe-icon-btn moe-icon-btn--sm" data-panel-action="print" title="Print"><i class="fa fa-print"></i></button>
      <button type="button" class="moe-icon-btn moe-icon-btn--sm" data-panel-action="download" title="Download"><i class="fa fa-download"></i></button>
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
      'bom-only': '/api/moe/dashboard/export/bom-only/pdf',
      'pa-only': '/api/moe/dashboard/export/pa-only/pdf',
      discipline: '/api/moe/dashboard/export/discipline/pdf',
      'daily-register': '/api/moe/dashboard/export/daily-register/pdf',
      'learners-register': params.format === 'excel'
        ? '/api/admission/learners/export/excel'
        : '/api/admission/learners/export/pdf',
      'inst-register': '/api/moe/dashboard/export/inst-register/pdf',
      leave: '/api/moe/dashboard/export/leave/pdf',
      establishment: '/api/moe/dashboard/export/establishment/pdf',
      'la-ratio': '/api/moe/dashboard/export/la-ratio/pdf',
      capitation: '/api/moe/dashboard/export/capitation/pdf',
      teachers: '/api/moe/dashboard/export/teachers/pdf',
      'staff-clock': '/api/tsc/dashboard/export/staff-clock-register/pdf'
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
          if (exportKind === 'capitation') {
            params.academic_year = document.getElementById(`${exportPrefix}-fin-year`)?.value?.trim() || params.academic_year;
            params.term_name = document.getElementById(`${exportPrefix}-fin-term`)?.value?.trim() || params.term_name;
          }
          if (exportKind === 'staff-clock') {
            params.period_type = document.getElementById(`${exportPrefix}-clk-period`)?.value || 'day';
            params.start_date = document.getElementById(`${exportPrefix}-clk-start`)?.value || '';
            params.end_date = document.getElementById(`${exportPrefix}-clk-end`)?.value || '';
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
    const bomList = sortMemberList((bom.bomMemberList || []).slice(0, 100).map((m) => ({
      name: m.name,
      position: m.role || m.position,
      phone: m.phone
    })));
    const paList = sortMemberList((bom.paMemberList || []).slice(0, 100).map((m) => ({
      name: m.name,
      position: m.role || m.position,
      phone: m.phone
    })));
    return `<div class="moe-bom-pa-split">
      <div class="moe-bom-pa-box">
        <div class="moe-bom-pa-head">
          <div class="moe-member-head" style="color:#f5d060;">BoM Members (${bomList.length})</div>
          ${renderIconBar(prefix, 'bom-only')}
        </div>
        ${memberTable(bomList, 'No BoM members registered')}
      </div>
      <div class="moe-bom-pa-box">
        <div class="moe-bom-pa-head">
          <div class="moe-member-head" style="color:#6ee89a;">PA Members (${paList.length})</div>
          ${renderIconBar(prefix, 'pa-only')}
        </div>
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
    const incidents = Array.isArray(data?.rows) ? data.rows : [];
    const iconBar = renderIconBar(prefix, 'discipline');
    const head = `<thead><tr>
      <th>S/No.</th><th>Learner Name</th><th>Grade/Stream</th><th>Offence</th><th>Date Committed</th>
      <th>Place</th><th>Reported To</th><th>Severity</th><th>Status</th><th>Verdict</th>
    </tr></thead>`;
    if (!filters.institution_id) {
      return `<div class="moe-panel-toolbar moe-inline-toolbar">${iconBar}</div>
        <div class="imis-loading">Select an institution to view misconduct incident records.</div>`;
    }
    const body = incidents.length
      ? incidents.slice(0, 150).map((item, i) => {
        const status = item.status || (item.investigated ? 'Under investigation' : 'Open');
        const verdict = item.investigation_outcome || item.action_taken
          || (String(status).toLowerCase().includes('invest') ? 'Pending — investigation in progress' : '—');
        return `<tr>
          <td>${i + 1}</td>
          <td>${esc(item.learner_name || '—')}</td>
          <td>${esc([item.grade, item.stream].filter(Boolean).join(' / ') || '—')}</td>
          <td>${esc(item.offence_name || '—')}</td>
          <td>${esc(String(item.incident_date || '—').slice(0, 10))}</td>
          <td>${esc(item.location || '—')}</td>
          <td>${esc(item.reported_to || '—')}</td>
          <td style="text-align:center;">${esc(item.severity || '—')}</td>
          <td>${esc(status)}</td>
          <td>${esc(verdict)}</td>
        </tr>`;
      }).join('')
      : `<tr><td colspan="10" class="moe-empty-cell">No misconduct incidents recorded yet. Offences entered in Misconduct Register will appear here with learner name, date, place, status and verdict.</td></tr>`;
    return `<div class="moe-panel-toolbar moe-inline-toolbar">${iconBar}</div>
      <div class="moe-table-wrap"><table class="moe-data-table moe-offence-table moe-discipline-full">${head}<tbody>${body}</tbody></table></div>
      <p class="moe-source-note">Source: Misconduct Register — ${incidents.length ? `${incidents.length} incident(s)` : 'no incidents yet'}.</p>`;
  }

  function renderEmptyYearState(message) {
    return `<div class="imis-loading" style="color:#ffbb45;padding:12px 0;">${esc(message || 'No data available for the selected academic year.')}</div>`;
  }

  function renderFinanceAccountBlocks(data) {
    const accounts = Array.isArray(data?.accounts) ? data.accounts : [];
    if (!accounts.length) {
      return '<p class="moe-empty-cell">Capitation vote head template not loaded.</p>';
    }
    return accounts.map((acct) => {
      const rows = (acct.items || []).map((vh) => `<tr>
        <td style="text-align:center;">${esc(String(vh.sno || ''))}</td>
        <td>${esc(vh.label || vh.name)}</td>
        <td style="text-align:right;">${formatCapitationAmount(vh.amount)}</td>
      </tr>`).join('');
      const total = Number(acct.total || 0);
      return `<div class="moe-cap-account-block">
        <h5>${esc(acct.account_label)}</h5>
        ${acct.description ? `<p class="moe-source-note">${esc(acct.description)}</p>` : ''}
        <div class="moe-table-wrap"><table class="moe-data-table moe-data-table--dark">
          <thead><tr><th>S/No.</th><th>Item Description</th><th style="text-align:right;">Disbursed to School (KES)</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="3" class="moe-empty-cell">No vote heads configured.</td></tr>'}</tbody>
          <tfoot><tr><th colspan="2" style="text-align:right;">Account Total</th><th style="text-align:right;">${formatCapitationAmount(total)}</th></tr></tfoot>
        </table></div>
      </div>`;
    }).join('');
  }

  /** Source: GET /api/moe/dashboard/finance-records (finance_session_sync) */
  function renderFinanceRecords(data, filters = {}, ids = {}) {
    const prefix = ids.prefix || 'moe';
    const cal = getCalendarContext();
    const year = data?.academic_year_label || filters.academic_year || cal.academic_year || '';
    const term = data?.term_name || filters.term_name || cal.term_name || '';
    const yearOk = window.IMIS_NATIONAL_FILTERS?.academicYearHasDashboardData?.(year) !== false;
    const capitation = Number(data?.capitation_received || 0);
    const noDataMessage = !yearOk
      ? (window.IMIS_NATIONAL_FILTERS?.emptyYearMessage?.(year, term) || `No data for ${year}. Records begin from 2026/2027.`)
      : (data?.noDataMessage || (!data?.hasData ? `No capitation records for ${year}${term ? ` · ${term}` : ''}. Upload via Finance → Capitation Upload.` : ''));
    const enterNote = canUploadInstitutionAssets()
      ? `<button type="button" class="moe-asset-btn" data-finance-enter="1" title="Open Capitation Upload"><i class="fa fa-pen"></i> Enter / Upload Capitation</button>`
      : `<span class="moe-source-note">Read-only — institutions enter capitation via Finance &amp; Procurement → Capitation Upload.</span>`;
    return `<div class="moe-finance-panel" id="${prefix}-finance-panel">
      ${savedCalendarBanner(prefix)}
      <div class="moe-finance-toolbar moe-inline-toolbar">
        <label class="stat-label" for="${prefix}-fin-year">Academic Year</label>
        <select id="${prefix}-fin-year" class="imis-select imis-select--compact">${buildAcademicYearOptions(year)}</select>
        <label class="stat-label" for="${prefix}-fin-term">Term</label>
        <select id="${prefix}-fin-term" class="imis-select imis-select--compact">
          <option value="Term One"${termSelected(term, 'Term One')}>Term One</option>
          <option value="Term Two"${termSelected(term, 'Term Two')}>Term Two</option>
          <option value="Term Three"${termSelected(term, 'Term Three')}>Term Three</option>
          <option value="Whole Academic Year"${/whole/i.test(term) ? ' selected' : ''}>Whole Academic Year</option>
        </select>
        <span class="stat-label">Total Capitation</span>
        <strong class="moe-inline-kpi" style="color:#6ee89a;">${formatCapitationAmount(capitation)}</strong>
        ${renderIconBar(prefix, 'capitation')}
      </div>
      ${noDataMessage ? `<div class="imis-loading" style="margin:8px 0;color:#ffbb45;">${esc(noDataMessage)}</div>` : ''}
      <div id="${prefix}-fin-body">${yearOk && data?.hasData ? renderFinanceAccountBlocks(data) : ''}</div>
      <div class="moe-asset-actions">${enterNote}</div>
      <p class="moe-source-note">MoE FDJSE capitation — Tuition, Operations &amp; Infrastructure accounts · Disbursed to schools only.</p>
    </div>`;
  }

  async function reloadFinancePanel(panel, config = {}) {
    const prefix = config.prefix || panel?.id?.replace('-finance-panel', '') || 'moe';
    const year = panel.querySelector(`#${prefix}-fin-year`)?.value?.trim() || '';
    const term = panel.querySelector(`#${prefix}-fin-term`)?.value?.trim() || '';
    const instId = resolveInstitutionId(prefix);
    const body = panel.querySelector(`#${prefix}-fin-body`);
    if (!body || !window.IMIS_DATA?.getMoEFinanceRecords) return;
    body.innerHTML = '<div class="imis-loading">Loading capitation records…</div>';
    try {
      const params = { institution_id: instId, academic_year: year, term_name: /whole/i.test(term) ? '' : term };
      const data = await IMIS_DATA.getMoEFinanceRecords(params);
      body.innerHTML = renderFinanceAccountBlocks(data);
      const summary = panel.querySelector('.moe-finance-toolbar .moe-inline-kpi');
      if (summary) {
        summary.textContent = formatCapitationAmount(data?.capitation_received);
      }
      let note = panel.querySelector(`#${prefix}-fin-nodata`);
      const msg = data?.noDataMessage || (!data?.hasData ? `No capitation records for ${year}${term ? ` · ${term}` : ''}.` : '');
      if (msg) {
        if (!note) {
          note = document.createElement('div');
          note.id = `${prefix}-fin-nodata`;
          note.className = 'imis-loading';
          note.style.cssText = 'margin:8px 0;color:#ffbb45;';
          body.parentNode.insertBefore(note, body);
        }
        note.textContent = msg;
      } else if (note) {
        note.remove();
      }
    } catch (err) {
      body.innerHTML = `<p class="moe-empty-cell">${esc(err.message || 'Could not load capitation records.')}</p>`;
    }
  }

  function bindFinancePanel(panel, config = {}) {
    const prefix = config.prefix || 'moe';
    bindFinanceEnter(panel);
    bindPanelExports(panel, { prefix, kind: 'capitation', params: config.params || {} });
    panel.querySelector(`#${prefix}-fin-year`)?.addEventListener('change', () => void reloadFinancePanel(panel, config));
    panel.querySelector(`#${prefix}-fin-term`)?.addEventListener('change', () => void reloadFinancePanel(panel, config));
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
    const rawYear = String(filters.academic_year || cal.academic_year || '').trim();
    const year = esc(rawYear);
    const term = normalizeTermLabel(filters.term_name || filters.term || cal.term_name);
    const grades = ['Full Register', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9'];
    const gradeOptions = grades.map((g) => `<option value="${esc(g === 'Full Register' ? '' : g)}">${esc(g)}</option>`).join('');
    return `<div class="moe-learners-register-panel" id="${prefix}-learners-register-panel">
      <div class="moe-inline-toolbar moe-lr-toolbar">
        <label class="stat-label" for="${prefix}-lr-year">Academic Year</label>
        <select id="${prefix}-lr-year" class="imis-select imis-select--compact">${buildAcademicYearOptions(rawYear)}</select>
        <label class="stat-label" for="${prefix}-lr-term">Term</label>
        <select id="${prefix}-lr-term" class="imis-select imis-select--compact">
          <option ${termSelected(term, 'Term One')}>Term One</option>
          <option ${termSelected(term, 'Term Two')}>Term Two</option>
          <option ${termSelected(term, 'Term Three')}>Term Three</option>
        </select>
        <label class="stat-label" for="${prefix}-lr-grade">Grade</label>
        <select id="${prefix}-lr-grade" class="imis-select imis-select--compact">${gradeOptions}</select>
        <label class="stat-label" for="${prefix}-lr-stream">Stream</label>
        <select id="${prefix}-lr-stream" class="imis-select imis-select--compact" style="max-width:110px;"><option value="">All</option></select>
        <div class="moe-icon-bar" data-export-prefix="${prefix}" data-export-kind="learners-register">
          <button type="button" class="moe-icon-btn" data-panel-action="view" title="View"><i class="fa fa-eye"></i></button>
          <button type="button" class="moe-icon-btn" data-panel-action="print" title="Print"><i class="fa fa-print"></i></button>
          <button type="button" class="moe-icon-btn" data-lr-dl="pdf" title="Download PDF"><i class="fa fa-file-pdf"></i></button>
          <button type="button" class="moe-icon-btn" data-lr-dl="excel" title="Download Excel"><i class="fa fa-file-excel"></i></button>
        </div>
      </div>
      <div id="${prefix}-lr-status" class="moe-source-note" style="margin:4px 0;">Select filters then View, Print or Download.</div>
      <p class="moe-source-note">Exports use standard merit-list letterhead · logo · QR code.</p>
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
    return `<div class="moe-icon-bar" data-export-prefix="${esc(prefix)}" data-export-kind="inst-register" data-register-type="${esc(registerType)}" data-has-doc="${hasDoc ? '1' : '0'}">
      <button type="button" class="moe-icon-btn" data-reg-action="view" data-reg-id="${doc?.id || ''}" title="View"><i class="fa fa-eye"></i></button>
      <button type="button" class="moe-icon-btn" data-reg-action="print" data-reg-id="${doc?.id || ''}" title="Print"><i class="fa fa-print"></i></button>
      <button type="button" class="moe-icon-btn" data-reg-action="download" data-reg-id="${doc?.id || ''}" title="Download"><i class="fa fa-download"></i></button>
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
      : `<div class="moe-icon-bar" data-export-prefix="${prefix}" data-export-kind="strategic-plan" data-plan-empty="1">
           <button type="button" class="moe-icon-btn" data-plan-empty-action="view" title="View"><i class="fa fa-eye"></i></button>
           <button type="button" class="moe-icon-btn" data-plan-empty-action="print" title="Print"><i class="fa fa-print"></i></button>
           <button type="button" class="moe-icon-btn" data-plan-empty-action="download" title="Download"><i class="fa fa-download"></i></button>
         </div>`;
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
      ${registerBlocks ? `<div class="moe-member-head" style="color:#ffbb45;margin:8px 0 4px;">Institution Register &amp; Records</div><div class="moe-asset-list moe-asset-list--3col">${registerBlocks}</div>` : ''}
      ${assetBlocks ? `<div class="moe-member-head" style="color:#ffbb45;margin:8px 0 4px;">Lab &amp; ICT Assets</div><div class="moe-asset-list moe-asset-list--3col">${assetBlocks}</div>` : ''}`;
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
    panel?.querySelectorAll('[data-plan-empty-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const action = btn.getAttribute('data-plan-empty-action');
        try {
          const w = await openClientLetterheadDocument({
            prefix: panel?.querySelector('[data-export-prefix]')?.getAttribute('data-export-prefix') || 'moe',
            documentTitle: 'Institution Strategic Plan',
            bodyHtml: `<div style="padding:16px;border:1px dashed #f59e0b;border-radius:8px;background:#fffbeb;color:#92400e;">
              <strong>No strategic plan uploaded.</strong><br>
              Upload via Institution Assets &amp; Strategic Plan → Strategic Plan Upload.</div>`
          });
          if (action === 'print') w.print();
        } catch (err) {
          alert(err.message || 'Action failed.');
        }
      });
    });
    panel?.querySelectorAll('[data-reg-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const bar = btn.closest('[data-register-type]');
        const regType = bar?.getAttribute('data-register-type') || '';
        const prefix = bar?.getAttribute('data-export-prefix') || 'moe';
        const instId = resolveInstitutionId(prefix);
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
      btn.addEventListener('click', async () => {
        try {
          const row = JSON.parse(decodeURIComponent(btn.closest('[data-asset-detail]')?.getAttribute('data-asset-detail') || '{}'));
          const prefix = resolveInstitutionId('inst') ? 'inst' : 'moe';
          await openClientLetterheadDocument({
            prefix,
            documentTitle: row.name || 'Institution Asset',
            bodyHtml: `<h3 style="margin:0 0 8px;color:#b45309;">${esc(row.name || 'Asset')}</h3>
              <table style="width:100%;border-collapse:collapse;font-size:12px;">
                <tr><td style="padding:4px;border:1px solid #cbd5e1;"><strong>Category</strong></td><td style="padding:4px;border:1px solid #cbd5e1;">${esc(row.category || '—')}</td></tr>
                <tr><td style="padding:4px;border:1px solid #cbd5e1;"><strong>Location</strong></td><td style="padding:4px;border:1px solid #cbd5e1;">${esc(row.location || '—')}</td></tr>
                <tr><td style="padding:4px;border:1px solid #cbd5e1;"><strong>Quantity</strong></td><td style="padding:4px;border:1px solid #cbd5e1;">${esc(String(row.qty_available ?? '—'))}</td></tr>
                <tr><td style="padding:4px;border:1px solid #cbd5e1;"><strong>Condition</strong></td><td style="padding:4px;border:1px solid #cbd5e1;">${esc(row.condition || row.status || '—')}</td></tr>
              </table>`
          });
        } catch (err) {
          alert(err.message || 'Asset details unavailable.');
        }
      });
    });
    panel?.querySelectorAll('[data-asset-print]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const w = await openClientLetterheadDocument({
            documentTitle: 'Institution Asset Record',
            bodyHtml: '<p>Preparing asset record for print…</p>'
          });
          w.print();
        } catch (_) { /* ignore */ }
      });
    });
    panel?.querySelectorAll('[data-asset-download-row]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const row = JSON.parse(decodeURIComponent(btn.closest('[data-asset-detail]')?.getAttribute('data-asset-detail') || '{}'));
          const w = await openClientLetterheadDocument({
            documentTitle: row.name || 'Institution Asset',
            bodyHtml: `<pre style="white-space:pre-wrap;font-family:Consolas,monospace;">${esc(JSON.stringify(row, null, 2))}</pre>`
          });
          w.print();
        } catch (_) { /* ignore */ }
      });
    });
  }

  function bindBomPa(panel, config = {}) {
    bindPanelExports(panel, { prefix: config.prefix || 'moe', params: config.params || {} });
  }

  function bindDiscipline(panel, config = {}) {
    bindPanelExports(panel, { prefix: config.prefix || 'moe', kind: 'discipline', params: config.params || {} });
  }

  function bindDailyRegister(panel, config = {}) {
    bindPanelExports(panel, { prefix: config.prefix || 'moe', kind: 'daily-register', params: config.params || {} });
  }

  function getClockPanelState(prefix) {
    window.IMIS_CLOCK_PANEL_STATE = window.IMIS_CLOCK_PANEL_STATE || {};
    return window.IMIS_CLOCK_PANEL_STATE[prefix] || {};
  }

  function saveClockPanelState(prefix, state = {}) {
    window.IMIS_CLOCK_PANEL_STATE = window.IMIS_CLOCK_PANEL_STATE || {};
    window.IMIS_CLOCK_PANEL_STATE[prefix] = {
      ...window.IMIS_CLOCK_PANEL_STATE[prefix],
      ...state
    };
  }

  function readClockToolbarValues(prefix) {
    const periodEl = document.getElementById(`${prefix}-clk-period`);
    const startEl = document.getElementById(`${prefix}-clk-start`);
    const endEl = document.getElementById(`${prefix}-clk-end`);
    const today = new Date().toISOString().slice(0, 10);
    const periodType = periodEl?.value || getClockPanelState(prefix).periodType || 'day';
    const startDate = startEl?.value || getClockPanelState(prefix).startDate || today;
    const endDate = endEl?.value || getClockPanelState(prefix).endDate || startDate;
    return { periodType, startDate, endDate };
  }

  function renderStaffClockBody(data) {
    const days = Array.isArray(data?.days) ? data.days : [];
    const principalName = data?.principalName || 'Principal / HOI';
    const periodLabel = data?.periodLabel || '';
    if (!days.length) {
      const fallbackDay = String(data?.startDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const d = new Date(fallbackDay);
      const dateLabel = Number.isNaN(d.getTime())
        ? fallbackDay
        : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      days.push({ date: fallbackDay, dateLabel, rows: [] });
    }
    const periodBanner = periodLabel
      ? `<div class="moe-clock-period-banner"><strong>${esc(periodLabel)}</strong></div>`
      : '';
    return periodBanner + days.map((day) => {
      const body = (day.rows || []).map((r, i) => `<tr>
        <td>${i + 1}</td>
        <td>${esc(r.name || '—')}</td>
        <td>${esc(r.tscNumber || '—')}</td>
        <td>${esc(r.timeIn || '—')}</td>
        <td>${esc(r.timeOut || '—')}</td>
        <td></td>
        <td>${esc(r.principalComment || '')}</td>
      </tr>`).join('');
      return `<div class="moe-clock-day-block">
        <h5 class="moe-member-head moe-clock-day-head">${esc(day.dateLabel || day.date || '—')}</h5>
        <div class="moe-table-wrap"><table class="moe-data-table">
          <thead><tr><th>S/No.</th><th>Teacher</th><th>TSC No.</th><th>Time In</th><th>Time Out</th><th>Signature</th><th>Principal/HOI Comment</th></tr></thead>
          <tbody>${body || '<tr><td colspan="7" class="moe-empty-cell">No records</td></tr>'}</tbody>
        </table></div>
      </div>`;
    }).join('') + `<div class="moe-clock-footer moe-clock-footer--sign">
      <div class="moe-clock-sign-left">
        <div class="moe-clock-sign-line">___________________________</div>
        <div class="moe-clock-sign-name">${esc(principalName)}</div>
        <div class="moe-clock-sign-role">Principal / Head of Institution</div>
      </div>
      <div class="moe-clock-sign-right">
        <div class="moe-clock-sign-line">___________________________</div>
        <div class="moe-clock-sign-role">Institution Stamp</div>
      </div>
    </div>`;
  }

  function renderStaffClockRegister(data, prefix = 'tsc') {
    const tAtt = data?.totals || {};
    const today = new Date().toISOString().slice(0, 10);
    const state = getClockPanelState(prefix);
    const processed = Boolean(state.processed || data?.days?.length);
    const iconBar = processed ? renderIconBar(prefix, 'staff-clock') : '';
    const summary = `<div class="moe-inline-toolbar" style="margin-bottom:8px;">
      <span class="stat-label">Present</span><strong>${Number(tAtt.present || 0).toLocaleString()}</strong>
      <span class="stat-label">AWoP</span><strong>${Number(tAtt.absentWithoutPermission || 0).toLocaleString()}</strong>
      <span class="stat-label">AWP</span><strong>${Number(tAtt.absentWithPermission || 0).toLocaleString()}</strong>
      <span class="stat-label">On Duty</span><strong>${Number(tAtt.onOfficialDuty || 0).toLocaleString()}</strong>
    </div>`;
    const toolbar = `<div class="moe-inline-toolbar moe-clock-toolbar" id="${prefix}-clock-toolbar">
      <div class="moe-clock-toolbar__filters">
        <label class="stat-label" for="${prefix}-clk-period">Type</label>
        <select id="${prefix}-clk-period" class="imis-select imis-select--compact">
          <option value="day"${data?.periodType === 'day' ? ' selected' : ''}>Day</option>
          <option value="week"${data?.periodType === 'week' ? ' selected' : ''}>Week</option>
          <option value="term"${data?.periodType === 'term' ? ' selected' : ''}>Term</option>
          <option value="year"${data?.periodType === 'year' ? ' selected' : ''}>Year</option>
        </select>
        <label class="stat-label" for="${prefix}-clk-start">Date</label>
        <input type="date" id="${prefix}-clk-start" class="imis-select imis-select--compact" value="${esc(data?.startDate || today)}" />
        <label class="stat-label moe-clk-end-label" for="${prefix}-clk-end">End</label>
        <input type="date" id="${prefix}-clk-end" class="imis-select imis-select--compact" value="${esc(data?.endDate || today)}" />
        <button type="button" class="moe-icon-btn moe-icon-btn--sm moe-process-btn" data-clk-apply="1" title="Process register for selected period"><i class="fa fa-gears"></i> Process</button>
      </div>
      <span id="${prefix}-clock-export-bar" class="moe-clock-toolbar__actions">${iconBar}</span>
    </div>`;
    return `${summary}${toolbar}<div id="${prefix}-clock-body">${renderStaffClockBody(data)}</div>`;
  }

  async function reloadStaffClockPanel(prefix, params = {}) {
    const periodEl = document.getElementById(`${prefix}-clk-period`);
    const startEl = document.getElementById(`${prefix}-clk-start`);
    const endEl = document.getElementById(`${prefix}-clk-end`);
    const bodyEl = document.getElementById(`${prefix}-clock-body`);
    if (!periodEl || !startEl || !bodyEl || !window.IMIS_DATA?.getTSCStaffClockRegister) return;
    const { periodType, startDate, endDate } = readClockToolbarValues(prefix);
    saveClockPanelState(prefix, { periodType, startDate, endDate });
    bodyEl.innerHTML = '<div class="imis-loading">Loading clock register…</div>';
    try {
      const data = await IMIS_DATA.getTSCStaffClockRegister({
        ...params,
        period_type: periodType,
        start_date: startDate,
        end_date: endDate,
        _: Date.now()
      });
      saveClockPanelState(prefix, {
        periodType: data?.periodType || periodType,
        startDate: data?.startDate || startDate,
        endDate: data?.endDate || endDate,
        processed: true
      });
      if (periodEl && data?.periodType) periodEl.value = data.periodType;
      if (startEl && data?.startDate) startEl.value = data.startDate;
      if (endEl && data?.endDate) endEl.value = data.endDate;
      bodyEl.innerHTML = renderStaffClockBody(data);
      const exportBar = document.getElementById(`${prefix}-clock-export-bar`);
      if (exportBar) {
        exportBar.innerHTML = renderIconBar(prefix, 'staff-clock');
        bindPanelExports(exportBar.closest(`#${prefix}-clock-toolbar`) || exportBar.parentElement, {
          prefix,
          kind: 'staff-clock',
          params: params || {}
        });
      }
    } catch (err) {
      bodyEl.innerHTML = `<div class="imis-loading">${esc(err.message || 'Could not load clock register.')}</div>`;
    }
  }

  async function mountStaffClockPanel(prefix, params = {}, initialData = null) {
    const mountId = `${prefix}-staff-clock-rows`;
    const clockEl = document.getElementById(mountId);
    if (!clockEl || !window.IMIS_DATA?.getTSCStaffClockRegister) return;
    if (document.getElementById(`${prefix}-clk-period`)) {
      await reloadStaffClockPanel(prefix, params);
      return;
    }
    const saved = getClockPanelState(prefix);
    const today = new Date().toISOString().slice(0, 10);
    let data = initialData;
    if (!data?.periodType) {
      data = await IMIS_DATA.getTSCStaffClockRegister({
        ...params,
        period_type: saved.periodType || 'day',
        start_date: saved.startDate || today,
        end_date: saved.endDate || saved.startDate || today,
        _: Date.now()
      }).catch(() => ({
        periodType: saved.periodType || 'day',
        startDate: saved.startDate || today,
        endDate: saved.endDate || saved.startDate || today,
        days: []
      }));
    }
    saveClockPanelState(prefix, {
      periodType: data?.periodType || saved.periodType || 'day',
      startDate: data?.startDate || saved.startDate || today,
      endDate: data?.endDate || saved.endDate || today
    });
    clockEl.innerHTML = renderStaffClockRegister(data, prefix);
    bindStaffClock(clockEl, { prefix, params });
  }

  function bindStaffClock(panel, config = {}) {
    const prefix = config.prefix || 'tsc';
    const periodEl = panel?.querySelector(`#${prefix}-clk-period`) || document.getElementById(`${prefix}-clk-period`);
    const startEl = panel?.querySelector(`#${prefix}-clk-start`) || document.getElementById(`${prefix}-clk-start`);
    const endEl = panel?.querySelector(`#${prefix}-clk-end`) || document.getElementById(`${prefix}-clk-end`);
    const syncEndVisibility = () => {
      const type = periodEl?.value || 'day';
      const showEnd = type === 'term' || type === 'year';
      const endLabel = panel?.querySelector('.moe-clk-end-label') || document.querySelector(`#${prefix}-clock-toolbar .moe-clk-end-label`);
      if (endEl) endEl.style.display = showEnd ? '' : 'none';
      if (endLabel) endLabel.style.display = showEnd ? '' : 'none';
    };
    syncEndVisibility();
    periodEl?.addEventListener('change', syncEndVisibility);
    panel?.querySelector('[data-clk-apply]')?.addEventListener('click', () => {
      void reloadStaffClockPanel(prefix, config.params || {});
    });
    bindPanelExports(panel || document.getElementById(`${prefix}-clock-toolbar`), {
      prefix,
      kind: 'staff-clock',
      params: config.params || {}
    });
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
    renderEmptyYearState,
    renderFinanceRecords,
    renderFinanceAccountBlocks,
    renderLearnersMasterRegister,
    renderInstitutionAssets,
    renderDailyRegisterToolbar,
    renderIconBar,
    bindFinanceEnter,
    bindFinancePanel,
    reloadFinancePanel,
    bindLearnersRegister,
    bindAssetRowActions,
    bindStrategicUpload,
    bindPanelExports,
    bindBomPa,
    bindDiscipline,
    bindDailyRegister,
    renderStaffClockRegister,
    bindStaffClock,
    reloadStaffClockPanel,
    mountStaffClockPanel,
    readClockToolbarValues,
    openAuthView,
    printAuthView,
    downloadAuthUrl,
    buildLearnersRegisterUrl,
    buildExportPath
  };
})();

if (typeof window !== 'undefined') window.IMIS_NATIONAL_PANELS = IMIS_NATIONAL_PANELS;
