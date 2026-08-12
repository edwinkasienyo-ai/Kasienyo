/**
 * IMIS DASHBOARD DATA ENGINE
 * All dashboard data binding passes through these functions.
 * Uses relative paths only — no localhost or 127.0.0.1.
 * All endpoints are institution-scoped by JWT token on the server.
 */

const IMIS_DATA = (() => {

  // ─── DEMO fallback (Section 15) ───────────────────────────

  const DEMO = {
    learners: { total: 1248, male: 634, female: 614,
      byGrade: [
        { grade: 'Grade 7', count: 387, male: 198, female: 189 },
        { grade: 'Grade 8', count: 421, male: 214, female: 207 },
        { grade: 'Grade 9', count: 440, male: 222, female: 218 }
      ]
    },
    staffStats: { totalTeachers: 48, teacherMale: 22, teacherFemale: 26,
      totalSupport: 19, supportMale: 11, supportFemale: 8,
      totalAll: 67, onLeaveToday: 2 },
    learnerAtt: { present: 1140, absent: 108, percentage: 91.4 },
    staffToday: { present: 46, total: 48, percentage: 95.8 },
    finance: { feeExpected: 1590000, feeCollected: 1240000, feeOutstanding: 348000,
      collectionPct: 78, capitationReceived: 320000, pendingProcurement: 4,
      defaulterCount: 142 },
    examStatus: {
      activeBatch: { batchNumber: '26-27-02-MT-ALL-001', session: 'Mid Term' },
      registrationWindow: { open: true, learnersRegistered: 1201, learnersTotal: 1248 },
      entryWindow: { open: true, end: '2026-06-28T23:59:00' },
      marksEntryProgress: { pct: 63, entered: 756, total: 1200 }
    },
    performance: { schoolMean: 71.6,
      byGrade: [{ grade: 'Gr 4', mean: 72.4 }, { grade: 'Gr 5', mean: 74.1 },
        { grade: 'Gr 6', mean: 76.8 }, { grade: 'Gr 7', mean: 69.3 },
        { grade: 'Gr 8', mean: 70.5 }, { grade: 'Gr 9', mean: 73.2 }]
    },
    institutionOverview: {
      learnersTotal: 1248, staffTotal: 67, attendancePct: 91.4,
      feeCollectionPct: 78, examProgressPct: 63, schoolMean: 71.6
    },
    recentActivity: [
      { type: 'marks', text: 'Grade 9 Mathematics — 42 marks entered', time: '10 min ago' },
      { type: 'attendance', text: 'Morning roll call completed — 91.4%', time: '1 hr ago' },
      { type: 'finance', text: 'Fee collection updated — KES 1.24M', time: '3 hr ago' }
    ],
    attTrend: { labels: ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6'],
      data: [88.2, 89.5, 90.1, 91.4, 90.8, 91.4] },
    teacherOverview: {
      full_name: 'Demo Teacher',
      tsc_number: '123456',
      lessonsToday: 5,
      classesTaught: 4,
      marksEntryDue: 2,
      marksEntryClose: '2026-08-15T17:00:00'
    },
    teacherTimetable: {
      lessons: [
        { startTime: '08:00', endTime: '08:40', grade: 'Grade 9', stream: 'Orange', la: 'Mathematics', room: 'R12', current: true },
        { startTime: '08:40', endTime: '09:20', grade: 'Grade 8', stream: 'Violet', la: 'Mathematics', room: 'R12', current: false },
        { startTime: '10:00', endTime: '10:40', grade: 'Grade 7', stream: 'Yellow', la: 'Mathematics', room: 'R12', current: false }
      ],
      classesTaught: 4
    },
    lessonCoverage: { termCoveragePct: 87, coveragePct: 87, byClass: [
      { grade: 'Grade 9', stream: 'Orange', pct: 92 },
      { grade: 'Grade 8', stream: 'Violet', pct: 85 },
      { grade: 'Grade 7', stream: 'Yellow', pct: 84 }
    ]},
    teacherClassMeans: {
      classes: [
        { grade: 'Grade 9', stream: 'Orange', mean: 74.2, schoolMean: 71.6 },
        { grade: 'Grade 8', stream: 'Violet', mean: 68.5, schoolMean: 71.6 },
        { grade: 'Grade 7', stream: 'Yellow', mean: 72.1, schoolMean: 71.6 }
      ]
    },
    announcements: [
      { title: 'Staff briefing Friday 2pm', date: '2026-07-20', priority: 'normal' },
      { title: 'Marks entry window closes soon', date: '2026-07-18', priority: 'high' }
    ]
  };

  let demoModeActive = false;

  const PRESENTATION_DEMO_CODES = new Set(["900/CS/001", "901/SS/001"]);

  const isPresentationDemoInstitution = () => {
    const code = String(
      sessionStorage.getItem("imis_institution_code") ||
      window.portalContext?.institution_code ||
      ""
    ).trim();
    return PRESENTATION_DEMO_CODES.has(code);
  };

  const isEmptyDemoResult = (result) => {
    if (result == null) return true;
    if (Array.isArray(result)) return result.length === 0;
    if (typeof result !== "object") return false;
    if (Array.isArray(result.items)) return result.items.length === 0;
    if (Array.isArray(result.lessons)) return result.lessons.length === 0;
    if (Array.isArray(result.classes)) return result.classes.length === 0;
    if (Array.isArray(result.byGrade)) return result.byGrade.length === 0;
    if (Array.isArray(result.byClass)) return result.byClass.length === 0;
    return Object.keys(result).length === 0;
  };

  const withDemo = async (key, fetcher) => fetcher();

  const showDemoBanner = (rootEl) => {
    if (!isSsdUser() || !demoModeActive || !rootEl) return;
    if (rootEl.querySelector('.imis-demo-banner')) return;
    const banner = document.createElement('div');
    banner.className = 'imis-demo-banner';
    banner.style.cssText = 'font-size:10px;color:#d4af37;background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.35);border-radius:4px;padding:4px 10px;margin-bottom:8px;text-align:center;';
    banner.textContent = 'Demo data — live API unavailable or empty';
    const body = rootEl.querySelector('.imis-dash-body') || rootEl;
    body.prepend(banner);
  };

  // ─── helpers ──────────────────────────────────────────────

  const SSD_SCOPE_KEY = 'imis_ssd_institution_id';
  const SSD_SCOPE_NAME_KEY = 'imis_ssd_institution_name';

  const isSsdUser = () => {
    const role = typeof window.resolveActorRoleKey === 'function'
      ? window.resolveActorRoleKey(window.portalContext?.role || sessionStorage.getItem('imis_role') || '')
      : String(window.portalContext?.role || sessionStorage.getItem('imis_role') || '').toUpperCase();
    return role === 'SUPER_SYSTEM_DEVELOPER' || role === 'SYSTEM_DEVELOPER';
  };

  const getSsdInstitutionId = () => {
    if (!isSsdUser()) return null;
    const id = Number(
      sessionStorage.getItem(SSD_SCOPE_KEY) ||
      window.dashboardInstitutionOverride ||
      0
    );
    return id > 0 ? id : null;
  };

  const getSsdInstitutionName = () =>
    sessionStorage.getItem(SSD_SCOPE_NAME_KEY) ||
    sessionStorage.getItem('imis_institution_name') ||
    '';

  const getInstitutionDisplayName = (fallback = 'Your Institution') => {
    const scoped = getSsdInstitutionName();
    if (scoped) return scoped;
    const ctx = typeof window !== 'undefined' ? window.portalContext || {} : {};
    return (
      sessionStorage.getItem('imis_institution_name') ||
      ctx.institution_name ||
      ctx.institution ||
      fallback
    );
  };

  const isPrivatePortalInstitution = (item = {}) => {
    const code = String(item.code || '').trim().toUpperCase();
    const name = String(item.name || '').trim().toUpperCase();
    if (code === '0001' || /(?:^|\/)0*001$/.test(code) || code.startsWith('254/SSD/') || code.startsWith('254/SD/')) {
      if (name.includes('BARRISTER') || name.includes('THE IMIS ENTERPRISE') || name.includes('IMIS ENTERPRISE')
        || name.includes('MWENDEGU') || name.includes('SYSTEM DEVELOPER')) return true;
    }
    if (name.includes('BARRISTER DIGITAL') || name.includes('THE IMIS ENTERPRISE') || name.includes('IMIS ENTERPRISE LIMITED')
      || name.includes('MWENDEGU ENTERPRISE') || name.includes('MWENDEGU')) {
      if (!code || code.endsWith('0001') || code === '0001') return true;
    }
    return false;
  };

  const filterInstitutionItems = (items, query) => {
    const visible = (items || []).filter((i) => !isPrivatePortalInstitution(i));
    if (!query) return visible;
    const q = query.toLowerCase();
    return visible.filter((i) =>
      (i.name || '').toLowerCase().includes(q) ||
      (i.code || '').toLowerCase().includes(q) ||
      (i.county || '').toLowerCase().includes(q) ||
      String(i.id).includes(q)
    );
  };

  const mapInstitutionRow = (i) => ({
    id: i.id,
    name: i.institution_name || i.name || '',
    code: i.institution_code || i.code || '',
    county: i.county || '',
    level: resolveInstitutionLevelLabel(i),
    isActive: i.is_active !== 0 && i.is_active !== false,
    learners: Number(i.learners || 0),
    teachers: Number(i.teachers || 0)
  });

  function resolveInstitutionLevelLabel(row = {}) {
    const raw = String(
      row.institution_level || row.category_code || row.category || row.level || ''
    ).trim();
    if (/comprehensive/i.test(raw) || String(raw).toUpperCase() === 'CS') return 'Comprehensive School';
    if (/primary/i.test(raw) || String(raw).toUpperCase() === 'P') return 'Primary School';
    if (/junior/i.test(raw) || String(raw).toUpperCase() === 'JP' || String(raw).toUpperCase() === 'JS') {
      return 'Junior Secondary';
    }
    if (/senior/i.test(raw) || String(raw).toUpperCase() === 'SS') return 'Senior Secondary';
    const parts = String(row.institution_code || row.code || '').split('/').map((p) => p.trim().toUpperCase());
    const levelCode = parts.length >= 3 ? parts[2] : (parts.length >= 2 ? parts[1] : '');
    const codeMap = {
      CS: 'Comprehensive School',
      P: 'Primary School',
      JP: 'Junior Secondary',
      JS: 'Junior Secondary',
      SS: 'Senior Secondary',
      SP: 'Special Needs School',
      TVET: 'Technical / TVET'
    };
    if (codeMap[levelCode]) return codeMap[levelCode];
    if (/comprehensive/i.test(String(row.institution_name || row.name || ''))) return 'Comprehensive School';
    return raw || levelCode || '';
  }

  const getDashboardInstitutionId = () => {
    const ssd = getSsdInstitutionId();
    if (ssd) return ssd;
    const ctx = typeof window !== 'undefined' ? window.portalContext || {} : {};
    const id = Number(
      sessionStorage.getItem('imis_institution_id') ||
      ctx.institution_id ||
      ctx.institutionId ||
      0
    );
    return id > 0 ? id : null;
  };

  const setSsdInstitutionScope = (id, name = '') => {
    const numId = Number(id || 0);
    const prevId = Number(sessionStorage.getItem(SSD_SCOPE_KEY) || 0);
    if (numId > 0) {
      sessionStorage.setItem(SSD_SCOPE_KEY, String(numId));
      const cleanName = String(name || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
      if (cleanName) {
        sessionStorage.setItem(SSD_SCOPE_NAME_KEY, cleanName);
        sessionStorage.setItem('imis_institution_name', cleanName);
      }
      window.dashboardInstitutionOverride = numId;
      window.dashboardSummaryInstitutionId = numId;
    } else {
      sessionStorage.removeItem(SSD_SCOPE_KEY);
      sessionStorage.removeItem(SSD_SCOPE_NAME_KEY);
      window.dashboardInstitutionOverride = 0;
    }
    try {
      if (numId !== prevId) {
        window.dispatchEvent(new CustomEvent('imis-ssd-institution-changed', {
          detail: { id: numId || null, name: getSsdInstitutionName() }
        }));
      }
    } catch (_) { /* ignore */ }
    ensureSsdScopeBar();
  };

  const scopeParams = () => {
    const id = getSsdInstitutionId();
    return id ? { institution_id: id } : {};
  };

  const ensureSsdScopeBar = () => {
    const top = document.getElementById('dashboardTopArea');
    if (!top) return;
    let bar = document.getElementById('imis-ssd-scope-bar');
    const instId = getSsdInstitutionId();
    const instName = getSsdInstitutionName();

    if (!isSsdUser() || !instId) {
      if (bar) bar.remove();
      return;
    }

    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'imis-ssd-scope-bar';
      bar.className = 'imis-ssd-scope-bar';
      top.insertBefore(bar, top.firstChild);
    }

    bar.innerHTML = `
      <span class="imis-ssd-scope-bar__label"><i class="fa fa-school"></i> Viewing institution:</span>
      <strong class="imis-ssd-scope-bar__name">${instName || 'Institution #' + instId}</strong>
      <span class="imis-ssd-scope-bar__hint">All dashboards below show data for this institution</span>
      <button type="button" class="imis-ssd-scope-bar__change" id="imis-ssd-scope-change">Change</button>
      <button type="button" class="imis-ssd-scope-bar__clear" id="imis-ssd-scope-clear">National view</button>
    `;

    bar.querySelector('#imis-ssd-scope-change')?.addEventListener('click', () => {
      if (typeof window.openModule === 'function') {
        void window.openModule('dashboard-enterprise');
      }
      setTimeout(() => document.getElementById('ent-inst-select')?.focus(), 300);
    });
    bar.querySelector('#imis-ssd-scope-clear')?.addEventListener('click', () => {
      setSsdInstitutionScope(0, '');
      if (window.IMIS_DASHBOARD_LOADER) void IMIS_DASHBOARD_LOADER.load();
    });
  };

  const ensureSsdPickInstitutionHint = () => {
    const top = document.getElementById('dashboardTopArea');
    if (!top) return;
    const mod = sessionStorage.getItem('imis_dashboard_module') || '';
    const nationalModules = new Set(['dashboard-enterprise', 'dashboard-moe', 'dashboard-tsc']);
    let hint = document.getElementById('imis-ssd-pick-hint');
    if (!isSsdUser() || getSsdInstitutionId() || nationalModules.has(mod)) {
      if (hint) hint.remove();
      return;
    }
    if (!hint) {
      hint = document.createElement('div');
      hint.id = 'imis-ssd-pick-hint';
      hint.className = 'imis-ssd-pick-hint';
      const scopeBar = document.getElementById('imis-ssd-scope-bar');
      if (scopeBar) top.insertBefore(hint, scopeBar.nextSibling);
      else top.insertBefore(hint, top.firstChild);
    }
    hint.innerHTML = `
      <i class="fa fa-info-circle"></i>
      <span>Select an institution on the <strong>Enterprise</strong> dashboard to view institution-specific data on Finance, HR, Institution, and other dashboards.</span>
      <button type="button" class="imis-ssd-pick-hint__btn" id="imis-ssd-pick-hint-go">Open Enterprise</button>
    `;
    hint.querySelector('#imis-ssd-pick-hint-go')?.addEventListener('click', () => {
      if (typeof window.openModule === 'function') void window.openModule('dashboard-enterprise');
    });
  };

  const GET_TIMEOUT_MS = 8000;
  const ACTIVE_BATCH_CACHE_KEY = "imis_active_batch_cache";
  const lastGoodDashboard = new Map();
  let dashboardUsedRecall = false;

  const fmtBatchRefreshedAt = (iso) => {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "";
      return d.toLocaleString("en-KE", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit", hour12: true
      });
    } catch (_) {
      return "";
    }
  };

  const cacheActiveBatch = (batch = {}) => {
    const batchNumber = String(batch.batchNumber || batch.batch_number || "").trim();
    if (!batchNumber) return null;
    const normalized = {
      batchNumber,
      session: batch.session || batch.exam_session || "",
      grade: batch.grade || "",
      refreshedAt: batch.refreshedAt || new Date().toISOString()
    };
    try {
      sessionStorage.setItem(ACTIVE_BATCH_CACHE_KEY, JSON.stringify(normalized));
    } catch (_) { /* quota */ }
    return normalized;
  };

  const getCachedActiveBatch = () => {
    const fromMarks = recallDashboard("/api/dashboard/exam/marks-entry-progress");
    if (fromMarks?.batchNumber) {
      return cacheActiveBatch({
        batchNumber: fromMarks.batchNumber,
        refreshedAt: fromMarks.refreshedAt
      });
    }
    const fromExam = recallDashboard("/api/dashboard/exam/status");
    const active = fromExam?.activeBatch;
    if (active?.batchNumber) {
      return cacheActiveBatch(active);
    }
    try {
      const raw = sessionStorage.getItem(ACTIVE_BATCH_CACHE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) { /* ignore */ }
    return null;
  };

  const applyBatchLabel = (elementOrId, opts = {}) => {
    const el = typeof elementOrId === "string" ? document.getElementById(elementOrId) : elementOrId;
    if (!el) return;
    const batch = opts.batch || getCachedActiveBatch();
    const prefix = opts.prefix || "Batch:";
    if (!batch?.batchNumber) {
      el.textContent = opts.fallback || `${prefix} —`;
      return;
    }
    let text = `${prefix} ${batch.batchNumber}`;
    if (batch.session) text += ` · ${batch.session}`;
    const refreshed = opts.refreshedAt || batch.refreshedAt;
    if (refreshed && opts.showUpdated !== false) {
      const fmt = fmtBatchRefreshedAt(refreshed);
      if (fmt) text += ` · Updated ${fmt}`;
    }
    el.textContent = text;
  };

  const rememberDashboard = (path, data) => {
    const key = httpCircuit()?.endpointPath?.(path) || String(path || "").split("?")[0];
    if (!key || data === null || data === undefined) return;
    try {
      lastGoodDashboard.set(key, { data, at: Date.now() });
      sessionStorage.setItem(`imis_dash_good:${key}`, JSON.stringify({ data, at: Date.now() }));
    } catch (_) {
      lastGoodDashboard.set(key, { data, at: Date.now() });
    }
  };

  const recallDashboard = (path) => {
    const key = httpCircuit()?.endpointPath?.(path) || String(path || "").split("?")[0];
    if (!key) return null;
    const mem = lastGoodDashboard.get(key);
    if (mem?.data !== undefined) return mem.data;
    try {
      const raw = sessionStorage.getItem(`imis_dash_good:${key}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.data !== undefined) {
        lastGoodDashboard.set(key, parsed);
        return parsed.data;
      }
    } catch (_) { /* ignore */ }
    return null;
  };

  const prepareDashboardLoad = (opts = {}) => {
    if (opts?.soft) return;
    dashboardUsedRecall = false;
    httpCircuit()?.resetDashboard?.();
  };

  const swrDashboardGet = (path, params = {}, normalizer = null) => {
    const key = httpCircuit()?.endpointPath?.(path) || String(path || "").split("?")[0];
    const hasFresh = params && (params.fresh === 1 || params.fresh === "1");
    const cached = !hasFresh ? recallDashboard(key) : null;
    const fetchFresh = () =>
      get(path, params).then((data) => (data != null && normalizer ? normalizer(data) : data));
    if (cached != null && cached !== undefined) {
      void fetchFresh();
      return Promise.resolve(normalizer ? normalizer(cached) : cached);
    }
    return fetchFresh();
  };

  const ensureDashboardRetryBanner = (rootEl, stale = false) => {
    if (!rootEl || !stale) {
      rootEl?.querySelector?.(".imis-dash-stale-banner")?.remove();
      return;
    }
    if (rootEl.querySelector(".imis-dash-stale-banner")) return;
    const banner = document.createElement("div");
    banner.className = "imis-dash-stale-banner";
    banner.style.cssText = "font-size:10px;color:#d4af37;background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.35);border-radius:4px;padding:6px 10px;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;";
    banner.innerHTML = `<span><i class="fa fa-clock-rotate-left"></i> Showing last saved dashboard figures — live refresh paused.</span><button type="button" class="imis-dash-retry-btn" style="font-size:10px;padding:2px 8px;border-radius:4px;border:1px solid rgba(212,175,55,0.5);background:#fff;cursor:pointer;">Retry now</button>`;
    banner.querySelector(".imis-dash-retry-btn")?.addEventListener("click", () => {
      prepareDashboardLoad();
      window.IMIS_HTTP?.reset?.();
      if (window.IMIS_DASHBOARD_LOADER) void window.IMIS_DASHBOARD_LOADER.load();
      else window.dispatchEvent(new CustomEvent("imis-dashboard-refresh"));
    });
    const body = rootEl.querySelector(".imis-dash-body") || rootEl;
    body.prepend(banner);
  };

  const finalizeDashboardLoading = (rootEl, opts = {}) => {
    const displayName =
      opts.displayName ||
      getInstitutionDisplayName() ||
      sessionStorage.getItem("imis_display_name") ||
      "Your Institution";
    (opts.titleIds || ["inst-name", "fin-inst-name", "hr-inst-name", "bom-inst-name", "t-name", "sup-name", "lrnr-name", "sp-name"]).forEach((id) => {
      const el = document.getElementById(id);
      if (el && /loading/i.test(String(el.textContent || ""))) {
        el.textContent = displayName;
      }
    });
    ["inst-alert-text"].forEach((id) => {
      const el = document.getElementById(id);
      if (el && /loading/i.test(String(el.textContent || ""))) {
        el.textContent = "No active alerts";
      }
    });
    const batchEl = document.getElementById("inst-exam-batch");
    if (batchEl && /loading|— \(retry/i.test(String(batchEl.textContent || ""))) {
      const cached = getCachedActiveBatch();
      if (cached) applyBatchLabel(batchEl, { batch: cached });
      else batchEl.textContent = "Batch: — (retry to reload)";
    }
    rootEl?.querySelectorAll?.(".imis-loading--busy, .imis-loading")?.forEach((el) => {
      if (/loading/i.test(String(el.textContent || ""))) {
        el.textContent = "Data temporarily unavailable — use Retry";
        el.classList.remove("imis-loading", "imis-loading--busy");
        el.classList.add("imis-v2-pending");
      }
    });
    ensureDashboardRetryBanner(rootEl, Boolean(opts.stale || dashboardUsedRecall));
  };

  const getToken = () => {
    if (typeof window.getDashboardAuthToken === 'function') {
      const t = String(window.getDashboardAuthToken() || '').trim();
      if (t) return t;
    }
    return (
      localStorage.getItem('token') ||
      localStorage.getItem('imis_token') ||
      localStorage.getItem('imis-token') ||
      ''
    );
  };

  const institutionsFromPortal = (query = '') => {
    const portalRows = window.portalContext?.institution_scope_options;
    if (!Array.isArray(portalRows) || !portalRows.length) return null;
    const items = filterInstitutionItems(portalRows.map(mapInstitutionRow), query);
    return items.length ? { items, source: 'portal' } : null;
  };

  const httpCircuit = () => (typeof window !== 'undefined' ? window.IMIS_HTTP : null);

  const isEndpointCircuitOpen = (endpoint) => {
    const c = httpCircuit();
    return c ? c.circuitOpen(endpoint) : false;
  };

  const get = async (endpoint, params = {}, options = {}) => {
    const scoped = options.skipScope ? {} : scopeParams();
    const url = new URL(endpoint, window.location.origin);
    Object.entries({ ...scoped, ...params }).forEach(([k, v]) => {
      if (v !== null && v !== undefined && v !== '') url.searchParams.set(k, v);
    });
    const pathWithQuery = `${url.pathname}${url.search}`;
    const path = url.pathname;

    if (typeof window.request === 'function') {
      try {
        const data = await window.request(pathWithQuery, {
          method: 'GET',
          timeoutMs: GET_TIMEOUT_MS
        });
        if (data !== null && data !== undefined) {
          if (path.startsWith('/api/dashboard')) rememberDashboard(path, data);
        return data;
        }
        if (path.startsWith('/api/dashboard') && !options.noRecall) {
          const cached = recallDashboard(path);
          if (cached !== null && cached !== undefined) {
            dashboardUsedRecall = true;
            return cached;
          }
        }
        return null;
      } catch (e) {
        if (path.startsWith('/api/dashboard') && !options.noRecall) {
          const cached = recallDashboard(path);
          if (cached !== null && cached !== undefined) {
            dashboardUsedRecall = true;
            return cached;
          }
        }
        return null;
      }
    }

    if (isEndpointCircuitOpen(path)) {
      if (path.startsWith('/api/dashboard') && !options.noRecall) {
        const cached = recallDashboard(path);
        if (cached !== null && cached !== undefined) {
          dashboardUsedRecall = true;
          return cached;
        }
      }
      return null;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), GET_TIMEOUT_MS);
    const c = httpCircuit();
    try {
      const headers = {
        Authorization: `Bearer ${getToken()}`,
        'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content || ''
      };
      const res = await fetch(url.toString(), {
        headers,
        credentials: 'same-origin',
        signal: controller.signal,
        cache: 'no-store'
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (c) c.recordSuccess(path);
      if (path.startsWith('/api/dashboard')) rememberDashboard(path, data);
      return data;
    } catch (e) {
      if (c && !window.IMIS_HTTP?.isTransientFailure?.(e.message || e)) {
        c.recordFailure(path, e.message || e);
      }
      if (path.startsWith('/api/dashboard') && !options.noRecall) {
        const cached = recallDashboard(path);
        if (cached !== null && cached !== undefined) {
          dashboardUsedRecall = true;
          return cached;
        }
      }
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  };

  const safe = (val, fallback = 0) => (val !== null && val !== undefined) ? val : fallback;

  const normalizeLearnerStats = (row) => {
    if (!row) return row;
    const byGrade = (row.byGrade || []).map((g) => ({
      ...g,
      count: g.count ?? g.total ?? 0,
      male: g.male ?? g.boys ?? 0,
      female: g.female ?? g.girls ?? 0
    }));
    return {
      ...row,
      male: row.male ?? row.boys ?? 0,
      female: row.female ?? row.girls ?? 0,
      duplicateAdmissionNumbers: row.duplicateAdmissionNumbers ?? 0,
      byGrade
    };
  };

  const normalizeStaffStats = (row) => {
    if (!row) return row;
    const teachers = row.totalTeachers ?? row.teachers ?? 0;
    const support = row.totalSupport ?? row.supportStaff ?? 0;
    return {
      ...row,
      totalTeachers: teachers,
      totalSupport: support,
      totalAll: row.totalAll ?? row.total ?? teachers + support,
      teacherMale: row.teacherMale ?? 0,
      teacherFemale: row.teacherFemale ?? 0,
      supportMale: row.supportMale ?? 0,
      supportFemale: row.supportFemale ?? 0,
      onLeaveToday: row.onLeaveToday ?? row.onLeave ?? 0
    };
  };

  const normalizeLearnerAttendance = (row) => {
    if (!row) return row;
    return {
      ...row,
      total: row.total ?? row.enrolled ?? row.recorded ?? 0,
      percentage: row.percentage ?? row.rate ?? row.enrollmentRate ?? 0
    };
  };

  const normalizeStaffAttendance = (row) => {
    if (!row) return row;
    if (row.present != null || row.percentage != null) return row;
    const tp = row.teachers?.present ?? 0;
    const sp = row.supportStaff?.present ?? 0;
    const tt = row.teachers?.recorded ?? 0;
    const st = row.supportStaff?.recorded ?? 0;
    const present = tp + sp;
    const total = tt + st;
    return {
      ...row,
      present,
      absent: (row.teachers?.absent ?? 0) + (row.supportStaff?.absent ?? 0),
      total,
      percentage: total ? Math.round((present / total) * 1000) / 10 : 0
    };
  };

  const normalizeAttTrend = (row) => {
    if (!row) return row;
    return {
      ...row,
      data: row.data ?? row.rate ?? row.present ?? []
    };
  };

  const normalizeFinanceSummary = (row) => {
    if (!row) return row;
    const feeExpected = row.feeExpected ?? row.expectedYear ?? row.expected ?? 0;
    const feeCollected = row.feeCollected ?? row.collectedYear ?? row.collected ?? 0;
    const feeOutstanding = row.feeOutstanding ?? row.outstanding ?? Math.max(0, feeExpected - feeCollected);
    return {
      ...row,
      feeExpected,
      feeCollected,
      feeOutstanding,
      defaulterCount: row.defaulterCount ?? row.defaulters ?? 0,
      capitationReceived: row.capitationReceived ?? row.capitation ?? 0,
      pendingProcurement: row.pendingProcurement ?? 0
    };
  };

  const normalizeExamStatus = (row) => {
    if (!row) return row;
    if (row.activeBatch && row.registrationWindow && row.marksEntryProgress?.breakdown !== undefined) return row;
    const active = row.activeBatchDetail || null;
    const candidates = row.candidates || {};
    const marks = row.marks || {};
    const windows = row.registrationWindows || {};
    const onRoll = row.registrationWindow?.learnersRegistered
      ?? candidates.registered
      ?? 0;
    return {
      ...row,
      activeBatch: active || (row.latestBatch ? {
        batchNumber: row.latestBatch.batch_number,
        session: row.latestBatch.exam_session,
        term: row.latestBatch.term,
        year: row.latestBatch.academic_year,
        grade: row.latestBatch.grade
      } : null),
      activeBatches: row.activeBatches || row.examStatusByBatch || [],
      examStatusByBatch: row.examStatusByBatch || row.activeBatches || [],
      registrationWindow: {
        open: windows.open > 0 || onRoll > 0,
        learnersRegistered: onRoll,
        learnersTotal: onRoll,
        schoolPopulation: row.schoolPopulation ?? row.learnersTotal ?? 0
      },
      entryWindow: row.entryWindow || { open: false, scheduled: false, saved: false, start: null, end: null },
      marksEntryProgress: {
        pct: marks.completionPct ?? marks.pct ?? row.marksEntryProgress?.pct ?? 0,
        entered: marks.entered ?? row.marksEntryProgress?.entered ?? 0,
        total: onRoll || (row.marksEntryProgress?.total ?? 0),
        breakdown: row.marksEntryProgress?.breakdown ?? marks.breakdown ?? []
      },
      moderationPending: row.moderationPending ?? 0,
      moderationLabel: row.moderationLabel ?? row.moderation?.label ?? '',
      previousBatch: row.previousBatch ?? null,
      moderation: row.moderation ?? null
    };
  };

  const normalizeExamPerformance = (row) => {
    if (!row) return row;
    const schoolMean = row.schoolMean ?? row.examMean ?? row.academicMean ?? 0;
    let byGrade = row.byGrade;
    if (!Array.isArray(byGrade) || !byGrade.length) {
      byGrade = (row.bySubject || []).map((s) => ({
        grade: s.label || s.grade || 'General',
        mean: s.value ?? s.mean ?? 0
      }));
    }
    byGrade = byGrade.map((g) => ({
      ...g,
      grade: g.grade || g.label || '—',
      mean: g.mean ?? g.value ?? 0
    }));
    return { ...row, schoolMean, byGrade, lastExam: row.lastExam || { schoolMean, byGrade }, currentExam: row.currentExam || null };
  };

  // ─── LEARNER submodule ────────────────────────────────────
  // Source: Learners Registration & Admission module

  const getLearnerStats = (opts = {}) =>
    withDemo('learners', async () => {
      const params = opts?.fresh ? { fresh: 1 } : {};
      return swrDashboardGet('/api/dashboard/learners/stats', params, normalizeLearnerStats);
    });

  const getLearnerAttendanceToday = () =>
    withDemo('learnerAtt', async () =>
      swrDashboardGet('/api/dashboard/attendance/learners/today', {}, normalizeLearnerAttendance));

  const getLearnerAttendanceTrend = (weeks = 8) =>
    withDemo('attTrend', async () =>
      swrDashboardGet('/api/dashboard/attendance/learners/trend', { weeks }, normalizeAttTrend));

  const getStaffStats = () =>
    withDemo('staffStats', async () =>
      swrDashboardGet('/api/dashboard/staff/stats', {}, normalizeStaffStats));

  const getStaffAttendanceToday = () =>
    withDemo('staffToday', async () =>
      swrDashboardGet('/api/dashboard/attendance/staff/today', {}, normalizeStaffAttendance));

  const getStaffAttendanceTrend = (weeks = 8) =>
    get('/api/dashboard/attendance/staff/trend', { days: weeks });

  const parseEntryWindowMs = (value) => {
    if (value == null || value === '') return NaN;
    const s = String(value).trim();
    const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/);
    if (m) return new Date(`${m[1]}T${m[2]}:${m[3]}:00+03:00`).getTime();
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? NaN : d.getTime();
  };

  const isEntryWindowCurrentlyOpen = (entryWindow = {}) => {
    const ew = entryWindow || {};
    if (ew.active === false || ew.window_active === false) return false;
    const now = Date.now();
    const startMs = parseEntryWindowMs(ew.start);
    const endMs = parseEntryWindowMs(ew.end);
    if (Number.isFinite(endMs) && now > endMs) return false;
    if (Number.isFinite(startMs) && now < startMs) return false;
    if (ew.active === true || ew.window_active === true) {
      return Number.isFinite(startMs) && Number.isFinite(endMs) && startMs <= now && endMs >= now;
    }
    if (Number.isFinite(startMs) && Number.isFinite(endMs)) {
      return startMs <= now && endMs >= now;
    }
    return Boolean(ew.open);
  };

  const isEntryWindowScheduled = (entryWindow = {}) => {
    const ew = entryWindow || {};
    if (isEntryWindowCurrentlyOpen(ew)) return false;
    if (ew.active === false || ew.window_active === false) return false;
    const now = Date.now();
    const startMs = parseEntryWindowMs(ew.start);
    const endMs = parseEntryWindowMs(ew.end);
    return (ew.active === true || ew.window_active === true)
      && Number.isFinite(startMs) && Number.isFinite(endMs) && now < startMs && endMs >= now;
  };

  const isEntryWindowClosed = (entryWindow = {}) => {
    const ew = entryWindow || {};
    if (isEntryWindowCurrentlyOpen(ew) || isEntryWindowScheduled(ew)) return false;
    const endMs = parseEntryWindowMs(ew.end);
    if (Number.isFinite(endMs) && Date.now() > endMs) return true;
    return Boolean(ew.end && !ew.open && !ew.scheduled);
  };

  const mergeLiveEntryWindowFromBanner = (examStatus, bannerData) => {
    if (!examStatus) return examStatus;
    const ew = { ...(examStatus.entryWindow || {}) };
    const activeBatchNo = examStatus.activeBatch?.batchNumber || "";
    try {
      const data = bannerData || {};
      const items = Array.isArray(data?.items) ? data.items : [];
      const scopedItems = activeBatchNo
        ? items.filter((item) => !item.batch_number || item.batch_number === "—" || item.batch_number === activeBatchNo)
        : items;
      const openItem = scopedItems.find((item) => item.status === "open" && item.window_open !== false);
      const scheduledItem = scopedItems.find((item) => item.status === "scheduled");
      if (openItem) {
        ew.start = openItem.entry_start || ew.start || null;
        ew.end = openItem.entry_end || ew.end || null;
        ew.batchNumber = openItem.batch_number || ew.batchNumber || null;
        ew.active = openItem.window_active !== false;
        ew.window_active = openItem.window_active !== false;
      } else if (scheduledItem) {
        ew.start = scheduledItem.entry_start || ew.start || null;
        ew.end = scheduledItem.entry_end || ew.end || null;
        ew.batchNumber = scheduledItem.batch_number || ew.batchNumber || null;
        ew.active = scheduledItem.window_active !== false;
        ew.window_active = scheduledItem.window_active !== false;
      }
      ew.open = isEntryWindowCurrentlyOpen(ew);
      ew.scheduled = isEntryWindowScheduled(ew);
      ew.saved = Boolean((data?.saved || []).length) && !ew.open && !ew.scheduled;
    } catch (_) {
      ew.open = isEntryWindowCurrentlyOpen(ew);
      ew.scheduled = isEntryWindowScheduled(ew);
    }
    examStatus.entryWindow = ew;
    return examStatus;
  };

  const mergeLiveEntryWindow = async (examStatus, opts = {}) => {
    if (!examStatus) return examStatus;
    try {
      const data = await get('/api/exam-engine/workflow/entry-auth/active-banner', opts?.fresh ? { fresh: 1, _: Date.now() } : {});
      return mergeLiveEntryWindowFromBanner(examStatus, data);
    } catch (_) {
      return mergeLiveEntryWindowFromBanner(examStatus, null);
    }
  };

  const getExamStatus = (opts = {}) =>
    withDemo('examStatus', async () => {
      const params = opts?.fresh ? { fresh: 1, _: Date.now() } : {};
      const bannerParams = opts?.fresh ? { fresh: 1, _: Date.now() } : {};
      const [statusRes, bannerRes] = await Promise.allSettled([
        swrDashboardGet('/api/dashboard/exam/status', params, normalizeExamStatus),
        get('/api/exam-engine/workflow/entry-auth/active-banner', bannerParams)
      ]);
      const normalized = statusRes.status === 'fulfilled' ? statusRes.value : null;
      const banner = bannerRes.status === 'fulfilled' ? bannerRes.value : null;
      return mergeLiveEntryWindowFromBanner(normalized, banner);
    });

  const getExamPerformance = (opts = {}) =>
    withDemo('performance', async () => {
      const params = opts?.fresh ? { fresh: 1 } : {};
      return swrDashboardGet('/api/dashboard/exam/performance', params, normalizeExamPerformance);
    });

  const getMarksEntryProgress = (opts = {}) => {
    const params = opts?.fresh ? { fresh: 1 } : {};
    return swrDashboardGet('/api/dashboard/exam/marks-entry-progress', params);
  };

  const invalidateDashboardCache = () => {
    try {
      window.dispatchEvent(new CustomEvent('imis-dashboard-refresh', { detail: { source: 'cache-invalidate' } }));
    } catch (_) { /* optional */ }
  };

  const getFinanceSummary = () =>
    withDemo('finance', async () =>
      swrDashboardGet('/api/dashboard/finance/summary', {}, normalizeFinanceSummary));

  const getFinanceTrend = () =>
    get('/api/dashboard/finance/trend');
  // Returns weekly/monthly collection totals for Chart.js

  // ─── ADMISSIONS submodule ─────────────────────────────────
  // Source: Admission Requests Hub

  const getAdmissionAlerts = () =>
    swrDashboardGet('/api/dashboard/admissions/alerts', {}, normalizeAdmissions);
  // Returns:
  // { pendingApplications, pendingApprovals, newThisWeek }

  // ─── HR submodule ─────────────────────────────────────────
  // Source: HR Staff Hub, Leave & Time Off, HR Vacancies

  const getHRSummary = () =>
    swrDashboardGet('/api/dashboard/hr/summary', {}, normalizeHRSummary);

  const getOperationsSummary = () =>
    swrDashboardGet('/api/dashboard/institution/operations', {});
  // Returns:
  // { staffByCategory, leaveActive, leavePending,
  //   vacanciesOpen, disciplineCases, cpdevents,
  //   recruitmentPipeline: [{vacancy, stage}] }

  // ─── LESSON / TIMETABLE submodule ─────────────────────────
  // Source: Lesson Allocation and Timetable module

  const teacherStaffName = () => {
    try {
      return sessionStorage.getItem('imis_display_name')
        || window.portalContext?.full_name
        || '';
    } catch (_) {
      return window.portalContext?.full_name || '';
    }
  };

  const normalizeTeacherTimetableToday = (row) => {
    if (!row) return { lessons: [], classesTaught: 0 };
    const lessons = (row.lessons || row.items || []).map((l) => ({
      ...l,
      la: l.la || l.learningArea,
      startTime: l.startTime || l.start_time,
      endTime: l.endTime || l.end_time
    }));
    return {
      ...row,
      lessons,
      classesTaught: row.classesTaught ?? new Set(lessons.map((l) => `${l.grade}|${l.stream || ''}`)).size
    };
  };

  const normalizeTeacherClassMeans = (row) => {
    if (!row) return { classes: [] };
    const classes = (row.classes || row.items || []).map((c) => ({
      grade: c.grade,
      stream: c.stream,
      la: c.la || c.learningArea || 'All subjects',
      mean: Number(c.mean ?? c.meanScore ?? 0),
      schoolMean: Number(c.schoolMean ?? c.mean ?? c.meanScore ?? 0),
      entryDue: Boolean(c.entryDue)
    }));
    return { ...row, classes };
  };

  const getTeacherTimetableToday = () =>
    withDemo('teacherTimetable', async () =>
      normalizeTeacherTimetableToday(await get('/api/dashboard/timetable/today', { staffName: teacherStaffName() })));

  const getLessonCoverage = () =>
    withDemo('lessonCoverage', async () =>
      get('/api/dashboard/timetable/coverage', { staffName: teacherStaffName() }));

  const getTeacherClassMeans = () =>
    withDemo('teacherClassMeans', async () =>
      normalizeTeacherClassMeans(await get('/api/dashboard/exam/class-means', { staffName: teacherStaffName() })));

  const getTeacherOverview = () =>
    withDemo('teacherOverview', async () => get('/api/dashboard/teacher/overview'));

  const getTeacherExtras = () =>
    get('/api/dashboard/teacher/extras', { staffName: teacherStaffName() });

  // ─── PARENT portal ────────────────────────────────────────
  // Source: Learners Registration, Marks, Attendance, Finance, Misconduct

  const getLinkedLearners = async () => {
    const res = await get('/api/dashboard/parent/learners');
    if (Array.isArray(res)) return res;
    if (res?.learners) return res.learners;
    return [];
  };
  // Returns array of learner objects (scoped to authenticated parent)

  const getLearnerFullReport = (learnerId) =>
    get('/api/dashboard/parent/learner-report', { learner_id: learnerId });
  // Returns:
  // { name, grade, stream, admissionNo, photo,
  //   attendance: { termPct, presentDays, absentDays },
  //   lastExam: { mean, rank, classSize, subjects: [{la, score, grade}] },
  //   feeBalance, disciplineCases: [{date, offence, status}],
  //   assignments: [{title, subject, due}] }

  // ─── TSC (national teacher view) ─────────────────────────
  // Source: Users Profile / TSC national view (multi-institution)

  const getTSCStats = (params = {}) =>
    get('/api/tsc/dashboard/stats', params, { skipScope: true });

  const getTSCAttendanceByType = (params = {}) =>
    get('/api/tsc/dashboard/attendance-by-type', params, { skipScope: true });

  const getTSCLessonCoverage = (params = {}) =>
    get('/api/tsc/dashboard/lesson-coverage', params, { skipScope: true });

  const getTSCEnrollment = (params = {}) =>
    get('/api/tsc/dashboard/enrollment', params, { skipScope: true });

  const getTSCExamPerformance = (params = {}) =>
    get('/api/tsc/dashboard/exam-performance', params, { skipScope: true });

  const getTSCLeave = (params = {}) =>
    get('/api/tsc/dashboard/leave', params, { skipScope: true });

  const getTSCLaRatio = (params = {}) =>
    get('/api/tsc/dashboard/la-ratio', params, { skipScope: true });

  const getTSCTeachers = (params = {}) =>
    get('/api/tsc/dashboard/teachers', params, { skipScope: true });

  const getTSCTeacherDetail = (teacherId) =>
    get('/api/tsc/dashboard/teacher-detail', { teacher_id: teacherId }, { skipScope: true });

  const getTSCEstablishment = (params = {}) =>
    get('/api/tsc/dashboard/establishment', params, { skipScope: true });

  const patchTSCTeacherGender = (teacherId, gender) =>
    fetch('/api/tsc/dashboard/teacher-gender', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ teacher_id: teacherId, gender })
    }).then((r) => r.json());

  // ─── MoE (national learner view) ─────────────────────────

  const getMoEStats = (params = {}) =>
    get('/api/moe/dashboard/stats', params, { skipScope: true });

  const getMoEEnrollmentByLevel = (params = {}) =>
    get('/api/moe/dashboard/enrollment', params, { skipScope: true });

  const getMoEPerformanceByCounty = (params = {}) =>
    get('/api/moe/dashboard/performance-county', params, { skipScope: true });

  const getMoEBomCompliance = (params = {}) =>
    get('/api/moe/dashboard/bom-compliance', params, { skipScope: true });

  const getMoEAttendanceGrid = (params = {}) =>
    get('/api/moe/dashboard/attendance-grid', params, { skipScope: true });

  const getTSCStaffClockRegister = (params = {}) =>
    get('/api/tsc/dashboard/staff-clock-register', params, { skipScope: true });

  const getMoEDiscipline = (params = {}) =>
    get('/api/moe/dashboard/discipline', params, { skipScope: true });

  const getMoEAssets = (params = {}) =>
    get('/api/moe/dashboard/assets', params, { skipScope: true });

  const getMoEFinanceRecords = (params = {}) =>
    get('/api/moe/dashboard/finance-records', params, { skipScope: true });

  const getMoEExamPerformance = (params = {}) =>
    get('/api/moe/dashboard/exam-performance', params, { skipScope: true });

  // ─── ENTERPRISE (SSD multi-institution) ───────────────────

  const getEnterpriseStats = () =>
    get('/api/enterprise/dashboard/stats', {}, { skipScope: true });

  const getInstitutionList = async (query = '') => {
    const portalHit = institutionsFromPortal(query);
    try {
      const cached = sessionStorage.getItem('imis_institution_options');
      if (!portalHit && cached) {
        const rows = JSON.parse(cached);
        if (Array.isArray(rows) && rows.length) {
          const items = filterInstitutionItems(rows.map(mapInstitutionRow), query);
          if (items.length) return { items, source: 'session' };
        }
      }
    } catch (_) { /* ignore */ }

    if (portalHit && !query) {
      void get('/api/enterprise/institutions', { q: query, limit: 200 }, { skipScope: true }).then((result) => {
        if (result?.items?.length) {
          window.dispatchEvent(new CustomEvent('imis-institution-list-refreshed', { detail: result }));
        }
      });
      return portalHit;
    }

    const result = await get('/api/enterprise/institutions', { q: query, limit: 200 }, { skipScope: true });
    if (result?.items?.length) return result;

    if (portalHit) return portalHit;

    const registry = await get('/api/system/registry', {}, { skipScope: true });
    const rows = Array.isArray(registry?.institutions) ? registry.institutions : [];
    if (rows.length) {
      const items = filterInstitutionItems(rows.map(mapInstitutionRow), query);
      if (items.length) return { items, source: 'registry' };
    }
    return result || portalHit || { items: [] };
  };

  const MARKS_ENTRY_LEADERSHIP_ROLES = new Set([
    'HEAD_OF_INSTITUTION', 'HEAD_OF_INSTITUTION_2', 'DEPUTY_HEAD_OF_INSTITUTION',
    'DEPUTY_PRINCIPAL', 'DIRECTOR_OF_STUDIES', 'ADMIN'
  ]);

  const escHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const normalizeDashboardRole = (raw = '') => {
    const base = String(raw || '').trim().toUpperCase().replace(/[\s/]+/g, '_');
    if (!base) return '';
    if (base.includes('HEAD_OF_INSTITUTION_2') || base.includes('HOI_2') || base.includes('HOI2')) {
      return 'HEAD_OF_INSTITUTION_2';
    }
    if (base.includes('DEPUTY') && (base.includes('HOI') || base.includes('PRINCIPAL'))) {
      return 'DEPUTY_HEAD_OF_INSTITUTION';
    }
    if (base.includes('DIRECTOR') && base.includes('STUD')) return 'DIRECTOR_OF_STUDIES';
    if (base.includes('HEAD_OF_INSTITUTION') || base === 'HOI' || base === 'PRINCIPAL') {
      return 'HEAD_OF_INSTITUTION';
    }
    return base;
  };

  const resolveDashboardPortalRole = () => {
    const pc = typeof window !== 'undefined' ? (window.portalContext || {}) : {};
    let role = pc.role || pc.userRole || pc.portalRole || '';
    try {
      role = role || sessionStorage.getItem('imis_role') || localStorage.getItem('imis_role') || '';
    } catch (_) { /* ignore */ }
    return normalizeDashboardRole(role);
  };

  const isMarksEntryLeadershipUser = () => MARKS_ENTRY_LEADERSHIP_ROLES.has(resolveDashboardPortalRole());

  const MARKS_ENTRY_ROLE_LABELS = Object.freeze({
    HEAD_OF_INSTITUTION: 'Principal/HOI',
    HEAD_OF_INSTITUTION_2: 'Principal/HOI 2',
    DEPUTY_HEAD_OF_INSTITUTION: 'Deputy Principal/HOI',
    DEPUTY_PRINCIPAL: 'Deputy Principal/HOI',
    DIRECTOR_OF_STUDIES: 'Director of Study',
    ADMIN: 'Principal/HOI'
  });

  const resolveMarksEntryLeadershipRoleLabel = () => {
    const role = resolveDashboardPortalRole();
    if (typeof window !== 'undefined' && typeof window.formatRoleForDisplay === 'function') {
      const fromDashboard = String(window.formatRoleForDisplay(role) || '').trim();
      if (fromDashboard) return fromDashboard.replace(/\s+\/\s+/g, '/');
    }
    return MARKS_ENTRY_ROLE_LABELS[role] || 'school leadership officer';
  };

  const formatEntryClose = (iso) => {
    if (!iso) return null;
    const s = String(iso).trim();
    const naive = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/);
    const d = naive
      ? new Date(`${naive[1]}T${naive[2]}:${naive[3]}:00+03:00`)
      : new Date(s);
    if (Number.isNaN(d.getTime()) || d.getFullYear() < 2000) return null;
    const datePart = d.toLocaleDateString('en-KE', {
      timeZone: 'Africa/Nairobi',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
    const timePart = d.toLocaleTimeString('en-KE', {
      timeZone: 'Africa/Nairobi',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
    return `${datePart} · ${timePart}`;
  };

  const formatMarksEntryClosedMessage = (entryWindow = {}, opts = {}) => {
    const endTxt = formatEntryClose(entryWindow.end) || entryWindow.end || '—';
    const privileged = opts.privileged ?? isMarksEntryLeadershipUser();
    if (privileged) {
      const roleLabel = resolveMarksEntryLeadershipRoleLabel();
      return `The marks entry window closed at ${endTxt} EAT. Based on your portal role as the ${roleLabel}, you may still enter, edit, and save marks in the Examination module while the window remains closed. All other users are no longer permitted to enter marks and must consult the Principal/HOI or Deputy Principal/HOI for further entry or a window extension.`;
    }
    return `Marks entry window has closed as at ${endTxt}. For further entry, consult the Principal/HOI or Deputy Principal/HOI.`;
  };

  const renderMarksEntryClosedAlertHtml = (entryWindow = {}) => {
    const privileged = isMarksEntryLeadershipUser();
    const title = privileged ? 'Marks entry window closed' : 'Marks entry window has closed';
    const body = formatMarksEntryClosedMessage(entryWindow, { privileged });
    return `<span class="imis-entry-closed-text"><i class="fa fa-door-closed" aria-hidden="true"></i> <strong>${escHtml(title)}</strong> — ${escHtml(body)}</span>`;
  };

  const renderMarksEntryOpenAlertHtml = (entryWindow = {}) => {
    const msg = formatMarksEntryAlert(entryWindow);
    if (!msg) return '';
    return `<span class="imis-exam-entry-open-banner"><i class="fa fa-bolt" aria-hidden="true"></i> ${escHtml(msg)}</span>`;
  };

  const formatMarksEntryAlert = (entryWindow = {}) => {
    const ew = entryWindow || {};
    if (isEntryWindowCurrentlyOpen(ew)) {
      const closeTxt = formatEntryClose(ew.end);
      const batchTxt = ew.batchNumber ? ` · ${ew.batchNumber}` : "";
      return closeTxt
        ? `Marks entry is open${batchTxt} — closes ${closeTxt} EAT`
        : `Marks entry is open${batchTxt || " — active batch"}`;
    }
    if (isEntryWindowScheduled(ew)) {
      const startTxt = formatEntryClose(ew.start) || ew.start;
      const endTxt = formatEntryClose(ew.end) || ew.end || '';
      const batchTxt = ew.batchNumber ? ` · ${ew.batchNumber}` : "";
      return endTxt
        ? `Marks entry scheduled${batchTxt} — opens ${startTxt}, closes ${endTxt} EAT`
        : `Marks entry scheduled${batchTxt} — opens ${startTxt} EAT`;
    }
    if (ew.saved || (ew.start && ew.end && ew.active === false)) {
      const endTxt = formatEntryClose(ew.end) || ew.end;
      return endTxt
        ? `Marks entry window saved — not yet opened (closes ${endTxt} EAT when opened)`
        : "Marks entry window saved — open it from Marks Entry to allow teachers to enter marks.";
    }
    if (isEntryWindowClosed(ew)) {
      return formatMarksEntryClosedMessage(ew);
    }
    if (ew.end) {
      const endTxt = formatEntryClose(ew.end) || ew.end;
      return `Marks entry window is scheduled — closes ${endTxt}`;
    }
    return '';
  };

  const formatDashboardDateTime = (date = new Date()) => {
    const datePart = date.toLocaleDateString('en-KE', {
      timeZone: 'Africa/Nairobi',
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
    const timePart = date.toLocaleTimeString('en-KE', {
      timeZone: 'Africa/Nairobi',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    return `${datePart}   ${timePart}`;
  };

  const normalizeHRSummary = (row) => {
    if (!row) return row;
    return {
      ...row,
      leavePending: row.leavePending ?? row.pendingLeave ?? 0,
      disciplineCases: row.disciplineCases ?? row.disciplinePending ?? 0,
      vacanciesOpen: row.vacanciesOpen ?? row.openVacancies ?? 0,
      staffDueAppraisal: row.staffDueAppraisal ?? row.pendingAppraisals ?? 0
    };
  };

  const normalizeAdmissions = (row) => {
    if (!row) return row;
    return {
      ...row,
      approvedApplications: row.approvedApplications ?? 0,
      rejectedApplications: row.rejectedApplications ?? 0,
      availableCapacity: row.availableCapacity ?? 0
    };
  };

  const clockTimers = {};

  const startDashboardClock = (elementId) => {
    const el = document.getElementById(elementId);
    if (!el) return null;
    if (clockTimers[elementId]) clearInterval(clockTimers[elementId]);
    const tick = () => { el.textContent = formatDashboardDateTime(new Date()); };
    tick();
    clockTimers[elementId] = window.setInterval(tick, 1000);
    return clockTimers[elementId];
  };

  const getSystemHealth = () =>
    get('/api/enterprise/system-health', {}, { skipScope: true });

  const getInstitutionDrilldown = (institutionId) =>
    get('/api/enterprise/institution-drilldown', { institution_id: institutionId }, { skipScope: true });

  // ─── BoM portal ───────────────────────────────────────────

  const getBomSummary = () =>
    get('/api/dashboard/bom/summary');
  // Returns performance overview, financial governance, infrastructure,
  // meeting schedule, pending resolutions

  // ─── SERVICE PROVIDER portal ──────────────────────────────

  const getSPDashboard = () =>
    get('/api/dashboard/service-provider/summary');
  // Returns contracts, open requests, payment history, prequalification

  // ─── ANNOUNCEMENTS ────────────────────────────────────────

  const getAnnouncements = (limit = 5) =>
    withDemo('announcements', async () => get('/api/dashboard/announcements', { limit }));

  const getLearnerAssignmentsDue = () =>
    get('/api/dashboard/learner/assignments-due');

  const getCockpit = (scope = 'institution', params = {}) =>
    get('/api/dashboard/cockpit', { scope, ...params });

  const getRiskScores = (params = {}) =>
    get('/api/dashboard/risk-scores', params);

  const getEnterprisePriorities = () =>
    get('/api/enterprise/priorities', {}, { skipScope: true });

  const getEnterprisePendingApprovals = () =>
    get('/api/enterprise/pending-approvals', {}, { skipScope: true });

  const getEnterprisePendingUsers = () =>
    get('/api/enterprise/pending-users', {}, { skipScope: true });

  const getEnterpriseBillingActions = () =>
    get('/api/enterprise/billing-actions', {}, { skipScope: true });

  const getEnterpriseSupportTickets = () =>
    get('/api/enterprise/support-tickets', {}, { skipScope: true });

  const getEnterpriseRecoveryRequests = () =>
    get('/api/enterprise/recovery-requests', {}, { skipScope: true });

  const getEnterpriseSecuritySummary = () =>
    get('/api/enterprise/security-summary', {}, { skipScope: true });

  const getEnterpriseNationalAnalytics = () =>
    get('/api/enterprise/national-analytics', {}, { skipScope: true });

  const getAiPredictions = (role = 'institution') =>
    get(`/api/ai/predictions/${role}`, {}, { skipScope: true });

  const resetDemoMode = () => {
    demoModeActive = false;
  };

  // ─── PUBLIC EXPORTS ───────────────────────────────────────

  return {
    safe,
    showDemoBanner,
    resetDemoMode,
    isDemoMode: () => demoModeActive,
    getLearnerStats,
    getLearnerAttendanceToday,
    getLearnerAttendanceTrend,
    getStaffStats,
    getStaffAttendanceToday,
    getStaffAttendanceTrend,
    getExamStatus,
    getExamPerformance,
    getMarksEntryProgress,
    invalidateDashboardCache,
    getFinanceSummary,
    getFinanceTrend,
    getAdmissionAlerts,
    getHRSummary,
    getOperationsSummary,
    formatEntryClose,
    parseEntryWindowMs,
    isEntryWindowCurrentlyOpen,
    isEntryWindowScheduled,
    isEntryWindowClosed,
    formatMarksEntryAlert,
    formatMarksEntryClosedMessage,
    renderMarksEntryClosedAlertHtml,
    renderMarksEntryOpenAlertHtml,
    isMarksEntryLeadershipUser,
    resolveMarksEntryLeadershipRoleLabel,
    getTeacherTimetableToday,
    getLessonCoverage,
    getTeacherClassMeans,
    getTeacherOverview,
    getTeacherExtras,
    getLinkedLearners,
    getLearnerFullReport,
    getTSCStats,
    getTSCAttendanceByType,
    getTSCLessonCoverage,
    getTSCEnrollment,
    getTSCExamPerformance,
    getTSCLeave,
    getTSCLaRatio,
    getTSCTeachers,
    getTSCTeacherDetail,
    getTSCEstablishment,
    patchTSCTeacherGender,
    getMoEStats,
    getMoEEnrollmentByLevel,
    getMoEPerformanceByCounty,
    getMoEBomCompliance,
    getMoEAttendanceGrid,
    getTSCStaffClockRegister,
    getMoEDiscipline,
    getMoEAssets,
    getMoEFinanceRecords,
    getMoEExamPerformance,
    getEnterpriseStats,
    getInstitutionList,
    getSystemHealth,
    getInstitutionDrilldown,
    getBomSummary,
    getSPDashboard,
    getAnnouncements,
    getLearnerAssignmentsDue,
    formatDashboardDateTime,
    startDashboardClock,
    getCockpit,
    getRiskScores,
    getEnterprisePriorities,
    getEnterprisePendingApprovals,
    getEnterprisePendingUsers,
    getEnterpriseBillingActions,
    getEnterpriseSupportTickets,
    getEnterpriseRecoveryRequests,
    getEnterpriseSecuritySummary,
    getEnterpriseNationalAnalytics,
    getAiPredictions,
    isSsdUser,
    getSsdInstitutionId,
    getDashboardInstitutionId,
    resolveInstitutionLevelLabel,
    getSsdInstitutionName,
    getInstitutionDisplayName,
    setSsdInstitutionScope,
    ensureSsdScopeBar,
    ensureSsdPickInstitutionHint,
    isEndpointCircuitOpen,
    prepareDashboardLoad,
    finalizeDashboardLoading,
    rememberDashboard,
    recallDashboard,
    dashboardUsedRecall: () => dashboardUsedRecall,
    cacheActiveBatch,
    getCachedActiveBatch,
    applyBatchLabel,
    fmtBatchRefreshedAt
  };

})();

if (typeof window !== 'undefined') window.IMIS_DATA = IMIS_DATA;
