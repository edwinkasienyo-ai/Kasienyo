const SP_DASHBOARD = {
  panel: null,

  async init() {
    this.panel = document.getElementById('panel-sp');
    if (!this.panel) return;
    this.panel.style.display = 'block';
    this.render();
    IMIS_V2.bindSections(this.panel);
    IMIS_V2.startClock('portal-clock');
    await this.loadAll();
  },

  render() {
    const V = IMIS_V2;
    const card = V.PORTALS.sp.card;
    const accent = V.PORTALS.sp.accent;
    this.panel.innerHTML = V.shell('sp', `
      ${V.renderHeader({
        portal: 'sp',
        title: '<i class="fa fa-truck-field"></i> <span id="sp-name">Loading...</span>',
        subtitle: 'Service Provider Portal · <span id="sp-inst-name">—</span>',
        rightExtra: '<span class="imis-pill" style="background:#ffbb45;color:#10141f;">Provider</span>'
      })}
      <div class="imis-dash-body">
        <div class="imis-kpi-row">
          ${V.kpiCard({ id: 'sp-kpi-tenders', label: 'Active Tenders', icon: 'fa-file-contract', border: V.BORDER.orange, bg: card, module: 'finance-fee-status' })}
          ${V.kpiCard({ id: 'sp-kpi-apps-total', label: 'Total Applications', icon: 'fa-folder-open', border: V.BORDER.blue, bg: card, module: 'service-providers-hub' })}
          ${V.kpiCard({ id: 'sp-kpi-apps-pending', label: 'Pending Applications', icon: 'fa-hourglass-half', border: V.BORDER.gold, bg: card, module: 'service-providers-hub' })}
          ${V.kpiCard({ id: 'sp-kpi-apps-approved', label: 'Approved Applications', icon: 'fa-circle-check', border: V.BORDER.green, bg: card, module: 'service-providers-hub' })}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;" class="imis-mid-row">
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-file-contract"></i> Tender Activity
            </div>
            <div id="sp-tender-rows">
              <div class="imis-loading">Loading tender data</div>
            </div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-clipboard-check"></i> Application Status
            </div>
            <div id="sp-app-rows">
              <div class="imis-loading">Loading applications</div>
            </div>
          </div>
        </div>
        <div class="imis-card imis-v2-card" style="background:${card};">
          <div class="imis-card-title" style="color:${accent};">
            <i class="fa fa-circle-info"></i> Provider Summary
          </div>
          <div id="sp-summary-rows"></div>
        </div>
        ${window.IMIS_V2_CATALOG ? IMIS_V2_CATALOG.renderExtras('sp', card) : ''}
      </div>
    `);
  },

  async loadAll() {
    const V = IMIS_V2;
    document.getElementById('sp-name').textContent =
      sessionStorage.getItem('imis_display_name') || 'Service Provider';
    document.getElementById('sp-inst-name').textContent =
      IMIS_DATA.getInstitutionDisplayName?.('—') || '—';

    const data = await IMIS_DATA.getSPDashboard();
    if (!data) {
      document.getElementById('sp-tender-rows').innerHTML =
        '<div style="font-size:10px;color:#a0a8b8;opacity:0.6;padding:8px 0;">No tender data available</div>';
      document.getElementById('sp-app-rows').innerHTML =
        '<div style="font-size:10px;color:#a0a8b8;opacity:0.6;padding:8px 0;">No application data available</div>';
      return;
    }

    const apps = data.applications || {};
    V.setKPI('sp-kpi-tenders', IMIS_DATA.safe(data.activeTenders, 0).toLocaleString());
    V.setKPI('sp-kpi-apps-total', IMIS_DATA.safe(apps.total, 0).toLocaleString());
    V.setKPI('sp-kpi-apps-pending', IMIS_DATA.safe(apps.pending, 0).toLocaleString());
    V.setKPI('sp-kpi-apps-approved', IMIS_DATA.safe(apps.approved, 0).toLocaleString());

    document.getElementById('sp-tender-rows').innerHTML = `
      ${V.statRow('Active Tenders', IMIS_DATA.safe(data.activeTenders, 0), '#ffbb45')}
      ${V.statRow('Institution Scope', data.institution_id ? 'Institution-linked' : 'Platform-wide', '#ffffff')}
    `;

    document.getElementById('sp-app-rows').innerHTML = `
      ${V.statRow('Total Applications', IMIS_DATA.safe(apps.total, 0), '#ffffff')}
      ${V.statRow('Pending Review', IMIS_DATA.safe(apps.pending, 0), '#ffbb45')}
      ${V.statRow('Approved', IMIS_DATA.safe(apps.approved, 0), '#6ee89a')}
    `;

    document.getElementById('sp-summary-rows').innerHTML = `
      ${V.statRow('Provider ID', data.provider_id || '—', '#ffffff')}
      ${V.statRow('Open Tenders', IMIS_DATA.safe(data.activeTenders, 0), '#ffbb45')}
      ${V.statRow('Applications Pending', IMIS_DATA.safe(apps.pending, 0), '#ffbb45')}
    `;
    if (window.IMIS_V2_CATALOG) IMIS_V2_CATALOG.hydrate('sp', {});
  }
};
