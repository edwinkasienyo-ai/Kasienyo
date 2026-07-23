const TSC_DASHBOARD = {
  panel: null,
  pickerIds: {
    instSelect: 'tsc-inst-select',
    instFilter: 'tsc-inst-filter',
    yearSelect: 'tsc-year-select',
    termSelect: 'tsc-term-select',
    instCount: 'tsc-inst-count',
    noData: 'tsc-no-data',
    headerYear: 'tsc-year',
    headerTerm: 'tsc-term'
  },

  async init() {
    this.panel = document.getElementById('panel-tsc');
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
    const card = V.PORTALS.tsc.card;
    const accent = V.PORTALS.tsc.accent;
    const f = IMIS_NATIONAL_FILTERS.getFilters('tsc');
    const titleSuffix = f.institution_name
      ? ` — ${f.institution_name}`
      : ' — National Dashboard';

    this.panel.innerHTML = V.shell('tsc', `
      ${V.renderHeader({
        portal: 'tsc',
        title: `<i class="fa fa-building-columns"></i> <span id="tsc-title">Teacher Service Commission${titleSuffix}</span>`,
        subtitle: `TSC Portal · Academic Year <span id="tsc-year">${f.academic_year}</span> · <span id="tsc-term">${f.term_name}</span>`,
        rightExtra: `<span class="imis-pill national" id="tsc-scope-pill">${f.institution_name ? 'Institution' : 'National'}</span>`
      })}
      <div class="imis-dash-body">
        ${IMIS_NATIONAL_FILTERS.renderPickerBar('tsc', this.pickerIds)}
        <div id="tsc-inst-detail" class="imis-card imis-v2-card" style="display:none;background:${card};margin-bottom:10px;">
          <div class="imis-card-title" style="color:${accent};">
            <i class="fa fa-school"></i> Institution Teacher Overview
          </div>
          <div id="tsc-inst-detail-rows"></div>
        </div>
        <div class="imis-v2-kpi-row-6">
          ${V.kpiCard({ id: 'tsc-total-teachers', label: 'Total Teachers', icon: 'fa-chalkboard-user', border: V.BORDER.orange, bg: card, module: 'management-staff-service' })}
          ${V.kpiCard({ id: 'tsc-active', label: 'Active Teachers', icon: 'fa-circle-check', border: V.BORDER.green, bg: card })}
          ${V.kpiCard({ id: 'tsc-male', label: 'Male Teachers', icon: 'fa-mars', border: V.BORDER.blue, bg: card })}
          ${V.kpiCard({ id: 'tsc-female', label: 'Female Teachers', icon: 'fa-venus', border: V.BORDER.pink, bg: card })}
          ${V.kpiCard({ id: 'tsc-on-leave', label: 'Teachers on Leave', icon: 'fa-plane-departure', border: V.BORDER.orange, bg: card, module: 'hr-leave' })}
          ${V.kpiCard({ id: 'tsc-pending-deploy', label: 'Pending Deployment', icon: 'fa-truck', border: V.BORDER.amber, bg: card, module: 'management-staff-service' })}
        </div>
        <div class="imis-v2-kpi-row-6">
          ${V.kpiCard({ id: 'tsc-avg-att', label: 'Average Attendance Today', icon: 'fa-user-check', border: V.BORDER.green, bg: card, module: 'attendance' })}
          ${V.kpiCard({ id: 'tsc-absent', label: 'Absent Unexcused', icon: 'fa-user-xmark', border: V.BORDER.red, bg: card, module: 'attendance' })}
          ${V.kpiCard({ id: 'tsc-coverage', label: `Lesson Coverage (${f.term_name})`, icon: 'fa-chart-gantt', border: V.BORDER.gold, bg: card, module: 'timetable-hub' })}
          ${V.kpiCard({ id: 'tsc-vacancies', label: 'Vacancies Posted', icon: 'fa-briefcase', border: V.BORDER.green, bg: card, module: 'vacancies-hub' })}
          ${V.kpiCard({ id: 'tsc-transfers', label: 'Teachers on Transfer', icon: 'fa-right-left', border: V.BORDER.blue, bg: card, module: 'management-staff-service' })}
          ${V.kpiCard({ id: 'tsc-cpd', label: 'CPD Pending', icon: 'fa-graduation-cap', border: V.BORDER.purple, bg: card, module: 'hr-training' })}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;" class="imis-mid-row">
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">Teacher Category</div>
            <div id="tsc-category-rows"></div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">Attendance by Institution Type</div>
            <div id="tsc-att-type-rows"></div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">Lesson Coverage per LA</div>
            <div id="tsc-coverage-la-rows"></div>
          </div>
        </div>
        <div class="imis-card imis-v2-card" style="background:${card};">
          <div class="imis-card-title" style="color:${accent};">National Teacher Attendance Trend</div>
          <div class="imis-chart-wrap" style="height:130px;">
            <canvas id="chart-tsc-att-trend" role="img" aria-label="Teacher attendance trend"></canvas>
          </div>
        </div>
        ${window.IMIS_V2_CATALOG ? IMIS_V2_CATALOG.renderExtras('tsc', card) : ''}
      </div>
    `);
  },

  bindEvents() {
    IMIS_NATIONAL_FILTERS.bindPickerEvents('tsc', this.pickerIds, () => this.reload());
  },

  async reload() {
    this.render();
    this.bindEvents();
    IMIS_V2.bindSections(this.panel);
    IMIS_V2.startClock('portal-clock');
    await this.loadAll();
  },

  async loadAll() {
    const V = IMIS_V2;
    const filters = IMIS_NATIONAL_FILTERS.getFilters('tsc');
    IMIS_NATIONAL_FILTERS.syncHeaderLabels('tsc', this.pickerIds);

    await IMIS_NATIONAL_FILTERS.populateInstitutionSelect(
      'tsc', this.pickerIds.instSelect, this.pickerIds.instFilter, this.pickerIds.instCount
    );

    const params = IMIS_NATIONAL_FILTERS.apiParams('tsc');
    const [stats, attByType, laCoverage, trend, drill] = await Promise.all([
      IMIS_DATA.getTSCStats(params),
      IMIS_DATA.getTSCAttendanceByType(params),
      IMIS_DATA.getTSCLessonCoverage(params),
      IMIS_DATA.getStaffAttendanceTrend(8),
      filters.institution_id ? IMIS_DATA.getInstitutionDrilldown(filters.institution_id) : null
    ]);

    const hasAny = stats?.hasData || attByType?.hasData || laCoverage?.hasData;
    const noDataMsg = !hasAny
      ? `No teacher data for ${filters.institution_name ? `<strong>${filters.institution_name}</strong>, ` : ''}academic year <strong>${filters.academic_year}</strong>, <strong>${filters.term_name}</strong>. Try another selection.`
      : (!laCoverage?.hasData && filters.academic_year)
        ? `No lesson plan data for academic year <strong>${filters.academic_year}</strong>, <strong>${filters.term_name}</strong>. Teacher counts may still appear below.`
        : '';
    IMIS_NATIONAL_FILTERS.showNoData(this.pickerIds.noData, noDataMsg);

    const titleEl = document.getElementById('tsc-title');
    if (titleEl) {
      titleEl.textContent = filters.institution_name
        ? `Teacher Service Commission — ${filters.institution_name}`
        : 'Teacher Service Commission — National Dashboard';
    }
    const pill = document.getElementById('tsc-scope-pill');
    if (pill) pill.textContent = filters.institution_name ? 'Institution' : 'National';

    if (stats) {
      V.setKPI('tsc-total-teachers', IMIS_DATA.safe(stats.totalTeachers, 0).toLocaleString());
      V.setKPI('tsc-active', IMIS_DATA.safe(stats.activeTeachers ?? stats.totalTeachers, 0).toLocaleString());
      V.setKPI('tsc-male', IMIS_DATA.safe(stats.male, 0).toLocaleString());
      V.setKPI('tsc-female', IMIS_DATA.safe(stats.female, 0).toLocaleString());
      V.setKPI('tsc-on-leave', IMIS_DATA.safe(stats.onLeave, 0).toLocaleString());
      V.setKPI('tsc-pending-deploy', IMIS_DATA.safe(stats.pendingDeployment, 0).toLocaleString());
      const avgAtt = stats.hasData ? IMIS_DATA.safe(stats.avgAttendance, 0) : 0;
      V.setKPI('tsc-avg-att', avgAtt.toFixed(1) + '%');
      V.setKPI('tsc-absent', IMIS_DATA.safe(stats.absentUnexcused ?? stats.absentToday, 0).toLocaleString());
      V.setKPI('tsc-coverage', IMIS_DATA.safe(stats.lessonCoverage ?? stats.lessonCompliancePct, 0).toFixed(1) + '%');
      V.setKPI('tsc-vacancies', IMIS_DATA.safe(stats.vacanciesOpen, 0));
      V.setKPI('tsc-transfers', IMIS_DATA.safe(stats.onTransfer, 0).toLocaleString());
      V.setKPI('tsc-cpd', IMIS_DATA.safe(stats.cpdPending, 0).toLocaleString());
      const categories = stats.byCategory || [];
      document.getElementById('tsc-category-rows').innerHTML = categories.length
        ? categories.map(c => V.statRow(c.label, Number(c.count || 0).toLocaleString(), '#74b9ff')).join('')
        : stats?.totalTeachers
          ? V.statRow('Joel Omino Teachers', IMIS_DATA.safe(stats.totalTeachers, 0).toLocaleString(), '#74b9ff')
          : '<div class="imis-loading">No category data — 0 teachers</div>';
    }

    const types = attByType?.types || [];
    if (types.length) {
      document.getElementById('tsc-att-type-rows').innerHTML = types.map(t => {
        const col = t.pct >= 92 ? '#6ee89a' : t.pct >= 85 ? '#ffbb45' : '#ff7070';
        return V.statRow(t.type, t.pct.toFixed(1) + '%', col);
      }).join('');
    } else {
      document.getElementById('tsc-att-type-rows').innerHTML =
        V.statRow('No attendance data', '0%', '#8ab4cc');
    }

    const las = laCoverage?.las || laCoverage?.byLearningArea?.map(l => ({
      name: l.label, pct: laCoverage.coveragePct
    })) || [];
    if (las.length) {
      document.getElementById('tsc-coverage-la-rows').innerHTML = las.map(la => {
        const col = la.pct >= 88 ? '#6ee89a' : la.pct >= 75 ? '#ffbb45' : '#ff7070';
        return V.statRow(la.name, Number(la.pct || 0).toFixed(0) + '%', col);
      }).join('');
    } else {
      document.getElementById('tsc-coverage-la-rows').innerHTML =
        `<div class="imis-loading">No lesson coverage for ${filters.academic_year}, ${filters.term_name}</div>`;
    }

    if (trend?.labels?.length && window.IMIS_CHARTS?.drawAttendanceTrend) {
      V.scheduleCharts(() => IMIS_CHARTS.drawAttendanceTrend('chart-tsc-att-trend', trend.labels, trend.data));
    }

    const detailWrap = document.getElementById('tsc-inst-detail');
    const detailRows = document.getElementById('tsc-inst-detail-rows');
    if (filters.institution_id && drill && detailWrap && detailRows) {
      detailWrap.style.display = 'block';
      const inst = drill.institution || {};
      detailRows.innerHTML = `
        ${V.statRow('Institution', inst.name || '—', '#ffffff')}
        ${V.statRow('County', inst.county || '—', '#ffffff')}
        ${V.statRow('Teachers', IMIS_DATA.safe(drill.teachers, 0).toLocaleString(), '#ffbb45')}
        ${V.statRow('Learners', IMIS_DATA.safe(drill.learners?.total, 0).toLocaleString(), '#ffbb45')}
        ${V.statRow('Learner Attendance Today', IMIS_DATA.safe(drill.learnerAttendanceTodayPct, 0).toFixed(1) + '%', '#6ee89a')}
      `;
    } else if (detailWrap) {
      detailWrap.style.display = 'none';
    }
    if (window.IMIS_V2_CATALOG) {
      const fmtList = (rows, max = 4) =>
        (rows || [])
          .slice(0, max)
          .map((r) => `${r.label}: ${Number(r.count || 0).toLocaleString()}`)
          .join(' · ') || null;
      IMIS_V2_CATALOG.hydrate('tsc', {
        'tsc-x-tlr': stats ? String(IMIS_DATA.safe(stats.teacherLearnerRatio, '—')) : null,
        'tsc-x-by-county': stats?.byCounty?.length ? fmtList(stats.byCounty) : null,
        'tsc-x-by-subject': stats?.bySubject?.length ? fmtList(stats.bySubject) : null,
        'tsc-x-by-inst': stats?.byInstitution?.length ? fmtList(stats.byInstitution) : null,
        'tsc-x-missing-tsc': stats ? String(IMIS_DATA.safe(stats.missingTsc, 0)) : null,
        'tsc-x-shortage': stats ? String(IMIS_DATA.safe(stats.subjectShortages ?? stats.vacanciesOpen, 0)) : null,
        'tsc-x-unverified': stats ? String(IMIS_DATA.safe(stats.missingTsc, 0)) : null,
        'tsc-x-cpd': stats ? `${IMIS_DATA.safe(stats.lessonCompliancePct ?? stats.lessonCoverage, 0).toFixed(1)}%` : null,
        'tsc-x-training': stats ? String(IMIS_DATA.safe(stats.onLeave, 0)) : null
      });
    }
  }
};
