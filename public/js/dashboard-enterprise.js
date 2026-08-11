const ENTERPRISE_DASHBOARD = {
  panel: null,
  drillInstitutionId: null,
  searchTimer: null,
  sessionsTimer: null,
  allInstitutions: [],

  async init(forceRemount = false) {
    this.panel = document.getElementById('panel-enterprise');
    if (!this.panel) return;
    if (this.sessionsTimer) clearInterval(this.sessionsTimer);

    const alreadyMounted = this._mounted && this.panel.querySelector('#ent-overview-view');
    this.panel.style.display = 'block';

    if (!alreadyMounted || forceRemount) {
      this._mounted = true;
      this.drillInstitutionId = null;
      try {
        this.render();
        IMIS_V2.bindSections(this.panel);
        if (!this._instListListenerBound) {
          window.addEventListener('imis-institution-list-refreshed', this._onInstListRefreshed);
          this._instListListenerBound = true;
        }
      } catch (err) {
        console.error('[Enterprise Dashboard] render failed:', err);
      }
    }

    IMIS_V2.startClock('ent-clock');
    if (IMIS_V2.startAllClocks) IMIS_V2.startAllClocks();
    void this.populateInstitutionSelect('');
    void this.loadAll().catch((err) => {
      console.error('[Enterprise Dashboard] loadAll failed:', err);
      const showSsd =
        (typeof window.isSuperSystemDeveloperPortal === 'function' && window.isSuperSystemDeveloperPortal()) ||
        String(sessionStorage.getItem('imis_role') || '').toUpperCase() === 'SUPER_SYSTEM_DEVELOPER';
      if (!showSsd) return;
      const health = document.getElementById('ent-health-badge');
      if (health) {
        health.textContent = 'Data load error';
        health.style.color = '#e07070';
      }
      const hint = document.getElementById('ent-list-hint');
      if (hint) {
        hint.textContent = 'Some dashboard data could not load — check F12 console and ensure MySQL is running.';
        hint.style.color = '#e07070';
      }
    });
  },

  _onInstListRefreshed(e) {
    const items = e.detail?.items || [];
    if (!items.length) return;
    ENTERPRISE_DASHBOARD.allInstitutions = items;
    void ENTERPRISE_DASHBOARD.renderInstitutionList(items);
    const select = document.getElementById('ent-inst-select');
    const countEl = document.getElementById('ent-inst-count');
    if (select && select.options.length <= 1) {
      const selectedId = IMIS_DATA.getSsdInstitutionId?.() || '';
      select.innerHTML = '<option value="">— All institutions (national view) —</option>' +
        items.map((i) => {
          const label = `${i.name || 'Unnamed'}${i.code ? ` (${i.code})` : ''}${i.county ? ` · ${i.county}` : ''}`;
          const sel = Number(selectedId) === Number(i.id) ? ' selected' : '';
          return `<option value="${i.id}" data-name="${(i.name || '').replace(/"/g, '&quot;')}"${sel}>${label}</option>`;
        }).join('');
    }
    if (countEl) {
      countEl.textContent = `${items.length} institution${items.length === 1 ? '' : 's'}`;
    }
  },

  render() {
    const V = IMIS_V2;
    const card = V.PORTALS.enterprise.card;
    const accent = V.PORTALS.enterprise.accent;
    const userName = sessionStorage.getItem('imis_display_name') || '—';
    const dateStr = new Date().toLocaleDateString('en-KE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

    this.panel.innerHTML = V.shell('enterprise', `
      ${V.renderHeader({
        portal: 'enterprise',
        title: '<i class="fa fa-globe"></i> Enterprise Dashboard',
        subtitle: `Super System Developer · <span id="ent-user-name">${userName}</span> · ${dateStr}`,
        clockId: 'ent-clock'
      })}
      <div class="imis-v2-ent-toolbar">
        <div class="imis-ent-picker imis-v2-ent-picker">
          <label for="ent-inst-select"><i class="fa fa-building"></i> Institution</label>
          <select id="ent-inst-select" aria-label="Select institution to view">
            <option value="">— All institutions (national view) —</option>
          </select>
          <input type="search" id="ent-search" placeholder="Search institutions…" aria-label="Filter institutions" />
          <button type="button" id="ent-search-btn" class="imis-pill" style="background:#d4af37;color:#0a1020;border:none;cursor:pointer;padding:6px 12px;">
            <i class="fa fa-search"></i>
          </button>
          <span id="ent-viewing-chip" class="imis-pill" style="display:none;background:rgba(212,175,55,0.15);color:#f5d060;"></span>
          <span id="ent-inst-count" class="imis-pill" style="background:rgba(255,255,255,0.08);color:#8ab4cc;">—</span>
          <span id="ent-health-badge" class="imis-pill" style="background:rgba(255,255,255,0.08);color:#8ab4cc;">Checking…</span>
        </div>
        <button type="button" id="ent-back-btn" class="imis-pill" style="display:none;background:#d4af37;color:#0a1020;border:none;cursor:pointer;">
          ← Back to National View
        </button>
      </div>
      <div class="imis-dash-body imis-v2-body">
        <div id="ent-overview-view">
          <div class="imis-kpi-row">
            ${V.kpiCard({ id: 'ent-kpi-inst-total', label: 'Total Institutions', icon: 'fa-building-user', border: V.BORDER.gold, bg: card, module: 'system-register' })}
            ${V.kpiCard({ id: 'ent-kpi-inst-active', label: 'Active Institutions', icon: 'fa-circle-check', border: V.BORDER.green, bg: card })}
            ${V.kpiCard({ id: 'ent-kpi-inst-pending', label: 'Inactive / Pending', icon: 'fa-circle-pause', border: V.BORDER.red, bg: card, module: 'system-register' })}
            ${V.kpiCard({ id: 'ent-kpi-inst-new', label: 'New This Month', icon: 'fa-building-circle-arrow-right', border: V.BORDER.amber, bg: card })}
          </div>
          <div class="imis-kpi-row">
            ${V.kpiCard({ id: 'ent-kpi-users', label: 'Total Users', icon: 'fa-users', border: V.BORDER.blue, bg: card })}
            ${V.kpiCard({ id: 'ent-kpi-online', label: 'Online Right Now', icon: 'fa-signal', border: V.BORDER.teal, bg: card })}
            ${V.kpiCard({ id: 'ent-kpi-learners', label: 'Total Learners (National)', icon: 'fa-user-graduate', border: V.BORDER.gold, bg: card, module: 'admission' })}
            ${V.kpiCard({ id: 'ent-kpi-teachers', label: 'Total Teachers (National)', icon: 'fa-chalkboard-user', border: V.BORDER.purple, bg: card, module: 'staff-teachers' })}
          </div>
          <div class="imis-kpi-row">
            ${V.kpiCard({ id: 'ent-kpi-support', label: 'Total Support Staff', icon: 'fa-person-digging', border: V.BORDER.teal, bg: card })}
            ${V.kpiCard({ id: 'ent-kpi-parents', label: 'Total Parents', icon: 'fa-people-roof', border: V.BORDER.blue, bg: card })}
            ${V.kpiCard({ id: 'ent-kpi-sp', label: 'Service Providers', icon: 'fa-truck', border: V.BORDER.amber, bg: card })}
            ${V.kpiCard({ id: 'ent-kpi-learners-m', label: 'Male Learners', icon: 'fa-mars', border: V.BORDER.blue, bg: card, module: 'admission' })}
          </div>
          <div class="imis-kpi-row">
            ${V.kpiCard({ id: 'ent-kpi-learners-f', label: 'Female Learners', icon: 'fa-venus', border: V.BORDER.pink, bg: card, module: 'admission' })}
            ${V.kpiCard({ id: 'ent-kpi-gpi', label: 'Gender Parity Index', icon: 'fa-scale-balanced', border: V.BORDER.purple, bg: card })}
            ${V.kpiCard({ id: 'ent-kpi-discipline', label: 'Discipline Cases (National)', icon: 'fa-gavel', border: V.BORDER.red, bg: card, module: 'misconduct-discipline' })}
            ${V.kpiCard({ id: 'ent-kpi-exam-batches', label: 'Active Exam Batches', icon: 'fa-file-signature', border: V.BORDER.gold, bg: card, module: 'exam-workflow-pipeline' })}
          </div>
          <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:10px;" class="imis-mid-row">
            <div class="imis-card imis-v2-card" style="background:${card};">
              <div class="imis-card-title" style="color:${accent};">
                <i class="fa fa-school"></i> Institutions
                <span id="ent-list-hint" style="font-size:9px;color:#8ab4cc;font-weight:normal;margin-left:6px;">Click a row to drill down</span>
              </div>
              <div id="ent-inst-list" style="max-height:280px;overflow-y:auto;">
                <div class="imis-loading">Loading institutions</div>
              </div>
            </div>
            <div class="imis-card imis-v2-card" style="background:${card};">
              <div class="imis-card-title" style="color:${accent};"><i class="fa fa-server"></i> Platform Health</div>
              <div id="ent-platform-health"><div class="imis-loading">Loading platform health</div></div>
            </div>
          </div>
          <div class="imis-card imis-v2-card" style="background:rgba(239,68,68,0.04);margin-top:10px;">
            <div class="imis-card-title" style="color:#ff7070;"><i class="fa fa-shield-halved"></i> Security (Live)</div>
            <div id="ent-security-kpis" class="imis-kpi-row cols-3"></div>
            <div class="imis-chart-wrap" style="height:100px;margin-top:8px;">
              <canvas id="chart-ent-security" role="img" aria-label="Failed login trend last 7 days"></canvas>
            </div>
          </div>
          <div id="ent-national-analytics" class="imis-card imis-v2-card" style="background:${card};margin-top:10px;">
            <div class="imis-card-title" style="color:${accent};"><i class="fa fa-map"></i> National Analytics (Live)</div>
            <div id="ent-national-summary" class="imis-kpi-row cols-3" style="margin-bottom:8px;"></div>
            <div id="ent-county-table" class="moe-table-wrap" style="margin-bottom:8px;max-height:140px;overflow-y:auto;"></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div class="imis-chart-wrap" style="height:200px;"><canvas id="chart-ent-county-inst" role="img" aria-label="Institutions per county"></canvas></div>
              <div class="imis-chart-wrap" style="height:200px;"><canvas id="chart-ent-county-learners" role="img" aria-label="Learners per county"></canvas></div>
            </div>
          </div>
          <div id="ent-work-queue">${V.renderWorkQueue('Enterprise Action Center', [
            { title: 'Institution Approvals', badgeId: 'ent-wq-approvals-badge', listId: 'ent-wq-approvals' },
            { title: 'User Approvals', badgeId: 'ent-wq-users-badge', listId: 'ent-wq-users' }
          ])}</div>
        </div>
        <div id="ent-drill-view" style="display:none;">
          <div class="imis-v2-breadcrumb" id="ent-breadcrumb" style="color:#8ab4cc;font-size:11px;margin-bottom:8px;">
            National View &gt; <span id="ent-drill-breadcrumb-name">—</span>
          </div>
          <div class="imis-kpi-row">
            <div class="imis-kpi accent-gold" style="background:${card};">
              <div class="imis-kpi-value" id="ent-drill-name" style="font-size:14px;">—</div>
              <div class="imis-kpi-label">Institution</div>
            </div>
            ${V.kpiCard({ id: 'ent-drill-learners', label: 'Learners', icon: 'fa-user-graduate', border: V.BORDER.blue, bg: card, module: 'admission' })}
            ${V.kpiCard({ id: 'ent-drill-teachers', label: 'Teachers', icon: 'fa-chalkboard-user', border: V.BORDER.teal, bg: card, module: 'staff-teachers' })}
            ${V.kpiCard({ id: 'ent-drill-att', label: 'Attendance Today', icon: 'fa-user-check', border: V.BORDER.green, bg: card, module: 'attendance-learners' })}
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};"><i class="fa fa-circle-info"></i> Institution Details</div>
            <div id="ent-drill-rows"></div>
          </div>
        </div>
      </div>
    `);

    document.getElementById('ent-back-btn')?.addEventListener('click', () => this.showOverview());
    const runSearch = () => {
      const q = document.getElementById('ent-search')?.value?.trim() || '';
      void this.populateInstitutionSelect(q);
    };
    document.getElementById('ent-search-btn')?.addEventListener('click', runSearch);
    document.getElementById('ent-search')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); runSearch(); }
    });
    document.getElementById('ent-search')?.addEventListener('input', (e) => {
      clearTimeout(this.searchTimer);
      this.searchTimer = setTimeout(() => this.populateInstitutionSelect(e.target.value.trim()), 300);
    });
    document.getElementById('ent-inst-select')?.addEventListener('change', (e) => {
      const id = Number(e.target.value) || 0;
      const opt = e.target.selectedOptions[0];
      const label = id ? (opt?.dataset?.name || opt?.textContent || '') : '';
      IMIS_DATA.setSsdInstitutionScope(id, label);
      this._updateViewingChip(id, label);
      if (id) void this.showDrilldown(id);
      else { this.showOverview(); void this.loadAll(); }
    });
  },

  _updateViewingChip(id, label) {
    const chip = document.getElementById('ent-viewing-chip');
    if (!chip) return;
    if (id && label) {
      chip.style.display = 'inline-flex';
      chip.textContent = `Viewing: ${label}`;
    } else {
      chip.style.display = 'none';
      chip.textContent = '';
    }
  },

  async populateInstitutionSelect(query = '') {
    const select = document.getElementById('ent-inst-select');
    const countEl = document.getElementById('ent-inst-count');
    if (!select) return;

    const portalItems = (() => {
      try {
        const rows = window.portalContext?.institution_scope_options
          || JSON.parse(sessionStorage.getItem('imis_institution_options') || '[]');
        if (!Array.isArray(rows) || !rows.length) return null;
        return rows.map((i) => ({
          id: i.id,
          name: i.institution_name || i.name || '',
          code: i.institution_code || i.code || '',
          county: i.county || '',
          isActive: i.is_active !== 0 && i.is_active !== false,
          learners: Number(i.learners || 0),
          teachers: Number(i.teachers || 0)
        }));
      } catch (_) {
        return null;
      }
    })();

    if (portalItems?.length && !query) {
      this._applyInstitutionItems(portalItems);
    } else {
      select.innerHTML = '<option value="">Loading institutions…</option>';
    }

    const result = await IMIS_DATA.getInstitutionList(query);
    const items = result?.items?.length ? result.items : (portalItems || []);
    this._applyInstitutionItems(items);
  },

  _applyInstitutionItems(items) {
    const select = document.getElementById('ent-inst-select');
    const countEl = document.getElementById('ent-inst-count');
    if (!select) return;
    this.allInstitutions = items || [];

    const selectedId = IMIS_DATA.getSsdInstitutionId?.() || '';
    select.innerHTML = '<option value="">— All institutions (national view) —</option>' +
      items.map((i) => {
        const label = `${i.name || 'Unnamed'}${i.code ? ` (${i.code})` : ''}${i.county ? ` · ${i.county}` : ''}`;
        const sel = Number(selectedId) === Number(i.id) ? ' selected' : '';
        return `<option value="${i.id}" data-name="${(i.name || '').replace(/"/g, '&quot;')}"${sel}>${label}</option>`;
      }).join('');

    if (countEl) {
      countEl.textContent = items.length ? `${items.length} institution${items.length === 1 ? '' : 's'}` : '0 institutions';
    }
    void this.renderInstitutionList(items);
  },

  renderInstitutionList(items) {
    const listEl = document.getElementById('ent-inst-list');
    if (!listEl) return;

    if (!items.length) {
      listEl.innerHTML = `<div style="font-size:11px;opacity:0.85;padding:12px 0;line-height:1.5;color:#8ab4cc;">
        No institutions in list. If you are SSD, open F12 → Network and check <code>/api/enterprise/institutions</code> and <code>/api/auth/me</code>.
        Contact SSD to register institutions, or restart the server if requests time out.</div>`;
      return;
    }

    listEl.innerHTML = items.slice(0, 50).map((i) => {
      const statusCol = i.isActive !== false ? 'var(--imis-green)' : 'var(--imis-red)';
      const statusLabel = i.isActive !== false ? 'Active' : 'Inactive';
      const isSelected = Number(IMIS_DATA.getSsdInstitutionId?.() || 0) === Number(i.id);
      return `<div class="imis-stat-row ent-inst-row${isSelected ? ' ent-inst-row--selected' : ''}" data-id="${i.id}" style="cursor:pointer;${isSelected ? 'background:rgba(212,175,55,0.12);' : ''}" title="Click to select and view">
        <span class="stat-label" style="color:#8ab4cc;">${i.name || '—'}${i.code ? `<span style="opacity:0.65;font-size:9px;"> · ${i.code}</span>` : ''}</span>
        <span class="stat-value" style="color:#d4af37;font-size:9px;text-align:right;">${i.county || '—'} · ${IMIS_DATA.safe(i.learners, 0)} learners <span style="color:${statusCol};margin-left:4px;">${statusLabel}</span></span>
      </div>`;
    }).join('');

    listEl.querySelectorAll('.ent-inst-row').forEach((row) => {
      row.addEventListener('click', () => {
        const id = Number(row.dataset.id);
        if (!id) return;
        const select = document.getElementById('ent-inst-select');
        if (select) select.value = String(id);
        const item = items.find((x) => Number(x.id) === id);
        IMIS_DATA.setSsdInstitutionScope(id, item?.name || '');
        this._updateViewingChip(id, item?.name || '');
        void this.showDrilldown(id);
      });
    });
  },

  showOverview() {
    this.drillInstitutionId = null;
    IMIS_DATA.setSsdInstitutionScope(0, '');
    const ov = document.getElementById('ent-overview-view');
    const drill = document.getElementById('ent-drill-view');
    if (ov) ov.style.display = 'block';
    if (drill) drill.style.display = 'none';
    const back = document.getElementById('ent-back-btn');
    if (back) back.style.display = 'none';
    const select = document.getElementById('ent-inst-select');
    if (select && !IMIS_DATA.getSsdInstitutionId?.()) select.value = '';
    this._updateViewingChip(0, '');
  },

  async showDrilldown(institutionId) {
    this.drillInstitutionId = institutionId;
    const item = (this.allInstitutions || []).find((x) => Number(x.id) === Number(institutionId));
    if (Number(IMIS_DATA.getSsdInstitutionId?.() || 0) !== Number(institutionId)) {
      IMIS_DATA.setSsdInstitutionScope(institutionId, item?.name || '');
    }
    this._updateViewingChip(institutionId, item?.name || '');

    document.getElementById('ent-overview-view').style.display = 'none';
    document.getElementById('ent-drill-view').style.display = 'block';
    document.getElementById('ent-back-btn').style.display = 'inline-flex';
    const bcName = document.getElementById('ent-drill-breadcrumb-name');
    if (bcName) bcName.textContent = item?.name || 'Institution';
    document.getElementById('ent-drill-rows').innerHTML = '<div class="imis-loading">Loading institution details</div>';

    const data = await IMIS_DATA.getInstitutionDrilldown(institutionId);
    if (!data) {
      document.getElementById('ent-drill-rows').innerHTML = '<div style="font-size:10px;opacity:0.5;padding:8px 0;">Could not load institution</div>';
      return;
    }

    const inst = data.institution || {};
    document.getElementById('ent-drill-name').textContent = inst.name || '—';
    IMIS_V2.setKPI('ent-drill-learners', IMIS_DATA.safe(data.learners?.total, 0).toLocaleString());
    IMIS_V2.setKPI('ent-drill-teachers', IMIS_DATA.safe(data.teachers, 0).toLocaleString());
    IMIS_V2.setKPI('ent-drill-att', `${IMIS_DATA.safe(data.learnerAttendanceTodayPct, 0).toFixed(1)}%`);

    document.getElementById('ent-drill-rows').innerHTML = `
      ${IMIS_V2.statRow('Code', inst.code || '—', '#ffffff')}
      ${IMIS_V2.statRow('County', inst.county || '—', '#ffffff')}
      ${IMIS_V2.statRow('Level', IMIS_DATA.resolveInstitutionLevelLabel?.(inst) || inst.level || '—', '#ffffff')}
      ${IMIS_V2.statRow('Status', inst.isActive ? 'Active' : 'Inactive', inst.isActive ? 'var(--imis-green)' : 'var(--imis-red)')}
      ${IMIS_V2.statRow('Boys / Girls', `${IMIS_DATA.safe(data.learners?.boys, 0)} / ${IMIS_DATA.safe(data.learners?.girls, 0)}`, '#ffffff')}
      ${IMIS_V2.statRow('Fees Collected (Year)', `KES ${Number(data.feeCollectedYear || 0).toLocaleString('en-KE')}`, '#d4af37')}`;
  },

  _renderPlatformHealth(health) {
    const el = document.getElementById('ent-platform-health');
    if (!el || !health) return;
    const ok = health.status === 'ok';
    const badge = document.getElementById('ent-health-badge');
    if (badge) {
      badge.textContent = ok ? 'System OK' : 'Degraded';
      badge.style.background = ok ? 'rgba(46,204,113,0.2)' : 'rgba(231,76,60,0.2)';
      badge.style.color = ok ? 'var(--imis-green)' : 'var(--imis-red)';
    }
    const cpu = health.cpu_pct;
    const ram = health.ram_pct;
    const storage = health.storage_pct;
    const net = health.network_mbps;
    const onlineSessions = IMIS_DATA.safe(health.online_sessions, 0);
    const hostMetrics = health.host_metrics_available !== false && cpu != null;

    el.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;">
        <div>
          <div class="imis-stat-row"><span class="stat-label">Server Health</span><span class="stat-value">${ok ? 'OK' : 'Degraded'}</span></div>
          ${hostMetrics
            ? `<div class="imis-stat-row"><span class="stat-label">CPU Usage</span></div>${IMIS_V2.progressBar(cpu, 100)}
          <div class="imis-stat-row"><span class="stat-label">RAM Usage</span></div>${IMIS_V2.progressBar(ram, 100)}
          <div class="imis-stat-row"><span class="stat-label">Storage</span></div>${IMIS_V2.progressBar(storage, 100)}
          <div class="imis-stat-row"><span class="stat-label">Network</span><span class="stat-value">${net} Mbps</span></div>`
            : `<div class="imis-stat-row"><span class="stat-label">Host metrics</span><span class="stat-value" style="font-size:10px;">Unavailable on this host</span></div>`}
        </div>
        <div>
          ${IMIS_V2.statRow('API Health', ok ? 'OK' : 'DOWN', ok ? '#6ee89a' : '#ff7070', 'fa-plug')}
          ${IMIS_V2.statRow('SMS Gateway', health.sms_gateway_status || '—', /ok/i.test(String(health.sms_gateway_status)) ? '#6ee89a' : '#ff7070')}
          ${IMIS_V2.statRow('Email Gateway', health.email_gateway_status || '—', /ok/i.test(String(health.email_gateway_status)) ? '#6ee89a' : '#ff7070')}
          ${IMIS_V2.statRow('AI Services', health.ai_service_status || '—', /ok/i.test(String(health.ai_service_status)) ? '#6ee89a' : '#ff7070')}
          ${IMIS_V2.statRow('Online Now', String(onlineSessions), '#40c9a2')}
        </div>
        <div>
          <div class="imis-stat-row"><span class="stat-label">Logins (24h by hour)</span></div>
          <div class="imis-chart-wrap" style="height:80px;"><canvas id="chart-ent-sessions" role="img" aria-label="Active sessions by hour"></canvas></div>
        </div>
      </div>`;

    if (window.IMIS_CHARTS?.drawSimpleLine && health.sessions_by_hour) {
      const labels = Array.from({ length: 24 }, (_, i) => `${i}:00`);
      IMIS_CHARTS.drawSimpleLine('chart-ent-sessions', labels, health.sessions_by_hour, '#40c9a2');
    }
  },

  _renderSecurityLive(security) {
    const kpis = document.getElementById('ent-security-kpis');
    if (!kpis) return;
    if (!security) {
      kpis.innerHTML = '<div class="small-note" style="padding:8px;color:#8ab4cc;">Security data unavailable.</div>';
      return;
    }
    const metrics = [
      ['Failed Logins (24h)', String(IMIS_DATA.safe(security.failed_logins_24h, 0)), '#ff7070'],
      ['Locked Accounts', String(IMIS_DATA.safe(security.locked_accounts, 0)), '#ffbb45'],
      ['Password Resets (7d)', String(IMIS_DATA.safe(security.password_resets_7d, 0)), '#74b9ff']
    ];
    kpis.innerHTML = metrics.map(([label, val, col]) => `
      <div class="imis-kpi" style="background:#121830;border-left:3px solid ${col};">
        <div class="imis-kpi-value" style="color:${col};">${val}</div>
        <div class="imis-kpi-label">${label}</div>
      </div>`).join('');

    if (window.IMIS_CHARTS?.drawSimpleBar && security.trend?.values) {
      IMIS_CHARTS.drawSimpleBar(
        'chart-ent-security',
        security.trend.labels || [],
        security.trend.values || [],
        '#ef4444'
      );
    }
  },

  _renderNationalLive(national) {
    const summary = document.getElementById('ent-national-summary');
    if (summary) {
      if (!national) {
        summary.innerHTML = '<div class="small-note" style="color:#8ab4cc;">No national analytics data.</div>';
      } else {
        const current = IMIS_DATA.safe(national.enrollment?.current, 0);
        const last = IMIS_DATA.safe(national.enrollment?.last_year, 0);
        const trend = IMIS_DATA.safe(national.enrollment?.trend, 0);
        const trendLabel = trend > 0 ? `Post. ${trend}` : trend < 0 ? `Neg. ${Math.abs(trend)}` : 'Constant';
        summary.innerHTML = `
          <div class="imis-kpi" style="background:#121830;border-left:3px solid #40c9a2;">
            <div class="imis-kpi-value" style="color:#40c9a2;">${current.toLocaleString()} / ${last.toLocaleString()}</div>
            <div class="imis-kpi-label">Enrollment This Year / Last Year</div>
          </div>
          <div class="imis-kpi" style="background:#121830;border-left:3px solid #d4af37;">
            <div class="imis-kpi-value" style="color:#f5d060;">${trendLabel}</div>
            <div class="imis-kpi-label">Enrollment Trend</div>
          </div>
          <div class="imis-kpi" style="background:#121830;border-left:3px solid #22c55e;">
            <div class="imis-kpi-value" style="color:#6ee89a;">${IMIS_DATA.safe(national.attendance_rate_7d, 0).toFixed(1)}%</div>
            <div class="imis-kpi-label">Learner Attendance (7 days)</div>
          </div>`;
      }
    }
    const counties = national?.counties || [];
    const countyTable = document.getElementById('ent-county-table');
    if (countyTable) {
      if (counties.length) {
        countyTable.innerHTML = `<table class="moe-data-table"><thead><tr><th>County</th><th>Institutions</th><th>Learners</th></tr></thead><tbody>${
          counties.slice(0, 15).map((c) => `<tr><td>${c.county || '—'}</td><td>${IMIS_DATA.safe(c.institutions, 0)}</td><td>${IMIS_DATA.safe(c.learners, 0).toLocaleString()}</td></tr>`).join('')
        }</tbody></table>`;
      } else {
        countyTable.innerHTML = '<div class="small-note" style="color:#8ab4cc;">No county breakdown available.</div>';
      }
    }
    const countyLabels = counties.map((c) => c.county || '—');
    const instCounts = counties.map((c) => IMIS_DATA.safe(c.institutions, 0));
    const learnerCounts = counties.map((c) => IMIS_DATA.safe(c.learners, 0));
    if (window.IMIS_CHARTS?.drawSimpleBar && countyLabels.length) {
      IMIS_CHARTS.drawSimpleBar('chart-ent-county-inst', countyLabels.slice(0, 8), instCounts.slice(0, 8), '#5b8fc9');
      IMIS_CHARTS.drawSimpleBar('chart-ent-county-learners', countyLabels.slice(0, 8), learnerCounts.slice(0, 8), '#40c9a2');
    }
  },

  async _loadWorkQueues() {
    const [approvals, users] = await Promise.all([
      IMIS_DATA.getEnterprisePendingApprovals?.(),
      IMIS_DATA.getEnterprisePendingUsers?.()
    ]);

    const fill = (listId, badgeId, items, renderItem) => {
      const list = document.getElementById(listId);
      const badge = document.getElementById(badgeId);
      const rows = items?.items || [];
      if (badge) badge.textContent = String(rows.length);
      if (!list) return;
      list.innerHTML = rows.length
        ? rows.slice(0, 5).map(renderItem).join('')
        : '<div style="font-size:10px;color:#8ab4cc;padding:6px 0;">No pending items</div>';
    };

    fill('ent-wq-approvals', 'ent-wq-approvals-badge', approvals, (r) =>
      `<div class="imis-stat-row"><span class="stat-label">${r.name || '—'}</span><span class="stat-value" style="font-size:9px;">${r.date ? new Date(r.date).toLocaleDateString() : '—'}</span></div>`);
    fill('ent-wq-users', 'ent-wq-users-badge', users, (r) =>
      `<div class="imis-stat-row"><span class="stat-label">${r.full_name || r.username || '—'}</span><span class="stat-value" style="font-size:9px;">${r.role || '—'}</span></div>`);
  },

  async loadAll() {
    const V = IMIS_V2;
    const userEl = document.getElementById('ent-user-name');
    if (userEl) userEl.textContent = sessionStorage.getItem('imis_display_name') || '—';

    const settled = await Promise.allSettled([
      IMIS_DATA.getEnterpriseStats(),
      IMIS_DATA.getSystemHealth(),
      IMIS_DATA.getEnterpriseSecuritySummary?.(),
      IMIS_DATA.getEnterpriseNationalAnalytics?.(),
      this._loadWorkQueues()
    ]);
    const stats = settled[0].status === 'fulfilled' ? settled[0].value : null;
    const health = settled[1].status === 'fulfilled' ? settled[1].value : null;
    const security = settled[2].status === 'fulfilled' ? settled[2].value : null;
    const national = settled[3].status === 'fulfilled' ? settled[3].value : null;

    if (stats) {
      const total = IMIS_DATA.safe(stats.institutions?.total, 0);
      const active = IMIS_DATA.safe(stats.institutions?.active, 0);
      const pending = Math.max(0, total - active);
      V.setKPI('ent-kpi-inst-total', total.toLocaleString(), `${active} active`);
      V.setKPI('ent-kpi-inst-active', active.toLocaleString(), total ? `${Math.round((active / total) * 100)}% of total` : '—');
      V.setKPI('ent-kpi-inst-pending', pending.toLocaleString(), `${pending} pending · inactive`);
      V.setKPI('ent-kpi-inst-new', IMIS_DATA.safe(stats.newInstitutionsThisMonth, 0).toLocaleString(), 'Registered this month');
      V.setKPI('ent-kpi-users', IMIS_DATA.safe(stats.users?.total, 0).toLocaleString(), `Active: ${IMIS_DATA.safe(stats.users?.active, 0).toLocaleString()}`);
      V.setKPI('ent-kpi-online', IMIS_DATA.safe(stats.onlineNow, 0).toLocaleString(), 'Sessions in last 15 min');
      V.setKPI('ent-kpi-learners', IMIS_DATA.safe(stats.learners, 0).toLocaleString());
      V.setKPI('ent-kpi-teachers', IMIS_DATA.safe(stats.teachers, 0).toLocaleString());
      V.setKPI('ent-kpi-support', IMIS_DATA.safe(stats.supportStaff, 0).toLocaleString());
      V.setKPI('ent-kpi-parents', IMIS_DATA.safe(stats.parents, 0).toLocaleString());
      V.setKPI('ent-kpi-sp', IMIS_DATA.safe(stats.serviceProviders, 0).toLocaleString());
      const m = IMIS_DATA.safe(stats.learnersMale, 0);
      const f = IMIS_DATA.safe(stats.learnersFemale, 0);
      V.setKPI('ent-kpi-learners-m', m.toLocaleString());
      V.setKPI('ent-kpi-learners-f', f.toLocaleString());
      V.setKPI('ent-kpi-gpi', m > 0 ? (f / m).toFixed(2) : '—', 'National learner parity');
      V.setKPI('ent-kpi-discipline', IMIS_DATA.safe(stats.disciplineCases, 0).toLocaleString(), 'Misconduct register');
      V.setKPI('ent-kpi-exam-batches', IMIS_DATA.safe(stats.activeExamBatches, 0).toLocaleString(), 'Exam workflow');
    } else {
      V.setKPI('ent-kpi-inst-total', '—', 'API unavailable — check MySQL / restart server');
    }

    this._renderPlatformHealth(health);
    this._renderSecurityLive(security);

    IMIS_V2.scheduleCharts(() => {
      this._renderNationalLive(national);
    });

    const scopedId = IMIS_DATA.getSsdInstitutionId?.();
    if (scopedId) {
      await this.populateInstitutionSelect('');
      const select = document.getElementById('ent-inst-select');
      if (select) select.value = String(scopedId);
      await this.showDrilldown(scopedId);
    } else {
      await this.populateInstitutionSelect('');
      IMIS_V2.scheduleCharts(() => this._renderNationalLive(national));
    }
  }
};
