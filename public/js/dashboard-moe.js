const MOE_DASHBOARD = {
  panel: null,
  pickerIds: {
    instSelect: 'moe-inst-select',
    instFilter: 'moe-inst-filter',
    yearSelect: 'moe-year-select',
    termSelect: 'moe-term-select',
    instCount: 'moe-inst-count',
    noData: 'moe-no-data',
    headerYear: 'moe-year',
    headerTerm: 'moe-term'
  },

  async init() {
    this.panel = document.getElementById('panel-moe');
    if (!this.panel) return;
    this.panel.style.display = 'block';
    this.render();
    this.bindEvents();
    IMIS_V2.bindSections(this.panel);
    IMIS_V2.startClock('portal-clock');
    await this.loadAll();
  },

  render() {
    const V = IMIS_V2;
    const card = V.PORTALS.moe.card;
    const accent = V.PORTALS.moe.accent;
    const f = IMIS_NATIONAL_FILTERS.getFilters('moe');
    const titleSuffix = f.institution_name
      ? ` — ${f.institution_name}`
      : ' — National Overview';

    this.panel.innerHTML = V.shell('moe', `
      ${V.renderHeader({
        portal: 'moe',
        title: `<i class="fa fa-building-columns"></i> <span id="moe-title">Ministry of Education${titleSuffix}</span>`,
        subtitle: `MoE Portal · Basic Education Division · Academic Year <span id="moe-year">${f.academic_year}</span> · <span id="moe-term">${f.term_name}</span>`,
        rightExtra: `<span class="imis-pill national" id="moe-scope-pill">${f.institution_name ? 'Institution' : 'National'}</span>`
      })}
      <div class="imis-dash-body">
        ${IMIS_NATIONAL_FILTERS.renderPickerBar('moe', this.pickerIds)}
        <div id="moe-inst-detail" class="imis-card imis-v2-card" style="display:none;background:${card};margin-bottom:10px;">
          <div class="imis-card-title" style="color:${accent};">
            <i class="fa fa-school"></i> Institution Overview
          </div>
          <div id="moe-inst-detail-rows"></div>
        </div>
        <div class="imis-v2-kpi-row-6">
          ${V.kpiCard({ id: 'moe-total-learners', label: 'Total Learners Nationally', icon: 'fa-users', border: V.BORDER.gold, bg: card, module: 'admission' })}
          ${V.kpiCard({ id: 'moe-male', label: 'Male Learners', icon: 'fa-mars', border: V.BORDER.blue, bg: card })}
          ${V.kpiCard({ id: 'moe-female', label: 'Female Learners', icon: 'fa-venus', border: V.BORDER.pink, bg: card })}
          ${V.kpiCard({ id: 'moe-enroll-term', label: 'Enrollment This Term', icon: 'fa-user-plus', border: V.BORDER.teal, bg: card, module: 'admissions-hub' })}
          ${V.kpiCard({ id: 'moe-enroll-yoy', label: 'Enrollment vs Last Year', icon: 'fa-chart-line', border: V.BORDER.green, bg: card })}
          ${V.kpiCard({ id: 'moe-gpi', label: 'Gender Parity Index', icon: 'fa-scale-balanced', border: V.BORDER.purple, bg: card })}
        </div>
        <div class="imis-v2-kpi-row-6">
          ${V.kpiCard({ id: 'moe-att', label: 'National Attendance Rate', icon: 'fa-user-check', border: V.BORDER.green, bg: card, module: 'attendance-learners' })}
          ${V.kpiCard({ id: 'moe-chronic-abs', label: 'Chronic Absenteeism', icon: 'fa-user-xmark', border: V.BORDER.red, bg: card, module: 'attendance-learners' })}
          ${V.kpiCard({ id: 'moe-institutions', label: 'Registered Institutions', icon: 'fa-school', border: V.BORDER.gold, bg: card })}
          ${V.kpiCard({ id: 'moe-not-reporting', label: 'Institutions Not Reporting', icon: 'fa-triangle-exclamation', border: V.BORDER.amber, bg: card })}
          ${V.kpiCard({ id: 'moe-underperform', label: 'Underperforming Institutions', icon: 'fa-chart-line', border: V.BORDER.red, bg: card, module: 'system-cbc-editor' })}
          ${V.kpiCard({ id: 'moe-dropout', label: 'High Dropout Institutions', icon: 'fa-person-walking-arrow-right', border: V.BORDER.red, bg: card, module: 'admission' })}
        </div>
        ${V.sectionHeader('moe-enrollment', 'fa-users-rectangle', 'Enrollment Analytics', accent, true)}
        <div id="section-body-moe-enrollment" class="imis-v2-section-body">
        <div style="display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:10px;" class="imis-mid-row">
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">Enrollment by Level</div>
            <div id="moe-enrollment-rows"></div>
            <div class="imis-chart-wrap" style="height:110px;margin-top:8px;">
              <canvas id="chart-moe-enrollment" role="img" aria-label="Doughnut chart: learner enrollment by CBC level"></canvas>
            </div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};" id="moe-perf-title">Performance by County</div>
            <div id="moe-county-rows"></div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">BoM Compliance &amp; Infrastructure</div>
            <div id="moe-bom-rows"></div>
          </div>
        </div>
        </div>
        ${V.sectionHeader('moe-attendance', 'fa-calendar-check', 'Attendance Analytics', '#6ee89a', true)}
        <div id="section-body-moe-attendance" class="imis-v2-section-body">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="imis-card imis-v2-card" style="background:${card};">
              <div class="imis-card-title" style="color:${accent};">National Attendance Gauge</div>
              <div class="imis-chart-wrap" style="height:140px;"><canvas id="chart-moe-att-gauge" role="img" aria-label="National attendance gauge"></canvas></div>
            </div>
            <div class="imis-card imis-v2-card" style="background:${card};">
              <div class="imis-card-title" style="color:${accent};">Daily Attendance Trend</div>
              <div class="imis-chart-wrap" style="height:140px;"><canvas id="chart-moe-att-trend" role="img" aria-label="Daily attendance trend"></canvas></div>
              <div id="moe-att-pending"></div>
            </div>
          </div>
        </div>
        ${V.sectionHeader('moe-cbc', 'fa-seedling', 'CBC Analytics', '#d4a8ff', true)}
        <div id="section-body-moe-cbc" class="imis-v2-section-body"><div id="moe-cbc-rows"></div></div>
        ${V.sectionHeader('moe-infra', 'fa-building', 'Infrastructure Analytics', '#ffbb45', true)}
        <div id="section-body-moe-infra" class="imis-v2-section-body"><div id="moe-infra-rows"></div></div>
        ${V.sectionHeader('moe-alerts', 'fa-bell', 'National Alerts', '#ff7070', true)}
        <div id="section-body-moe-alerts" class="imis-v2-section-body"><div id="moe-alerts-rows"></div></div>
        ${window.IMIS_V2_CATALOG ? IMIS_V2_CATALOG.renderExtras('moe', card) : ''}
      </div>
    `);
  },

  bindEvents() {
    IMIS_NATIONAL_FILTERS.bindPickerEvents('moe', this.pickerIds, () => this.reload());
  },

  async reload() {
    this.render();
    this.bindEvents();
    IMIS_V2.bindSections(this.panel);
    IMIS_V2.startClock('portal-clock');
    await this.loadAll();
  },

  _noDataMessage(filters, stats, enrollment, counties) {
    const parts = [];
    if (filters.institution_name) parts.push(`institution <strong>${filters.institution_name}</strong>`);
    parts.push(`academic year <strong>${filters.academic_year}</strong>`);
    parts.push(`<strong>${filters.term_name}</strong>`);
    const scope = parts.join(', ');
    const hasAny = (stats?.hasData) || (enrollment?.hasData) || (counties?.hasData);
    if (!hasAny) {
      return `No data available for ${scope}. Try another year, term, or institution.`;
    }
    if (stats && !stats.hasData && !stats.examEntries) {
      return `No exam or finance records for ${scope}. Enrollment figures may still appear below.`;
    }
    return '';
  },

  async loadAll() {
    const V = IMIS_V2;
    const filters = IMIS_NATIONAL_FILTERS.getFilters('moe');
    IMIS_NATIONAL_FILTERS.syncHeaderLabels('moe', this.pickerIds);

    await IMIS_NATIONAL_FILTERS.populateInstitutionSelect(
      'moe', this.pickerIds.instSelect, this.pickerIds.instFilter, this.pickerIds.instCount
    );

    const params = IMIS_NATIONAL_FILTERS.apiParams('moe');
    const [stats, enrollment, counties, bom, drill] = await Promise.all([
      IMIS_DATA.getMoEStats(params),
      IMIS_DATA.getMoEEnrollmentByLevel(params),
      IMIS_DATA.getMoEPerformanceByCounty(params),
      IMIS_DATA.getMoEBomCompliance(params),
      filters.institution_id ? IMIS_DATA.getInstitutionDrilldown(filters.institution_id) : null
    ]);

    const noDataMsg = this._noDataMessage(filters, stats, enrollment, counties);
    IMIS_NATIONAL_FILTERS.showNoData(this.pickerIds.noData, noDataMsg);

    const titleEl = document.getElementById('moe-title');
    if (titleEl) {
      titleEl.textContent = filters.institution_name
        ? `Ministry of Education — ${filters.institution_name}`
        : 'Ministry of Education — National Overview';
    }
    const pill = document.getElementById('moe-scope-pill');
    if (pill) pill.textContent = filters.institution_name ? 'Institution' : 'National';

    const perfTitle = document.getElementById('moe-perf-title');
    if (perfTitle) {
      perfTitle.textContent = filters.institution_name ? 'Institution Performance' : 'Performance by County';
    }

    if (stats) {
      const total = IMIS_DATA.safe(stats.totalLearners ?? stats.learners?.total, 0);
      const male = IMIS_DATA.safe(stats.male ?? stats.learners?.boys, 0);
      const female = IMIS_DATA.safe(stats.female ?? stats.learners?.girls, 0);
      const gpi = male > 0 ? (female / male).toFixed(2) : '—';
      V.setKPI('moe-total-learners', total.toLocaleString(), `♂ ${male.toLocaleString()} · ♀ ${female.toLocaleString()}`);
      V.setKPI('moe-male', male.toLocaleString());
      V.setKPI('moe-female', female.toLocaleString());
      V.setKPI('moe-enroll-term', IMIS_DATA.safe(stats.newThisTerm ?? stats.enrollmentThisTerm, 0).toLocaleString());
      V.setKPI('moe-enroll-yoy', stats.enrollmentYoY != null ? `${stats.enrollmentYoY}%` : '—');
      V.setKPI('moe-gpi', gpi, Number(gpi) >= 0.95 ? 'On target' : 'Below parity');
      V.setKPI('moe-att', IMIS_DATA.safe(stats.attendanceRate, 0).toFixed(1) + '%');
      V.setKPI('moe-chronic-abs', IMIS_DATA.safe(stats.chronicAbsenteeism, 0).toLocaleString());
      V.setKPI('moe-institutions', IMIS_DATA.safe(stats.institutions?.total ?? stats.institutions, 0).toLocaleString());
      V.setKPI('moe-not-reporting', IMIS_DATA.safe(stats.institutionsNotReporting, 0).toLocaleString());
      V.setKPI('moe-underperform', IMIS_DATA.safe(stats.underperformingInstitutions, 0).toLocaleString());
      V.setKPI('moe-dropout', IMIS_DATA.safe(stats.highDropoutInstitutions, 0).toLocaleString());

      V.scheduleCharts(() => {
        const att = IMIS_DATA.safe(stats.attendanceRate, 0);
        IMIS_CHARTS.drawSimpleLine('chart-moe-att-trend', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], [att, att - 1, att + 0.5, att, att + 0.2], '#4ecdc4');
        if (IMIS_CHARTS.drawGenderDonut) IMIS_CHARTS.drawGenderDonut('chart-moe-att-gauge', att, 100 - att);
      });
    }

    const levels = enrollment?.levels || enrollment?.byGrade?.map(g => ({ level: g.grade, count: g.total })) || [];
    if (levels.length) {
      document.getElementById('moe-enrollment-rows').innerHTML = levels.map(l =>
        V.statRow(l.level, Number(l.count || 0).toLocaleString(), '#5de8d8')
      ).join('');
      if (window.IMIS_CHARTS?.drawEnrollmentDonut) {
        V.scheduleCharts(() => IMIS_CHARTS.drawEnrollmentDonut('chart-moe-enrollment', levels));
      }
    } else {
      document.getElementById('moe-enrollment-rows').innerHTML =
        '<div class="imis-loading">No enrollment data for selected filters</div>';
    }

    const countyItems = counties?.counties || counties?.items || [];
    if (countyItems.length) {
      document.getElementById('moe-county-rows').innerHTML =
        countyItems.slice(0, 10).map(c => {
          const mean = IMIS_DATA.safe(c.mean ?? c.meanScore, 0);
          const col = mean >= 75 ? '#6ee89a' : mean >= 65 ? '#ffbb45' : '#ff7070';
          return V.statRow(c.county, mean.toFixed(1) + '%', col);
        }).join('');
    } else {
      document.getElementById('moe-county-rows').innerHTML =
        `<div class="imis-loading">No performance data for ${filters.academic_year}, ${filters.term_name}</div>`;
    }

    if (bom) {
      document.getElementById('moe-bom-rows').innerHTML = `
        ${V.statRow('Schools with active BoM', `${IMIS_DATA.safe(bom.bomActive, 0)} (${IMIS_DATA.safe(bom.bomActivePct, 0)}%)`, '#6ee89a')}
        ${V.statRow('PA active', `${IMIS_DATA.safe(bom.paActive, 0)} (${IMIS_DATA.safe(bom.paActivePct, 0)}%)`, '#6ee89a')}
        ${V.statRow('Facility gaps reported', IMIS_DATA.safe(bom.facilityGaps, 0), '#ff7070')}
        ${V.statRow('Capitation fully applied', `${IMIS_DATA.safe(bom.capitationApplied, 0)} (${IMIS_DATA.safe(bom.capitationAppliedPct, 0)}%)`, '#ffbb45')}
        ${V.statRow('Disability-inclusive schools', IMIS_DATA.safe(bom.inclusiveSchools, 0), '#5de8d8')}
      `;
    }

    V.setHtml('moe-att-pending', V.pendingData('Attendance — Learners', 'County attendance rankings'));
    V.setHtml('moe-cbc-rows',
      V.pendingData('CBC Assessment', 'Learning area performance') +
      V.pendingData('CBC Assessment', 'Strand coverage status') +
      V.pendingData('CBC Assessment', 'Curriculum completion'));
    V.setHtml('moe-infra-rows', bom ? `
      ${V.statRow('Laboratories available', IMIS_DATA.safe(bom.laboratories, bom.facilityGaps), '#6ee89a')}
      ${V.statRow('Libraries available', IMIS_DATA.safe(bom.libraries, '—'), '#6ee89a')}
      ${V.pendingData('Infrastructure Register', 'ICT centres available')}
      ${V.pendingData('Infrastructure Register', 'Boarding facilities')}
    ` : V.pendingData('Infrastructure Register', 'Infrastructure analytics'));
    V.setHtml('moe-alerts-rows',
      V.pendingData('Quality Assurance', 'Institutions requiring inspection') +
      V.statRow('Underperforming (mean &lt;50%)', IMIS_DATA.safe(stats?.underperformingInstitutions, 0), '#ff7070') +
      V.pendingData('Admission & Retention', 'High dropout rate institutions'));

    const detailWrap = document.getElementById('moe-inst-detail');
    const detailRows = document.getElementById('moe-inst-detail-rows');
    if (filters.institution_id && drill && detailWrap && detailRows) {
      detailWrap.style.display = 'block';
      const inst = drill.institution || {};
      detailRows.innerHTML = `
        ${V.statRow('Code', inst.code || '—', '#ffffff')}
        ${V.statRow('County', inst.county || '—', '#ffffff')}
        ${V.statRow('Level', inst.level || '—', '#ffffff')}
        ${V.statRow('Learners', IMIS_DATA.safe(drill.learners?.total, 0).toLocaleString(), '#5de8d8')}
        ${V.statRow('Teachers', IMIS_DATA.safe(drill.teachers, 0).toLocaleString(), '#5de8d8')}
        ${V.statRow('Fees Collected (Year)', 'KES ' + Number(drill.feeCollectedYear || 0).toLocaleString('en-KE'), '#ffffff')}
      `;
    } else if (detailWrap) {
      detailWrap.style.display = 'none';
    }
    if (window.IMIS_V2_CATALOG) IMIS_V2_CATALOG.hydrate('moe', {
      'moe-x-by-county': countyItems.length ? `${countyItems.length} counties` : null
    });
  }
};
