/**
 * IMIS Dashboard V2 — shared UI components (spec v2.0 Part 1 & 15)
 */
const IMIS_V2 = (() => {
  const resolveBuild = () => (typeof window !== "undefined" && window.CLIENT_UI_BUNDLE_ID)
    ? window.CLIENT_UI_BUNDLE_ID
    : "rev601-aa-full-sync";
  const BUILD = resolveBuild();

  /** Shown when a widget has no API data yet — tells user which module to use */
  const pendingData = (moduleName, label) =>
    `<div class="imis-v2-pending"><i class="fa fa-database" aria-hidden="true"></i> <strong>${label}</strong> — Data not yet available. Record or upload via <em>${moduleName}</em>.</div>`;

  const setHtml = (id, html) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  };

  /** Defer Chart.js draws until canvas is painted in the DOM (retries if needed) */
  const scheduleCharts = (fn, attempt = 0) => {
    const delay = attempt === 0 ? 120 : 250;
    requestAnimationFrame(() => {
      setTimeout(() => {
        if (typeof Chart === 'undefined' || !window.IMIS_CHARTS) {
          if (attempt < 4) scheduleCharts(fn, attempt + 1);
          return;
        }
        try {
          fn();
        } catch (e) {
          console.warn('[IMIS_V2] chart draw failed:', e);
          if (attempt < 4) scheduleCharts(fn, attempt + 1);
        }
      }, delay);
    });
  };

  const renderMetricGrid = (items) => items.map(([label, value, mod]) => {
    const isPending = value == null || value === '—' || value === 'pending';
    if (isPending && mod) return pendingData(mod, label);
    return statRow(label, value ?? '—', typeof value === 'string' && value.includes('KES') ? '#f5d060' : '#ffffff');
  }).join('');

  const PORTALS = {
    enterprise: { bg: '#050810', header: '#030608', card: '#0a1020', accent: '#f5d060', accentRaw: '#d4af37' },
    institution: { bg: '#0f3860', header: '#0a2645', card: '#1a4a7a', accent: '#f5d060', accentRaw: '#d4af37' },
    teacher: { bg: '#0d3040', header: '#082030', card: '#1a4d5c', accent: '#5de8d8', accentRaw: '#40c9a2' },
    tsc: { bg: '#1a2744', header: '#0f1a30', card: '#243050', accent: '#ffbb45', accentRaw: '#ffa500' },
    moe: { bg: '#1c2340', header: '#111830', card: '#283060', accent: '#5de8d8', accentRaw: '#4ecdc4' },
    finance: { bg: '#0f1f0a', header: '#0a1508', card: '#1e3318', accent: '#6ee89a', accentRaw: '#5db87a' },
    hr: { bg: '#1f0f2e', header: '#140820', card: '#3a1f50', accent: '#d4a8ff', accentRaw: '#c77dff' },
    bom: { bg: '#1a1a2e', header: '#2c3e50', card: '#252545', accent: '#74b9ff', accentRaw: '#74b9ff' },
    learner: { bg: '#0a1525', header: '#060e18', card: '#1a2e50', accent: '#4fc3f7', accentRaw: '#4fc3f7' },
    parent: { bg: '#1a5276', header: '#0f3860', card: '#1a4a7a', accent: '#f9e07a', accentRaw: '#f9e07a' },
    sp: { bg: '#10141f', header: '#0a0e16', card: '#1e2438', accent: '#ffbb45', accentRaw: '#ffa500' },
    support: { bg: '#0f1f15', header: '#0a150f', card: '#1e3525', accent: '#55efc4', accentRaw: '#55efc4' }
  };

  const BORDER = {
    gold: '#d4af37', green: '#22c55e', red: '#ef4444', blue: '#3b82f6',
    amber: '#f59e0b', teal: '#14b8a6', purple: '#8b5cf6', orange: '#f97316', pink: '#e07b8a'
  };

  const navigateTo = (moduleId) => {
    if (typeof window.openModule === 'function') void window.openModule(moduleId);
  };

  const setKPI = (id, value, sub, trend, trendUp) => {
    const el = document.getElementById(id);
    const subEl = document.getElementById(`${id}-sub`);
    const trendEl = document.getElementById(`${id}-trend`);
    if (el) el.textContent = value ?? '—';
    if (subEl && sub != null) subEl.textContent = sub;
    if (trendEl && trend) {
      trendEl.innerHTML = `<span style="color:${trendUp ? '#6ee89a' : '#ff7070'}">${trendUp ? '↑' : '↓'} ${trend}</span>`;
    }
  };

  const statRow = (label, value, valueColour = '#ffffff', icon = null) => `
    <div class="imis-stat-row">
      <span class="stat-label">${icon ? `<i class="fa ${icon}" aria-hidden="true"></i> ` : ''}${label}</span>
      <span class="stat-value" style="color:${valueColour};">${value}</span>
    </div>`;

  const progressBar = (value, max = 100, colour = null) => {
    const pct = Math.min(100, Math.round((Number(value) / Number(max || 100)) * 100));
    const barColor = colour || (pct >= 80 ? '#22c55e' : pct >= 60 ? '#f59e0b' : '#ef4444');
    return `<div class="imis-v2-progress">
      <div class="imis-v2-progress__track"><div class="imis-v2-progress__fill" style="width:${pct}%;background:${barColor};"></div></div>
      <span class="imis-v2-progress__pct">${pct}%</span>
    </div>`;
  };

  const kpiCard = ({ id, label, shortLabel, icon, border, bg, module, value = '—' }) => {
    const display = shortLabel || label;
    const tip = shortLabel ? ` title="${String(label).replace(/"/g, '&quot;')}"` : '';
    return `
    <div class="imis-kpi imis-v2-kpi" style="background:${bg};border-left:3px solid ${border};"
      data-module="${module || ''}" role="button" tabindex="0">
      <div class="imis-v2-kpi__label"${tip}><i class="fa ${icon}" style="color:${border};" aria-hidden="true"></i> ${display}</div>
      <div class="imis-kpi-value imis-v2-kpi__value" id="${id}">${value}</div>
      <div class="imis-kpi-sub imis-v2-kpi__sub" id="${id}-sub">—</div>
      <div class="imis-v2-kpi__trend" id="${id}-trend"></div>
    </div>`;
  };

  const renderClock = (id = 'portal-clock') => `
    <div id="${id}" class="imis-v2-clock" aria-live="polite">00:00:00</div>`;

  const startClock = (elementId = 'portal-clock') => {
    const el = document.getElementById(elementId);
    if (!el) return null;
    if (window.IMIS_DATA?.startDashboardClock) {
      try {
        return window.IMIS_DATA.startDashboardClock(elementId);
      } catch (_) { /* fall through to local tick */ }
    }
    const tick = () => {
      el.textContent = new Date().toLocaleTimeString('en-KE', {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
      });
    };
    tick();
    return window.setInterval(tick, 1000);
  };

  let globalClockTimer = null;
  const startAllClocks = () => {
    document.querySelectorAll('.imis-v2-clock').forEach((el) => {
      if (el.id) startClock(el.id);
    });
    if (globalClockTimer) return;
    globalClockTimer = window.setInterval(() => {
      document.querySelectorAll('.imis-v2-clock').forEach((el) => {
        if (el.textContent === '00:00:00' || !el.dataset.imisClockLive) {
          el.textContent = new Date().toLocaleTimeString('en-KE', {
            hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
          });
          el.dataset.imisClockLive = '1';
        }
      });
    }, 1000);
  };

  const renderSearchBar = (prefix = 'dash') => `
    <div class="imis-v2-search-wrap">
      <input id="${prefix}-search" type="search" class="imis-v2-search" placeholder="Search institutions…" autocomplete="off" />
      <i class="fa fa-search imis-v2-search__icon" aria-hidden="true"></i>
      <div id="${prefix}-search-results" class="imis-v2-search-results" hidden></div>
    </div>`;

  const bindSearch = (prefix, onSelect) => {
    const input = document.getElementById(`${prefix}-search`);
    const results = document.getElementById(`${prefix}-search-results`);
    if (!input || !results) return;
    let timer = null;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 2) { results.hidden = true; return; }
      timer = setTimeout(async () => {
        const data = await window.IMIS_DATA.getInstitutionList(q);
        const items = data?.items || [];
        if (!items.length) {
          results.innerHTML = '<div class="imis-v2-search-empty">No results found</div>';
        } else {
          results.innerHTML = items.slice(0, 12).map((inst) => `
            <button type="button" class="imis-v2-search-item" data-id="${inst.id}" data-name="${(inst.name || '').replace(/"/g, '&quot;')}">
              <div class="imis-v2-search-item__code">${inst.code || '—'}</div>
              <div class="imis-v2-search-item__name">${inst.name || '—'}</div>
              <div class="imis-v2-search-item__meta">${inst.county || '—'} · ${window.IMIS_DATA.safe(inst.learners, 0)} learners</div>
            </button>`).join('');
          results.querySelectorAll('.imis-v2-search-item').forEach((btn) => {
            btn.addEventListener('click', () => {
              onSelect(Number(btn.dataset.id), btn.dataset.name || '');
              results.hidden = true;
              input.value = '';
            });
          });
        }
        results.hidden = false;
      }, 300);
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.imis-v2-search-wrap')) results.hidden = true;
    });
  };

  const renderHeader = ({ portal, title, subtitle, rightExtra = '', clockId = 'portal-clock', showLive = true }) => {
    const p = PORTALS[portal] || PORTALS.institution;
    const showSsdChip = portal === 'enterprise' && (
      (typeof window.isSuperSystemDeveloperPortal === 'function' && window.isSuperSystemDeveloperPortal()) ||
      String(sessionStorage.getItem('imis_role') || '').toUpperCase() === 'SUPER_SYSTEM_DEVELOPER'
    );
    return `
    <div class="imis-dash-header imis-v2-header" style="background:${p.header};">
      <div class="imis-v2-header__left">
        <div class="imis-dash-title imis-v2-header__title" style="color:${p.accent};">${title}</div>
        <div class="imis-dash-subtitle imis-v2-header__sub">${subtitle}</div>
      </div>
      <div class="imis-v2-header__right">
        ${rightExtra}
        ${renderClock(clockId)}
        ${showLive ? '<span class="imis-pill live">LIVE</span>' : ''}
        ${showSsdChip ? `<span class="imis-pill imis-v2-build">${resolveBuild()}</span>` : ''}
      </div>
    </div>`;
  };

  const renderCockpit = (prefix = '') => `
    <div id="${prefix}exec-cockpit" class="imis-v2-cockpit">
      <div class="imis-v2-cockpit__zone imis-v2-cockpit__zone--red">
        <div class="imis-v2-cockpit__title">Critical Alerts</div>
        <div id="${prefix}cockpit-red"><div class="imis-loading">Loading…</div></div>
      </div>
      <div class="imis-v2-cockpit__zone imis-v2-cockpit__zone--amber">
        <div class="imis-v2-cockpit__title">Warnings</div>
        <div id="${prefix}cockpit-amber"><div class="imis-loading">Loading…</div></div>
      </div>
      <div class="imis-v2-cockpit__zone imis-v2-cockpit__zone--green">
        <div class="imis-v2-cockpit__title">Healthy</div>
        <div id="${prefix}cockpit-green"><div class="imis-loading">Loading…</div></div>
      </div>
    </div>
    <div id="${prefix}priorities-strip" class="imis-v2-priorities"></div>`;

  const loadCockpit = async (prefix = '', scope = 'institution') => {
    const renderList = (elId, items, emptyText, dotColor, textColor) => {
      const el = document.getElementById(`${prefix}${elId}`);
      if (!el) return;
      el.innerHTML = (items || []).length
        ? items.map((a) => `<div class="imis-v2-cockpit__item" style="color:${textColor};">
            <span style="color:${dotColor};">●</span> ${a.text}
            ${a.time ? `<span class="imis-v2-cockpit__time">${a.time}</span>` : ''}
          </div>`).join('')
        : `<div class="imis-v2-cockpit__item" style="color:#8ab4cc;">${emptyText}</div>`;
    };
    const timeoutMs = 10000;
    try {
      const data = await Promise.race([
        window.IMIS_DATA.getCockpit?.(scope),
        new Promise((_, reject) => setTimeout(() => reject(new Error('cockpit timeout')), timeoutMs))
      ]);
      if (!data) throw new Error('no cockpit data');
      renderList('cockpit-red', data.red, 'No critical alerts', '#ef4444', '#ff7070');
      renderList('cockpit-amber', data.amber, 'No warnings', '#f59e0b', '#ffbb45');
      renderList('cockpit-green', data.green, 'All systems healthy', '#22c55e', '#6ee89a');
      const strip = document.getElementById(`${prefix}priorities-strip`);
      if (strip) {
        strip.innerHTML = (data.priorities || []).length
          ? data.priorities.map((p, i) => `
            <button type="button" class="imis-v2-priority" data-module="${p.module || p.url || ''}">
              <span class="imis-v2-priority__num">${i + 1}</span>${p.text}
            </button>`).join('')
          : `<span style="font-size:10px;color:#8ab4cc;">No priorities queued</span>`;
        strip.querySelectorAll('.imis-v2-priority').forEach((btn) => {
          btn.addEventListener('click', () => navigateTo(btn.dataset.module));
        });
      }
    } catch (_) {
      renderList('cockpit-red', [], 'Unable to load alerts', '#ef4444', '#ff7070');
      renderList('cockpit-amber', [], 'No warnings loaded', '#f59e0b', '#ffbb45');
      renderList('cockpit-green', [{ text: 'Dashboard connected' }], 'All systems healthy', '#22c55e', '#6ee89a');
      setHtml(`${prefix}priorities-strip`, pendingData('Executive Cockpit', 'Top 10 priorities'));
    }
  };

  const sectionHeader = (id, icon, title, colour, expanded = true) => {
    const open = expanded !== false;
    const stored = localStorage.getItem(`imis-v2-section-${id}`);
    const isOpen = stored != null ? stored === '1' : open;
    return `
    <div class="imis-v2-section-header" data-section="${id}" style="border-left-color:${colour};">
      <div class="imis-v2-section-header__left">
        <i class="fa ${icon}" style="color:${colour};" aria-hidden="true"></i>
        <span>${title.toUpperCase()}</span>
      </div>
      <i class="fa fa-chevron-down imis-v2-section-chevron${isOpen ? '' : ' imis-v2-section-chevron--closed'}" id="chevron-${id}"></i>
    </div>`;
  };

  const bindSections = (root) => {
    (root || document).querySelectorAll('.imis-v2-section-header').forEach((hdr) => {
      const id = hdr.dataset.section;
      const body = document.getElementById(`section-body-${id}`);
      if (body) {
        const stored = localStorage.getItem(`imis-v2-section-${id}`);
        if (stored != null) body.style.display = stored === '1' ? 'block' : 'none';
        const chevron = document.getElementById(`chevron-${id}`);
        if (chevron) chevron.classList.toggle('imis-v2-section-chevron--closed', body.style.display === 'none');
      }
      hdr.addEventListener('click', () => {
        const id = hdr.dataset.section;
        const body = document.getElementById(`section-body-${id}`);
        const chevron = document.getElementById(`chevron-${id}`);
        if (!body) return;
        const isOpen = body.style.display !== 'none';
        body.style.display = isOpen ? 'none' : 'block';
        if (chevron) chevron.classList.toggle('imis-v2-section-chevron--closed', isOpen);
        localStorage.setItem(`imis-v2-section-${id}`, isOpen ? '0' : '1');
      });
    });
    (root || document).querySelectorAll('.imis-v2-kpi[data-module]').forEach((card) => {
      const mod = card.dataset.module;
      if (!mod) return;
      card.addEventListener('click', () => navigateTo(mod));
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter') navigateTo(mod); });
    });
  };

  const renderRiskPanel = (prefix = '') => `
    <div class="imis-card imis-v2-risk" style="margin-top:10px;">
      <div class="imis-card-title" style="color:#d4a8ff;">Risk Management</div>
      <div class="imis-kpi-row imis-kpi-row cols-3" id="${prefix}risk-tiles"></div>
      <div class="imis-chart-wrap" style="height:140px;margin-top:8px;">
        <canvas id="${prefix}chart-risk-trend" role="img" aria-label="Risk scores radar chart"></canvas>
      </div>
    </div>`;

  const loadRiskPanel = async (prefix = '') => {
    const data = await window.IMIS_DATA.getRiskScores?.();
    const tiles = document.getElementById(`${prefix}risk-tiles`);
    if (!tiles) return;
    if (!data) {
      tiles.innerHTML = pendingData('Risk Register', 'Risk management scores');
      return;
    }
    const scoreColor = (s) => (s >= 70 ? '#ff7070' : s >= 40 ? '#ffbb45' : '#6ee89a');
    const items = [
      ['Academic', data.academic], ['Financial', data.financial], ['Attendance', data.attendance],
      ['Operational', data.operational], ['Governance', data.governance], ['Security', data.security]
    ];
    tiles.innerHTML = items.map(([label, s]) => {
      const v = window.IMIS_DATA.safe(s, 0);
      return kpiCard({ id: `${prefix}risk-${label.toLowerCase()}`, label: `${label} Risk`, icon: 'fa-triangle-exclamation',
        border: scoreColor(v), bg: 'rgba(0,0,0,0.2)', value: `${v}/100` });
    }).join('');
    scheduleCharts(() => {
      if (data.dimensions) IMIS_CHARTS.drawRiskRadar(`${prefix}chart-risk-trend`, data.dimensions);
    });
  };

  const renderWorkQueue = (title, columns) => `
    <div class="imis-card imis-v2-workqueue">
      <div class="imis-card-title">${title}</div>
      <div class="imis-v2-workqueue__grid">${columns.map((c) => `
        <div class="imis-v2-workqueue__col">
          <div class="imis-v2-workqueue__col-title">${c.title} <span class="imis-v2-badge" id="${c.badgeId}">0</span></div>
          <div id="${c.listId}"><div class="imis-loading">Loading…</div></div>
        </div>`).join('')}</div>
    </div>`;

  const renderAiPanel = (prefix = '') => `
    <div class="imis-card imis-v2-ai">
      <div class="imis-card-title" style="color:#d4a8ff;"><i class="fa fa-brain"></i> AI Insights &amp; Predictions</div>
      <div class="imis-kpi-row" id="${prefix}ai-tiles"></div>
      <div id="${prefix}ai-recommendations" style="margin-top:8px;"></div>
    </div>`;

  const loadAiPanel = async (prefix = '', role = 'institution') => {
    const data = await window.IMIS_DATA.getAiPredictions?.(role);
    const tiles = document.getElementById(`${prefix}ai-tiles`);
    const recs = document.getElementById(`${prefix}ai-recommendations`);
    if (!data) {
      if (tiles) tiles.innerHTML = pendingData('AI Insights', 'AI predictions');
      if (recs) recs.innerHTML = pendingData('AI Recommendations', 'AI recommendations');
      return;
    }
    if (tiles && data.tiles) {
      tiles.innerHTML = data.tiles.map((t, i) => kpiCard({
        id: `${prefix}ai-${i}`, label: t.label, icon: t.icon || 'fa-wand-magic-sparkles',
        border: '#8b5cf6', bg: 'rgba(139,92,246,0.08)', value: t.value
      })).join('');
    }
    if (recs && data.recommendations) {
      recs.innerHTML = data.recommendations.map((r, i) => statRow(`${i + 1}. ${r.text}`, r.priority || 'Medium', r.priority === 'High' ? '#ff7070' : '#ffbb45')).join('');
    }
  };

  const shell = (portal, innerHtml) => {
    const p = PORTALS[portal] || PORTALS.institution;
    const showExamAlert = !["learner", "parent", "sp", "institution"].includes(portal);
    const alertHtml = showExamAlert
      ? `<div class="imis-alert-ribbon" id="${portal}-exam-alert" data-imis-exam-alert="${portal}">
          <span class="ribbon-dot"></span>
          <span id="${portal}-exam-alert-text">Loading alerts…</span>
        </div>`
      : "";
    return `<div class="imis-dashboard imis-v2-dashboard imis-v2-dashboard--${portal}" data-portal="${portal}" style="background:${p.bg} !important;color:#c8d8e8;">${alertHtml}${innerHtml}</div>`;
  };

  const EXAM_ALERT_PORTALS = new Set([
    "institution", "teacher", "tsc", "moe", "finance", "hr", "bom", "enterprise", "support"
  ]);

  async function hydrateExamEntryAlert(portal) {
    if (!EXAM_ALERT_PORTALS.has(portal)) return;
    const alertEl = document.getElementById(portal === "institution" ? "inst-alerts" : `${portal}-exam-alert`);
    const alertTextEl = document.getElementById(portal === "institution" ? "inst-alert-text" : `${portal}-exam-alert-text`);
    if (!alertEl || !alertTextEl || !window.IMIS_DATA?.getExamStatus) return;
    try {
      const examStatus = await window.IMIS_DATA.getExamStatus({ fresh: true });
      const ew = examStatus?.entryWindow || {};
      const entryClosed = window.IMIS_DATA.isEntryWindowClosed?.(ew) ?? Boolean(ew.end && !ew.open);
      if (entryClosed && window.IMIS_DATA?.renderMarksEntryClosedAlertHtml) {
        alertTextEl.innerHTML = window.IMIS_DATA.renderMarksEntryClosedAlertHtml(ew);
        alertEl.classList.add("imis-alert-ribbon--entry-closed", "is-urgent");
        alertEl.classList.remove("imis-alert-ribbon--entry-open");
        alertEl.hidden = false;
        return;
      }
      alertEl.classList.remove("imis-alert-ribbon--entry-closed");
      if (window.IMIS_DATA.isEntryWindowCurrentlyOpen?.(ew) && window.IMIS_DATA?.renderMarksEntryOpenAlertHtml) {
        alertTextEl.innerHTML = window.IMIS_DATA.renderMarksEntryOpenAlertHtml(ew);
        alertEl.classList.add("imis-alert-ribbon--entry-open");
        alertEl.classList.remove("is-urgent");
        alertEl.hidden = false;
        return;
      }
      const parts = [];
      const msg = window.IMIS_DATA?.formatMarksEntryAlert?.(ew);
      if (msg) parts.push(msg);
      alertTextEl.textContent = parts.length ? parts.join(" · ") : "No active alerts";
      const hasEntryAlert = parts.some((p) => /marks entry|exam entry/i.test(p));
      alertEl.classList.toggle("is-urgent", Boolean(ew.open || ew.scheduled || ew.saved || hasEntryAlert || ew.end));
      alertEl.hidden = false;
    } catch (_) {
      alertTextEl.textContent = "No active alerts";
      alertEl.classList.remove("is-urgent");
    }
  }

  async function hydrateAllExamEntryAlerts() {
    await Promise.allSettled([...EXAM_ALERT_PORTALS].map((p) => hydrateExamEntryAlert(p)));
  }

  return {
    BUILD, resolveBuild, PORTALS, BORDER, navigateTo, setKPI, statRow, progressBar, kpiCard,
    pendingData, setHtml, scheduleCharts, renderMetricGrid,
    renderClock, startClock, startAllClocks, renderSearchBar, bindSearch, renderHeader, renderCockpit,
    loadCockpit, sectionHeader, bindSections, renderRiskPanel, loadRiskPanel,
    renderWorkQueue, renderAiPanel, loadAiPanel, shell, hydrateExamEntryAlert, hydrateAllExamEntryAlerts
  };
})();

window.IMIS_V2 = IMIS_V2;
window.IMIS_V2_BUILD = IMIS_V2.BUILD;

(function applyDashboardV2BuildStamp() {
  const stamp = window.CLIENT_UI_BUNDLE_ID || "rev601-aa-full-sync";
  const chip = document.getElementById("dashboardFooterBuildChip");
  const showSsd = typeof window.shouldShowTechnicalDashboardFingerprint === 'function'
    ? window.shouldShowTechnicalDashboardFingerprint()
    : false;
  if (chip) {
    if (showSsd) {
      chip.textContent = stamp;
      chip.removeAttribute('hidden');
    } else {
      chip.textContent = '';
      chip.setAttribute('hidden', 'true');
    }
  }
  document.querySelectorAll(".imis-v2-build").forEach((node) => {
    node.textContent = stamp;
  });
  const liveChip = document.getElementById("dashLiveBuildChip");
  if (liveChip && showSsd) {
    liveChip.textContent = stamp;
    liveChip.removeAttribute("hidden");
  }
  if (typeof console !== "undefined" && console.info && showSsd) {
    console.info("[IMIS Dashboard V2]", stamp, "— hard refresh (Ctrl+F5) if widgets look stale.");
  }
})();
