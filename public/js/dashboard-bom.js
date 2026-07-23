const BOM_DASHBOARD = {
  panel: null,

  async init() {
    this.panel = document.getElementById('panel-bom');
    if (!this.panel) return;
    this.panel.style.display = 'block';
    this.render();
    IMIS_V2.bindSections(this.panel);
    IMIS_V2.startClock('portal-clock');
    await this.loadAll();
  },

  render() {
    const V = IMIS_V2;
    const card = V.PORTALS.bom.card;
    const accent = V.PORTALS.bom.accent;
    this.panel.innerHTML = V.shell('bom', `
      ${V.renderHeader({
        portal: 'bom',
        title: '<i class="fa fa-landmark"></i> <span id="bom-inst-name">Loading...</span>',
        subtitle: 'BoM &amp; PA Dashboard · <span id="bom-user-name">—</span> · <span id="bom-meta">—</span>',
        rightExtra: '<span class="imis-pill" style="background:#f5d060;color:#1a1a2e;">Governance</span>'
      })}
      <div class="imis-dash-body">
        <div class="imis-kpi-row">
          ${V.kpiCard({ id: 'bom-kpi-mean', label: 'Institution Mean Score', icon: 'fa-chart-line', border: V.BORDER.blue, bg: card, module: 'system-cbc-editor' })}
          ${V.kpiCard({ id: 'bom-kpi-enrollment', label: 'Enrollment Total', icon: 'fa-users', border: V.BORDER.teal, bg: card, module: 'admission' })}
          ${V.kpiCard({ id: 'bom-kpi-fee-pct', label: 'Fee Collection %', icon: 'fa-percent', border: V.BORDER.green, bg: card, module: 'finance-fee-status' })}
          ${V.kpiCard({ id: 'bom-kpi-collected', label: 'Fees Collected (Year)', icon: 'fa-coins', border: V.BORDER.gold, bg: card, module: 'finance-fee-payments' })}
        </div>
        <div class="imis-kpi-row">
          ${V.kpiCard({ id: 'bom-kpi-expected', label: 'Expected Fees (Year)', icon: 'fa-file-invoice', border: V.BORDER.orange, bg: card, module: 'finance-fee-structure' })}
          ${V.kpiCard({ id: 'bom-kpi-outstanding', label: 'Outstanding Balance', icon: 'fa-circle-exclamation', border: V.BORDER.red, bg: card, module: 'finance-fee-status' })}
          ${V.kpiCard({ id: 'bom-kpi-county', label: 'County', icon: 'fa-map-location-dot', border: V.BORDER.purple, bg: card, module: 'governance-hub' })}
          ${V.kpiCard({ id: 'bom-kpi-level', label: 'Institution Level', icon: 'fa-school', border: V.BORDER.blue, bg: card, module: 'governance-hub' })}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;" class="imis-mid-row">
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-chart-bar"></i> Performance by Subject
            </div>
            <div class="imis-chart-wrap" style="height:130px;">
              <canvas id="chart-bom-performance" role="img" aria-label="Bar chart of exam performance by subject"></canvas>
            </div>
            <div id="bom-perf-rows"></div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-building-columns"></i> Financial Oversight
            </div>
            <div id="bom-finance-rows">
              <div class="imis-loading">Loading finance summary</div>
            </div>
            <div class="imis-chart-wrap" style="height:90px;margin-top:8px;">
              <canvas id="chart-bom-fees" role="img" aria-label="Fee collection donut chart"></canvas>
            </div>
          </div>
        </div>
        <div class="imis-card imis-v2-card" style="background:${card};">
          <div class="imis-card-title" style="color:${accent};">
            <i class="fa fa-school"></i> Institutional Overview
          </div>
          <div id="bom-overview-rows"></div>
        </div>
        ${window.IMIS_V2_CATALOG ? IMIS_V2_CATALOG.renderExtras('bom', card) : ''}
      </div>
    `);
  },

  _fmt(v) {
    return 'KES ' + Number(v || 0).toLocaleString('en-KE', { minimumFractionDigits: 0 });
  },

  async loadAll() {
    const V = IMIS_V2;
    const instName = IMIS_DATA.getInstitutionDisplayName?.() || 'Your Institution';
    document.getElementById('bom-inst-name').textContent = instName;
    document.getElementById('bom-user-name').textContent =
      sessionStorage.getItem('imis_display_name') || '—';

    const [bom, performance, financeRaw] = await Promise.all([
      IMIS_DATA.getBomSummary(),
      IMIS_DATA.getExamPerformance(),
      IMIS_DATA.getFinanceSummary()
    ]);

    const finance = financeRaw ? {
      feeExpected: IMIS_DATA.safe(financeRaw.expectedYear ?? financeRaw.feeExpected, 0),
      feeCollected: IMIS_DATA.safe(financeRaw.collectedYear ?? financeRaw.feeCollected, 0),
      feeOutstanding: IMIS_DATA.safe(financeRaw.outstanding ?? financeRaw.feeOutstanding, 0),
      collectionPct: IMIS_DATA.safe(financeRaw.collectionRatePct ?? financeRaw.collectionPct, 0),
      defaulterCount: IMIS_DATA.safe(financeRaw.defaulters ?? financeRaw.defaulterCount, 0)
    } : null;

    if (bom) {
      document.getElementById('bom-inst-name').textContent =
        bom.institutionName || instName;
      document.getElementById('bom-meta').textContent =
        [bom.county, bom.level].filter(Boolean).join(' · ') || '—';
      V.setKPI('bom-kpi-enrollment', IMIS_DATA.safe(bom.enrollment, 0).toLocaleString());
      V.setKPI('bom-kpi-fee-pct', IMIS_DATA.safe(bom.feeCollectionPct, 0).toFixed(1) + '%');
      V.setKPI('bom-kpi-collected', this._fmt(bom.collectedYear));
      V.setKPI('bom-kpi-expected', this._fmt(bom.expectedYear));
      V.setKPI('bom-kpi-county', bom.county || '—');
      V.setKPI('bom-kpi-level', bom.level || '—');

      document.getElementById('bom-overview-rows').innerHTML = `
        ${V.statRow('Institution', bom.institutionName || instName, '#ffffff')}
        ${V.statRow('Enrollment', `${IMIS_DATA.safe(bom.enrollment, 0).toLocaleString()} learners`, '#ffffff')}
        ${V.statRow('Fee Collection', `${IMIS_DATA.safe(bom.feeCollectionPct, 0).toFixed(1)}%`, '#6ee89a')}
        ${V.statRow('Collected / Expected', `${this._fmt(bom.collectedYear)} / ${this._fmt(bom.expectedYear)}`, '#74b9ff')}
      `;
    } else {
      document.getElementById('bom-meta').textContent = '—';
      document.getElementById('bom-overview-rows').innerHTML =
        '<div style="font-size:10px;color:#a8c4e0;opacity:0.6;padding:8px 0;">No institutional overview data</div>';
    }

    if (performance) {
      const mean = IMIS_DATA.safe(
        performance.schoolMean ?? performance.examMean ?? performance.academicMean,
        0
      );
      V.setKPI('bom-kpi-mean', mean ? mean.toFixed(1) + '%' : '—');

      const subjects = performance.bySubject || performance.byGrade || [];
      if (subjects.length) {
        const labels = subjects.map(s => s.label || s.grade || '—');
        const values = subjects.map(s => IMIS_DATA.safe(s.value ?? s.mean, 0));
        IMIS_CHARTS.drawGradePerformance('chart-bom-performance', labels, values, '#74b9ff');
        document.getElementById('bom-perf-rows').innerHTML =
          subjects.slice(0, 6).map(s =>
            V.statRow(s.label || s.grade || '—', `${IMIS_DATA.safe(s.value ?? s.mean, 0).toFixed(1)}%`, '#ffffff')
          ).join('');
      }
    }

    if (finance) {
      V.setKPI('bom-kpi-outstanding', this._fmt(finance.feeOutstanding));
      if (!bom) {
        V.setKPI('bom-kpi-fee-pct', finance.collectionPct.toFixed(1) + '%');
        V.setKPI('bom-kpi-collected', this._fmt(finance.feeCollected));
        V.setKPI('bom-kpi-expected', this._fmt(finance.feeExpected));
      }
      document.getElementById('bom-finance-rows').innerHTML = `
        ${V.statRow('Expected (Year)', this._fmt(finance.feeExpected), '#ffffff')}
        ${V.statRow('Collected (Year)', `${this._fmt(finance.feeCollected)} (${finance.collectionPct.toFixed(1)}%)`, '#6ee89a')}
        ${V.statRow('Outstanding', this._fmt(finance.feeOutstanding), '#ff7070')}
        ${V.statRow('Defaulters', finance.defaulterCount, '#ffbb45')}
      `;
      IMIS_CHARTS.drawFeeDonut('chart-bom-fees', finance.feeCollected, finance.feeOutstanding);
    }
    if (window.IMIS_V2_CATALOG) IMIS_V2_CATALOG.hydrate('bom', {});
  }
};
