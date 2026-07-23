const PARENT_DASHBOARD = {
  panel: null,

  async init() {
    this.panel = document.getElementById('panel-parent');
    if (!this.panel) return;
    this.panel.style.display = 'block';
    this.render();
    IMIS_V2.bindSections(this.panel);
    IMIS_V2.startClock('portal-clock');
    await this.loadAll();
  },

  render() {
    const V = IMIS_V2;
    const card = V.PORTALS.parent.card;
    const accent = V.PORTALS.parent.accent;
    const parentName = sessionStorage.getItem('imis_display_name') || 'Parent / Guardian';
    const instName = IMIS_DATA.getInstitutionDisplayName?.() || '';

    this.panel.innerHTML = V.shell('parent', `
      ${V.renderHeader({
        portal: 'parent',
        title: `<i class="fa fa-users"></i> ${parentName}`,
        subtitle: `Parent / Guardian Portal · <span id="p-learner-count">—</span> linked learners · ${instName}`,
        rightExtra: '<span class="imis-pill" style="background:#f9e07a;color:#1a5276;">Parent</span>'
      })}
      <div class="imis-dash-body imis-v2-body">
        ${V.sectionHeader('child-overview', 'fa-child', 'Child Overview', accent, true)}
        <div id="section-body-child-overview" class="imis-v2-section-body">
          <div id="p-learner-cards" style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
            <div class="imis-loading">Loading learner data…</div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px;">
            <div class="imis-card imis-v2-card" style="background:${card};">
              <div class="imis-card-title" style="color:${accent};"><i class="fa fa-chart-pie"></i> Attendance Overview</div>
              <div class="imis-chart-wrap" style="height:120px;"><canvas id="chart-p-att" role="img" aria-label="Child attendance"></canvas></div>
              <div id="p-att-rows"></div>
            </div>
            <div class="imis-card imis-v2-card" style="background:${card};">
              <div class="imis-card-title" style="color:${accent};"><i class="fa fa-chart-bar"></i> Academic Performance</div>
              <div class="imis-chart-wrap" style="height:120px;"><canvas id="chart-p-perf" role="img" aria-label="Subject performance"></canvas></div>
              <div id="p-perf-rows"></div>
            </div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};margin-top:10px;">
            <div class="imis-card-title" style="color:${accent};"><i class="fa fa-seedling"></i> CBC Progress</div>
            <div id="p-cbc-rows"></div>
          </div>
        </div>

        ${V.sectionHeader('communication', 'fa-comments', 'Communication', '#74b9ff', true)}
        <div id="section-body-communication" class="imis-v2-section-body">
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};"><i class="fa fa-bullhorn"></i> Announcements</div>
            <div id="p-announcements"><div class="imis-loading">Loading…</div></div>
          </div>
          <div id="p-comm-pending" style="margin-top:8px;"></div>
        </div>

        ${V.sectionHeader('financial', 'fa-wallet', 'Financial', '#6ee89a', true)}
        <div id="section-body-financial" class="imis-v2-section-body">
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;">
            <div class="imis-kpi imis-v2-kpi" style="background:${card};border-left:3px solid #ff7070;">
              <div class="imis-v2-kpi__label"><i class="fa fa-circle-exclamation" style="color:#ff7070;"></i> Outstanding Balance</div>
              <div class="imis-kpi-value" id="p-fee-balance">—</div>
            </div>
            <div class="imis-kpi imis-v2-kpi" style="background:${card};border-left:3px solid #6ee89a;">
              <div class="imis-v2-kpi__label"><i class="fa fa-money-bill" style="color:#6ee89a;"></i> Recent Payments</div>
              <div class="imis-kpi-value" id="p-recent-payments">—</div>
            </div>
            <div class="imis-kpi imis-v2-kpi" style="background:${card};border-left:3px solid #f9e07a;">
              <div class="imis-v2-kpi__label"><i class="fa fa-clock-rotate-left" style="color:#f9e07a;"></i> Payment History</div>
              <div class="imis-kpi-value" id="p-payment-history">—</div>
            </div>
          </div>
          <div id="p-finance-pending" style="margin-top:8px;"></div>
        </div>

        ${V.sectionHeader('engagement', 'fa-calendar', 'Engagement', '#ffbb45', true)}
        <div id="section-body-engagement" class="imis-v2-section-body">
          <div id="p-engagement-rows"></div>
        </div>
        ${window.IMIS_V2_CATALOG ? IMIS_V2_CATALOG.renderExtras('parent', card) : ''}
      </div>
    `);
  },

  async loadAll() {
    const V = IMIS_V2;
    const card = V.PORTALS.parent.card;

    try {
      const learners = await IMIS_DATA.getLinkedLearners();
      const list = Array.isArray(learners) ? learners : (learners?.learners || []);
      let reports = [];

      if (!list.length) {
        V.setHtml('p-learner-cards',
          `<div class="imis-card imis-v2-card" style="background:${card};padding:16px;">
            <p style="font-size:12px;color:#c8d8e8;margin:0;">No learners linked to your account. Contact the school to link your child via <em>Learners Registration &amp; Admission</em>.</p>
          </div>`);
        V.setHtml('p-learner-count', '0');
        V.setHtml('p-att-rows', V.pendingData('Attendance — Learners', 'Attendance %'));
        V.setHtml('p-perf-rows', V.pendingData('Examination & Assessment', 'Academic performance'));
        V.setHtml('p-cbc-rows', V.pendingData('CBC Assessment', 'CBC progress'));
      } else {
        V.setHtml('p-learner-count', String(list.length));
        reports = await Promise.all(list.map((l) => IMIS_DATA.getLearnerFullReport(l.id)));

        const grid = document.getElementById('p-learner-cards');
        if (grid) {
          grid.style.gridTemplateColumns = list.length === 1 ? '1fr' : list.length >= 3 ? 'repeat(3,1fr)' : '1fr 1fr';
          grid.innerHTML = reports.map((report, i) => {
            if (!report) {
              return `<div class="imis-card imis-v2-card" style="background:${card};padding:12px;color:#ff7070;font-size:11px;">Could not load learner data</div>`;
            }
            const name = report.name || list[i]?.name || 'Learner';
            const initials = String(name).split(' ').filter(Boolean).map((n) => n[0]).join('').toUpperCase().slice(0, 2) || '?';
            const avatarColors = ['#185FA5', '#9B59B6', '#0D5E6E', '#16A34A'];
            const feeColor = (report.feeBalance || 0) > 0 ? '#ff7070' : '#6ee89a';
            const feeLabel = (report.feeBalance || 0) > 0 ? `KES ${Number(report.feeBalance).toLocaleString()}` : 'KES 0 (Cleared)';
            return `
            <div class="imis-learner-card imis-card imis-v2-card" style="background:${card};padding:12px;">
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
                <div class="imis-learner-avatar" style="background:${avatarColors[i % avatarColors.length]};width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;color:#fff;">${initials}</div>
                <div>
                  <div style="color:#ffffff;font-weight:600;">${name}</div>
                  <div style="color:#c8d8e8;font-size:10px;">${report.grade || '—'} ${report.stream || ''} · Adm: ${report.admissionNo || '—'}</div>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                <div style="background:rgba(0,0,0,0.25);border-radius:6px;padding:6px 9px;">
                  <div style="font-size:18px;font-weight:600;color:#74b9ff;">${Number(report.lastExam?.mean || 0).toFixed(1)}%</div>
                  <div style="font-size:9px;color:#c8d8e8;">Last Exam Mean</div>
                </div>
                <div style="background:rgba(0,0,0,0.25);border-radius:6px;padding:6px 9px;">
                  <div style="font-size:18px;font-weight:600;color:#6ee89a;">${Number(report.attendance?.termPct || 0).toFixed(0)}%</div>
                  <div style="font-size:9px;color:#c8d8e8;">Attendance (Term)</div>
                </div>
                <div style="background:rgba(0,0,0,0.25);border-radius:6px;padding:6px 9px;">
                  <div style="font-size:18px;font-weight:600;color:${feeColor};">${feeLabel}</div>
                  <div style="font-size:9px;color:#c8d8e8;">Fee Balance</div>
                </div>
                <div style="background:rgba(0,0,0,0.25);border-radius:6px;padding:6px 9px;">
                  <div style="font-size:18px;font-weight:600;color:#c8d8e8;">${report.lastExam?.rank || '—'}</div>
                  <div style="font-size:9px;color:#c8d8e8;">Class Position</div>
                </div>
              </div>
            </div>`;
          }).join('');
        }

        const primary = reports.find(Boolean);
        if (primary) {
          const attPct = Number(primary.attendance?.termPct || 0);
          V.setHtml('p-att-rows', V.statRow('Term Attendance', `${attPct.toFixed(1)}%`, attPct >= 80 ? '#6ee89a' : '#ffbb45') +
            V.statRow('Present Days', String(primary.attendance?.presentDays ?? '—'), '#ffffff') +
            V.statRow('Absent Days', String(primary.attendance?.absentDays ?? '—'), '#ff7070'));

          const subjects = primary.lastExam?.subjects || [];
          if (subjects.length) {
            V.setHtml('p-perf-rows', subjects.slice(0, 6).map((s) =>
              V.statRow(s.la || s.subject || '—', String(s.score ?? '—'), s.score >= 75 ? '#74b9ff' : '#ffbb45')
            ).join(''));
            V.scheduleCharts(() => {
              IMIS_CHARTS.drawSubjectBars('chart-p-perf',
                subjects.map((s) => s.la || s.subject || '—'),
                subjects.map((s) => Number(s.score) || 0));
              IMIS_CHARTS.drawGenderDonut('chart-p-att',
                primary.attendance?.presentDays || attPct,
                primary.attendance?.absentDays || (100 - attPct));
            });
          } else {
            V.setHtml('p-perf-rows', V.pendingData('Examination & Assessment', 'Learning area scores'));
          }

          V.setKPI('p-fee-balance', primary.feeBalance > 0 ? `KES ${Number(primary.feeBalance).toLocaleString()}` : 'Cleared');
        }

        V.setHtml('p-cbc-rows', V.pendingData('CBC Assessment', 'Competency achievement & portfolio status'));
      }

      const ann = await IMIS_DATA.getAnnouncements(8);
      V.setHtml('p-announcements', (ann || []).length
        ? ann.map((a) => V.statRow(a.title || '—', a.date || '—', '#c8d8e8')).join('')
        : '<div style="font-size:11px;color:#8ab4cc;padding:8px 0;">No announcements at this time.</div>');

      V.setHtml('p-comm-pending',
        V.pendingData('Communication Hub', 'Circulars') +
        V.pendingData('Communication Hub', 'Teacher messages'));

      V.setHtml('p-finance-pending',
        V.pendingData('Finance — Fee Payments', 'Payment history detail'));

      V.setHtml('p-engagement-rows',
        V.pendingData('Events & Calendar', 'Upcoming meetings') +
        V.pendingData('Events & Calendar', 'School events'));

      if (!document.getElementById('p-recent-payments')?.textContent ||
          document.getElementById('p-recent-payments').textContent === '—') {
        V.setKPI('p-recent-payments', '—');
        V.setKPI('p-payment-history', '—');
      }

      if (window.IMIS_V2_CATALOG) {
        const primary = reports.find(Boolean);
        IMIS_V2_CATALOG.hydrate('parent', {
          'p-x-payments': primary?.feeBalance != null ? `KES ${Number(primary.feeBalance).toLocaleString()}` : null,
          'p-x-history': null,
          'p-x-circulars': null,
          'p-x-teacher-msg': null,
          'p-x-meetings': null,
          'p-x-events': null
        });
      }
    } catch (err) {
      console.warn('[PARENT_DASHBOARD]', err);
      V.setHtml('p-learner-cards',
        `<div style="font-size:11px;color:#ff7070;padding:16px;">Unable to load dashboard. Please refresh or contact support.</div>`);
      ['p-announcements', 'p-att-rows', 'p-perf-rows', 'p-cbc-rows'].forEach((id) => {
        V.setHtml(id, '<div style="font-size:11px;color:#8ab4cc;">Load failed</div>');
      });
    }
  }
};
