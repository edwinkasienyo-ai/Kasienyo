const TSC_DASHBOARD = {
  panel: null,
  refreshTimer: null,
  selectedTeacherId: null,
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
    this.startRefresh();
    await this.loadAll();
  },

  startRefresh() {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = setInterval(() => {
      if (document.getElementById('panel-tsc')?.style.display === 'none') return;
      void this.loadAll(true);
    }, 20000);
    this.laRatioTimer = setInterval(() => {
      if (document.getElementById('panel-tsc')?.style.display === 'none') return;
      void this.refreshLaRatio();
    }, 2000);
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
        <div class="imis-v2-kpi-row-8 imis-v2-kpi-row-compact">
          ${V.kpiCard({ id: 'tsc-total-learners', label: 'Total Learners', icon: 'fa-users', border: V.BORDER.gold, bg: card, module: 'admission' })}
          ${V.kpiCard({ id: 'tsc-disability-learners', label: 'Learners with Disabilities', shortLabel: 'Disability Learners', icon: 'fa-wheelchair', border: V.BORDER.purple, bg: card, module: 'admission' })}
          ${V.kpiCard({ id: 'tsc-male-learners', label: 'Male Learners', shortLabel: 'Male Learners', icon: 'fa-mars', border: V.BORDER.blue, bg: card })}
          ${V.kpiCard({ id: 'tsc-female-learners', label: 'Female Learners', shortLabel: 'Female Learners', icon: 'fa-venus', border: V.BORDER.pink, bg: card })}
          ${V.kpiCard({ id: 'tsc-enroll-term', label: 'Enrollment This Term', shortLabel: 'Enroll This Term', icon: 'fa-user-plus', border: V.BORDER.teal, bg: card, module: 'admissions-hub' })}
          ${V.kpiCard({ id: 'tsc-enroll-yoy', label: 'Enrollment vs Last Year', shortLabel: 'Enroll vs Last Yr', icon: 'fa-chart-line', border: V.BORDER.green, bg: card })}
          ${V.kpiCard({ id: 'tsc-enroll-trend', label: 'Enrollment Trend', shortLabel: 'Enroll Trend', icon: 'fa-arrow-trend-up', border: V.BORDER.amber, bg: card })}
          ${V.kpiCard({ id: 'tsc-gpi', label: 'Gender Parity Index', shortLabel: 'GPI', icon: 'fa-scale-balanced', border: V.BORDER.purple, bg: card })}
        </div>
        <div class="imis-v2-kpi-row-7 imis-v2-kpi-row-compact">
          ${V.kpiCard({ id: 'tsc-att', label: 'Attendance Rate (Today)', shortLabel: 'Attendance Today', icon: 'fa-user-check', border: V.BORDER.green, bg: card, module: 'learner-attendance-management' })}
          ${V.kpiCard({ id: 'tsc-chronic-abs', label: 'Absent Today', shortLabel: 'Absent Today', icon: 'fa-user-xmark', border: V.BORDER.red, bg: card, module: 'learner-attendance-management' })}
          ${V.kpiCard({ id: 'tsc-teacher-present', label: 'Teachers Present Today', shortLabel: 'Teachers Present', icon: 'fa-chalkboard-user', border: V.BORDER.orange, bg: card, module: 'staff-attendance' })}
          ${V.kpiCard({ id: 'tsc-teacher-awop', label: 'Teachers AWoP Today', shortLabel: 'Teachers AWoP', icon: 'fa-user-clock', border: V.BORDER.red, bg: card, module: 'staff-attendance' })}
          ${V.kpiCard({ id: 'tsc-institutions', label: 'Registered Institutions', shortLabel: 'Institutions', icon: 'fa-school', border: V.BORDER.gold, bg: card })}
          ${V.kpiCard({ id: 'tsc-not-reporting', label: 'Institutions Not Reporting', shortLabel: 'Not Reporting', icon: 'fa-triangle-exclamation', border: V.BORDER.amber, bg: card })}
          ${V.kpiCard({ id: 'tsc-dropout', label: 'Dropout Rate', shortLabel: 'Dropout Rate', icon: 'fa-person-walking-arrow-right', border: V.BORDER.red, bg: card, module: 'admission' })}
        </div>
        <div class="imis-v2-kpi-row-7 imis-v2-kpi-row-compact">
          ${V.kpiCard({ id: 'tsc-total-teachers', label: 'TSC Teachers', shortLabel: 'TSC Teachers', icon: 'fa-chalkboard-user', border: V.BORDER.orange, bg: card, module: 'management-staff-service' })}
          ${V.kpiCard({ id: 'tsc-male', label: 'Male Teachers', shortLabel: 'Male Teachers', icon: 'fa-mars', border: V.BORDER.blue, bg: card })}
          ${V.kpiCard({ id: 'tsc-female', label: 'Female Teachers', shortLabel: 'Female Teachers', icon: 'fa-venus', border: V.BORDER.pink, bg: card })}
          ${V.kpiCard({ id: 'tsc-on-leave', label: 'On Leave (HR)', shortLabel: 'On Leave', icon: 'fa-plane-departure', border: V.BORDER.orange, bg: card, module: 'hr-leave' })}
          ${V.kpiCard({ id: 'tsc-tlr', label: 'Teacher–Learner Ratio', shortLabel: 'TLR', icon: 'fa-scale-balanced', border: V.BORDER.gold, bg: card })}
          ${V.kpiCard({ id: 'tsc-missing-tsc', label: 'Missing TSC Numbers', shortLabel: 'Missing TSC #', icon: 'fa-id-card', border: V.BORDER.red, bg: card, module: 'management-staff-service' })}
          ${V.kpiCard({ id: 'tsc-vacancies', label: 'Vacancies Open', icon: 'fa-briefcase', border: V.BORDER.green, bg: card })}
        </div>

        ${V.sectionHeader('tsc-finance', 'fa-coins', 'Finance Records', accent, true)}
        <div id="section-body-tsc-finance" class="imis-v2-section-body">
          <div class="imis-card imis-v2-card" style="background:${card};margin-bottom:10px;">
            <div class="imis-card-title" style="color:${accent};">
              Capitation &amp; Vote Heads
              <span class="imis-source-tag">Source: finance_session_sync</span>
            </div>
            <div id="tsc-finance-rows"></div>
          </div>
        </div>

        ${V.sectionHeader('tsc-learners-register', 'fa-id-card', 'Learners Master Register', accent, true)}
        <div id="section-body-tsc-learners-register" class="imis-v2-section-body">
          <div class="imis-card imis-v2-card" style="background:${card};margin-bottom:10px;">
            <div id="tsc-learners-register-mount"></div>
          </div>
        </div>

        ${V.sectionHeader('tsc-enrollment', 'fa-users-rectangle', 'Learner Enrollment Analytics', accent, true)}
        <div id="section-body-tsc-enrollment" class="imis-v2-section-body">
          <div class="imis-card imis-v2-card" style="background:${card};margin-bottom:10px;">
            <div class="imis-card-title" style="color:${accent};">
              Enrollment per Grade / Stream
              <span class="imis-source-tag">Source: Admission Register</span>
            </div>
            <div id="tsc-grade-stream-grid" class="moe-h-grid-wrap"></div>
          </div>
          <div class="moe-la-bom-split">
            <div class="imis-card imis-v2-card" style="background:${card};">
              <div class="imis-card-title" style="color:${accent};">
                Teacher Learning Area Ratio
                <span class="imis-source-tag">Refreshes every 2s · Teacher Profiles</span>
              </div>
              <div id="tsc-la-ratio-grid" class="moe-h-grid-wrap"></div>
            </div>
            <div class="imis-card imis-v2-card" style="background:${card};">
              <div class="imis-card-title" style="color:${accent};">
                BOM &amp; PA Members
                <span class="imis-source-tag">Source: User Registration · bom_profiles · pa_profiles</span>
              </div>
              <div id="tsc-bom-grid" class="moe-h-grid-wrap"></div>
            </div>
          </div>
          <div class="imis-card imis-v2-card moe-establishment-block" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              Teacher Establishment by Level &amp; Gender
              <span class="imis-source-tag">Source: Teacher Registration (employer: TSC)</span>
            </div>
            <div id="tsc-establishment-rows"></div>
          </div>
        </div>

        ${this.staticSection('tsc-attendance', 'fa-calendar-check', 'Learners Attendance Analysis', '#6ee89a')}
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              Daily Register — Today
              <span class="imis-source-tag">Source: LAM → Daily Register</span>
            </div>
            <div id="tsc-att-source" class="moe-source-note"></div>
            <div id="tsc-att-toolbar"></div>
            <div id="tsc-att-grid" class="moe-h-grid-wrap"></div>
          </div>
        </div>

        ${this.staticSection('tsc-staff-clock', 'fa-clock', 'Teaching Staff Clock-In / Clock-Out', '#ffbb45')}
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              Teachers Daily Clock-In / Clock-Out Register
              <span class="imis-source-tag">Source: Staff Attendance → attendance_records</span>
            </div>
            <div id="tsc-staff-clock-rows"></div>
          </div>
        </div>

        ${this.staticSection('tsc-discipline', 'fa-gavel', 'Learners Discipline Records', '#ff7070')}
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              Misconduct &amp; Indiscipline
              <span class="imis-source-tag">Source: Misconduct Register</span>
            </div>
            <div id="tsc-discipline-rows"></div>
          </div>
        </div>

        ${this.staticSection('tsc-assets', 'fa-boxes-stacked', 'Assets Registered', '#ffbb45')}
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              Institution Assets &amp; Strategic Plan
              <span class="imis-source-tag">Source: Asset Register</span>
            </div>
            <div id="tsc-assets-rows"></div>
          </div>
        </div>

        ${this.staticSection('tsc-lesson', 'fa-chalkboard', 'Teacher Lesson Coverage', '#ffbb45')}
          <div class="imis-card imis-v2-card" style="background:${card};margin-bottom:8px;">
            <div class="imis-card-title" style="color:${accent};">Select TSC Teacher (TSC Number Required)</div>
            <div class="moe-teacher-select-row">
              <select id="tsc-teacher-select" class="imis-select moe-teacher-select-input">
                <option value="">— Select teacher with TSC number —</option>
              </select>
              <button type="button" class="moe-icon-btn moe-icon-btn--sm moe-process-btn" id="tsc-teacher-process" title="Load teacher timetable and records"><i class="fa fa-gears"></i> Process</button>
            </div>
            <div id="tsc-teacher-select-note" class="moe-source-note"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;" class="imis-mid-row">
            <div class="imis-card imis-v2-card" style="background:${card};">
              <div class="imis-card-title" style="color:${accent};">Weekly Timetable</div>
              <div id="tsc-teacher-timetable"><div class="imis-loading">Select a teacher</div></div>
            </div>
            <div class="imis-card imis-v2-card" style="background:${card};">
              <div class="imis-card-title" style="color:${accent};">Attendance Trend (14 days)</div>
              <div class="imis-chart-wrap" style="height:120px;"><canvas id="chart-tsc-teacher-att" role="img"></canvas></div>
            </div>
            <div class="imis-card imis-v2-card" style="background:${card};">
              <div class="imis-card-title" style="color:${accent};">Professional Documents</div>
              <div id="tsc-teacher-pd"><div class="imis-loading">Select a teacher</div></div>
            </div>
          </div>
        </div>

        ${this.staticSection('tsc-leave', 'fa-plane-departure', 'Teachers on Leave (Leave Management)', '#74b9ff')}
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              HR Leave Register
              <span class="imis-source-tag">Source: Leave Management → hr_leave_requests</span>
            </div>
            <div id="tsc-leave-rows"></div>
          </div>
        </div>
      </div>
    `);
  },

  bindEvents() {
    IMIS_NATIONAL_FILTERS.bindPickerEvents('tsc', this.pickerIds, () => this.reload());
    this.panel?.addEventListener('click', (e) => {
      if (e.target?.closest('#tsc-teacher-process')) {
        const sel = document.getElementById('tsc-teacher-select');
        const note = document.getElementById('tsc-teacher-select-note');
        const tid = sel?.value || null;
        if (!tid) {
          if (note) note.textContent = 'Select a teacher with a TSC number, then click Process.';
          return;
        }
        this.selectedTeacherId = tid;
        void this.loadTeacherDetail(tid);
      }
    });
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
        <div class="moe-h-total">Total: ${g.total.toLocaleString()}</div>
      </div>`;
    }).join('');
    return `<div class="moe-h-grid">${cols}</div>`;
  },

  renderBomGrid(bom) {
    return window.IMIS_NATIONAL_PANELS?.renderBomPaMembers(bom, { prefix: 'tsc' })
      || '<div class="imis-loading">No compliance data</div>';
  },

  renderDisciplineTable(data, filters) {
    return window.IMIS_NATIONAL_PANELS?.renderDisciplineOffences(data, filters, { prefix: 'tsc' })
      || '<div class="imis-loading">Panel loader not ready</div>';
  },

  renderStaffClockRegister(data, stats) {
    if (window.IMIS_NATIONAL_PANELS?.renderStaffClockRegister) {
      return IMIS_NATIONAL_PANELS.renderStaffClockRegister({ ...data, totals: data?.totals || stats?.teacherAttendanceToday }, 'tsc');
    }
    return '<div class="imis-loading">Clock register panel not ready</div>';
  },

  renderAssetsTable(data, filters) {
    const instId = filters?.institution_id
      || IMIS_NATIONAL_FILTERS.getFilters('tsc').institution_id
      || Number(sessionStorage.getItem('imis_institution_id') || 0)
      || null;
    return window.IMIS_NATIONAL_PANELS?.renderInstitutionAssets(data, {
      institutionId: instId,
      prefix: 'tsc',
      showUpload: false
    }) || '<div class="imis-loading">Panel loader not ready</div>';
  },

  renderLaRatioGrid(data) {
    if (window.IMIS_DASH_SHARED?.renderLaRatioGrid) {
      return IMIS_DASH_SHARED.renderLaRatioGrid(data, { prefix: 'tsc' });
    }
    const sections = data?.coverageSections || [];
    if (sections.length) {
      return sections.map((section) => {
        const items = (section.items || []).map((r) => {
          const label = r.la === 'ALL' ? 'Learning areas — ALL' : (r.la || '—');
          return `<div class="moe-la-item">
            <span>${label.replace(/</g, '&lt;')}</span>
            <span class="moe-la-item__count">${Number(r.teachers || 0).toLocaleString()}</span>
          </div>`;
        }).join('');
        return `<div style="margin-bottom:8px;">
          <div class="moe-member-head" style="color:#5de8d8;">${section.level} · ${section.mode}</div>
          <div class="moe-la-list">${items}</div>
        </div>`;
      }).join('') + `<div class="moe-h-sub" style="margin-top:8px;">TLR ${IMIS_DATA.safe(data.teacherLearnerRatio, '—')} · ${IMIS_DATA.safe(data.teachers, 0).toLocaleString()} TSC teachers · ${IMIS_DATA.safe(data.learners, 0).toLocaleString()} learners</div>`;
    }
    const items = data?.grid || [];
    if (!items.length) {
      return '<div class="imis-loading">No learning area coverage data</div>';
    }
    return `<div class="moe-la-list">${items.map((r) => `
      <div class="moe-la-item">
        <span>${(r.la || '—').replace(/</g, '&lt;')} · ${(r.level || '').replace(/</g, '&lt;')}</span>
        <span class="moe-la-item__count">${Number(r.teachers || 0).toLocaleString()}</span>
      </div>`).join('')}</div>
    <div class="moe-h-sub" style="margin-top:8px;">TLR ${IMIS_DATA.safe(data.teacherLearnerRatio, '—')} · ${IMIS_DATA.safe(data.teachers, 0).toLocaleString()} TSC teachers · ${IMIS_DATA.safe(data.learners, 0).toLocaleString()} learners</div>`;
  },

  renderExamPerformance(exam, filters) {
    if (!filters.institution_id) {
      const batchEl = document.getElementById('tsc-exam-batch');
      const summaryEl = document.getElementById('tsc-exam-summary');
      if (batchEl) batchEl.innerHTML = '';
      if (summaryEl) summaryEl.innerHTML = '<div class="imis-loading">Select an institution to view exam performance</div>';
      return;
    }
    if (!exam || !exam.hasData) {
      const batchEl = document.getElementById('tsc-exam-batch');
      const summaryEl = document.getElementById('tsc-exam-summary');
      if (batchEl) batchEl.innerHTML = '';
      if (summaryEl) {
        summaryEl.innerHTML = `<div class="imis-loading">${exam?.pendingMessage || exam?.message || `No exam data for ${filters.academic_year}, ${filters.term_name}`}</div>`;
      }
      return;
    }
    if (window.INSTITUTION_DASHBOARD?.renderExamPerformanceBlock) {
      INSTITUTION_DASHBOARD.renderExamPerformanceBlock(exam, {
        batch: 'tsc-exam-batch',
        summary: 'tsc-exam-summary',
        top3: 'tsc-exam-top3'
      }, (s) => String(s || '').replace(/</g, '&lt;'));
      const batchEl = document.getElementById('tsc-exam-batch');
      if (batchEl && exam.batches?.length) {
        batchEl.innerHTML = '';
      }
    }
  },

  async refreshLaRatio() {
    const hub = window.IMIS_DASH_HUB;
    const params = { ...IMIS_NATIONAL_FILTERS.apiParams('tsc'), _: Date.now() };
    let laRatio;
    if (hub?.loadNationalPanels) {
      const snap = await hub.loadNationalPanels(params);
      laRatio = snap?.laRatio;
    } else {
      laRatio = await IMIS_DATA.getTSCLaRatio(params);
    }
    const el = document.getElementById('tsc-la-ratio-grid');
    if (el) {
      el.innerHTML = this.renderLaRatioGrid(laRatio);
      IMIS_DASH_SHARED?.bindPanelExports?.(el, { prefix: 'tsc', kind: 'la-ratio', params: { institution_id: IMIS_NATIONAL_FILTERS.getFilters('tsc').institution_id } });
    }
  },

  async loadTeacherDetail(teacherId) {
    const V = IMIS_V2;
    if (!teacherId) {
      document.getElementById('tsc-teacher-timetable').innerHTML = '<div class="imis-loading">Select a teacher</div>';
      document.getElementById('tsc-teacher-pd').innerHTML = '<div class="imis-loading">Select a teacher</div>';
      return;
    }
    const detail = await IMIS_DATA.getTSCTeacherDetail(teacherId);
    const ttEl = document.getElementById('tsc-teacher-timetable');
    const pdEl = document.getElementById('tsc-teacher-pd');
    if (!detail?.teacher) {
      if (ttEl) ttEl.innerHTML = '<div class="imis-loading">Teacher not found</div>';
      return;
    }
    const t = detail.teacher;
    if (ttEl) {
      const slots = detail.timetable || [];
      ttEl.innerHTML = slots.length
        ? slots.map((s) => V.statRow(`${s.day} P${s.period}`, `${s.la || '—'} · ${s.grade || ''} ${s.stream || ''}`.trim(), '#5de8d8')).join('')
        : '<div class="imis-loading">No timetable slots registered</div>';
    }
    if (pdEl) {
      const docs = detail.professionalDocs || [];
      const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
      pdEl.innerHTML = docs.length
        ? docs.map((d) => {
          const status = d.status === 'uploaded' || d.downloadUrl ? 'Uploaded' : (d.status || 'Pending');
          const icons = d.downloadUrl
            ? `<a href="${esc(d.downloadUrl)}" target="_blank" rel="noopener" title="Download" style="margin-left:6px;color:#6ee89a;"><i class="fa fa-download"></i></a>
               <a href="${esc(d.printUrl || d.downloadUrl)}" target="_blank" rel="noopener" title="Print" style="margin-left:4px;color:#74b9ff;"><i class="fa fa-print"></i></a>`
            : '';
          return `<div class="imis-stat-row" style="align-items:center;">
            <span class="stat-label">${esc(d.title || d.type)}</span>
            <span class="stat-value" style="color:#d4a8ff;">${esc(status)}${icons}</span>
          </div>`;
        }).join('')
        : '<div class="imis-loading">No professional documents uploaded for this teacher</div>';
    }
    const trend = detail.attendanceTrend || [];
    if (trend.length && window.IMIS_CHARTS?.drawAttendanceTrend) {
      V.scheduleCharts(() => IMIS_CHARTS.drawAttendanceTrend(
        'chart-tsc-teacher-att',
        trend.map((r) => r.day),
        trend.map((r) => r.pct)
      ));
    }
  },

  populateTeacherSelect(teachers) {
    if (window.IMIS_DASH_SHARED?.populateTeacherSelect) {
      return IMIS_DASH_SHARED.populateTeacherSelect(teachers, {
        selectId: 'tsc-teacher-select',
        noteId: 'tsc-teacher-select-note',
        selectedId: this.selectedTeacherId,
        institutionScoped: Boolean(IMIS_NATIONAL_FILTERS.getFilters('tsc').institution_id),
        relaxTsc: Boolean(IMIS_NATIONAL_FILTERS.getFilters('tsc').institution_id)
      });
    }
    const sel = document.getElementById('tsc-teacher-select');
    const note = document.getElementById('tsc-teacher-select-note');
    if (!sel) return;
    const current = this.selectedTeacherId;
    const list = (teachers || []).filter((t) => String(t.tscNumber || t.tsc_number || '').trim());
    sel.innerHTML = '<option value="">— Select teacher with TSC number —</option>' +
      list.map((t) =>
        `<option value="${t.id}">${(t.name || 'Teacher').replace(/</g, '&lt;')} · TSC ${String(t.tscNumber || t.tsc_number).replace(/</g, '&lt;')}</option>`
      ).join('');
    if (note) {
      note.textContent = list.length
        ? `${list.length} TSC-registered teacher(s) with valid TSC numbers`
        : 'No teachers with TSC numbers in this scope — register TSC numbers in Teacher Bio Data';
    }
    if (current && [...sel.options].some((o) => String(o.value) === String(current))) {
      sel.value = String(current);
    }
  },

  paintMoEStats(stats, filters) {
    const V = IMIS_V2;
    if (!stats) return;
    const total = IMIS_DATA.safe(stats.totalLearners ?? stats.learners?.total, 0);
    const male = IMIS_DATA.safe(stats.male ?? stats.learners?.boys, 0);
    const female = IMIS_DATA.safe(stats.female ?? stats.learners?.girls, 0);
    const gpi = stats.genderParityIndex != null
      ? Number(stats.genderParityIndex).toFixed(2)
      : (male > 0 ? (female / male).toFixed(2) : '—');
    const yoyCurrent = IMIS_DATA.safe(stats.enrollmentCurrentYear ?? total, 0);
    const yoyLast = IMIS_DATA.safe(stats.enrollmentLastYear, yoyCurrent);
    const trend = stats.enrollmentTrendLabel || 'Constant';

    V.setKPI('tsc-total-learners', total.toLocaleString(), `♂ ${male.toLocaleString()} · ♀ ${female.toLocaleString()}`);
    V.setKPI('tsc-disability-learners', IMIS_DATA.safe(stats.learnersWithDisabilities, 0).toLocaleString(),
      `♂ ${IMIS_DATA.safe(stats.disabilityMale, 0).toLocaleString()} · ♀ ${IMIS_DATA.safe(stats.disabilityFemale, 0).toLocaleString()}`);
    V.setKPI('tsc-male-learners', male.toLocaleString());
    V.setKPI('tsc-female-learners', female.toLocaleString());
    V.setKPI('tsc-enroll-term', IMIS_DATA.safe(stats.enrollmentThisTerm ?? stats.newThisTerm, 0).toLocaleString(),
      `Year joined ${filters.academic_year?.split('/')[0] || '—'} · ${filters.term_name}`);
    V.setKPI('tsc-enroll-yoy', yoyCurrent.toLocaleString(), `Last year: ${yoyLast.toLocaleString()}`);
    V.setKPI('tsc-enroll-trend', trend, stats.enrollmentTrend === 0 ? 'No change vs last year' : 'Vs prior year intake');
    V.setKPI('tsc-gpi', gpi, Number(gpi) >= 0.95 && Number(gpi) <= 1.05 ? 'On target' : 'Review parity');
    V.setKPI('tsc-att', stats.registerUpdatedToday
      ? IMIS_DATA.safe(stats.attendanceRate, 0).toFixed(1) + '%'
      : '—', stats.registerUpdatedToday ? 'From daily register' : 'Register not updated');
    V.setKPI('tsc-chronic-abs', IMIS_DATA.safe(stats.chronicAbsenteeism, 0).toLocaleString(), 'Not present today');
    const tAtt = stats.teacherAttendanceToday || {};
    V.setKPI('tsc-teacher-present', IMIS_DATA.safe(tAtt.present, 0).toLocaleString(), 'Teacher daily register');
    V.setKPI('tsc-teacher-awop', IMIS_DATA.safe(tAtt.absentWithoutPermission, 0).toLocaleString(),
      `AWP ${IMIS_DATA.safe(tAtt.absentWithPermission, 0)} · Duty ${IMIS_DATA.safe(tAtt.onOfficialDuty, 0)}`);
    V.setKPI('tsc-institutions', IMIS_DATA.safe(stats.institutions?.total ?? stats.institutions, 0).toLocaleString());
    V.setKPI('tsc-not-reporting', IMIS_DATA.safe(stats.institutionsNotReporting, 0).toLocaleString(), 'No register today');
    V.setKPI('tsc-dropout', IMIS_DATA.safe(stats.dropoutRatePct, 0).toFixed(1) + '%', 'From learner status');
  },

  async loadAll(silent) {
    const V = IMIS_V2;
    const filters = { ...IMIS_NATIONAL_FILTERS.getFilters('tsc'), ...window.IMIS_NATIONAL_PANELS?.getCalendarContext?.() };
    if (!silent) IMIS_NATIONAL_FILTERS.syncHeaderLabels('tsc', this.pickerIds);

    if (!silent) {
      await IMIS_NATIONAL_FILTERS.populateInstitutionSelect(
        'tsc', this.pickerIds.instSelect, this.pickerIds.instFilter, this.pickerIds.instCount
      );
    }

    const params = {
      ...IMIS_NATIONAL_FILTERS.apiParams('tsc'),
      academic_year: filters.academic_year,
      term_name: filters.term_name,
      _: Date.now()
    };

    let moeStats; let stats; let enrollment; let bom; let establishment; let laRatio; let leave; let teachers; let discipline; let assets; let finance; let attGrid; let staffClock;
    if (window.IMIS_DASH_HUB?.loadNationalPanels) {
      const snap = await IMIS_DASH_HUB.loadNationalPanels(params);
      moeStats = snap.moeStats;
      stats = snap.tscStats;
      enrollment = snap.tscEnrollment || snap.moeEnrollment;
      bom = snap.bom;
      establishment = snap.establishment;
      laRatio = snap.laRatio;
      leave = snap.leave;
      teachers = snap.teachers;
      discipline = snap.discipline;
      assets = snap.assets;
      finance = snap.finance;
      attGrid = snap.attGrid;
    } else {
      [moeStats, stats, enrollment, bom, establishment, laRatio, leave, teachers, attGrid, discipline, assets, finance] = await Promise.all([
        IMIS_DATA.getMoEStats(params),
        IMIS_DATA.getTSCStats(params),
        IMIS_DATA.getTSCEnrollment(params),
        IMIS_DATA.getMoEBomCompliance(params),
        IMIS_DATA.getTSCEstablishment(params),
        IMIS_DATA.getTSCLaRatio(params),
        IMIS_DATA.getTSCLeave(params),
        IMIS_DATA.getTSCTeachers(params),
        IMIS_DATA.getMoEAttendanceGrid(params),
        IMIS_DATA.getMoEDiscipline(params),
        IMIS_DATA.getMoEAssets(params),
        IMIS_DATA.getMoEFinanceRecords(params)
      ]);
    }
    try {
      const savedClock = window.IMIS_NATIONAL_PANELS?.readClockToolbarValues?.('tsc')
        || window.IMIS_CLOCK_PANEL_STATE?.tsc
        || {};
      staffClock = await IMIS_DATA.getTSCStaffClockRegister?.({
        ...params,
        period_type: savedClock.periodType || 'day',
        start_date: savedClock.startDate || new Date().toISOString().slice(0, 10),
        end_date: savedClock.endDate || savedClock.startDate || new Date().toISOString().slice(0, 10)
      });
    } catch (_) {
      staffClock = null;
    }

    const yearOk = IMIS_NATIONAL_FILTERS.academicYearHasDashboardData(filters.academic_year);
    const emptyMsg = IMIS_NATIONAL_FILTERS.emptyYearMessage(
      filters.academic_year, filters.term_name, filters.institution_name
    );
    IMIS_NATIONAL_FILTERS.showNoData(this.pickerIds.noData, yearOk ? '' : emptyMsg);

    const titleEl = document.getElementById('tsc-title');
    if (titleEl) {
      titleEl.textContent = filters.institution_name
        ? `Teacher Service Commission — ${filters.institution_name}`
        : 'Teacher Service Commission — National Dashboard';
    }
    const pill = document.getElementById('tsc-scope-pill');
    if (pill) pill.textContent = filters.institution_name ? 'Institution' : 'National';

    const emptyPanel = window.IMIS_NATIONAL_PANELS?.renderEmptyYearState?.(emptyMsg)
      || `<div class="imis-loading">${emptyMsg}</div>`;

    if (!yearOk) {
      ['tsc-total-learners', 'tsc-disability-learners', 'tsc-male-learners', 'tsc-female-learners',
        'tsc-enroll-term', 'tsc-enroll-yoy', 'tsc-enroll-trend', 'tsc-gpi', 'tsc-att', 'tsc-chronic-abs',
        'tsc-teacher-present', 'tsc-teacher-awop', 'tsc-institutions', 'tsc-not-reporting', 'tsc-dropout',
        'tsc-total-teachers', 'tsc-male', 'tsc-female', 'tsc-on-leave', 'tsc-tlr', 'tsc-missing-tsc', 'tsc-vacancies'
      ].forEach((id) => V.setKPI(id, '—', 'No data for selected academic year'));
      const emptyIds = ['tsc-grade-stream-grid', 'tsc-finance-rows', 'tsc-learners-register-mount', 'tsc-bom-grid',
        'tsc-att-grid', 'tsc-staff-clock-rows', 'tsc-discipline-rows', 'tsc-assets-rows', 'tsc-establishment-rows',
        'tsc-la-ratio-grid', 'tsc-leave-rows'];
      emptyIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = emptyPanel;
      });
      const attT = document.getElementById('tsc-att-toolbar');
      if (attT) attT.innerHTML = '';
      this.populateTeacherSelect([]);
      return;
    }

    this.paintMoEStats(moeStats, filters);

    if (stats) {
      V.setKPI('tsc-total-teachers', IMIS_DATA.safe(stats.totalTeachers, 0).toLocaleString());
      V.setKPI('tsc-male', IMIS_DATA.safe(stats.male, 0).toLocaleString());
      V.setKPI('tsc-female', IMIS_DATA.safe(stats.female, 0).toLocaleString());
      V.setKPI('tsc-on-leave', IMIS_DATA.safe(stats.onLeave, 0).toLocaleString());
      V.setKPI('tsc-tlr', String(IMIS_DATA.safe(stats.teacherLearnerRatio, '—')));
      V.setKPI('tsc-missing-tsc', IMIS_DATA.safe(stats.missingTsc, 0).toLocaleString());
      V.setKPI('tsc-vacancies', IMIS_DATA.safe(stats.vacanciesOpen, 0).toLocaleString());
    }

    const gridEl = document.getElementById('tsc-grade-stream-grid');
    if (gridEl) {
      gridEl.innerHTML = window.IMIS_DASH_SHARED?.renderGradeStreamGrid?.(enrollment?.gradeStreamGrid)
        || this.renderGradeStreamGrid(enrollment?.gradeStreamGrid);
    }

    const financeEl = document.getElementById('tsc-finance-rows');
    if (financeEl) {
      financeEl.innerHTML = window.IMIS_NATIONAL_PANELS?.renderFinanceRecords(finance, filters, { prefix: 'tsc' })
        || '<div class="imis-loading">Finance data unavailable</div>';
      window.IMIS_NATIONAL_PANELS?.bindFinancePanel?.(financeEl, { prefix: 'tsc', params: { institution_id: filters.institution_id } });
    }

    const lrMount = document.getElementById('tsc-learners-register-mount');
    if (lrMount) {
      lrMount.innerHTML = window.IMIS_NATIONAL_PANELS?.renderLearnersMasterRegister({ prefix: 'tsc' }, filters) || '';
      window.IMIS_NATIONAL_PANELS?.bindLearnersRegister?.(lrMount);
    }

    const bomEl = document.getElementById('tsc-bom-grid');
    if (bomEl) {
      bomEl.innerHTML = this.renderBomGrid(bom);
      window.IMIS_NATIONAL_PANELS?.bindBomPa?.(bomEl, { prefix: 'tsc', params: { institution_id: filters.institution_id } });
    }

    const attToolbar = document.getElementById('tsc-att-toolbar');
    if (attToolbar) {
      attToolbar.innerHTML = window.IMIS_NATIONAL_PANELS?.renderDailyRegisterToolbar?.('tsc', attGrid) || '';
      window.IMIS_NATIONAL_PANELS?.bindDailyRegister?.(attToolbar, { prefix: 'tsc', params: { institution_id: filters.institution_id } });
    }
    const attEl = document.getElementById('tsc-att-grid');
    if (attEl && window.MOE_DASHBOARD?.renderAttendanceGrid) {
      attEl.innerHTML = MOE_DASHBOARD.renderAttendanceGrid(attGrid, { sourceId: 'tsc-att-source' });
    }

    const clockEl = document.getElementById('tsc-staff-clock-rows');
    if (clockEl && window.IMIS_NATIONAL_PANELS?.mountStaffClockPanel) {
      void IMIS_NATIONAL_PANELS.mountStaffClockPanel('tsc', { institution_id: filters.institution_id }, staffClock);
    } else if (clockEl) {
      clockEl.innerHTML = this.renderStaffClockRegister(staffClock, moeStats);
      window.IMIS_NATIONAL_PANELS?.bindStaffClock?.(clockEl, {
        prefix: 'tsc',
        params: { institution_id: filters.institution_id }
      });
    }

    const discEl = document.getElementById('tsc-discipline-rows');
    if (discEl) {
      discEl.innerHTML = this.renderDisciplineTable(discipline, filters);
      window.IMIS_NATIONAL_PANELS?.bindDiscipline?.(discEl, { prefix: 'tsc', params: { institution_id: filters.institution_id } });
    }

    const assetsEl = document.getElementById('tsc-assets-rows');
    if (assetsEl) {
      assetsEl.innerHTML = this.renderAssetsTable(assets, filters);
      window.IMIS_NATIONAL_PANELS?.bindAssetRowActions?.(assetsEl);
    }

    const estEl = document.getElementById('tsc-establishment-rows');
    if (estEl) {
      estEl.innerHTML = window.IMIS_DASH_SHARED?.renderEstablishmentRows
        ? IMIS_DASH_SHARED.renderEstablishmentRows(establishment, V, { prefix: 'tsc' })
        : (establishment?.rows?.length
          ? establishment.rows.map((r) =>
            V.statRow(String(r.level || '').toUpperCase(), `♂ ${r.male} · ♀ ${r.female} · Total ${r.total}`, '#d4a8ff')
          ).join('')
          : '<div class="imis-loading">No establishment data — register teachers with level/category in Teacher Bio Data</div>');
      IMIS_DASH_SHARED?.bindPanelExports?.(estEl, { prefix: 'tsc', kind: 'establishment', params: { institution_id: filters.institution_id } });
    }

    const laEl = document.getElementById('tsc-la-ratio-grid');
    if (laEl) {
      laEl.innerHTML = this.renderLaRatioGrid(laRatio);
      IMIS_DASH_SHARED?.bindPanelExports?.(laEl, { prefix: 'tsc', kind: 'la-ratio', params: { institution_id: filters.institution_id } });
    }

    const leaveEl = document.getElementById('tsc-leave-rows');
    if (leaveEl) {
      leaveEl.innerHTML = window.IMIS_DASH_SHARED?.renderLeaveRegister
        ? IMIS_DASH_SHARED.renderLeaveRegister(leave, V, { prefix: 'tsc' })
        : '<div class="imis-loading">No leave records in HR module</div>';
      IMIS_DASH_SHARED?.bindPanelExports?.(leaveEl, { prefix: 'tsc', kind: 'leave', params: { institution_id: filters.institution_id } });
    }

    this.populateTeacherSelect(teachers?.teachers);
    if (this.selectedTeacherId) void this.loadTeacherDetail(this.selectedTeacherId);
  }
};
