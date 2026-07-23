const HR_DASHBOARD = {
  panel: null,

  async init() {
    this.panel = document.getElementById('panel-hr');
    if (!this.panel) return;
    this.panel.style.display = 'block';
    this.render();
    IMIS_V2.bindSections(this.panel);
    IMIS_V2.startClock('portal-clock');
    await this.loadAll();
  },

  render() {
    const V = IMIS_V2;
    const card = V.PORTALS.hr.card;
    this.panel.innerHTML = V.shell('hr', `
      ${V.renderHeader({
        portal: 'hr',
        title: '<i class="fa fa-people-group"></i> <span id="hr-inst-name">Loading...</span>',
        subtitle: 'HR Dashboard · <span id="hr-user-name">—</span>'
      })}
      <div class="imis-dash-body">
        <div class="imis-kpi-row">
          ${V.kpiCard({ id: 'hr-kpi-total', label: 'Total Employees', icon: 'fa-users', border: V.BORDER.purple, bg: card, module: 'hr-staff-hub' })}
          ${V.kpiCard({ id: 'hr-kpi-teachers', label: 'Teachers', icon: 'fa-chalkboard-user', border: V.BORDER.blue, bg: card, module: 'management-staff-service' })}
          ${V.kpiCard({ id: 'hr-kpi-support', label: 'Support Staff', icon: 'fa-id-badge', border: V.BORDER.teal, bg: card, module: 'management-staff-service' })}
          ${V.kpiCard({ id: 'hr-kpi-leave', label: 'On Leave Today', icon: 'fa-plane-departure', border: V.BORDER.orange, bg: card, module: 'hr-leave' })}
        </div>
        <div class="imis-kpi-row">
          ${V.kpiCard({ id: 'hr-kpi-active', label: 'Active Today', icon: 'fa-user-check', border: V.BORDER.green, bg: card, module: 'attendance' })}
          ${V.kpiCard({ id: 'hr-kpi-appraisals', label: 'Pending Appraisals', icon: 'fa-star-half-stroke', border: V.BORDER.gold, bg: card, module: 'hr-staff-hub' })}
          ${V.kpiCard({ id: 'hr-kpi-contracts', label: 'Contracts Expiring (30d)', icon: 'fa-file-contract', border: V.BORDER.red, bg: card, module: 'hr-staff-hub' })}
          ${V.kpiCard({ id: 'hr-kpi-admin', label: 'Administrative Staff', icon: 'fa-briefcase', border: V.BORDER.blue, bg: card, module: 'management-staff-service' })}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;" class="imis-mid-row">
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:#d4a8ff;">
              <i class="fa fa-chart-pie"></i> Staff by Category
            </div>
            <div class="imis-chart-wrap" style="height:140px;">
              <canvas id="chart-hr-category" role="img" aria-label="Staff category distribution donut chart"></canvas>
            </div>
            <div id="hr-category-rows"></div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:#d4a8ff;">
              <i class="fa fa-clipboard-check"></i> HR Summary
            </div>
            <div id="hr-summary-rows">
              <div class="imis-loading">Loading HR data</div>
            </div>
            <div class="imis-card-title" style="color:#d4a8ff;margin-top:10px;">
              <i class="fa fa-user-clock"></i> Staff Attendance Today
            </div>
            <div id="hr-att-rows"></div>
          </div>
        </div>
        ${window.IMIS_V2_CATALOG ? IMIS_V2_CATALOG.renderExtras('hr', card) : ''}
      </div>
    `);
  },

  _staffPresent(att) {
    if (!att) return { present: 0, rate: 0 };
    if (att.percentage != null) {
      return {
        present: IMIS_DATA.safe(att.present, 0),
        rate: IMIS_DATA.safe(att.percentage, 0)
      };
    }
    const teacherPresent = IMIS_DATA.safe(att.teachers?.present, 0);
    const supportPresent = IMIS_DATA.safe(att.supportStaff?.present, 0);
    const teacherRate = IMIS_DATA.safe(att.teachers?.rate, 0);
    const supportRate = IMIS_DATA.safe(att.supportStaff?.rate, 0);
    return {
      present: teacherPresent + supportPresent,
      rate: (teacherRate + supportRate) / (teacherRate || supportRate ? 2 : 1)
    };
  },

  async loadAll() {
    const V = IMIS_V2;
    document.getElementById('hr-inst-name').textContent =
      IMIS_DATA.getInstitutionDisplayName?.() || 'Your Institution';
    document.getElementById('hr-user-name').textContent =
      sessionStorage.getItem('imis_display_name') || '—';

    const [hr, staffStats, attToday] = await Promise.all([
      IMIS_DATA.getHRSummary(),
      IMIS_DATA.getStaffStats(),
      IMIS_DATA.getStaffAttendanceToday()
    ]);

    const teachers = IMIS_DATA.safe(hr?.teachers ?? staffStats?.teachers, 0);
    const support = IMIS_DATA.safe(hr?.supportStaff ?? staffStats?.supportStaff, 0);
    const admin = IMIS_DATA.safe(staffStats?.administrative, 0);
    const total = IMIS_DATA.safe(hr?.totalEmployees ?? staffStats?.total, teachers + support);
    const onLeave = IMIS_DATA.safe(hr?.onLeaveToday, 0);
    const att = this._staffPresent(attToday);

    V.setKPI('hr-kpi-total', total.toLocaleString());
    V.setKPI('hr-kpi-teachers', teachers.toLocaleString());
    V.setKPI('hr-kpi-support', support.toLocaleString());
    V.setKPI('hr-kpi-leave', onLeave.toLocaleString());
    V.setKPI('hr-kpi-active', att.rate.toFixed(1) + '%', `${att.present} clocked in`);
    V.setKPI('hr-kpi-appraisals', IMIS_DATA.safe(hr?.pendingAppraisals, 0).toLocaleString());
    V.setKPI('hr-kpi-contracts', IMIS_DATA.safe(hr?.contractsExpiringSoon, 0).toLocaleString());
    V.setKPI('hr-kpi-admin', admin.toLocaleString());

    const categories = [
      { label: 'Teachers', count: teachers },
      { label: 'Support Staff', count: support },
      { label: 'Administrative', count: admin }
    ].filter(c => c.count > 0);

    if (categories.length) {
      IMIS_CHARTS.drawStaffCategoryDonut('chart-hr-category', categories);
      document.getElementById('hr-category-rows').innerHTML =
        categories.map(c => V.statRow(c.label, c.count.toLocaleString(), '#ffffff')).join('');
    } else {
      document.getElementById('hr-category-rows').innerHTML =
        '<div style="font-size:10px;color:#b89ac8;opacity:0.6;padding:8px 0;">No staff category data</div>';
    }

    document.getElementById('hr-summary-rows').innerHTML = `
      ${V.statRow('Total Employees', total, '#ffffff')}
      ${V.statRow('On Leave Today', onLeave, '#ffbb45')}
      ${V.statRow('Pending Appraisals', IMIS_DATA.safe(hr?.pendingAppraisals, 0), '#ffbb45')}
      ${V.statRow('Open Vacancies', IMIS_DATA.safe(hr?.vacanciesOpen, 0), '#d4a8ff')}
      ${V.statRow('Discipline Cases', IMIS_DATA.safe(hr?.disciplineCases, 0), '#ff7070')}
      ${V.statRow('Leave Pending Approval', IMIS_DATA.safe(hr?.leavePending, 0), '#ffbb45')}
    `;

    if (attToday?.teachers || attToday?.supportStaff) {
      document.getElementById('hr-att-rows').innerHTML = `
        ${V.statRow('Teachers Present', `${IMIS_DATA.safe(attToday.teachers?.present, 0)} (${IMIS_DATA.safe(attToday.teachers?.rate, 0).toFixed(1)}%)`, '#6ee89a')}
        ${V.statRow('Support Present', `${IMIS_DATA.safe(attToday.supportStaff?.present, 0)} (${IMIS_DATA.safe(attToday.supportStaff?.rate, 0).toFixed(1)}%)`, '#6ee89a')}
      `;
    } else if (attToday) {
      document.getElementById('hr-att-rows').innerHTML = `
        ${V.statRow('Present', IMIS_DATA.safe(attToday.present, 0), '#6ee89a')}
        ${V.statRow('Rate', `${IMIS_DATA.safe(attToday.percentage, 0).toFixed(1)}%`, '#6ee89a')}
      `;
    } else {
      document.getElementById('hr-att-rows').innerHTML =
        '<div style="font-size:10px;color:#b89ac8;opacity:0.6;padding:8px 0;">No attendance data</div>';
    }
    if (window.IMIS_V2_CATALOG) {
      IMIS_V2_CATALOG.hydrate('hr', {
        'hr-x-total': hr ? String(IMIS_DATA.safe(hr.totalStaff, 0)) : null,
        'hr-x-vacancies': hr ? String(IMIS_DATA.safe(hr.vacancies, 0)) : null,
        'hr-x-appraisal': hr ? String(IMIS_DATA.safe(hr.appraisalsDue, 0)) : null
      });
    }
  }
};
