const SUPPORT_DASHBOARD = {
  panel: null,

  async init() {
    this.panel = document.getElementById('panel-support-staff');
    if (!this.panel) return;
    this.panel.style.display = 'block';
    this.render();
    IMIS_V2.bindSections(this.panel);
    IMIS_V2.startClock('portal-clock');
    await this.loadAll();
  },

  render() {
    const V = IMIS_V2;
    const card = V.PORTALS.support.card;
    const accent = V.PORTALS.support.accent;
    this.panel.innerHTML = V.shell('support', `
      ${V.renderHeader({
        portal: 'support',
        title: '<i class="fa fa-id-badge"></i> <span id="sup-name">Loading...</span>',
        subtitle: 'Support Staff Portal · <span id="sup-inst-name">—</span>'
      })}
      <div class="imis-dash-body">
        <div class="imis-kpi-row">
          ${V.kpiCard({ id: 'sup-kpi-att', label: 'Staff Attendance Today', icon: 'fa-user-check', border: V.BORDER.green, bg: card, module: 'attendance' })}
          ${V.kpiCard({ id: 'sup-kpi-teachers', label: 'Teachers (Institution)', icon: 'fa-chalkboard-user', border: V.BORDER.blue, bg: card, module: 'management-staff-service' })}
          ${V.kpiCard({ id: 'sup-kpi-support', label: 'Support Staff (Institution)', icon: 'fa-users-gear', border: V.BORDER.teal, bg: card, module: 'management-staff-service' })}
          ${V.kpiCard({ id: 'sup-kpi-total', label: 'Total Staff', icon: 'fa-users', border: V.BORDER.orange, bg: card, module: 'management-staff-service' })}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;" class="imis-mid-row">
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-user-check"></i> Attendance Breakdown
            </div>
            <div id="sup-att-rows">
              <div class="imis-loading">Loading attendance</div>
            </div>
          </div>
          <div class="imis-card imis-v2-card" style="background:${card};">
            <div class="imis-card-title" style="color:${accent};">
              <i class="fa fa-bullhorn"></i> Announcements
            </div>
            <div id="sup-announcements-rows">
              <div class="imis-loading">Loading announcements</div>
            </div>
          </div>
        </div>
        ${window.IMIS_V2_CATALOG ? IMIS_V2_CATALOG.renderExtras('support', card) : ''}
      </div>
    `);
  },

  _staffAttSummary(att) {
    if (!att) return { rate: 0, present: 0 };
    if (att.percentage != null) {
      return {
        rate: IMIS_DATA.safe(att.percentage, 0),
        present: IMIS_DATA.safe(att.present, 0)
      };
    }
    const support = att.supportStaff || {};
    return {
      rate: IMIS_DATA.safe(support.rate, 0),
      present: IMIS_DATA.safe(support.present, 0)
    };
  },

  async loadAll() {
    const V = IMIS_V2;
    document.getElementById('sup-name').textContent =
      sessionStorage.getItem('imis_display_name') || '—';
    document.getElementById('sup-inst-name').textContent =
      IMIS_DATA.getInstitutionDisplayName?.() || 'Your Institution';

    const [attToday, staffStats, announcementsRaw] = await Promise.all([
      IMIS_DATA.getStaffAttendanceToday(),
      IMIS_DATA.getStaffStats(),
      IMIS_DATA.getAnnouncements(5)
    ]);

    const att = this._staffAttSummary(attToday);
    V.setKPI('sup-kpi-att', att.rate.toFixed(1) + '%', `${att.present} present`);

    if (staffStats) {
      V.setKPI('sup-kpi-teachers', IMIS_DATA.safe(staffStats.teachers, 0).toLocaleString());
      V.setKPI('sup-kpi-support', IMIS_DATA.safe(staffStats.supportStaff, 0).toLocaleString());
      V.setKPI('sup-kpi-total', IMIS_DATA.safe(staffStats.total, 0).toLocaleString());
    }

    if (attToday?.supportStaff || attToday?.teachers) {
      document.getElementById('sup-att-rows').innerHTML = `
        ${V.statRow('Support Staff Present', `${IMIS_DATA.safe(attToday.supportStaff?.present, 0)} (${IMIS_DATA.safe(attToday.supportStaff?.rate, 0).toFixed(1)}%)`, '#6ee89a')}
        ${V.statRow('Teachers Present', `${IMIS_DATA.safe(attToday.teachers?.present, 0)} (${IMIS_DATA.safe(attToday.teachers?.rate, 0).toFixed(1)}%)`, '#6ee89a')}
        ${V.statRow('Support Absent', IMIS_DATA.safe(attToday.supportStaff?.absent, 0), '#ff7070')}
      `;
    } else if (attToday) {
      document.getElementById('sup-att-rows').innerHTML = `
        ${V.statRow('Present', IMIS_DATA.safe(attToday.present, 0), '#6ee89a')}
        ${V.statRow('Rate', `${IMIS_DATA.safe(attToday.percentage, 0).toFixed(1)}%`, '#6ee89a')}
      `;
    } else {
      document.getElementById('sup-att-rows').innerHTML =
        '<div style="font-size:10px;color:#a8d4c0;opacity:0.6;padding:8px 0;">No attendance data</div>';
    }

    const announcements = announcementsRaw?.items || announcementsRaw || [];
    if (announcements.length) {
      document.getElementById('sup-announcements-rows').innerHTML =
        announcements.map(a =>
          V.statRow(a.title || '—', a.date || a.createdAt || '—', '#55efc4')
        ).join('');
    } else {
      document.getElementById('sup-announcements-rows').innerHTML =
        '<div style="font-size:10px;color:#a8d4c0;opacity:0.6;padding:8px 0;">No announcements</div>';
    }
    if (window.IMIS_V2_CATALOG) IMIS_V2_CATALOG.hydrate('support', {});
  }
};
