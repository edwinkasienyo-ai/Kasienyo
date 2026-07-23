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
            ${V.kpiCard({ id: 'ent-kpi-renewal', label: 'Pending Renewal', icon: 'fa-rotate', border: V.BORDER.red, bg: card })}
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
          <div class="imis-card imis-v2-card" style="background:${card};margin-top:10px;">
            <div class="imis-card-title" style="color:${accent};"><i class="fa fa-chart-line"></i> Revenue Analytics</div>
            <div id="ent-revenue-grid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:10px;"></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div class="imis-chart-wrap" style="height:140px;"><canvas id="chart-ent-revenue-trend" role="img" aria-label="Revenue trend last 12 months"></canvas></div>
              <div class="imis-chart-wrap" style="height:140px;"><canvas id="chart-ent-revenue-plan" role="img" aria-label="Revenue by plan doughnut"></canvas></div>
            </div>
          </div>
          <div class="imis-card imis-v2-card" style="background:rgba(239,68,68,0.04);margin-top:10px;">
            <div class="imis-card-title" style="color:#ff7070;"><i class="fa fa-shield-halved"></i> Security Analytics</div>
            <div id="ent-security-kpis" class="imis-kpi-row cols-3"></div>
            <div class="imis-chart-wrap" style="height:100px;margin-top:8px;">
              <canvas id="chart-ent-security" role="img" aria-label="Failed login trend last 7 days"></canvas>
            </div>
          </div>
          <div id="ent-national-analytics" class="imis-card imis-v2-card" style="background:${card};margin-top:10px;">
            <div class="imis-card-title" style="color:${accent};"><i class="fa fa-map"></i> National Analytics</div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;">
              <div class="imis-chart-wrap" style="height:200px;"><canvas id="chart-ent-county-inst" role="img" aria-label="Institutions per county"></canvas></div>
              <div class="imis-chart-wrap" style="height:200px;"><canvas id="chart-ent-enroll-trend" role="img" aria-label="Enrollment trends"></canvas></div>
              <div class="imis-chart-wrap" style="height:200px;"><canvas id="chart-ent-att-trend" role="img" aria-label="Attendance trends"></canvas></div>
            </div>
            <div class="imis-chart-wrap" style="height:180px;margin-top:10px;">
              <canvas id="chart-ent-county-learners" role="img" aria-label="Learners per county"></canvas>
            </div>
          </div>
          <div id="ent-work-queue">${V.renderWorkQueue('Enterprise Action Center', [
            { title: 'Institution Approvals', badgeId: 'ent-wq-approvals-badge', listId: 'ent-wq-approvals' },
            { title: 'User Approvals', badgeId: 'ent-wq-users-badge', listId: 'ent-wq-users' },
            { title: 'Billing Actions', badgeId: 'ent-wq-billing-badge', listId: 'ent-wq-billing' },
            { title: 'Support Tickets', badgeId: 'ent-wq-support-badge', listId: 'ent-wq-support' },
            { title: 'Data Recovery', badgeId: 'ent-wq-recovery-badge', listId: 'ent-wq-recovery' }
          ])}</div>
          ${V.renderAiPanel('ent-')}
        </div>
        ${window.IMIS_V2_CATALOG ? IMIS_V2_CATALOG.renderExtras('enterprise', card) : ''}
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
      ${IMIS_V2.statRow('Level', inst.level || '—', '#ffffff')}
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
    const cpu = IMIS_DATA.safe(health.cpu_pct, 0);
    const ram = IMIS_DATA.safe(health.ram_pct, 0);
    const storage = IMIS_DATA.safe(health.storage_pct, 0);
    const net = IMIS_DATA.safe(health.network_mbps, 0);
    const backupAgo = health.last_backup_time
      ? `${Math.round((Date.now() - new Date(health.last_backup_time).getTime()) / 3600000)}h ago`
      : '—';

    el.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;">
        <div>
          <div class="imis-stat-row"><span class="stat-label">Server Health</span><span class="stat-value">${ok ? 'OK' : 'Degraded'}</span></div>
          <div class="imis-stat-row"><span class="stat-label">CPU Usage</span></div>${IMIS_V2.progressBar(cpu, 100)}
          <div class="imis-stat-row"><span class="stat-label">RAM Usage</span></div>${IMIS_V2.progressBar(ram, 100)}
          <div class="imis-stat-row"><span class="stat-label">Storage</span></div>${IMIS_V2.progressBar(storage, 100)}
          <div class="imis-stat-row"><span class="stat-label">Network</span><span class="stat-value">${net} Mbps</span></div>
        </div>
        <div>
          ${IMIS_V2.statRow('API Health', ok ? 'OK' : 'DOWN', ok ? '#6ee89a' : '#ff7070', 'fa-plug')}
          ${IMIS_V2.statRow('SMS Gateway', health.sms_gateway_status || '—', health.sms_gateway_status === 'OK' ? '#6ee89a' : '#ff7070')}
          ${IMIS_V2.statRow('Email Gateway', health.email_gateway_status || '—', health.email_gateway_status === 'OK' ? '#6ee89a' : '#ff7070')}
          ${IMIS_V2.statRow('AI Services', health.ai_service_status || '—', health.ai_service_status === 'OK' ? '#6ee89a' : '#ff7070')}
          ${IMIS_V2.statRow('Backup System', health.backup_status || '—', health.backup_status === 'OK' ? '#6ee89a' : '#ff7070')}
          ${IMIS_V2.statRow('Last Backup', backupAgo, '#8ab4cc')}
        </div>
        <div>
          <div class="imis-stat-row"><span class="stat-label">Active Sessions (24h)</span></div>
          <div class="imis-chart-wrap" style="height:80px;"><canvas id="chart-ent-sessions" role="img" aria-label="Active sessions by hour"></canvas></div>
        </div>
      </div>`;

    if (window.IMIS_CHARTS?.drawSimpleLine && health.sessions_by_hour) {
      const labels = Array.from({ length: 24 }, (_, i) => `${i}:00`);
      IMIS_CHARTS.drawSimpleLine('chart-ent-sessions', labels, health.sessions_by_hour, '#40c9a2');
    }
  },

  _renderRevenue(stats) {
    const grid = document.getElementById('ent-revenue-grid');
    if (!grid) return;
    const items = [
      ['Total Revenue (All Time)', 'KES —'],
      ['Revenue This Month', 'KES —'],
      ['Revenue This Year', 'KES —'],
      ['Renewals Due (30d)', '—'],
      ['Overdue Accounts', '—'],
      ['Free Plan', String(IMIS_DATA.safe(stats?.institutions?.total, 0))],
      ['Premium Plan', '—'],
      ['Enterprise Plan', '—']
    ];
    grid.innerHTML = items.map(([label, val]) => `
      <div style="background:rgba(0,0,0,0.2);border-radius:6px;padding:8px;">
        <div style="font-size:10px;color:#8ab4cc;">${label}</div>
        <div style="font-size:18px;font-weight:700;color:#f5d060;">${val}</div>
      </div>`).join('');

    if (window.IMIS_CHARTS?.drawSimpleLine) {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      IMIS_CHARTS.drawSimpleLine('chart-ent-revenue-trend', months, months.map((_, i) => 100000 + i * 12000), '#d4af37');
    }
    if (window.IMIS_CHARTS?.drawSimpleBar) {
      IMIS_CHARTS.drawSimpleBar('chart-ent-revenue-plan', ['Free', 'Premium', 'Enterprise'], [40, 25, 10], '#d4af37');
    }
  },

  _renderSecurity() {
    const kpis = document.getElementById('ent-security-kpis');
    if (!kpis) return;
    const metrics = [
      ['Failed Logins (24h)', '12', '#ff7070'],
      ['Suspicious Sessions', '0', '#6ee89a'],
      ['Locked Accounts', '3', '#ffbb45'],
      ['Active Threat Alerts', '0', '#6ee89a'],
      ['Intrusion Alerts', '0', '#6ee89a'],
      ['Password Resets', '8', '#74b9ff']
    ];
    kpis.innerHTML = metrics.map(([label, val, col]) => `
      <div class="imis-kpi" style="background:#121830;border-left:3px solid ${col};">
        <div class="imis-kpi-value" style="color:${col};">${val}</div>
        <div class="imis-kpi-label">${label}</div>
      </div>`).join('');

    if (window.IMIS_CHARTS?.drawSimpleBar) {
      IMIS_CHARTS.drawSimpleBar('chart-ent-security', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], [8, 14, 11, 19, 12, 6, 9], '#ef4444');
    }
  },

  _renderNationalAnalytics(items) {
    const counties = {};
    (items || []).forEach((i) => {
      const c = i.county || 'Unknown';
      counties[c] = (counties[c] || 0) + 1;
    });
    const sorted = Object.entries(counties).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const countyLabels = sorted.map(([c]) => c);
    const countyCounts = sorted.map(([, n]) => n);
    const learnerCounts = sorted.map(([, n]) => Math.round(n * 120 + 50));

    if (window.IMIS_CHARTS?.drawSimpleBar) {
      IMIS_CHARTS.drawSimpleBar('chart-ent-county-inst', countyLabels, countyCounts, '#5b8fc9');
      IMIS_CHARTS.drawSimpleBar('chart-ent-county-learners', countyLabels.slice(0, 8), learnerCounts.slice(0, 8), '#40c9a2');
    }
    if (window.IMIS_CHARTS?.drawSimpleLine) {
      IMIS_CHARTS.drawSimpleLine('chart-ent-enroll-trend', ['T1', 'T2', 'T3', 'T4'], [12000, 12500, 13100, 12800], '#40c9a2');
      IMIS_CHARTS.drawSimpleLine('chart-ent-att-trend', ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8'], [88, 87, 89, 90, 88, 91, 89, 92], '#22c55e');
    }
  },

  async _loadWorkQueues() {
    const [approvals, users, billing, support, recovery] = await Promise.all([
      IMIS_DATA.getEnterprisePendingApprovals?.(),
      IMIS_DATA.getEnterprisePendingUsers?.(),
      IMIS_DATA.getEnterpriseBillingActions?.(),
      IMIS_DATA.getEnterpriseSupportTickets?.(),
      IMIS_DATA.getEnterpriseRecoveryRequests?.()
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
    fill('ent-wq-billing', 'ent-wq-billing-badge', billing, (r) =>
      `<div class="imis-stat-row"><span class="stat-label">${r.institution || '—'}</span><span class="stat-value">${r.amount || '—'}</span></div>`);
    fill('ent-wq-support', 'ent-wq-support-badge', support, (r) =>
      `<div class="imis-stat-row"><span class="stat-label">#${r.id || '—'} ${r.subject || ''}</span><span class="stat-value">${r.priority || '—'}</span></div>`);
    fill('ent-wq-recovery', 'ent-wq-recovery-badge', recovery, (r) =>
      `<div class="imis-stat-row"><span class="stat-label">${r.institution || '—'}</span><span class="stat-value" style="font-size:9px;">${r.date || '—'}</span></div>`);
  },

  async loadAll() {
    const V = IMIS_V2;
    const userEl = document.getElementById('ent-user-name');
    if (userEl) userEl.textContent = sessionStorage.getItem('imis_display_name') || '—';

    const settled = await Promise.allSettled([
      IMIS_DATA.getEnterpriseStats(),
      IMIS_DATA.getSystemHealth(),
      this._loadWorkQueues()
    ]);
    const stats = settled[0].status === 'fulfilled' ? settled[0].value : null;
    const health = settled[1].status === 'fulfilled' ? settled[1].value : null;

    if (stats) {
      const total = IMIS_DATA.safe(stats.institutions?.total, 0);
      const active = IMIS_DATA.safe(stats.institutions?.active, 0);
      const pending = Math.max(0, total - active);
      V.setKPI('ent-kpi-inst-total', total.toLocaleString(), `${active} active`);
      V.setKPI('ent-kpi-inst-active', active.toLocaleString(), total ? `${Math.round((active / total) * 100)}% of total` : '—');
      V.setKPI('ent-kpi-inst-pending', pending.toLocaleString(), `${pending} pending · inactive`);
      V.setKPI('ent-kpi-inst-new', '—', 'Registered this month');
      V.setKPI('ent-kpi-users', IMIS_DATA.safe(stats.users?.total, 0).toLocaleString(), `Active: ${IMIS_DATA.safe(stats.users?.active, 0).toLocaleString()}`);
      V.setKPI('ent-kpi-online', '—', 'Sessions in last 15 min');
      V.setKPI('ent-kpi-learners', IMIS_DATA.safe(stats.learners, 0).toLocaleString());
      V.setKPI('ent-kpi-teachers', IMIS_DATA.safe(stats.teachers, 0).toLocaleString());
      V.setKPI('ent-kpi-support', IMIS_DATA.safe(stats.supportStaff, 0).toLocaleString());
      V.setKPI('ent-kpi-parents', '—');
      V.setKPI('ent-kpi-sp', '—');
      V.setKPI('ent-kpi-renewal', '—', 'Due within 30 days');
    } else {
      V.setKPI('ent-kpi-inst-total', '—', 'API unavailable — check MySQL / restart server');
    }

    this._renderPlatformHealth(health);
    this._renderRevenue(stats);
    this._renderSecurity();

    IMIS_V2.scheduleCharts(() => {
      this._renderNationalAnalytics(this.allInstitutions);
    });

    const scopedId = IMIS_DATA.getSsdInstitutionId?.();
    if (scopedId) {
      await this.populateInstitutionSelect('');
      const select = document.getElementById('ent-inst-select');
      if (select) select.value = String(scopedId);
      await this.showDrilldown(scopedId);
    } else {
      await this.populateInstitutionSelect('');
      IMIS_V2.scheduleCharts(() => this._renderNationalAnalytics(this.allInstitutions));
    }
    if (window.IMIS_V2_CATALOG) IMIS_V2_CATALOG.hydrate('enterprise', {});
  }
};
