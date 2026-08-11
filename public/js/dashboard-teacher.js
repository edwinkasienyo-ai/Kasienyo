const TEACHER_DASHBOARD = {
  panel: null,
  staffId: null,

  async init() {
    this.panel = document.getElementById('panel-teacher');
    if (!this.panel) return;
    this.panel.style.display = 'block';
    this.staffId = sessionStorage.getItem('imis_staff_id');
    this.render();
    IMIS_V2.bindSections(this.panel);
    IMIS_V2.startClock('portal-clock');
    await this.loadAll();
    if (this._refreshTimer) {
      if (window.IMIS_POLL) window.IMIS_POLL.clear("dashboard-teacher");
      else clearInterval(this._refreshTimer);
    }
    const reload = () => {
      if (document.hidden) return Promise.resolve();
      return this.loadAll().then((meta) => {
        if (meta?.endpointFailures?.length) {
          throw new Error(meta.endpointFailures.join(','));
        }
      });
    };
    if (!this._eventBound) {
      this._eventBound = true;
      window.addEventListener("imis-learner-biodata-updated", reload);
      window.addEventListener("imis-dashboard-refresh", reload);
    }
    if (window.IMIS_POLL) {
      window.IMIS_POLL.setInterval("dashboard-teacher", reload, 60000, { serverPoll: true });
      this._refreshTimer = true;
    } else {
      this._refreshTimer = setInterval(reload, 60000);
    }
  },

  render() {
    const V = IMIS_V2;
    const card = V.PORTALS.teacher.card;
    const accent = V.PORTALS.teacher.accent;
    this.panel.innerHTML = V.shell('teacher', `
      ${V.renderHeader({
        portal: 'teacher',
        title: `<i class="fa fa-user-check"></i> <span id="t-name">Loading...</span> · <span id="t-class-subject" style="color:#a8d4e0;font-size:11px;"></span>`,
        subtitle: 'Teacher Portal · TSC: <span id="t-tsc">—</span> · <span id="t-term-week"></span>',
        rightExtra: '<span class="imis-pill" id="t-duty-pill" style="background:#5de8d8;color:#082030;">On Duty</span>'
      })}
      <div class="imis-dash-body">
        <div class="imis-v2-kpi-row-6">
          ${V.kpiCard({ id: 't-kpi-lessons', label: 'Lessons Today', icon: 'fa-calendar-day', border: V.BORDER.teal, bg: card, module: 'timetable-hub' })}
          ${V.kpiCard({ id: 't-kpi-classes', label: 'Classes Taught (Total)', icon: 'fa-school', border: V.BORDER.blue, bg: card, module: 'timetable-hub' })}
          ${V.kpiCard({ id: 't-kpi-coverage', label: 'Lesson Coverage (Term)', icon: 'fa-chart-gantt', border: V.BORDER.gold, bg: card, module: 'timetable-hub' })}
          ${V.kpiCard({ id: 't-kpi-marks-due', label: 'Marks Entry Due', icon: 'fa-pen-to-square', border: V.BORDER.red, bg: card, module: 'system-cbc-editor' })}
          ${V.kpiCard({ id: 't-kpi-lessons-total', label: 'Total Lessons (Term)', icon: 'fa-list-ol', border: V.BORDER.blue, bg: card, module: 'timetable-hub' })}
          ${V.kpiCard({ id: 't-kpi-lessons-taught', label: 'Taught So Far', icon: 'fa-check', border: V.BORDER.teal, bg: card, module: 'timetable-hub' })}
        </div>
        <div class="imis-v2-kpi-row-6">
          ${V.kpiCard({ id: 't-kpi-lessons-remaining', label: 'Remaining Lessons', icon: 'fa-hourglass-half', border: V.BORDER.gold, bg: card, module: 'timetable-hub' })}
          ${V.kpiCard({ id: 't-kpi-att', label: 'My Attendance (Term)', icon: 'fa-user-check', border: V.BORDER.green, bg: card, module: 'staff-workforce-management' })}
          ${V.kpiCard({ id: 't-kpi-schemes', label: 'Schemes of Work', icon: 'fa-book', border: V.BORDER.purple, bg: card, module: 'teacher-professional' })}
          ${V.kpiCard({ id: 't-kpi-lesson-plans', label: 'Lesson Plans', icon: 'fa-file-lines', border: V.BORDER.orange, bg: card, module: 'teacher-professional' })}
          ${V.kpiCard({ id: 't-kpi-prodocs', label: 'Professional Docs', icon: 'fa-folder-open', border: V.BORDER.amber, bg: card, module: 'teacher-professional' })}
          ${V.kpiCard({ id: 't-kpi-discipline', label: 'Discipline Cases', icon: 'fa-gavel', border: V.BORDER.red, bg: card, module: 'misconduct-track' })}
        </div>
        <div style="display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:10px;" class="imis-mid-row">
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-calendar-days"></i> Today's Timetable
            </div>
            <div id="t-timetable-slots">
              <div class="imis-loading">Loading timetable</div>
            </div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-chart-bar"></i> Class Means — Last Exam
            </div>
            <div id="t-class-means-rows"></div>
            <div class="imis-chart-wrap" style="height:60px;margin-top:8px;">
              <canvas id="chart-t-trend" role="img" aria-label="Learner performance trend line"></canvas>
            </div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-users"></i> Learner Attendance (My Classes)
            </div>
            <div id="t-class-attendance-rows"></div>
            <div class="imis-chart-wrap" style="height:60px;margin-top:8px;">
              <canvas id="chart-t-att-trend" role="img" aria-label="Class attendance trend"></canvas>
            </div>
            <div class="imis-card-title" style="color:${accent};margin-top:10px;">
              <i class="fa fa-triangle-exclamation"></i> Indiscipline (This Term)
            </div>
            <div id="t-discipline-rows"></div>
            <div class="imis-card-title" style="color:${accent};margin-top:10px;">
              <i class="fa fa-file-lines"></i> Professional Documents
            </div>
            <div id="t-prodocs-rows"></div>
          </div>
        </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-chart-gantt"></i> Lesson Coverage by Class (This Term)
            </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div>
              <div class="imis-card-title" style="color:${accent};font-size:11px;margin-bottom:6px;">
                <i class="fa fa-calendar-days"></i> Grade 10 Timetable (Today)
              </div>
              <div id="t-coverage-timetable"></div>
            </div>
            <div class="imis-chart-wrap" style="height:75px;">
              <canvas id="chart-t-coverage" role="img" aria-label="Horizontal bar chart showing lesson delivery percentage per class"></canvas>
            </div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;" class="imis-bottom-row">
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-clipboard-list"></i> Marks Entry Status
            </div>
            <div id="t-marks-entry-rows"></div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-bell"></i> Announcements
            </div>
            <div id="t-announcements-rows"></div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px;" class="imis-bottom-row">
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-clipboard-check"></i> Exam Status
            </div>
            <div id="t-exam-status-rows"></div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-school"></i> Examination Centre
            </div>
            <div id="t-exam-centre-rows"></div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px;" class="imis-bottom-row">
          <div class="imis-card imis-v2-card" style="background:${card};grid-column:1/-1;">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-chart-bar"></i> Academic Performance
            </div>
            <div class="imis-card-title" style="color:${accent};font-size:11px;margin-top:4px;">
              <i class="fa fa-chart-line"></i> Current Exam
              <span id="t-current-exam-batch" class="small-note" style="margin-left:8px;color:#8ab4cc;"></span>
            </div>
            <div id="t-current-exam-summary" class="imis-current-exam-strip"></div>
            <div id="t-current-exam-top3" class="imis-current-exam-top3"></div>
            <div class="imis-card-title" style="color:${accent};font-size:11px;margin-top:10px;">
              <i class="fa fa-chart-bar"></i> Previous Exam
              <span id="t-previous-exam-batch" class="small-note" style="margin-left:8px;color:#8ab4cc;"></span>
            </div>
            <div class="imis-chart-wrap" style="height:100px;margin-bottom:8px;">
              <canvas id="chart-t-academic" role="img" aria-label="Previous exam mean by grade"></canvas>
            </div>
            <div id="t-previous-exam-summary" class="imis-current-exam-strip"></div>
            <div id="t-previous-exam-top3" class="imis-current-exam-top3"></div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-pen-to-square"></i> Marks Entry Trend
            </div>
            <div id="t-marks-trend-summary" class="imis-stat-row" style="margin-bottom:6px;">
              <span class="stat-label">Your progress</span>
              <span class="stat-value" id="t-marks-trend-pct" style="color:#ffbb45;">—</span>
            </div>
            <div class="imis-progress-wrap">
              <div class="imis-progress-outer">
                <div class="imis-progress-inner" id="t-marks-trend-bar" style="width:0%"></div>
              </div>
            </div>
            <div id="t-marks-trend-detail" style="margin-top:8px;font-size:10px;color:#8ab4cc;"></div>
          </div>
        </div>
      </div>
    `);
  },

  formatCloseDate(value) {
    if (!value) return '—';
    const d = new Date(String(value).replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString('en-KE', {
      day: 'numeric', month: 'short', year: 'numeric',
      hour: 'numeric', minute: '2-digit', hour12: true
    });
  },

  renderExamPerformanceBlock(data, ids) {
    const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    const batchEl = document.getElementById(ids.batch);
    const summaryEl = document.getElementById(ids.summary);
    const top3El = document.getElementById(ids.top3);
    if (batchEl) {
      batchEl.textContent = data?.batchNumber
        ? `${data.batchNumber} · ${data.session || ''} ${data.term || ''}`.trim()
        : '';
    }
    if (summaryEl && data) {
      const gradeChips = (data.byGrade || []).map((g) =>
        `<span class="imis-exam-chip"><strong>${esc(g.grade)}</strong> mean ${IMIS_DATA.safe(g.mean, 0).toFixed(1)}%</span>`
      ).join('');
      const streamChips = (data.streamMeans || []).map((s) =>
        `<span class="imis-exam-chip imis-exam-chip--stream">${esc(s.label)} ${IMIS_DATA.safe(s.mean, 0).toFixed(1)}%</span>`
      ).join('');
      const laChips = (data.laMeans || []).map((l) =>
        `<span class="imis-exam-chip imis-exam-chip--la" title="${esc(l.la)}">${esc(l.la)} ${IMIS_DATA.safe(l.mean, 0).toFixed(1)}</span>`
      ).join('');
      summaryEl.innerHTML = `
        <div class="imis-current-exam-row"><span class="imis-current-exam-label">School mean</span><strong>${IMIS_DATA.safe(data.schoolMean, 0).toFixed(1)}%</strong></div>
        <div class="imis-current-exam-row imis-exam-chip-grid">${gradeChips || '<span class="small-note">No grade means yet.</span>'}</div>
        <div class="imis-current-exam-row imis-exam-chip-grid">${streamChips || ''}</div>
        <div class="imis-current-exam-row imis-exam-chip-grid">${laChips || ''}</div>`;
    } else if (summaryEl) {
      summaryEl.innerHTML = '<p class="small-note">Exam data will appear after marks are processed.</p>';
    }
    if (top3El && data?.top3ByGrade) {
      const blocks = Object.entries(data.top3ByGrade).map(([grade, rows]) => {
        const items = (rows || []).map((r, i) =>
          `<li><span class="imis-top3-rank">${i + 1}</span> ${esc(r.name)} <em>${esc(r.stream)}</em> — ${IMIS_DATA.safe(r.mean, r.total).toFixed(1)}%</li>`
        ).join('');
        return `<div class="imis-top3-grade"><strong>${esc(grade)}</strong><ol>${items || '<li class="small-note">—</li>'}</ol></div>`;
      }).join('');
      top3El.innerHTML = `<div class="imis-top3-grid">${blocks || ''}</div>`;
    } else if (top3El) {
      top3El.innerHTML = '';
    }
  },

  async loadAll(opts = {}) {
    const fresh = Boolean(opts?.fresh);
    if (window.IMIS_DATA?.prepareDashboardLoad) IMIS_DATA.prepareDashboardLoad();
    const V = IMIS_V2;
    const clearLoading = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
    try {
    const [overview, timetable, coverage, classMeans, announcements, examStatus, examPerformance, marksProgress, teacherExtras] = await Promise.all([
      IMIS_DATA.getTeacherOverview().catch(() => null),
      IMIS_DATA.getTeacherTimetableToday().catch(() => null),
      IMIS_DATA.getLessonCoverage().catch(() => null),
      IMIS_DATA.getTeacherClassMeans().catch(() => null),
      IMIS_DATA.getAnnouncements(5).catch(() => []),
      IMIS_DATA.getExamStatus().catch(() => null),
      IMIS_DATA.getExamPerformance({ fresh }).catch(() => null),
      IMIS_DATA.getMarksEntryProgress({ fresh }).catch(() => null),
      IMIS_DATA.getTeacherExtras().catch(() => null)
    ]);

    const displayName =
      overview?.full_name ||
      sessionStorage.getItem('imis_display_name') ||
      window.portalContext?.full_name ||
      '—';
    const tscNumber =
      overview?.tsc_number ||
      window.portalContext?.tsc_number ||
      sessionStorage.getItem('imis_tsc_number') ||
      '—';

    document.getElementById('t-name').textContent = displayName;
    document.getElementById('t-tsc').textContent = tscNumber || '—';
    document.getElementById('t-term-week').textContent =
      sessionStorage.getItem('imis_term_week') || '';

    try {
      if (tscNumber && tscNumber !== '—') sessionStorage.setItem('imis_tsc_number', tscNumber);
    } catch (_) { /* ignore */ }

    const lessons = timetable?.lessons || overview?.timetable?.map((r) => ({
      startTime: r.start_time,
      endTime: r.end_time,
      grade: r.grade,
      stream: r.stream,
      la: r.learning_area,
      room: '',
      current: false
    })) || [];
    const lessonsCount = overview?.lessonsToday ?? lessons.length;
    const classesCount = overview?.classesTaught ?? timetable?.classesTaught ?? 0;

    V.setKPI('t-kpi-lessons', lessonsCount);
    V.setKPI('t-kpi-classes', classesCount);

    if (coverage) {
      V.setKPI('t-kpi-coverage', IMIS_DATA.safe(coverage.termCoveragePct ?? coverage.coveragePct, 0).toFixed(0) + '%');
      V.setKPI('t-kpi-lessons-total', IMIS_DATA.safe(coverage.totalLessonsTerm, 0));
      V.setKPI('t-kpi-lessons-taught', IMIS_DATA.safe(coverage.lessonsTaught, 0));
      V.setKPI('t-kpi-lessons-remaining', IMIS_DATA.safe(coverage.remainingLessons, 0));
    }

    const marksDue = overview?.marksEntryDue ?? 0;
    V.setKPI('t-kpi-marks-due', marksDue);
    const marksSub = document.querySelector('#t-kpi-marks-due .imis-kpi-sub');
    if (marksSub) {
      const closeTxt = overview?.marksEntryClose
        ? this.formatCloseDate(overview.marksEntryClose)
        : (examStatus?.entryWindow?.open && IMIS_DATA.formatEntryClose?.(examStatus.entryWindow.end))
          || '—';
      marksSub.textContent = closeTxt;
    }

    if (lessons.length) {
      document.getElementById('t-timetable-slots').innerHTML =
        lessons.map(l => `
          <div class="imis-tt-slot ${l.current ? 'active' : ''}"
               style="background:#0f3245; border-left-color:${l.current ? '#f5d060' : 'transparent'};">
            <div class="imis-tt-time" style="color:#a8d4e0;">${l.startTime}–${l.endTime}</div>
            <div class="imis-tt-class" style="color:#ffffff;">${l.grade} ${l.stream || ''}</div>
            <div class="imis-tt-la" style="color:#5de8d8;">${l.la}${l.room ? ' · ' + l.room : ''}</div>
          </div>`).join('');
    } else {
      document.getElementById('t-timetable-slots').innerHTML =
        '<div style="font-size:10px;color:#a8d4e0;opacity:0.6;padding:8px 0;">No lessons scheduled today</div>';
    }

    if (classMeans?.classes?.length) {
      document.getElementById('t-class-means-rows').innerHTML =
        classMeans.classes.map(c => {
          const diff = c.mean - c.schoolMean;
          const col = diff >= 0 ? '#6ee89a' : '#ff7070';
          return V.statRow(`${c.grade} ${c.stream} — ${c.la}`, `${c.mean.toFixed(1)} (${diff >= 0 ? '+' : ''}${diff.toFixed(1)})`, col);
        }).join('');
    } else {
      clearLoading('t-class-means-rows', V.pendingData('Examination & Assessment', 'Class means'));
    }

    if (marksDue > 0) {
      clearLoading('t-marks-entry-rows',
        V.statRow('Authorized marks entry', `${marksDue} learning area(s)`, '#ff7070')
        + V.statRow('Closes', this.formatCloseDate(overview?.marksEntryClose), '#f5d060'));
    } else if (IMIS_DATA.isEntryWindowClosed?.(examStatus?.entryWindow)) {
      const closedHtml = IMIS_DATA.renderMarksEntryClosedAlertHtml?.(examStatus.entryWindow)
        || `<div class="imis-alert-inline imis-alert-ribbon--entry-closed" style="font-size:11px;line-height:1.45;padding:6px 0;">${IMIS_DATA.formatMarksEntryAlert?.(examStatus.entryWindow) || ""}</div>`;
      clearLoading('t-marks-entry-rows', closedHtml);
    } else if (IMIS_DATA.isEntryWindowCurrentlyOpen?.(examStatus?.entryWindow)) {
      const openHtml = IMIS_DATA.renderMarksEntryOpenAlertHtml?.(examStatus.entryWindow)
        || `<span class="imis-exam-entry-open-banner">${IMIS_DATA.formatMarksEntryAlert?.(examStatus.entryWindow) || 'Exam entry is open'}</span>`;
      clearLoading('t-marks-entry-rows', openHtml);
    } else {
      clearLoading('t-marks-entry-rows', '<div style="font-size:10px;color:#8ab4cc;padding:8px 0;">No pending marks entry</div>');
    }

    const grade10Lessons = lessons.filter((l) => String(l.grade || '').includes('10'));
    const coverageTimetable = grade10Lessons.length ? grade10Lessons : lessons;
    const coverageTimetableHost = document.getElementById('t-coverage-timetable');
    if (coverageTimetableHost) {
      if (coverageTimetable.length) {
        coverageTimetableHost.innerHTML = coverageTimetable.map((l) => `
          <div class="imis-tt-slot ${l.current ? 'active' : ''}" style="background:#0f3245;margin-bottom:4px;border-left:3px solid ${l.current ? '#f5d060' : 'transparent'};">
            <div class="imis-tt-time" style="color:#a8d4e0;font-size:10px;">${l.startTime}–${l.endTime}</div>
            <div class="imis-tt-la" style="color:#5de8d8;font-size:10px;">${l.la}</div>
          </div>`).join('');
      } else {
        coverageTimetableHost.innerHTML = '<div style="font-size:10px;color:#8ab4cc;">No Grade 10 lessons today</div>';
      }
    }

    if (teacherExtras?.classAttendance?.length) {
      document.getElementById('t-class-attendance-rows').innerHTML =
        teacherExtras.classAttendance.map((c) =>
          V.statRow(`${c.grade} ${c.stream}`, `${c.present}/${c.total} (${c.rate}%)`, '#6ee89a')
        ).join('');
    } else {
      clearLoading('t-class-attendance-rows', V.pendingData('Attendance — Learners', 'Class attendance'));
    }

    if (teacherExtras?.discipline?.length) {
      document.getElementById('t-discipline-rows').innerHTML =
        teacherExtras.discipline.map((d) =>
          V.statRow(`${d.learner} — ${d.offence}`, d.date || '—', d.status === 'open' ? '#ff7070' : '#8ab4cc')
        ).join('');
    } else {
      clearLoading('t-discipline-rows', V.pendingData('Misconduct Track', 'Indiscipline cases'));
    }

    if (teacherExtras?.prodocs?.length) {
      const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
      document.getElementById('t-prodocs-rows').innerHTML =
        teacherExtras.prodocs.map((p) => {
          const icons = p.downloadUrl
            ? `<a href="${esc(p.downloadUrl)}" target="_blank" rel="noopener" title="Download" style="margin-left:6px;color:#6ee89a;"><i class="fa fa-download"></i></a>
               <a href="${esc(p.printUrl || p.downloadUrl)}" target="_blank" rel="noopener" title="Print" style="margin-left:4px;color:#74b9ff;"><i class="fa fa-print"></i></a>`
            : '';
          return `<div class="imis-stat-row" style="align-items:center;">
            <span class="stat-label">${esc(p.title)}</span>
            <span class="stat-value" style="color:#d4a8ff;">${esc(p.status || 'Draft')}${icons}</span>
          </div>`;
        }).join('');
    } else {
      clearLoading('t-prodocs-rows', V.pendingData('Professional Documents', 'Document compliance'));
    }
    if (announcements?.length) {
      document.getElementById('t-announcements-rows').innerHTML =
        announcements.map(a => V.statRow(a.title, a.date, '#a8d4e0')).join('');
    } else {
      clearLoading('t-announcements-rows', '<div style="font-size:10px;color:#8ab4cc;padding:8px 0;">No announcements</div>');
    }

    if (examStatus) {
      const rw = examStatus.registrationWindow || {};
      const ew = examStatus.entryWindow || {};
      const ep = examStatus.marksEntryProgress || {};
      const modLabel = examStatus.moderationLabel || examStatus.moderation?.label || 'Not started';
      clearLoading('t-exam-status-rows',
        V.statRow('Active batch', examStatus.activeBatch?.batchNumber || '—', '#f5d060')
        + V.statRow('Registration', rw.open ? 'Open' : 'Closed', rw.open ? '#6ee89a' : '#8ab4cc')
        + V.statRow('Marks entry', IMIS_DATA.isEntryWindowCurrentlyOpen?.(ew) ? 'Open' : 'Closed', IMIS_DATA.isEntryWindowCurrentlyOpen?.(ew) ? '#6ee89a' : '#8ab4cc')
        + V.statRow('Moderation', modLabel, modLabel.toLowerCase().includes('complete') ? '#6ee89a' : '#ff7070')
        + V.statRow('Marks entered (school)', `${IMIS_DATA.safe(ep.pct, 0)}%`, '#ffbb45')
      );
      clearLoading('t-exam-centre-rows',
        V.statRow('Registered', `${IMIS_DATA.safe(rw.learnersRegistered, 0)} / ${IMIS_DATA.safe(rw.learnersTotal, 0)}`, '#6ee89a')
        + V.statRow('Entry closes', IMIS_DATA.formatEntryClose?.(ew.end) || '—', '#f5d060')
        + V.statRow('Learners with marks', IMIS_DATA.safe(ep.entered, 0), '#ffbb45')
        + V.statRow('Mark rows saved', IMIS_DATA.safe(ep.markRows, 0), '#8ab4cc')
      );
    } else {
      clearLoading('t-exam-status-rows', V.pendingData('Examination & Assessment', 'Exam status'));
      clearLoading('t-exam-centre-rows', V.pendingData('Examination & Assessment', 'Examination centre'));
    }

    if (examPerformance) {
      const previous = examPerformance.lastExam || examPerformance;
      const cur = examPerformance.currentExam;
      this.renderExamPerformanceBlock(cur, {
        batch: 't-current-exam-batch',
        summary: 't-current-exam-summary',
        top3: 't-current-exam-top3'
      });
      this.renderExamPerformanceBlock(previous, {
        batch: 't-previous-exam-batch',
        summary: 't-previous-exam-summary',
        top3: 't-previous-exam-top3'
      });
      const prevByGrade = previous.byGrade || [];
      if (prevByGrade.length) {
        V.scheduleCharts(() => {
          IMIS_CHARTS.drawGradePerformance(
            'chart-t-academic',
            prevByGrade.map((g) => g.grade),
            prevByGrade.map((g) => g.mean)
          );
        });
      }
    } else {
      clearLoading('t-current-exam-summary', V.pendingData('Examination & Assessment', 'Academic performance'));
      clearLoading('t-previous-exam-summary', '');
    }

    if (marksProgress) {
      const myName = displayName.toLowerCase();
      const mine = (marksProgress.teachers || []).find((t) =>
        String(t.staffName || '').toLowerCase() === myName
      ) || (marksProgress.teachers?.length === 1 ? marksProgress.teachers[0] : null);
      const pct = IMIS_DATA.safe(mine?.pct ?? marksProgress.pct, 0);
      const filled = IMIS_DATA.safe(mine?.filled ?? marksProgress.filled, 0);
      const expected = IMIS_DATA.safe(mine?.expected ?? marksProgress.expected, 0);
      const pctEl = document.getElementById('t-marks-trend-pct');
      if (pctEl) pctEl.textContent = `${pct.toFixed(1)}% (${filled} / ${expected})`;
      const barEl = document.getElementById('t-marks-trend-bar');
      if (barEl) barEl.style.width = `${Math.min(100, pct)}%`;
      const detailEl = document.getElementById('t-marks-trend-detail');
      if (detailEl) {
        const las = (mine?.learningAreas || []).slice(0, 8).join(', ');
        detailEl.textContent = marksProgress.batchNumber
          ? `Batch ${marksProgress.batchNumber}${las ? ` · ${las}` : ''}`
          : 'No active batch';
      }
    }

    V.scheduleCharts(() => {
      if (classMeans?.trend?.labels?.length) {
        IMIS_CHARTS.drawAttendanceTrend('chart-t-trend', classMeans.trend.labels, classMeans.trend.values);
      }
      if (coverage?.byClass?.length) {
        IMIS_CHARTS.drawMarksEntryProgress('chart-t-coverage',
          coverage.byClass.map(c => `${c.grade} ${c.stream} ${c.la}`),
          coverage.byClass.map(c => c.pct));
      }
      if (coverage?.attendanceTrend?.labels?.length) {
        IMIS_CHARTS.drawAttendanceTrend('chart-t-att-trend',
          coverage.attendanceTrend.labels,
          coverage.attendanceTrend.values || coverage.attendanceTrend.data);
      }
    });

    if (window.IMIS_V2?.hydrateExamEntryAlert) {
      await window.IMIS_V2.hydrateExamEntryAlert('teacher');
    }
    const endpointFailures = [];
    if (IMIS_DATA.isEndpointCircuitOpen?.('/api/dashboard/exam/performance')) {
      endpointFailures.push('/api/dashboard/exam/performance');
    }
    return { endpointFailures };
    } catch (err) {
      console.warn('[TEACHER_DASHBOARD]', err);
      clearLoading('t-timetable-slots', '<div style="font-size:10px;color:#ff7070;">Could not load timetable</div>');
      clearLoading('t-class-means-rows', V.pendingData('Timetable Hub', 'Class means'));
      clearLoading('t-announcements-rows', '<div style="font-size:10px;color:#8ab4cc;">—</div>');
    } finally {
      IMIS_DATA.finalizeDashboardLoading?.(this.panel, {
        displayName:
          sessionStorage.getItem('imis_display_name') ||
          window.portalContext?.full_name ||
          'Teacher',
        titleIds: ['t-name'],
        stale: IMIS_DATA.dashboardUsedRecall?.()
      });
    }
  }
};
