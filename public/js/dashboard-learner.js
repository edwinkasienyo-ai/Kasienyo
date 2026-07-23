const LEARNER_DASHBOARD = {
  panel: null,
  learnerId: null,

  async init() {
    this.panel = document.getElementById('panel-learner');
    if (!this.panel) return;
    this.panel.style.display = 'block';
    this.learnerId = sessionStorage.getItem('imis_learner_id');
    this.render();
    IMIS_V2.bindSections(this.panel);
    IMIS_V2.startClock('portal-clock');
    await this.loadAll();
  },

  render() {
    const V = IMIS_V2;
    const card = V.PORTALS.learner.card;
    const accent = V.PORTALS.learner.accent;
    this.panel.innerHTML = V.shell('learner', `
      ${V.renderHeader({
        portal: 'learner',
        title: '<i class="fa fa-graduation-cap"></i> <span id="lrnr-name">Loading...</span>',
        subtitle: 'Learner Portal · <span id="lrnr-grade-stream">—</span> · <span id="lrnr-inst-name">—</span> · <span id="lrnr-term-week"></span>',
        rightExtra: '<span class="imis-pill" style="background:#4fc3f7;color:#0a1525;">Learner</span>'
      })}
      <div class="imis-dash-body">
        <div class="imis-kpi-row">
          ${V.kpiCard({ id: 'lrnr-kpi-att', label: 'Attendance %', icon: 'fa-user-check', border: V.BORDER.teal, bg: card, module: 'attendance' })}
          ${V.kpiCard({ id: 'lrnr-kpi-present', label: 'Days Present', icon: 'fa-calendar-check', border: V.BORDER.green, bg: card, module: 'attendance' })}
          ${V.kpiCard({ id: 'lrnr-kpi-mean', label: 'Current Mean Score', icon: 'fa-chart-line', border: V.BORDER.blue, bg: card, module: 'system-cbc-editor' })}
          ${V.kpiCard({ id: 'lrnr-kpi-assign-due', label: 'Assignments Due', icon: 'fa-clipboard-list', border: V.BORDER.gold, bg: card, module: 'assignments-hub' })}
        </div>
        <div class="imis-kpi-row">
          ${V.kpiCard({ id: 'lrnr-kpi-assign-pending', label: 'Assignments Pending', icon: 'fa-hourglass-half', border: V.BORDER.orange, bg: card, module: 'assignments-hub' })}
          ${V.kpiCard({ id: 'lrnr-kpi-absent', label: 'Days Absent', icon: 'fa-user-xmark', border: V.BORDER.red, bg: card, module: 'attendance' })}
          ${V.kpiCard({ id: 'lrnr-kpi-discipline', label: 'Discipline Cases', icon: 'fa-triangle-exclamation', border: V.BORDER.purple, bg: card, module: 'misconduct-track' })}
          ${V.kpiCard({ id: 'lrnr-kpi-completed', label: 'Assignments Completed', icon: 'fa-circle-check', border: V.BORDER.teal, bg: card, module: 'assignments-hub' })}
        </div>
        <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:10px;" class="imis-mid-row">
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-calendar-days"></i> Today's Timetable
            </div>
            <div id="lrnr-timetable-slots">
              <div class="imis-loading">Loading timetable</div>
            </div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-clipboard-list"></i> Assignments
            </div>
            <div id="lrnr-assignments-rows">
              <div class="imis-loading">Loading assignments</div>
            </div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;" class="imis-bottom-row">
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-chart-bar"></i> Academic Performance
            </div>
            <div id="lrnr-perf-rows"></div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-bullhorn"></i> Announcements
            </div>
            <div id="lrnr-announcements-rows">
              <div class="imis-loading">Loading announcements</div>
            </div>
          </div>
        </div>
        ${window.IMIS_V2_CATALOG ? IMIS_V2_CATALOG.renderExtras('learner', card) : ''}
      </div>
    `);
  },

  _normalizeLearner(raw) {
    if (!raw) return null;
    const learner = raw.learner || raw;
    const attendance = raw.attendance || {};
    const assignments = raw.assignments || {};
    return {
      id: learner.id,
      name: learner.name || sessionStorage.getItem('imis_display_name') || '—',
      grade: learner.grade || '—',
      stream: learner.stream || '',
      meanScore: raw.meanScore ?? raw.lastExam?.mean ?? null,
      attendancePct: IMIS_DATA.safe(attendance.ratePct ?? attendance.termPct, 0),
      presentDays: IMIS_DATA.safe(attendance.presentDays, 0),
      absentDays: IMIS_DATA.safe(attendance.absentDays, 0),
      assignmentsTotal: IMIS_DATA.safe(assignments.total, 0),
      assignmentsCompleted: IMIS_DATA.safe(assignments.completed ?? assignments.done, 0),
      assignmentsPending: IMIS_DATA.safe(assignments.pending, 0),
      disciplineCases: IMIS_DATA.safe(raw.disciplineCases, 0),
      subjects: raw.lastExam?.subjects || []
    };
  },

  async _resolveLearnerId() {
    if (this.learnerId) return Number(this.learnerId);
    const linked = await IMIS_DATA.getLinkedLearners();
    const learners = linked?.learners || linked || [];
    if (learners.length) {
      this.learnerId = learners[0].id;
      return Number(this.learnerId);
    }
    return null;
  },

  async loadAll() {
    const V = IMIS_V2;
    document.getElementById('lrnr-inst-name').textContent =
      IMIS_DATA.getInstitutionDisplayName?.('—') || '—';
    document.getElementById('lrnr-term-week').textContent =
      sessionStorage.getItem('imis_term_week') || '';

    const learnerId = await this._resolveLearnerId();
    if (!learnerId) {
      document.getElementById('lrnr-name').textContent =
        sessionStorage.getItem('imis_display_name') || '—';
      document.getElementById('lrnr-timetable-slots').innerHTML =
        '<div style="font-size:10px;color:#7ab8cc;opacity:0.6;padding:8px 0;">No learner profile linked</div>';
      document.getElementById('lrnr-assignments-rows').innerHTML =
        '<div style="font-size:10px;color:#7ab8cc;opacity:0.6;padding:8px 0;">No assignment data</div>';
      return;
    }

    const reportPromise = IMIS_DATA.getLearnerFullReport(learnerId);
    const timetablePromise = IMIS_DATA.getTeacherTimetableToday();
    const announcementsPromise = IMIS_DATA.getAnnouncements(5);
    const assignmentsPromise =
      typeof IMIS_DATA.getLearnerAssignmentsDue === 'function'
        ? IMIS_DATA.getLearnerAssignmentsDue(learnerId)
        : Promise.resolve(null);

    const [reportRaw, timetable, announcementsRaw, assignmentsDue] = await Promise.all([
      reportPromise,
      timetablePromise,
      announcementsPromise,
      assignmentsPromise
    ]);

    const report = this._normalizeReport(reportRaw);
    if (report) {
      document.getElementById('lrnr-name').textContent = report.name;
      document.getElementById('lrnr-grade-stream').textContent =
        `${report.grade} ${report.stream}`.trim();
      V.setKPI('lrnr-kpi-att', report.attendancePct.toFixed(1) + '%');
      V.setKPI('lrnr-kpi-present', report.presentDays.toLocaleString());
      V.setKPI('lrnr-kpi-absent', report.absentDays.toLocaleString());
      V.setKPI('lrnr-kpi-mean', report.meanScore != null ? report.meanScore.toFixed(1) + '%' : '—');
      V.setKPI('lrnr-kpi-discipline', String(report.disciplineCases));
      V.setKPI('lrnr-kpi-completed', report.assignmentsCompleted.toLocaleString());
      V.setKPI('lrnr-kpi-assign-pending', report.assignmentsPending.toLocaleString());
    }

    const assignmentItems = Array.isArray(assignmentsDue)
      ? assignmentsDue
      : (assignmentsDue?.items || reportRaw?.assignments?.items || []);
    const dueCount = Array.isArray(assignmentItems)
      ? assignmentItems.filter(a => a && (a.pending || a.status === 'pending' || a.due)).length
      : IMIS_DATA.safe(report?.assignmentsPending, 0);
    V.setKPI('lrnr-kpi-assign-due', String(dueCount));

    const slots = timetable?.items || timetable?.lessons || [];
    if (slots.length) {
      document.getElementById('lrnr-timetable-slots').innerHTML =
        slots.map(item => `
          <div class="imis-tt-slot" style="background:#0f2840;border-left-color:#4fc3f7;">
            <div class="imis-tt-time" style="color:#7ab8cc;">${item.startTime || '—'}${item.endTime ? '–' + item.endTime : ''}</div>
            <div class="imis-tt-class" style="color:#ffffff;">${item.grade || '—'} ${item.stream || ''}</div>
            <div class="imis-tt-la" style="color:#4fc3f7;">${item.learningArea || item.la || '—'}${item.teacher ? ' · ' + item.teacher : ''}</div>
          </div>`).join('');
    } else {
      document.getElementById('lrnr-timetable-slots').innerHTML =
        '<div style="font-size:10px;color:#7ab8cc;opacity:0.6;padding:8px 0;">No lessons scheduled today</div>';
    }

    if (Array.isArray(assignmentItems) && assignmentItems.length) {
      document.getElementById('lrnr-assignments-rows').innerHTML =
        assignmentItems.slice(0, 8).map(a =>
          V.statRow(a.title || a.subject || 'Assignment', a.due || a.status || '—', '#4fc3f7')
        ).join('');
    } else if (report) {
      document.getElementById('lrnr-assignments-rows').innerHTML = `
        ${V.statRow('Total', report.assignmentsTotal, '#ffffff')}
        ${V.statRow('Completed', report.assignmentsCompleted, '#6ee89a')}
        ${V.statRow('Pending', report.assignmentsPending, '#ffbb45')}
      `;
    } else {
      document.getElementById('lrnr-assignments-rows').innerHTML =
        '<div style="font-size:10px;color:#7ab8cc;opacity:0.6;padding:8px 0;">No assignment data</div>';
    }

    if (report?.subjects?.length) {
      document.getElementById('lrnr-perf-rows').innerHTML =
        report.subjects.map(s => {
          const score = IMIS_DATA.safe(s.score, 0);
          const col = score >= 75 ? '#6ee89a' : score >= 50 ? '#4fc3f7' : '#ff7070';
          return V.statRow(s.la || s.subject || '—', score.toFixed ? score.toFixed(0) : score, col);
        }).join('');
    } else if (report?.meanScore != null) {
      document.getElementById('lrnr-perf-rows').innerHTML =
        V.statRow('Mean Score', `${report.meanScore.toFixed(1)}%`, '#4fc3f7');
    } else {
      document.getElementById('lrnr-perf-rows').innerHTML =
        '<div style="font-size:10px;color:#7ab8cc;opacity:0.6;padding:8px 0;">No performance data</div>';
    }

    const announcements = announcementsRaw?.items || announcementsRaw || [];
    if (announcements.length) {
      document.getElementById('lrnr-announcements-rows').innerHTML =
        announcements.map(a =>
          V.statRow(a.title || '—', a.date || a.createdAt || '—', '#7ab8cc')
        ).join('');
    } else {
      document.getElementById('lrnr-announcements-rows').innerHTML =
        '<div style="font-size:10px;color:#7ab8cc;opacity:0.6;padding:8px 0;">No announcements</div>';
    }
    if (window.IMIS_V2_CATALOG) {
      IMIS_V2_CATALOG.hydrate('learner', {
        'l-x-grades': report?.meanScore != null ? `${report.meanScore.toFixed(1)}%` : null,
        'l-x-assign': String(dueCount)
      });
    }
  }
};
