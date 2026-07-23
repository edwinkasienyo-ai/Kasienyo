const FINANCE_DASHBOARD = {
  panel: null,

  async init() {
    this.panel = document.getElementById('panel-finance');
    if (!this.panel) return;
    this.panel.style.display = 'block';
    this.render();
    IMIS_V2.bindSections(this.panel);
    IMIS_V2.startClock('portal-clock');
    await this.loadAll();
  },

  render() {
    const V = IMIS_V2;
    const card = V.PORTALS.finance.card;
    this.panel.innerHTML = V.shell('finance', `
      ${V.renderHeader({
        portal: 'finance',
        title: '<i class="fa fa-coins"></i> <span id="fin-inst-name">Loading...</span>',
        subtitle: 'Finance Dashboard · <span id="fin-user-name">—</span>'
      })}
      <div class="imis-dash-body">
        <div class="imis-kpi-row">
          ${V.kpiCard({ id: 'fin-kpi-expected', label: 'Expected Fees (Year)', icon: 'fa-file-invoice-dollar', border: V.BORDER.gold, bg: card, module: 'finance-fee-structure' })}
          ${V.kpiCard({ id: 'fin-kpi-collected', label: 'Collected (Year)', icon: 'fa-money-bill-wave', border: V.BORDER.green, bg: card, module: 'finance-fee-payments' })}
          ${V.kpiCard({ id: 'fin-kpi-outstanding', label: 'Outstanding Balance', icon: 'fa-circle-exclamation', border: V.BORDER.red, bg: card, module: 'finance-fee-status' })}
          ${V.kpiCard({ id: 'fin-kpi-rate', label: 'Collection Rate', icon: 'fa-percent', border: V.BORDER.teal, bg: card, module: 'finance-fee-payments' })}
        </div>
        <div class="imis-kpi-row">
          ${V.kpiCard({ id: 'fin-kpi-today', label: 'Collected Today', icon: 'fa-sun', border: V.BORDER.blue, bg: card, module: 'finance-fee-payments' })}
          ${V.kpiCard({ id: 'fin-kpi-month', label: 'Collected (MTD)', icon: 'fa-calendar', border: V.BORDER.orange, bg: card, module: 'finance-fee-payments' })}
          ${V.kpiCard({ id: 'fin-kpi-defaulters', label: 'Defaulters', icon: 'fa-user-xmark', border: V.BORDER.red, bg: card, module: 'finance-fee-status' })}
          ${V.kpiCard({ id: 'fin-kpi-budget', label: 'Budget Balance', icon: 'fa-scale-balanced', border: V.BORDER.gold, bg: card, module: 'finance-fee-status' })}
        </div>
        <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:10px;" class="imis-mid-row">
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:#6ee89a;">
              <i class="fa fa-chart-line"></i> Fee Collection Trend
            </div>
            <div class="imis-chart-wrap" style="height:130px;">
              <canvas id="chart-fin-trend" role="img" aria-label="Fee collection trend over time"></canvas>
            </div>
            <div id="fin-trend-rows"></div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:#6ee89a;">
              <i class="fa fa-chart-pie"></i> Collection vs Outstanding
            </div>
            <div class="imis-chart-wrap" style="height:130px;">
              <canvas id="chart-fin-donut" role="img" aria-label="Doughnut chart of collected vs outstanding fees"></canvas>
            </div>
            <div id="fin-summary-rows"></div>
          </div>
        </div>
        ${window.IMIS_V2_CATALOG ? IMIS_V2_CATALOG.renderExtras('finance', card) : ''}
      </div>
    `);
  },

  _mapFinance(raw) {
    if (!raw) return null;
    return {
      feeExpected: IMIS_DATA.safe(raw.expectedYear ?? raw.feeExpected, 0),
      feeCollected: IMIS_DATA.safe(raw.collectedYear ?? raw.feeCollected, 0),
      feeOutstanding: IMIS_DATA.safe(raw.outstanding ?? raw.feeOutstanding, 0),
      collectionPct: IMIS_DATA.safe(raw.collectionRatePct ?? raw.collectionPct, 0),
      collectedToday: IMIS_DATA.safe(raw.collectedToday, 0),
      collectedMonth: IMIS_DATA.safe(raw.collectedMonth, 0),
      paymentsToday: IMIS_DATA.safe(raw.paymentsToday, 0),
      defaulterCount: IMIS_DATA.safe(raw.defaulters ?? raw.defaulterCount, 0),
      pendingProcurement: IMIS_DATA.safe(raw.pendingProcurement, 0)
    };
  },

  _fmt(v) {
    return 'KES ' + Number(v || 0).toLocaleString('en-KE', { minimumFractionDigits: 0 });
  },

  async loadAll() {
    const V = IMIS_V2;
    document.getElementById('fin-inst-name').textContent =
      IMIS_DATA.getInstitutionDisplayName?.() || 'Your Institution';
    document.getElementById('fin-user-name').textContent =
      sessionStorage.getItem('imis_display_name') || '—';

    const [summaryRaw, trend] = await Promise.all([
      IMIS_DATA.getFinanceSummary(),
      IMIS_DATA.getFinanceTrend()
    ]);
    const finance = this._mapFinance(summaryRaw);

    if (finance) {
      V.setKPI('fin-kpi-expected', this._fmt(finance.feeExpected));
      V.setKPI('fin-kpi-collected', this._fmt(finance.feeCollected), `${finance.collectionPct.toFixed(1)}% of expected`);
      V.setKPI('fin-kpi-outstanding', this._fmt(finance.feeOutstanding));
      V.setKPI('fin-kpi-rate', finance.collectionPct.toFixed(1) + '%');
      V.setKPI('fin-kpi-today', this._fmt(finance.collectedToday), `${finance.paymentsToday} payment${finance.paymentsToday === 1 ? '' : 's'}`);
      V.setKPI('fin-kpi-month', this._fmt(finance.collectedMonth));
      V.setKPI('fin-kpi-defaulters', finance.defaulterCount.toLocaleString());
      const budgetBalance = Math.max(0, finance.feeExpected - finance.feeCollected);
      V.setKPI('fin-kpi-budget', this._fmt(budgetBalance));

      document.getElementById('fin-summary-rows').innerHTML = `
        ${V.statRow('Expected (Year)', this._fmt(finance.feeExpected), '#ffffff')}
        ${V.statRow('Collected (Year)', this._fmt(finance.feeCollected), '#6ee89a')}
        ${V.statRow('Outstanding', this._fmt(finance.feeOutstanding), '#ff7070')}
        ${V.statRow('Defaulters', finance.defaulterCount, '#ffbb45')}
      `;

      IMIS_V2.scheduleCharts(() => {
        IMIS_CHARTS.drawFeeDonut('chart-fin-donut', finance.feeCollected, finance.feeOutstanding);
      });
    }

    if (trend?.labels?.length && trend?.collected?.length) {
      IMIS_V2.scheduleCharts(() => {
        IMIS_CHARTS.drawAttendanceTrend('chart-fin-trend', trend.labels, trend.collected);
      });
      document.getElementById('fin-trend-rows').innerHTML =
        trend.labels.slice(-4).map((lbl, i) => {
          const idx = trend.labels.length - 4 + i;
          const val = trend.collected[idx];
          return V.statRow(lbl, this._fmt(val), '#6ee89a');
        }).join('');
    } else {
      document.getElementById('fin-trend-rows').innerHTML =
        '<div style="font-size:10px;color:#8bc99a;opacity:0.6;padding:8px 0;">No collection trend data</div>';
    }
    if (window.IMIS_V2_CATALOG) IMIS_V2_CATALOG.hydrate('finance', {
      'fin-x-week': finance ? this._fmt(finance.collectedMonth) : null
    });
  }
};
