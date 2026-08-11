const IMIS_DASHBOARD_LOADER = {

  role: null,
  panelKey: null,
  refreshTimer: null,
  _loadSeq: 0,
  _loading: false,
  _softMounted: false,
  _pendingReload: false,
  REFRESH_INTERVAL: 5 * 60 * 1000,

  PANEL_IDS: {
    institution: 'panel-institution',
    enterprise: 'panel-enterprise',
    finance: 'panel-finance',
    hr: 'panel-hr',
    teacher: 'panel-teacher',
    tsc: 'panel-tsc',
    moe: 'panel-moe',
    parent: 'panel-parent',
    bom: 'panel-bom',
    learner: 'panel-learner',
    sp: 'panel-sp',
    support: 'panel-support-staff'
  },

  ensurePanels() {
    const top = document.getElementById('dashboardTopArea');
    if (!top) return;
    Object.values(this.PANEL_IDS).forEach((id) => {
      if (!document.getElementById(id)) {
        const div = document.createElement('div');
        div.id = id;
        div.className = 'imis-dashboard-panel';
        div.style.display = 'none';
        top.appendChild(div);
      }
    });
  },

  /** Map sidebar module id → dashboard panel key */
  MODULE_PANEL_MAP: {
    'dashboard-enterprise': 'enterprise',
    'dashboard-institution': 'institution',
    'dashboard': 'institution',
    'dashboard-finance': 'finance',
    'dashboard-hr': 'hr',
    'dashboard-teacher': 'teacher',
    'dashboard-moe': 'moe',
    'dashboard-tsc': 'tsc',
    'dashboard-parent': 'parent',
    'dashboard-bom': 'bom',
    'dashboard-learner': 'learner',
    'dashboard-support-staff': 'support',
    'dashboard-service-provider': 'sp'
  },

  PANEL_INIT: {
    institution: () => INSTITUTION_DASHBOARD.init(),
    enterprise: () => ENTERPRISE_DASHBOARD.init(),
    finance: () => FINANCE_DASHBOARD.init(),
    hr: () => HR_DASHBOARD.init(),
    teacher: () => TEACHER_DASHBOARD.init(),
    tsc: () => TSC_DASHBOARD.init(),
    moe: () => MOE_DASHBOARD.init(),
    parent: () => PARENT_DASHBOARD.init(),
    bom: () => BOM_DASHBOARD.init(),
    learner: () => LEARNER_DASHBOARD.init(),
    sp: () => SP_DASHBOARD.init(),
    support: () => SUPPORT_DASHBOARD.init()
  },

  PANEL_REFRESH: {
    institution: () => INSTITUTION_DASHBOARD.loadAll(),
    enterprise: () => ENTERPRISE_DASHBOARD.loadAll(),
    finance: () => FINANCE_DASHBOARD.loadAll?.(),
    hr: () => HR_DASHBOARD.loadAll?.(),
    teacher: () => TEACHER_DASHBOARD.loadAll?.(),
    tsc: () => TSC_DASHBOARD.loadAll?.(),
    moe: () => MOE_DASHBOARD.loadAll?.(),
    parent: () => PARENT_DASHBOARD.loadAll?.(),
    bom: () => BOM_DASHBOARD.loadAll?.(),
    learner: () => LEARNER_DASHBOARD.loadAll?.(),
    sp: () => SP_DASHBOARD.loadAll?.(),
    support: () => SUPPORT_DASHBOARD.loadAll?.()
  },

  resolveRole() {
    const ctx = window.portalContext || {};
    let role = sessionStorage.getItem('imis_role') || ctx.role || document.body.dataset.role || 'TEACHER';
    if (typeof window.resolveActorRoleKey === 'function') {
      role = window.resolveActorRoleKey(role);
    }
    role = String(role).trim().toUpperCase();
    if (role.startsWith('NTS_')) role = role.slice(4);
    return role;
  },

  resolveActiveModule() {
    const mod = String(
      sessionStorage.getItem('imis_dashboard_module') ||
      window.currentModule ||
      ''
    ).trim();
    return mod;
  },

  /** SSD (and all users): honour sidebar dashboard module before default role mapping */
  resolvePanelKey() {
    const mod = this.resolveActiveModule();
    if (mod && this.MODULE_PANEL_MAP[mod]) {
      return this.MODULE_PANEL_MAP[mod];
    }

    const role = this.resolveRole();
    const roleMap = {
      HEAD_OF_INSTITUTION: 'institution',
      HEAD_OF_INSTITUTION_2: 'institution',
      DEPUTY_HEAD_OF_INSTITUTION: 'institution',
      ICT_MANAGER: 'institution',
      ICT_OFFICER: 'institution',
      DIRECTOR_OF_STUDIES: 'institution',
      EXAMINATION_OFFICER: 'institution',
      HEAD_OF_DEPARTMENT: 'teacher',
      TEACHER: 'teacher',
      SENIOR_TEACHER: 'teacher',
      STRETCH_TEACHER: 'teacher',
      CLASS_TEACHER: 'teacher',
      SUBJECT_TEACHER: 'teacher',
      SNE_TEACHER: 'teacher',
      GUIDANCE_TEACHER: 'teacher',
      TSC: 'tsc',
      MOD: 'moe',
      BURSAR: 'finance',
      ACCOUNTANT: 'finance',
      ACCOUNTS_CLERK: 'finance',
      CASHIER: 'finance',
      HR: 'hr',
      HR_MANAGER: 'hr',
      HR_OFFICER: 'hr',
      BOM_CHAIRPERSON: 'bom',
      BOM_VICE_CHAIRPERSON: 'bom',
      BOM_MEMBER: 'bom',
      PA_CHAIRPERSON: 'bom',
      PA_MEMBER: 'bom',
      PARENT: 'parent',
      LEARNER: 'learner',
      SERVICE_PROVIDER: 'sp',
      NON_TEACHING_STAFF: 'support',
      SUPER_SYSTEM_DEVELOPER: 'enterprise',
      SYSTEM_DEVELOPER: 'enterprise'
    };

    const supportRoles = [
      'MATRON', 'BOARDING_MASTER', 'RECEPTIONIST', 'LIBRARIAN', 'LAB_TECH',
      'LABORATORY_TECHNICIAN', 'STOREKEEPER', 'NURSE', 'SCHOOL_NURSE', 'SECURITY',
      'SECURITY_OFFICER', 'WATCHMAN', 'DRIVER', 'COOK', 'CLEANER', 'JANITOR',
      'PORTER', 'CARETAKER', 'GARDENER', 'GROUNDSMAN', 'GROUNDSWOMAN',
      'KITCHEN_ASSISTANT', 'DISHWASHER', 'LAUNDRY_STAFF', 'PLUMBER', 'WARDEN',
      'REGISTRAR', 'INSTITUTION_SECRETARY'
    ];
    if (supportRoles.includes(role)) return 'support';

    return roleMap[role] || 'institution';
  },

  init() {
    this.ensurePanels();
    this.syncFromPortal();
    this.load();
    this.startAutoRefresh();
  },

  syncFromPortal() {
    const ctx = window.portalContext || {};
    this.role = this.resolveRole();
    try {
      sessionStorage.setItem('imis_role', this.role);
      const name = ctx.full_name || ctx.name || ctx.display_name || '';
      if (name) sessionStorage.setItem('imis_display_name', name);
      const inst = ctx.institution_name || ctx.institution || '';
      if (inst) sessionStorage.setItem('imis_institution_name', inst);
      if (ctx.institution_code) sessionStorage.setItem('imis_institution_code', ctx.institution_code);
      if (ctx.learner_id) sessionStorage.setItem('imis_learner_id', String(ctx.learner_id));
      if (ctx.staff_id || ctx.teacher_id) {
        sessionStorage.setItem('imis_staff_id', String(ctx.staff_id || ctx.teacher_id));
      }
      if (ctx.tsc_number) sessionStorage.setItem('imis_tsc_number', String(ctx.tsc_number));
    } catch (_) { /* ignore */ }
  },

  async load() {
    if (this._loading) {
      this._pendingReload = true;
      return;
    }
    const seq = ++this._loadSeq;
    this._loading = true;
    try {
      if (window.IMIS_DATA?.prepareDashboardLoad) IMIS_DATA.prepareDashboardLoad();
      if (window.IMIS_DATA?.resetDemoMode) IMIS_DATA.resetDemoMode();
      this.ensurePanels();
      this.role = this.resolveRole();
      this.panelKey = this.resolvePanelKey();

      document.querySelectorAll('.imis-dashboard-panel').forEach(p => {
        p.style.display = 'none';
      });

      const panelId = this.PANEL_IDS[this.panelKey];
      const panelEl = panelId ? document.getElementById(panelId) : null;
      if (panelEl) panelEl.style.display = 'block';

      const fn = this.PANEL_INIT[this.panelKey];
      const refreshFn = this.PANEL_REFRESH[this.panelKey];
      const samePanel = this._softMounted && this._lastPanelKey === this.panelKey;
      if (fn) {
        if (samePanel && typeof refreshFn === 'function') {
          await refreshFn();
        } else {
          await fn();
          this._softMounted = true;
          this._lastPanelKey = this.panelKey;
        }
      } else if (seq === this._loadSeq) {
        console.warn('[IMIS] No dashboard panel for key:', this.panelKey);
        await INSTITUTION_DASHBOARD.init();
        this._softMounted = true;
      }
      if (seq === this._loadSeq) {
        if (window.IMIS_DATA?.ensureSsdScopeBar) IMIS_DATA.ensureSsdScopeBar();
        if (window.IMIS_DATA?.ensureSsdPickInstitutionHint) IMIS_DATA.ensureSsdPickInstitutionHint();
        if (window.IMIS_V2?.hydrateAllExamEntryAlerts && this.panelKey !== 'institution') {
          void window.IMIS_V2.hydrateAllExamEntryAlerts();
        }
      }
    } finally {
      if (seq === this._loadSeq) this._loading = false;
      if (this._pendingReload) {
        this._pendingReload = false;
        void this.load();
      }
    }
  },

  startAutoRefresh() {
    if (this.refreshTimer) {
      if (window.IMIS_POLL) window.IMIS_POLL.clear("dashboard-loader");
      else clearInterval(this.refreshTimer);
    }
    const reload = () => {
      if (document.hidden) return;
      this.load();
    };
    if (window.IMIS_POLL) {
      window.IMIS_POLL.setInterval("dashboard-loader", reload, this.REFRESH_INTERVAL, { serverPoll: true });
    } else {
      this.refreshTimer = setInterval(reload, this.REFRESH_INTERVAL);
    }
  },

  stopAutoRefresh() {
    if (window.IMIS_POLL) window.IMIS_POLL.clear("dashboard-loader");
    else clearInterval(this.refreshTimer);
    this.refreshTimer = null;
  }
};

window.IMIS_DASHBOARD_LOADER = IMIS_DASHBOARD_LOADER;

window.addEventListener('imis-ssd-institution-changed', () => {
  const mod = sessionStorage.getItem('imis_dashboard_module') || '';
  if (mod === 'dashboard-enterprise') return;
  if (window.IMIS_DASHBOARD_LOADER) void IMIS_DASHBOARD_LOADER.load();
});
