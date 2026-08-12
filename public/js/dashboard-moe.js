const MOE_DASHBOARD = {
  panel: null,
  refreshTimer: null,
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
    this.startRefresh();
    await this.loadAll();
  },

  startRefresh() {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = setInterval(() => {
      if (document.getElementById('panel-moe')?.style.display === 'none') return;
      void this.loadAll(true);
    }, 20000);
  },

  staticSection(id, icon, title, colour) {
    return `
      <div class="imis-v2-section-header imis-v2-section-header--static" style="border-left-color:${colour};cursor:default;">
        <div class="imis-v2-section-header__left">
          <i class="fa ${icon}" style="color:${colour};" aria-hidden="true"></i>
          <span>${title.toUpperCase()}</span>
        </div>
      </div>
      <div id="section-body-${id}" class="imis-v2-section-body">`;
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
        <div class="imis-v2-kpi-row-8 imis-v2-kpi-row-compact">
          ${V.kpiCard({ id: 'moe-total-learners', label: 'Total Learners', icon: 'fa-users', border: V.BORDER.gold, bg: card, module: 'admission' })}
          ${V.kpiCard({ id: 'moe-disability-learners', label: 'Learners with Disabilities', shortLabel: 'Disability Learners', icon: 'fa-wheelchair', border: V.BORDER.purple, bg: card, module: 'admission' })}
          ${V.kpiCard({ id: 'moe-male', label: 'Male Learners', shortLabel: 'Male Learners', icon: 'fa-mars', border: V.BORDER.blue, bg: card })}
          ${V.kpiCard({ id: 'moe-female', label: 'Female Learners', shortLabel: 'Female Learners', icon: 'fa-venus', border: V.BORDER.pink, bg: card })}
          ${V.kpiCard({ id: 'moe-enroll-term', label: 'Enrollment This Term', shortLabel: 'Enroll This Term', icon: 'fa-user-plus', border: V.BORDER.teal, bg: card, module: 'admissions-hub' })}
          ${V.kpiCard({ id: 'moe-enroll-yoy', label: 'Enrollment vs Last Year', shortLabel: 'Enroll vs Last Yr', icon: 'fa-chart-line', border: V.BORDER.green, bg: card })}
          ${V.kpiCard({ id: 'moe-enroll-trend', label: 'Enrollment Trend', shortLabel: 'Enroll Trend', icon: 'fa-arrow-trend-up', border: V.BORDER.amber, bg: card })}
          ${V.kpiCard({ id: 'moe-gpi', label: 'Gender Parity Index', shortLabel: 'GPI', icon: 'fa-scale-balanced', border: V.BORDER.purple, bg: card })}
        </div>
        <div class="imis-v2-kpi-row-7 imis-v2-kpi-row-compact">
          ${V.kpiCard({ id: 'moe-att', label: 'Attendance Rate (Today)', shortLabel: 'Attendance Today', icon: 'fa-user-check', border: V.BORDER.green, bg: card, module: 'learner-attendance-management' })}
          ${V.kpiCard({ id: 'moe-chronic-abs', label: 'Absent Today', shortLabel: 'Absent Today', icon: 'fa-user-xmark', border: V.BORDER.red, bg: card, module: 'learner-attendance-management' })}
          ${V.kpiCard({ id: 'moe-teacher-present', label: 'Teachers Present Today', shortLabel: 'Teachers Present', icon: 'fa-chalkboard-user', border: V.BORDER.orange, bg: card, module: 'staff-attendance' })}
          ${V.kpiCard({ id: 'moe-teacher-awop', label: 'Teachers AWoP Today', shortLabel: 'Teachers AWoP', icon: 'fa-user-clock', border: V.BORDER.red, bg: card, module: 'staff-attendance' })}
          ${V.kpiCard({ id: 'moe-institutions', label: 'Registered Institutions', shortLabel: 'Institutions', icon: 'fa-school', border: V.BORDER.gold, bg: card })}
          ${V.kpiCard({ id: 'moe-not-reporting', label: 'Institutions Not Reporting', shortLabel: 'Not Reporting', icon: 'fa-triangle-exclamation', border: V.BORDER.amber, bg: card })}
          ${V.kpiCard({ id: 'moe-dropout', label: 'Dropout Rate', icon: 'fa-person-walking-arrow-right', border: V.BORDER.red, bg: card, module: 'admission' })}
        </div>

        ${V.sectionHeader('moe-finance', 'fa-coins', 'Finance Records', accent, true)}
        <div id="section-body-moe-finance" class="imis-v2-section-body">
          <div class="imis-card imis-v2-card" style="background:${card};margin-bottom:10px;">
            <div class="imis-card-title" style="color:${accent};">
              Capitation &amp; Vote Heads
              <span class="imis-source-tag">Source: finance_session_sync</span>
            </div>
            <div id="moe-finance-rows"></div>
          </div>
        </div>

        ${V.sectionHeader('moe-learners-register', 'fa-id-card', 'Learners Master Register', accent, true)}
        <div id="section-body-moe-learners-register" class="imis-v2-section-body">
          <div class="imis-card imis-v2-card" style="background:${card};margin-bottom:10px;">
            <div id="moe-learners-register-mount"></div>
          </div>
        </div>

        ${V.sectionHeader('moe-enrollment', 'fa-users-rectangle', 'Enrollment Analytics', accent, true)}
        <div id="section-body-moe-enrollment" class="imis-v2-section-body">
          <div class="imis-card imis-v2-card" style="background:${card};margin-bottom:10px;">
            <div class="imis-card-title" style="color:${accent};">
              Enrollment per Grade / Stream
              <span class="imis-source-tag" title="Source: Learner Registration (grade, stream, gender)">Source: Admission Register</span>
            </div>
            <div id="moe-grade-stream-grid" class="moe-h-grid-wrap"></div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              BOM &amp; PA Members
              <span class="imis-source-tag">Source: User Registration · bom_profiles · pa_profiles</span>
            </div>
            <div id="moe-bom-grid" class="moe-h-grid-wrap"></div>
          </div>
        </div>

        ${this.staticSection('moe-attendance', 'fa-calendar-check', 'Learners Attendance Analysis', '#6ee89a')}
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              Daily Register — Today
              <span class="imis-source-tag" title="Learner Attendance Management → Daily Register">Source: LAM → Daily Register</span>
            </div>
            <div id="moe-att-source" class="moe-source-note"></div>
            <div id="moe-att-toolbar"></div>
            <div id="moe-att-grid" class="moe-h-grid-wrap"></div>
          </div>
        </div>

        ${this.staticSection('moe-discipline', 'fa-gavel', 'Learners Discipline Records', '#ff7070')}
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              Misconduct &amp; Indiscipline
              <span class="imis-source-tag" title="Assessment & Academic → Misconduct & Indiscipline">Source: Misconduct Register</span>
            </div>
            <div id="moe-discipline-rows"></div>
          </div>
        </div>

        ${this.staticSection('moe-assets', 'fa-boxes-stacked', 'Assets Registered', '#ffbb45')}
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              Institution Assets &amp; Strategic Plan
              <span class="imis-source-tag" title="Lab Resources + ICT Asset Register">Source: Asset Register</span>
            </div>
            <div id="moe-assets-rows"></div>
          </div>
        </div>
      </div>
    `);
  },

  bindEvents() {
    IMIS_NATIONAL_FILTERS.bindPickerEvents('moe', this.pickerIds, () => this.reload());
    this.panel?.addEventListener('click', (e) => {
      const dl = e.target?.closest?.('#moe-strategic-download-btn, [data-asset-download]');
      if (dl && !dl.getAttribute('href')) {
        e.preventDefault();
        alert('No data uploaded — upload a strategic plan via Institution Asset Register & Records Hub.');
      }
      const pr = e.target?.closest?.('#moe-strategic-print-btn');
      if (pr) {
        e.preventDefault();
        alert('No data uploaded — upload a strategic plan before printing.');
      }
    });
    this.panel?.addEventListener('change', (e) => {
      if (e.target?.id !== 'moe-strategic-upload') return;
      void this.uploadStrategicPlan(e.target);
    });
  },

  async uploadStrategicPlan(inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    const instId = IMIS_NATIONAL_FILTERS.getFilters('moe').institution_id
      || IMIS_DATA.getSsdInstitutionId?.()
      || Number(sessionStorage.getItem('imis_institution_id') || 0);
    if (!instId) {
      alert('Select an institution before uploading.');
      return;
    }
    const statusEl = document.getElementById('moe-strategic-status');
    if (statusEl) statusEl.textContent = 'Uploading…';
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('institution_id', String(instId));
      const res = await fetch('/api/moe/dashboard/strategic-plan/upload', {
        method: 'POST',
        credentials: 'same-origin',
        body: fd
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || data.error || 'Upload failed');
      if (statusEl) statusEl.textContent = data.message || 'Uploaded successfully.';
      await this.loadAll(true);
    } catch (err) {
      if (statusEl) statusEl.textContent = '';
      alert(err.message || 'Upload failed');
    } finally {
      if (inputEl) inputEl.value = '';
    }
  },

  async reload() {
    this.render();
    this.bindEvents();
    IMIS_V2.bindSections(this.panel);
    IMIS_V2.startClock('portal-clock');
    await this.loadAll();
  },

  _gradeSortKey(grade) {
    const g = String(grade || '').trim();
    const m = g.match(/(\d+)/);
    return m ? Number(m[1]) : 999;
  },

  renderGradeStreamGrid(grid) {
    if (!grid || !grid.length) {
      return '<div class="imis-loading">No enrollment data for selected scope</div>';
    }
    const byGrade = {};
    grid.forEach((row) => {
      const grade = row.grade || 'Unassigned';
      if (!byGrade[grade]) byGrade[grade] = { streams: [], total: 0, male: 0, female: 0 };
      byGrade[grade].streams.push(row);
      byGrade[grade].total += Number(row.total || 0);
      byGrade[grade].male += Number(row.male || 0);
      byGrade[grade].female += Number(row.female || 0);
    });
    const grades = Object.keys(byGrade).sort((a, b) => this._gradeSortKey(a) - this._gradeSortKey(b) || a.localeCompare(b));
    const cols = grades.map((grade) => {
      const g = byGrade[grade];
      const streamRows = g.streams
        .sort((a, b) => String(a.stream).localeCompare(String(b.stream)))
        .map((s) => {
          const streamLabel = s.stream && s.stream !== '—' ? s.stream : 'Main';
          return `<div class="moe-h-cell moe-h-stream">
            <div class="moe-h-stream-name">${streamLabel}</div>
            <div class="moe-h-num">${Number(s.total || 0).toLocaleString()}</div>
            <div class="moe-h-sub">♂ ${Number(s.male || 0).toLocaleString()} · ♀ ${Number(s.female || 0).toLocaleString()}</div>
          </div>`;
        }).join('');
      return `<div class="moe-h-col">
        <div class="moe-h-grade">${grade}</div>
        ${streamRows}
        <div class="moe-h-total">Total: ${g.total.toLocaleString()}<br><span class="moe-h-sub">♂ ${g.male.toLocaleString()} · ♀ ${g.female.toLocaleString()}</span></div>
      </div>`;
    }).join('');
    return `<div class="moe-h-grid">${cols}</div>`;
  },

  renderBomGrid(bom) {
    return window.IMIS_NATIONAL_PANELS?.renderBomPaMembers(bom, { prefix: 'moe' })
      || '<div class="imis-loading">Panel loader not ready</div>';
  },

  renderAttendanceGrid(data, opts = {}) {
    if (!data) return '<div class="imis-loading">Loading attendance…</div>';
    const sourceId = opts.sourceId || 'moe-att-source';
    const sourceEl = document.getElementById(sourceId);
    if (sourceEl) {
      const src = data.source || 'Learner Attendance Management → Daily Register';
      const sub = data.submodule_path || data.submodule || '';
      const legacy = data.data_from ? ` · Legacy: ${data.data_from}` : '';
      const skeleton = data.skeleton ? ' · Layout from enrollment (zeros until register submitted)' : '';
      sourceEl.innerHTML = `<span class="moe-source-note">Feed: <strong>${src}</strong>${sub ? ` (${sub})` : ''}${legacy}${skeleton}</span>`;
    }
    const rows = data.rows || [];
    if (!rows.length && !data.registerUpdated) {
      return `<div class="imis-loading" style="color:#ffbb45;">${data.message || 'Daily learner register has not been updated for today. Open Learner Attendance Management → Daily Register.'}</div>`;
    }
    const totals = data.totals || rows.reduce((acc, r) => {
      acc.present += Number(r.present || 0);
      acc.absent_with_permission += Number(r.absent_with_permission || 0);
      acc.absent_without_permission += Number(r.absent_without_permission || 0);
      acc.recorded += Number(r.recorded || 0);
      return acc;
    }, { present: 0, absent_with_permission: 0, absent_without_permission: 0, recorded: 0 });
    const totalsHtml = `<div class="moe-att-totals" style="margin-bottom:8px;padding:6px 8px;background:rgba(0,0,0,0.2);border-radius:4px;">
      <strong style="color:#f5d060;font-size:10px;">Institution totals — </strong>
      <span class="moe-h-sub">Present ${totals.present.toLocaleString()} · AWP ${totals.absent_with_permission.toLocaleString()} · AWoP ${totals.absent_without_permission.toLocaleString()}</span>
    </div>`;
    const remarksHtml = `<div class="moe-daily-remarks">
      <div class="moe-daily-remarks__box">
        <strong>Class Teacher Remarks</strong>
        <p>${data.classTeacherRemarks || '—'}</p>
      </div>
      <div class="moe-daily-remarks__box">
        <strong>Principal / HOI Remarks</strong>
        <p>${data.principalRemarks || '—'}</p>
      </div>
    </div>`;
    const byGrade = {};
    rows.forEach((r) => {
      const grade = r.grade || 'Unassigned';
      if (!byGrade[grade]) byGrade[grade] = { streams: [], present: 0, awp: 0, awop: 0 };
      byGrade[grade].streams.push(r);
      byGrade[grade].present += Number(r.present || 0);
      byGrade[grade].awp += Number(r.absent_with_permission || 0);
      byGrade[grade].awop += Number(r.absent_without_permission || 0);
    });
    const grades = Object.keys(byGrade).sort((a, b) => this._gradeSortKey(a) - this._gradeSortKey(b) || a.localeCompare(b));
    const cols = grades.map((grade) => {
      const g = byGrade[grade];
      const streamHtml = g.streams.sort((a, b) => String(a.stream).localeCompare(String(b.stream))).map((s) => {
        const streamLabel = s.stream && s.stream !== '—' ? s.stream : 'Main';
        const enrolled = Number(s.enrolled || 0);
        const totalLabel = enrolled > 0
          ? `TOTAL NO: ${enrolled.toLocaleString()} registered`
          : 'TOTAL NO: No learner registered';
        return `<div class="moe-h-cell moe-h-stream">
          <div class="moe-h-stream-name">${streamLabel}</div>
          <div class="moe-h-num" style="color:#6ee89a;">P ${Number(s.present || 0).toLocaleString()}</div>
          <div class="moe-h-sub">AWP ${Number(s.absent_with_permission || 0).toLocaleString()} · AWoP ${Number(s.absent_without_permission || 0).toLocaleString()}</div>
          <div class="moe-h-sub" style="color:#ffbb45;">${totalLabel}</div>
        </div>`;
      }).join('');
      return `<div class="moe-h-col">
        <div class="moe-h-grade">${grade}</div>
        ${streamHtml}
        <div class="moe-h-total">Grade total — P ${g.present.toLocaleString()} · AWP ${g.awp.toLocaleString()} · AWoP ${g.awop.toLocaleString()}</div>
      </div>`;
    }).join('');
    return `${totalsHtml}${remarksHtml}<div class="moe-h-grid">${cols}</div>`;
  },

  renderDisciplineTable(data, filters) {
    return window.IMIS_NATIONAL_PANELS?.renderDisciplineOffences(data, filters, { prefix: 'moe' })
      || '<div class="imis-loading">Panel loader not ready</div>';
  },

  renderAssetsTable(data) {
    const instId = IMIS_NATIONAL_FILTERS.getFilters('moe').institution_id
      || IMIS_DATA.getSsdInstitutionId?.()
      || Number(sessionStorage.getItem('imis_institution_id') || 0)
      || null;
    return window.IMIS_NATIONAL_PANELS?.renderInstitutionAssets(data, {
      institutionId: instId,
      showUpload: false
    }) || '<div class="imis-loading">Panel loader not ready</div>';
  },

  renderExamPerformance(exam, filters) {
    const countyEl = document.getElementById('moe-county-rows');
    if (!filters.institution_id) {
      if (countyEl) countyEl.style.display = 'block';
      return null;
    }
    if (countyEl) countyEl.style.display = 'none';
    if (!exam || !exam.hasData) {
      const batchEl = document.getElementById('moe-exam-batch');
      const summaryEl = document.getElementById('moe-exam-summary');
      if (batchEl) batchEl.innerHTML = '';
      if (summaryEl) {
        summaryEl.innerHTML = `<div class="imis-loading">${exam?.pendingMessage || `No exam data for ${filters.academic_year}, ${filters.term_name}`}</div>`;
      }
      return;
    }
    if (window.INSTITUTION_DASHBOARD?.renderExamPerformanceBlock) {
      INSTITUTION_DASHBOARD.renderExamPerformanceBlock(exam, {
        batch: 'moe-exam-batch',
        summary: 'moe-exam-summary',
        top3: 'moe-exam-top3'
      }, (s) => String(s || '').replace(/</g, '&lt;'));
      const batchEl = document.getElementById('moe-exam-batch');
      if (batchEl && exam.batches?.length) {
        batchEl.innerHTML = '';
      }
      return;
    }
    const summaryEl = document.getElementById('moe-exam-summary');
    if (summaryEl) {
      summaryEl.innerHTML = `<div class="imis-loading">School mean ${IMIS_DATA.safe(exam.schoolMean, 0).toFixed(1)}% · ${IMIS_DATA.safe(exam.learnersAssessed, 0)} learners assessed</div>`;
    }
  },

  async loadAll(silent) {
    const V = IMIS_V2;
    const filters = { ...IMIS_NATIONAL_FILTERS.getFilters('moe'), ...window.IMIS_NATIONAL_PANELS?.getCalendarContext?.() };
    if (!silent) IMIS_NATIONAL_FILTERS.syncHeaderLabels('moe', this.pickerIds);

    if (!silent) {
      await IMIS_NATIONAL_FILTERS.populateInstitutionSelect(
        'moe', this.pickerIds.instSelect, this.pickerIds.instFilter, this.pickerIds.instCount
      );
    }

    const params = {
      ...IMIS_NATIONAL_FILTERS.apiParams('moe'),
      academic_year: filters.academic_year,
      term_name: filters.term_name,
      _: Date.now()
    };
    const isNational = !filters.institution_id;

    let stats; let enrollment; let counties; let bom; let attGrid; let discipline; let assets; let finance;
    if (window.IMIS_DASH_HUB?.loadNationalPanels) {
      const snap = await IMIS_DASH_HUB.loadNationalPanels(params);
      stats = snap.moeStats;
      enrollment = snap.moeEnrollment;
      if (!enrollment?.gradeStreamGrid?.length && snap.tscEnrollment?.gradeStreamGrid?.length) {
        enrollment = snap.tscEnrollment;
      }
      counties = snap.counties;
      bom = snap.bom;
      attGrid = snap.attGrid;
      discipline = snap.discipline;
      assets = snap.assets;
      finance = snap.finance;
    } else {
      [stats, enrollment, counties, bom, attGrid, discipline, assets, finance] = await Promise.all([
        IMIS_DATA.getMoEStats(params),
        IMIS_DATA.getMoEEnrollmentByLevel(params),
        IMIS_DATA.getMoEPerformanceByCounty(params),
        IMIS_DATA.getMoEBomCompliance(params),
        IMIS_DATA.getMoEAttendanceGrid(params),
        IMIS_DATA.getMoEDiscipline(params),
        IMIS_DATA.getMoEAssets(params),
        IMIS_DATA.getMoEFinanceRecords(params)
      ]);
    }

    const yearOk = IMIS_NATIONAL_FILTERS.academicYearHasDashboardData(filters.academic_year);
    const emptyMsg = IMIS_NATIONAL_FILTERS.emptyYearMessage(
      filters.academic_year, filters.term_name, filters.institution_name
    );
    IMIS_NATIONAL_FILTERS.showNoData(this.pickerIds.noData, yearOk ? '' : emptyMsg);

    const titleEl = document.getElementById('moe-title');
    if (titleEl) {
      titleEl.textContent = filters.institution_name
        ? `Ministry of Education — ${filters.institution_name}`
        : 'Ministry of Education — National Overview';
    }
    const pill = document.getElementById('moe-scope-pill');
    if (pill) pill.textContent = isNational ? 'National' : 'Institution';

    const totalLabel = document.querySelector('#moe-total-learners .imis-kpi-label, #moe-total-learners .imis-v2-kpi-label');
    if (totalLabel) {
      totalLabel.textContent = isNational ? 'Total Learners (Nationally)' : 'Total Learners';
    }
    const attLabel = document.querySelector('#moe-att .imis-kpi-label, #moe-att .imis-v2-kpi-label');
    if (attLabel) {
      attLabel.textContent = isNational ? 'National Attendance Rate (Today)' : 'Attendance Rate (Today)';
    }

    const perfTitle = document.getElementById('moe-perf-title');
    if (perfTitle) {
      perfTitle.innerHTML = `${filters.institution_name ? 'Institution Performance' : 'Performance by County'}
        <span class="imis-source-tag" title="Merit List Report">Source: Merit List Report</span>`;
    }

    this.renderExamPerformance(null, filters);

    const emptyPanel = window.IMIS_NATIONAL_PANELS?.renderEmptyYearState?.(emptyMsg)
      || `<div class="imis-loading">${emptyMsg}</div>`;

    if (!yearOk) {
      ['moe-total-learners', 'moe-disability-learners', 'moe-male', 'moe-female', 'moe-enroll-term',
        'moe-enroll-yoy', 'moe-enroll-trend', 'moe-gpi', 'moe-att', 'moe-chronic-abs',
        'moe-teacher-present', 'moe-teacher-awop', 'moe-institutions', 'moe-not-reporting', 'moe-dropout'
      ].forEach((id) => V.setKPI(id, '—', 'No data for selected academic year'));
      const gridEl0 = document.getElementById('moe-grade-stream-grid');
      if (gridEl0) gridEl0.innerHTML = emptyPanel;
      const countyEl0 = document.getElementById('moe-county-rows');
      if (countyEl0) countyEl0.innerHTML = emptyPanel;
      const financeEl0 = document.getElementById('moe-finance-rows');
      if (financeEl0) financeEl0.innerHTML = emptyPanel;
      const lr0 = document.getElementById('moe-learners-register-mount');
      if (lr0) lr0.innerHTML = emptyPanel;
      const bom0 = document.getElementById('moe-bom-grid');
      if (bom0) bom0.innerHTML = emptyPanel;
      const attT0 = document.getElementById('moe-att-toolbar');
      if (attT0) attT0.innerHTML = '';
      const att0 = document.getElementById('moe-att-grid');
      if (att0) att0.innerHTML = emptyPanel;
      const disc0 = document.getElementById('moe-discipline-rows');
      if (disc0) disc0.innerHTML = emptyPanel;
      const assets0 = document.getElementById('moe-assets-rows');
      if (assets0) assets0.innerHTML = emptyPanel;
      return;
    }

    if (stats) {
      const total = IMIS_DATA.safe(stats.totalLearners ?? stats.learners?.total, 0);
      const male = IMIS_DATA.safe(stats.male ?? stats.learners?.boys, 0);
      const female = IMIS_DATA.safe(stats.female ?? stats.learners?.girls, 0);
      const gpi = stats.genderParityIndex != null
        ? Number(stats.genderParityIndex).toFixed(2)
        : (male > 0 ? (female / male).toFixed(2) : '—');
      const yoyCurrent = IMIS_DATA.safe(stats.enrollmentCurrentYear ?? total, 0);
      const yoyLast = IMIS_DATA.safe(stats.enrollmentLastYear, yoyCurrent);
      const trend = stats.enrollmentTrendLabel || 'Constant';

      V.setKPI('moe-total-learners', total.toLocaleString(), `♂ ${male.toLocaleString()} · ♀ ${female.toLocaleString()}`);
      V.setKPI('moe-disability-learners', IMIS_DATA.safe(stats.learnersWithDisabilities, 0).toLocaleString(),
        `♂ ${IMIS_DATA.safe(stats.disabilityMale, 0).toLocaleString()} · ♀ ${IMIS_DATA.safe(stats.disabilityFemale, 0).toLocaleString()}`);
      V.setKPI('moe-male', male.toLocaleString());
      V.setKPI('moe-female', female.toLocaleString());
      V.setKPI('moe-enroll-term', IMIS_DATA.safe(stats.enrollmentThisTerm ?? stats.newThisTerm, 0).toLocaleString(),
        `Year joined ${filters.academic_year?.split('/')[0] || '—'} · ${filters.term_name}`);
      V.setKPI('moe-enroll-yoy', yoyCurrent.toLocaleString(), `Last year: ${yoyLast.toLocaleString()}`);
      V.setKPI('moe-enroll-trend', trend, stats.enrollmentTrend === 0 ? 'No change vs last year' : 'Vs prior year intake');
      V.setKPI('moe-gpi', gpi, Number(gpi) >= 0.95 && Number(gpi) <= 1.05 ? 'On target' : 'Review parity');
      V.setKPI('moe-att', stats.registerUpdatedToday
        ? IMIS_DATA.safe(stats.attendanceRate, 0).toFixed(1) + '%'
        : '—', stats.registerUpdatedToday ? 'From daily register' : 'Register not updated');
      V.setKPI('moe-chronic-abs', IMIS_DATA.safe(stats.chronicAbsenteeism, 0).toLocaleString(), 'Not present today');
      const tAtt = stats.teacherAttendanceToday || {};
      V.setKPI('moe-teacher-present', IMIS_DATA.safe(tAtt.present, 0).toLocaleString(), 'Teacher daily register');
      V.setKPI('moe-teacher-awop', IMIS_DATA.safe(tAtt.absentWithoutPermission, 0).toLocaleString(),
        `AWP ${IMIS_DATA.safe(tAtt.absentWithPermission, 0)} · Duty ${IMIS_DATA.safe(tAtt.onOfficialDuty, 0)}`);
      V.setKPI('moe-institutions', IMIS_DATA.safe(stats.institutions?.total ?? stats.institutions, 0).toLocaleString());
      V.setKPI('moe-not-reporting', IMIS_DATA.safe(stats.institutionsNotReporting, 0).toLocaleString(), 'No register today');
      V.setKPI('moe-dropout', IMIS_DATA.safe(stats.dropoutRatePct, 0).toFixed(1) + '%', 'From learner status');
    }

    const gridEl = document.getElementById('moe-grade-stream-grid');
    if (gridEl) {
      gridEl.innerHTML = this.renderGradeStreamGrid(enrollment?.gradeStreamGrid || []);
    }

    const countyItems = counties?.counties || counties?.items || [];
    const countyEl = document.getElementById('moe-county-rows');
    if (countyEl && isNational) {
      countyEl.style.display = 'block';
      if (countyItems.length) {
        countyEl.innerHTML = countyItems.slice(0, 12).map((c) => {
          const mean = IMIS_DATA.safe(c.mean ?? c.meanScore, 0);
          const col = mean >= 75 ? '#6ee89a' : mean >= 65 ? '#ffbb45' : '#ff7070';
          return V.statRow(c.county, mean.toFixed(1) + '% mean · ' + IMIS_DATA.safe(c.entries, 0).toLocaleString() + ' entries', col);
        }).join('');
      } else {
        countyEl.innerHTML = `<div class="imis-loading">${counties?.pendingMessage || `No exam performance data for ${filters.academic_year}, ${filters.term_name}`}</div>`;
      }
    } else if (countyEl) {
      countyEl.style.display = 'none';
    }

    const financeEl = document.getElementById('moe-finance-rows');
    if (financeEl) {
      financeEl.innerHTML = window.IMIS_NATIONAL_PANELS?.renderFinanceRecords(finance, filters, { prefix: 'moe' })
        || '<div class="imis-loading">Finance data unavailable</div>';
      window.IMIS_NATIONAL_PANELS?.bindFinancePanel?.(financeEl, { prefix: 'moe', params: { institution_id: filters.institution_id } });
    }

    const lrMount = document.getElementById('moe-learners-register-mount');
    if (lrMount) {
      lrMount.innerHTML = window.IMIS_NATIONAL_PANELS?.renderLearnersMasterRegister({ prefix: 'moe' }, filters) || '';
      window.IMIS_NATIONAL_PANELS?.bindLearnersRegister?.(lrMount);
    }

    const bomEl = document.getElementById('moe-bom-grid');
    if (bomEl) {
      bomEl.innerHTML = this.renderBomGrid(bom);
      window.IMIS_NATIONAL_PANELS?.bindBomPa?.(bomEl, { prefix: 'moe', params: { institution_id: filters.institution_id } });
    }

    const attToolbar = document.getElementById('moe-att-toolbar');
    if (attToolbar) {
      attToolbar.innerHTML = window.IMIS_NATIONAL_PANELS?.renderDailyRegisterToolbar?.('moe', attGrid) || '';
      window.IMIS_NATIONAL_PANELS?.bindDailyRegister?.(attToolbar, { prefix: 'moe', params: { institution_id: filters.institution_id } });
    }
    const attEl = document.getElementById('moe-att-grid');
    if (attEl) attEl.innerHTML = this.renderAttendanceGrid(attGrid);

    const discEl = document.getElementById('moe-discipline-rows');
    if (discEl) {
      discEl.innerHTML = this.renderDisciplineTable(discipline, filters);
      window.IMIS_NATIONAL_PANELS?.bindDiscipline?.(discEl, { prefix: 'moe', params: { institution_id: filters.institution_id } });
    }

    const assetsEl = document.getElementById('moe-assets-rows');
    if (assetsEl) {
      assetsEl.innerHTML = this.renderAssetsTable(assets);
      window.IMIS_NATIONAL_PANELS?.bindAssetRowActions?.(assetsEl);
      window.IMIS_NATIONAL_PANELS?.bindStrategicUpload?.(assetsEl, {
        institutionId: IMIS_NATIONAL_FILTERS.getFilters('moe').institution_id
          || IMIS_DATA.getSsdInstitutionId?.()
          || Number(sessionStorage.getItem('imis_institution_id') || 0),
        onUploaded: () => this.loadAll(true)
      });
    }
  }
};
