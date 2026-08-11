/**
 * IMIS Dashboard V2 — full widget catalog (all spec items).
 * Live data fills via hydrate(); missing items show pendingData(module, label).
 */
const IMIS_V2_CATALOG = (() => {
  const block = (sectionId, icon, title, colour, items, card) => {
    const V = IMIS_V2;
    return `
      ${V.sectionHeader(sectionId, icon, title, colour, false)}
      <div id="section-body-${sectionId}" class="imis-v2-section-body">
        <div class="imis-v2-catalog-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;">
          ${items.map((it) => `
            <div class="imis-v2-catalog-item imis-card imis-v2-card" style="background:${card};padding:10px;" data-catalog-id="${it.id}">
              <div style="font-size:10px;color:#8ab4cc;margin-bottom:4px;">${it.label}</div>
              <div id="${it.id}" class="imis-v2-catalog-value" style="font-size:16px;font-weight:700;color:#fff;">—</div>
              ${it.chart ? `<div class="imis-chart-wrap" style="height:${it.chartH || 80}px;margin-top:6px;"><canvas id="${it.chart}" role="img"></canvas></div>` : ''}
            </div>`).join('')}
        </div>
      </div>`;
  };

  const crossCutting = (pfx) => [
    [`${pfx}-xc-risk`, 'fa-shield-halved', 'Risk Management Dashboard', '#ff7070', [
      { id: `${pfx}-risk-academic`, label: 'Academic Risk Score', module: 'system-cbc-editor' },
      { id: `${pfx}-risk-financial`, label: 'Financial Risk Score', module: 'finance-fee-status' },
      { id: `${pfx}-risk-attendance`, label: 'Attendance Risk Score', module: 'attendance-learners' },
      { id: `${pfx}-risk-security`, label: 'Security Risk Score', module: 'system-incident-response' }
    ]],
    [`${pfx}-xc-strategic`, 'fa-bullseye', 'Strategic Analytics Center', '#74b9ff', [
      { id: `${pfx}-strat-rank`, label: 'Institution Ranking', module: 'system-registry' },
      { id: `${pfx}-strat-county`, label: 'County Ranking', module: 'system-registry' },
      { id: `${pfx}-strat-bench`, label: 'Benchmarking', module: 'system-cbc-editor' },
      { id: `${pfx}-strat-forecast`, label: 'Trend Forecasting', module: 'enterprise-ai' }
    ]],
    [`${pfx}-xc-improve`, 'fa-arrow-trend-up', 'School Improvement Dashboard', '#6ee89a', [
      { id: `${pfx}-imp-targets`, label: 'Improvement Targets', module: 'governance-hub' },
      { id: `${pfx}-imp-kpi`, label: 'KPI Tracking', module: 'governance-hub' },
      { id: `${pfx}-imp-plan`, label: 'Strategic Plan Tracking', module: 'governance-hub' }
    ]],
    [`${pfx}-xc-compliance`, 'fa-clipboard-check', 'Compliance Dashboard', '#ffbb45', [
      { id: `${pfx}-comp-moe`, label: 'MoE Compliance', module: 'system-cbc-editor' },
      { id: `${pfx}-comp-tsc`, label: 'TSC Compliance', module: 'management-staff-service' },
      { id: `${pfx}-comp-cbc`, label: 'CBC Compliance', module: 'system-cbc-editor' },
      { id: `${pfx}-comp-data`, label: 'Data Submission Compliance', module: 'system-cbc-editor' }
    ]],
    [`${pfx}-xc-ai`, 'fa-robot', 'AI Insights Dashboard', '#d4a8ff', [
      { id: `${pfx}-ai-dropout`, label: 'Predicted Dropouts', module: 'enterprise-ai' },
      { id: `${pfx}-ai-fees`, label: 'Predicted Fee Defaulters', module: 'enterprise-ai' },
      { id: `${pfx}-ai-absent`, label: 'Predicted Absenteeism', module: 'enterprise-ai' },
      { id: `${pfx}-ai-perf`, label: 'Predicted Performance Risks', module: 'enterprise-ai' }
    ]],
    [`${pfx}-xc-cbc`, 'fa-seedling', 'CBC Competency Tracking', '#5de8d8', [
      { id: `${pfx}-cbc-levels`, label: 'Competency Achievement Levels', module: 'system-cbc-editor' },
      { id: `${pfx}-cbc-growth`, label: 'Competency Growth Trends', module: 'system-cbc-editor' },
      { id: `${pfx}-cbc-intervention`, label: 'Learners Requiring Intervention', module: 'system-cbc-editor' },
      { id: `${pfx}-cbc-gap`, label: 'Competency Gap Analysis', module: 'system-cbc-editor' },
      { id: `${pfx}-cbc-readiness`, label: 'CBC Readiness Index', module: 'system-cbc-editor' }
    ]],
    [`${pfx}-xc-assets`, 'fa-boxes-stacked', 'Asset Management Dashboard', '#f5d060', [
      { id: `${pfx}-asset-value`, label: 'Total Asset Value', module: 'finance-assets' },
      { id: `${pfx}-asset-maint`, label: 'Asset Maintenance Due', module: 'finance-assets' },
      { id: `${pfx}-asset-depr`, label: 'Asset Depreciation', module: 'finance-assets' },
      { id: `${pfx}-asset-util`, label: 'Asset Utilization Rate', module: 'finance-assets' }
    ]],
    [`${pfx}-xc-health`, 'fa-heart-pulse', 'Health & Welfare Dashboard', '#ff7070', [
      { id: `${pfx}-health-sick`, label: 'Sick Learners', module: 'health-welfare' },
      { id: `${pfx}-health-medical`, label: 'Medical Incidents', module: 'health-welfare' },
      { id: `${pfx}-health-counsel`, label: 'Counseling Cases', module: 'counseling' },
      { id: `${pfx}-health-welfare`, label: 'Welfare Cases', module: 'health-welfare' }
    ]],
    [`${pfx}-xc-emergency`, 'fa-triangle-exclamation', 'Disaster & Emergency Dashboard', '#ef4444', [
      { id: `${pfx}-em-contacts`, label: 'Emergency Contacts', module: 'system-incident-response' },
      { id: `${pfx}-em-incidents`, label: 'Incident Reporting', module: 'system-incident-response' },
      { id: `${pfx}-em-crisis`, label: 'Crisis Management', module: 'system-incident-response' }
    ]],
    [`${pfx}-xc-infra`, 'fa-building', 'Infrastructure Utilization', '#74b9ff', [
      { id: `${pfx}-infra-class`, label: 'Classroom Utilization', module: 'finance-assets' },
      { id: `${pfx}-infra-lab`, label: 'Laboratory Utilization', module: 'finance-assets' },
      { id: `${pfx}-infra-lib`, label: 'Library Utilization', module: 'library-hostel-transport' },
      { id: `${pfx}-infra-hostel`, label: 'Hostel Occupancy', module: 'library-hostel-transport' }
    ]],
    [`${pfx}-xc-discipline`, 'fa-gavel', 'Discipline Analytics', '#ffbb45', [
      { id: `${pfx}-disc-grade`, label: 'Cases by Grade', module: 'misconduct-track' },
      { id: `${pfx}-disc-stream`, label: 'Cases by Stream', module: 'misconduct-track' },
      { id: `${pfx}-disc-repeat`, label: 'Repeat Offenders', module: 'misconduct-track' },
      { id: `${pfx}-disc-trends`, label: 'Discipline Trends', module: 'misconduct-track' }
    ]],
    [`${pfx}-xc-comm`, 'fa-bullhorn', 'Communication Effectiveness', '#5de8d8', [
      { id: `${pfx}-comm-sms`, label: 'SMS Sent / Delivered', module: 'communication-announcements' },
      { id: `${pfx}-comm-email`, label: 'Emails Sent / Read Rates', module: 'communication-announcements' },
      { id: `${pfx}-comm-parent`, label: 'Parent Engagement Rate', module: 'communication-announcements' }
    ]],
    [`${pfx}-xc-proc`, 'fa-cart-shopping', 'Procurement Analytics', '#6ee89a', [
      { id: `${pfx}-proc-cycle`, label: 'Procurement Cycle Time', module: 'finance-procurement' },
      { id: `${pfx}-proc-supplier`, label: 'Supplier Performance', module: 'finance-procurement' },
      { id: `${pfx}-proc-savings`, label: 'Procurement Savings', module: 'finance-procurement' },
      { id: `${pfx}-proc-pending`, label: 'Pending Approvals', module: 'finance-procurement' }
    ]],
    [`${pfx}-xc-alumni`, 'fa-user-graduate', 'Alumni Dashboard', '#d4a8ff', [
      { id: `${pfx}-alumni-count`, label: 'Alumni Count', module: 'alumni-management' },
      { id: `${pfx}-alumni-cohort`, label: 'Alumni by Cohort', module: 'alumni-management' },
      { id: `${pfx}-alumni-employ`, label: 'Alumni Employment Data', module: 'alumni-management' },
      { id: `${pfx}-alumni-contrib`, label: 'Alumni Contributions', module: 'alumni-management' }
    ]],
    [`${pfx}-xc-forecast`, 'fa-chart-line', 'Forecasting & Longitudinal Trends', '#f5d060', [
      { id: `${pfx}-fc-enroll`, label: 'Enrollment Forecasts', module: 'admission' },
      { id: `${pfx}-fc-teacher`, label: 'Teacher Demand Forecasts', module: 'management-staff-service' },
      { id: `${pfx}-fc-retention`, label: 'Retention Rates', module: 'admission' },
      { id: `${pfx}-fc-transition`, label: 'Transition Rates', module: 'admission' }
    ]]
  ];

  const defs = {
    enterprise: [],
    moe: [],
    tsc: [],
    institution: [],
    teacher: [],
    finance: [],
    hr: [],
    parent: [],
    learner: [],
    bom: [],
    sp: [],
    support: []
  };

  const renderExtras = (role, card) => {
    const sections = defs[role] || [];
    return sections.map(([id, icon, title, colour, items]) =>
      block(id, icon, title, colour, items, card)
    ).join('');
  };

  const hydrate = (role, values = {}) => {
    const V = IMIS_V2;
    const sections = defs[role] || [];
    sections.forEach(([, , , , items]) => {
      items.forEach((it) => {
        const el = document.getElementById(it.id);
        if (!el) return;
        const val = values[it.id];
        if (val != null && val !== '' && val !== '—') {
          el.textContent = val;
          el.style.color = '#ffffff';
        } else {
          el.innerHTML = V.pendingData(it.module, it.label);
          el.style.fontSize = '10px';
          el.style.fontWeight = 'normal';
        }
      });
    });
  };

  return { renderExtras, hydrate, defs };
})();

window.IMIS_V2_CATALOG = IMIS_V2_CATALOG;
