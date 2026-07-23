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
    enterprise: [
      ['ent-kpi-extra', 'fa-building', 'Executive KPIs (Extended)', '#f5d060', [
        { id: 'ent-x-public', label: 'Public Institutions', module: 'system-register' },
        { id: 'ent-x-private', label: 'Private Institutions', module: 'system-register' },
        { id: 'ent-x-pending-approval', label: 'Institutions Pending Approval', module: 'system-register' },
        { id: 'ent-x-active-today', label: 'Active Users Today', module: 'system-users-directory' },
        { id: 'ent-x-exam-trend', label: 'Exam Trends', module: 'system-cbc-editor', chart: 'chart-ent-exam-trend', chartH: 100 }
      ]],
      ['ent-strategic', 'fa-chart-line', 'Strategic Analytics Center', '#74b9ff', [
        { id: 'ent-x-inst-rank', label: 'Institution Ranking', module: 'system-registry' },
        { id: 'ent-x-county-rank', label: 'County Ranking', module: 'system-registry' },
        { id: 'ent-x-benchmark', label: 'Benchmarking', module: 'system-cbc-editor' },
        { id: 'ent-x-forecast', label: 'Trend Forecasting', module: 'enterprise-ai' }
      ]],
      ['ent-forecast', 'fa-wand-magic-sparkles', 'Forecasting & Analytics', '#d4a8ff', [
        { id: 'ent-x-enroll-forecast', label: 'Enrollment Forecasts', module: 'admission' },
        { id: 'ent-x-teacher-forecast', label: 'Teacher Demand Forecasts', module: 'management-staff-service' },
        { id: 'ent-x-retention', label: 'Retention Rates', module: 'admission' }
      ]]
    ].concat(crossCutting('ent')),
    moe: [
      ['moe-enroll-detail', 'fa-users-rectangle', 'Enrollment Analytics (Detail)', '#5de8d8', [
        { id: 'moe-x-by-county', label: 'Enrollment by County', module: 'admission' },
        { id: 'moe-x-by-inst', label: 'Enrollment by Institution', module: 'admission' },
        { id: 'moe-x-by-grade', label: 'Enrollment by Grade', module: 'admission' },
        { id: 'moe-x-by-gender', label: 'Enrollment by Gender', module: 'admission', chart: 'chart-moe-gender', chartH: 90 },
        { id: 'moe-x-by-type', label: 'Enrollment by Institution Type', module: 'system-register' }
      ]],
      ['moe-compliance', 'fa-clipboard-check', 'Institution Compliance', '#ffbb45', [
        { id: 'moe-x-missing-returns', label: 'Institutions Missing Returns', module: 'system-cbc-editor' },
        { id: 'moe-x-low-att', label: 'Institutions With Low Attendance', module: 'attendance-learners' },
        { id: 'moe-x-missing-data', label: 'Institutions With Missing Data', module: 'system-cbc-editor' }
      ]],
      ['moe-cbc-detail', 'fa-seedling', 'CBC Analytics (Detail)', '#d4a8ff', [
        { id: 'moe-x-la-perf', label: 'CBC Learning Area Performance', module: 'system-cbc-editor' },
        { id: 'moe-x-strand', label: 'Strand Coverage Status', module: 'system-cbc-editor' },
        { id: 'moe-x-curriculum', label: 'Curriculum Completion Status', module: 'system-cbc-editor' },
        { id: 'moe-x-assess', label: 'Assessment Coverage', module: 'system-cbc-editor' }
      ]],
      ['moe-shared', 'fa-layer-group', 'Cross-Cutting Dashboards', '#74b9ff', [
        { id: 'moe-x-compliance-dash', label: 'Compliance Dashboard', module: 'system-cbc-editor' },
        { id: 'moe-x-comm', label: 'Communication Effectiveness', module: 'communication-announcements' },
        { id: 'moe-x-procurement', label: 'Procurement Analytics', module: 'finance-procurement' }
      ]],
      ['moe-communication-hub', 'fa-bullhorn', 'MoE Communication Hub', '#f5d060', [
        { id: 'moe-comm-send', label: 'Messages Sent', module: 'moe-communication-hub' },
        { id: 'moe-comm-reach', label: 'Institutions Reached', module: 'moe-communication-hub' }
      ]]
    ].concat(crossCutting('moe')),
    tsc: [
      ['tsc-analytics', 'fa-map', 'Teacher Analytics', '#ffbb45', [
        { id: 'tsc-x-by-county', label: 'Teacher Distribution By County', module: 'management-staff-service' },
        { id: 'tsc-x-by-subject', label: 'Teacher Distribution By Learning Area', module: 'management-staff-service' },
        { id: 'tsc-x-by-inst', label: 'Teacher Distribution By Institution', module: 'management-staff-service', chart: 'chart-tsc-by-inst', chartH: 100 }
      ]],
      ['tsc-ratios', 'fa-scale-balanced', 'Staffing Ratios', '#6ee89a', [
        { id: 'tsc-x-tlr', label: 'Teacher-Learner Ratio', module: 'management-staff-service' },
        { id: 'tsc-x-shortage', label: 'Subject Teacher Shortages', module: 'vacancies-hub' },
        { id: 'tsc-x-excess', label: 'Excess Teachers', module: 'management-staff-service' }
      ]],
      ['tsc-pd', 'fa-graduation-cap', 'Professional Development', '#d4a8ff', [
        { id: 'tsc-x-training', label: 'Teachers Pending Training', module: 'hr-training' },
        { id: 'tsc-x-cpd', label: 'CPD Compliance', module: 'hr-training' },
        { id: 'tsc-x-promo', label: 'Promotions Due', module: 'hr-appraisal' },
        { id: 'tsc-x-retire', label: 'Retirement Forecast', module: 'hr-records' }
      ]],
      ['tsc-compliance', 'fa-id-card', 'Compliance', '#ff7070', [
        { id: 'tsc-x-missing-tsc', label: 'Missing TSC Numbers', module: 'management-staff-service' },
        { id: 'tsc-x-unverified', label: 'Unverified Teachers', module: 'management-staff-service' }
      ]],
      ['tsc-communication-hub', 'fa-bullhorn', 'TSC Communication Hub', '#f5d060', [
        { id: 'tsc-comm-send', label: 'Messages Sent', module: 'tsc-communication-hub' },
        { id: 'tsc-comm-reach', label: 'Institutions Reached', module: 'tsc-communication-hub' }
      ]]
    ].concat(crossCutting('tsc')),
    institution: [
      ['inst-school-extra', 'fa-school', 'School Overview (Extended)', '#f5d060', [
        { id: 'inst-x-parents', label: 'Total Parents', module: 'parent-management' },
        { id: 'inst-x-streams', label: 'Total Streams', module: 'admission' },
        { id: 'inst-x-la', label: 'Total Learning Areas', module: 'system-cbc-editor' }
      ]],
      ['inst-academic-extra', 'fa-chart-bar', 'Academic Performance (Extended)', '#5de8d8', [
        { id: 'inst-x-mean', label: 'Current Mean Score', module: 'system-cbc-editor' },
        { id: 'inst-x-la-rank', label: 'Learning Area Rankings', module: 'system-cbc-editor' },
        { id: 'inst-x-top-stream', label: 'Top Performing Streams', module: 'system-cbc-editor' },
        { id: 'inst-x-cbc', label: 'CBC Competency Achievement', module: 'system-cbc-editor', chart: 'chart-inst-cbc', chartH: 100 }
      ]],
      ['inst-finance-extra', 'fa-coins', 'Finance Centre (Extended)', '#6ee89a', [
        { id: 'inst-x-fee-today', label: 'Fee Collected Today', module: 'finance-fee-payments' },
        { id: 'inst-x-fee-month', label: 'Fee Collected This Month', module: 'finance-fee-payments' },
        { id: 'inst-x-collection-rate', label: 'Fee Collection Rate', module: 'finance-fee-payments' }
      ]],
      ['inst-cross', 'fa-layer-group', 'Cross-Cutting Centres', '#74b9ff', [
        { id: 'inst-x-assets', label: 'Asset Management', module: 'finance-assets' },
        { id: 'inst-x-health', label: 'Health & Welfare', module: 'health-welfare' },
        { id: 'inst-x-alumni', label: 'Alumni Dashboard', module: 'alumni-management' },
        { id: 'inst-x-discipline', label: 'Discipline Analytics', module: 'misconduct-track' },
        { id: 'inst-x-counseling', label: 'Counseling Centre', module: 'counseling' },
        { id: 'inst-x-emergency', label: 'Disaster & Emergency', module: 'system-incident-response' }
      ]],
      ['inst-exam-centre', 'fa-file-pen', 'Examination Centre', '#ff7070', [
        { id: 'inst-x-exam-batch', label: 'Active Exam Batch', module: 'system-examination-assessment-engine' },
        { id: 'inst-x-reg-window', label: 'Registration Window Status', module: 'system-examination-assessment-engine' },
        { id: 'inst-x-entry-window', label: 'Marks Entry Window Status', module: 'system-examination-assessment-engine' },
        { id: 'inst-x-moderation', label: 'Moderation Status', module: 'system-examination-assessment-engine' },
        { id: 'inst-x-verification', label: 'Verification Status', module: 'system-examination-assessment-engine' },
        { id: 'inst-x-results', label: 'Result Processing Status', module: 'system-examination-assessment-engine' }
      ]],
      ['inst-admissions', 'fa-door-open', 'Admissions Centre', '#74b9ff', [
        { id: 'inst-x-adm-pending', label: 'Pending Applications', module: 'admission' },
        { id: 'inst-x-adm-approved', label: 'Approved Applications', module: 'admission' },
        { id: 'inst-x-adm-capacity', label: 'Available Capacity', module: 'admission' }
      ]],
      ['inst-hr-centre', 'fa-people-group', 'Human Resource Centre', '#d4a8ff', [
        { id: 'inst-x-teachers-present', label: 'Teachers Present', module: 'staff-workforce-management' },
        { id: 'inst-x-leave-req', label: 'Leave Requests', module: 'leave-recovery-hub' },
        { id: 'inst-x-vacancies', label: 'Vacancies', module: 'vacancies-hub' },
        { id: 'inst-x-appraisal-due', label: 'Staff Due for Appraisal', module: 'hr-staff-hub' }
      ]],
      ['inst-governance', 'fa-landmark', 'Governance Centre', '#f5d060', [
        { id: 'inst-x-bom-meetings', label: 'BoM Meetings Due', module: 'governance-hub' },
        { id: 'inst-x-pa-meetings', label: 'PA Meetings Due', module: 'governance-hub' },
        { id: 'inst-x-policy', label: 'Policy Reviews Due', module: 'governance-hub' }
      ]],
      ['inst-communication', 'fa-comments', 'Communication Centre', '#5de8d8', [
        { id: 'inst-x-unread-msg', label: 'Unread Messages', module: 'communication-messages' },
        { id: 'inst-x-circulars', label: 'Pending Circulars', module: 'communication-announcements' },
        { id: 'inst-x-events', label: 'Upcoming Events', module: 'event-management' }
      ]],
      ['inst-risk', 'fa-shield', 'Risk & Safety', '#ef4444', [
        { id: 'inst-x-discipline-cases', label: 'Discipline Cases', module: 'misconduct-track' },
        { id: 'inst-x-medical', label: 'Medical Cases', module: 'health-welfare' },
        { id: 'inst-x-emergency-alerts', label: 'Emergency Alerts', module: 'system-incident-response' }
      ]],
      ['inst-ops-today', 'fa-sun', "Today's Operations", '#6ee89a', [
        { id: 'inst-x-visitors', label: 'Visitors Today', module: 'learner-attendance-management' },
        { id: 'inst-x-admissions-today', label: 'Admissions Today', module: 'admission' },
        { id: 'inst-x-staff-absent', label: 'Staff Absent', module: 'staff-workforce-management' }
      ]]
    ].concat(crossCutting('inst')),
    teacher: [
      ['t-teaching', 'fa-chalkboard', 'Teaching Today', '#5de8d8', [
        { id: 't-x-current', label: 'Current Lesson', module: 'timetable-hub' },
        { id: 't-x-next', label: 'Next Lesson', module: 'timetable-hub' },
        { id: 't-x-remaining', label: 'Remaining Lessons', module: 'timetable-hub' }
      ]],
      ['t-academic', 'fa-book', 'Academic Work', '#f5d060', [
        { id: 't-x-schemes', label: 'Schemes Pending', module: 'teacher-professional' },
        { id: 't-x-lesson-plans', label: 'Lesson Plans Pending', module: 'teacher-professional' },
        { id: 't-x-assignments', label: 'Assignments Due', module: 'assignments-hub' }
      ]],
      ['t-exam', 'fa-pen', 'Examination Work', '#ff7070', [
        { id: 't-x-marks-pending', label: 'Marks Entry Pending', module: 'exam-marks-entry' },
        { id: 't-x-moderation', label: 'Moderation Requests', module: 'exam-marks-entry' }
      ]],
      ['t-insights', 'fa-lightbulb', 'Learner Insights', '#74b9ff', [
        { id: 't-x-at-risk', label: 'At-Risk Learners', module: 'attendance-learners' },
        { id: 't-x-absentees', label: 'Frequent Absentees', module: 'attendance-learners' },
        { id: 't-x-top', label: 'Top Performers', module: 'system-cbc-editor' }
      ]],
      ['t-curriculum', 'fa-seedling', 'Curriculum Coverage', '#d4a8ff', [
        { id: 't-x-cov-pct', label: 'Curriculum Completion %', module: 'teacher-professional' },
        { id: 't-x-strands', label: 'Strands Covered', module: 'teacher-professional', chart: 'chart-t-curriculum', chartH: 90 }
      ]]
    ],
    finance: [
      ['fin-revenue', 'fa-coins', 'Revenue (Extended)', '#6ee89a', [
        { id: 'fin-x-week', label: 'Collection This Week', module: 'finance-fee-payments' },
        { id: 'fin-x-term', label: 'Collection This Term', module: 'finance-fee-payments' }
      ]],
      ['fin-outstanding', 'fa-circle-exclamation', 'Outstanding Balances', '#ff7070', [
        { id: 'fin-x-by-grade', label: 'By Grade', module: 'finance-fee-status' },
        { id: 'fin-x-by-stream', label: 'By Stream', module: 'finance-fee-status' },
        { id: 'fin-x-by-learner', label: 'By Learner', module: 'finance-fee-status' }
      ]],
      ['fin-procurement', 'fa-cart-shopping', 'Procurement', '#ffbb45', [
        { id: 'fin-x-proc-pending', label: 'Requests Pending', module: 'finance-procurement' },
        { id: 'fin-x-quotes', label: 'Quotations Pending', module: 'finance-procurement' },
        { id: 'fin-x-tenders', label: 'Tenders Pending', module: 'finance-procurement' }
      ]],
      ['fin-banking', 'fa-building-columns', 'Banking', '#74b9ff', [
        { id: 'fin-x-cashbook', label: 'Cashbook Status', module: 'finance-cashbook' },
        { id: 'fin-x-recon', label: 'Reconciliation Status', module: 'finance-cashbook' }
      ]]
    ],
    hr: [
      ['hr-workforce', 'fa-users', 'Workforce Summary', '#d4a8ff', [
        { id: 'hr-x-total', label: 'Total Employees', module: 'hr-records' },
        { id: 'hr-x-new', label: 'New Employees', module: 'hr-records' },
        { id: 'hr-x-vacancies', label: 'Vacancies', module: 'vacancies-hub' }
      ]],
      ['hr-leave', 'fa-plane', 'Leave Management', '#74b9ff', [
        { id: 'hr-x-leave-pending', label: 'Pending Leave', module: 'hr-leave' },
        { id: 'hr-x-leave-approved', label: 'Approved Leave', module: 'hr-leave' }
      ]],
      ['hr-perf', 'fa-star', 'Performance', '#f5d060', [
        { id: 'hr-x-appraisal', label: 'Appraisals Due', module: 'hr-staff-hub' },
        { id: 'hr-x-promo', label: 'Promotions Due', module: 'hr-staff-hub' }
      ]]
    ],
    parent: [
      ['p-fin-detail', 'fa-wallet', 'Financial Detail', '#6ee89a', [
        { id: 'p-x-payments', label: 'Recent Payments', module: 'finance-fee-payments' },
        { id: 'p-x-history', label: 'Payment History', module: 'finance-fee-payments' }
      ]],
      ['p-comm-detail', 'fa-comments', 'Communication Detail', '#74b9ff', [
        { id: 'p-x-circulars', label: 'Circulars', module: 'communication-announcements' },
        { id: 'p-x-teacher-msg', label: 'Teacher Messages', module: 'communication-announcements' }
      ]],
      ['p-engage', 'fa-calendar', 'Engagement', '#ffbb45', [
        { id: 'p-x-meetings', label: 'Upcoming Meetings', module: 'events-calendar' },
        { id: 'p-x-events', label: 'School Events', module: 'events-calendar' }
      ]]
    ],
    learner: [
      ['l-academic', 'fa-book', 'Academic', '#4fc3f7', [
        { id: 'l-x-grades', label: 'Current Grades', module: 'system-cbc-editor' },
        { id: 'l-x-la', label: 'Learning Area Performance', module: 'system-cbc-editor', chart: 'chart-l-la', chartH: 90 },
        { id: 'l-x-assign', label: 'Assignments Due', module: 'assignments-hub' }
      ]],
      ['l-activities', 'fa-futbol', 'Activities', '#6ee89a', [
        { id: 'l-x-clubs', label: 'Clubs', module: 'co-curricular' },
        { id: 'l-x-sports', label: 'Sports', module: 'co-curricular' }
      ]]
    ],
    bom: [
      ['bom-gov', 'fa-landmark', 'Governance', '#74b9ff', [
        { id: 'bom-x-meetings', label: 'Meetings Due', module: 'governance-hub' },
        { id: 'bom-x-resolutions', label: 'Resolutions Pending', module: 'governance-hub' }
      ]],
      ['bom-finance', 'fa-coins', 'Finance Oversight', '#6ee89a', [
        { id: 'bom-x-budget', label: 'Budget Status', module: 'finance-budget' },
        { id: 'bom-x-fees', label: 'Fee Collection Status', module: 'finance-fee-payments' }
      ]]
    ],
    sp: [
      ['sp-contracts', 'fa-file-contract', 'Contracts', '#ffbb45', [
        { id: 'sp-x-active', label: 'Active Contracts', module: 'procurement-contracts' },
        { id: 'sp-x-expiring', label: 'Expiring Contracts', module: 'procurement-contracts' }
      ]],
      ['sp-payments', 'fa-file-invoice', 'Payments', '#6ee89a', [
        { id: 'sp-x-invoices', label: 'Invoices', module: 'finance-procurement' },
        { id: 'sp-x-pending', label: 'Pending Payments', module: 'finance-procurement' }
      ]]
    ],
    support: [
      ['sup-personal', 'fa-user', 'Personal Summary', '#55efc4', [
        { id: 'sup-x-att', label: 'Attendance Status', module: 'staff-daily-register' },
        { id: 'sup-x-duties', label: 'Assigned Duties', module: 'hr-records' },
        { id: 'sup-x-tasks', label: 'Pending Tasks', module: 'control-requests' }
      ]],
      ['sup-dept', 'fa-wrench', 'Department Metrics', '#74b9ff', [
        { id: 'sup-x-workorders', label: 'Work Orders', module: 'maintenance' },
        { id: 'sup-x-maint', label: 'Maintenance Requests', module: 'maintenance' }
      ]]
    ]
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
