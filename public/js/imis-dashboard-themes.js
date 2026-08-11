/**
 * IMIS National Scale — Primary dashboard themes, light vibrant accents, section palette cycle.
 * Spec: IMIS-MASTER-DASHBOARD-LAYOUT-SPEC.md · SECURITY-AI-ARCHIVES-MASTER-SPEC.md
 */
(function (global) {
  const STORAGE_THEME = "imis_dashboard_theme";
  const STORAGE_PALETTE = "imis_sections_palette";

  const THEME_CLASSES = [
    "imis-dash-enterprise",
    "imis-dash-moe",
    "imis-dash-tsc",
    "imis-dash-institution",
    "imis-dash-finance",
    "imis-dash-hr",
    "imis-dash-teacher",
    "imis-dash-parent",
    "imis-dash-bom",
    "imis-dash-learner",
    "imis-dash-support",
    "imis-dash-service"
  ];

  const MODULE_THEME_MAP = {
    "dashboard-enterprise": "enterprise",
    "dashboard-moe": "moe",
    "dashboard-tsc": "tsc",
    "dashboard-institution": "institution",
    dashboard: "institution",
    "dashboard-finance": "finance",
    "dashboard-hr": "hr",
    "dashboard-teacher": "teacher",
    "dashboard-parent": "parent",
    "dashboard-bom": "bom",
    "finance-fee-status": "finance",
    "hr-leave": "hr",
    "management-staff-service": "teacher",
    "parents-results": "parent",
    "governance-hub": "bom",
    "institutional-enhancement-hub": "institution",
    "enterprise-security": "security",
    "enterprise-control": "security",
    "enterprise-ai": "ai",
    "system-recycle-bin": "archives",
    "dashboard-learner": "learner",
    "dashboard-support-staff": "support",
    "dashboard-service-provider": "service"
  };

  const SCOPE_THEME_MAP = {
    enterprise: "enterprise",
    moe: "moe",
    tsc: "tsc",
    institution: "institution",
    finance: "finance",
    hr: "hr",
    teacher: "teacher",
    parent: "parent",
    bom: "bom",
    learner: "learner",
    "support-staff": "support",
    "service-provider": "service",
    security: "security",
    ai: "ai",
    archives: "archives"
  };

  const BASE_ACCENTS = {
    enterprise: "#d4af37",
    moe: "#16a34a",
    tsc: "#7c3aed",
    institution: "#2563eb",
    finance: "#059669",
    hr: "#4f46e5",
    teacher: "#059669",
    parent: "#ea580c",
    bom: "#991b1b",
    learner: "#00bcd4",
    "support-staff": "#78909c",
    support: "#78909c",
    "service-provider": "#00acc1",
    service: "#00acc1",
    security: "#dc2626",
    ai: "#7c3aed",
    archives: "#b45309"
  };

  /** Section palette cycle — dashboard cards/sections only (not shell chrome). */
  const SECTION_PALETTES = [
    {
      id: "vibrant-classic",
      label: "Vibrant Classic",
      sections: {
        institution: "#2563eb",
        finance: "#059669",
        security: "#dc2626",
        hr: "#4f46e5",
        teacher: "#10b981",
        parent: "#ea580c",
        bom: "#991b1b",
        enterprise: "#d4af37",
        moe: "#16a34a",
        tsc: "#7c3aed",
        ai: "#8b5cf6",
        archives: "#d97706",
        learner: "#00bcd4",
        "support-staff": "#78909c",
        support: "#78909c",
        "service-provider": "#00acc1",
        service: "#00acc1"
      }
    },
    {
      id: "tropical-burst",
      label: "Tropical Burst",
      sections: {
        institution: "#0ea5e9",
        finance: "#14b8a6",
        security: "#f43f5e",
        hr: "#6366f1",
        teacher: "#22c55e",
        parent: "#f97316",
        bom: "#be123c",
        enterprise: "#eab308",
        moe: "#22c55e",
        tsc: "#a855f7",
        ai: "#06b6d4",
        archives: "#fb923c"
      }
    },
    {
      id: "sunset-glow",
      label: "Sunset Glow",
      sections: {
        institution: "#3b82f6",
        finance: "#15803d",
        security: "#e11d48",
        hr: "#7c3aed",
        teacher: "#059669",
        parent: "#f59e0b",
        bom: "#9f1239",
        enterprise: "#fbbf24",
        moe: "#4ade80",
        tsc: "#c084fc",
        ai: "#f472b6",
        archives: "#fdba74"
      }
    },
    {
      id: "ocean-depth",
      label: "Ocean Depth",
      sections: {
        institution: "#0284c7",
        finance: "#0d9488",
        security: "#b91c1c",
        hr: "#4338ca",
        teacher: "#0891b2",
        parent: "#ea580c",
        bom: "#7f1d1d",
        enterprise: "#38bdf8",
        moe: "#2dd4bf",
        tsc: "#818cf8",
        ai: "#22d3ee",
        archives: "#f59e0b"
      }
    },
    {
      id: "forest-canopy",
      label: "Forest Canopy",
      sections: {
        institution: "#1d4ed8",
        finance: "#047857",
        security: "#991b1b",
        hr: "#5b21b6",
        teacher: "#16a34a",
        parent: "#c2410c",
        bom: "#881337",
        enterprise: "#ca8a04",
        moe: "#15803d",
        tsc: "#6d28d9",
        ai: "#34d399",
        archives: "#a16207"
      }
    },
    {
      id: "cosmic-neon",
      label: "Cosmic Neon",
      sections: {
        institution: "#60a5fa",
        finance: "#4ade80",
        security: "#fb7185",
        hr: "#a78bfa",
        teacher: "#2dd4bf",
        parent: "#fdba74",
        bom: "#f87171",
        enterprise: "#fde047",
        moe: "#86efac",
        tsc: "#d8b4fe",
        ai: "#67e8f9",
        archives: "#fcd34d"
      }
    },
    {
      id: "candy-pop",
      label: "Candy Pop",
      sections: {
        institution: "#3b82f6",
        finance: "#10b981",
        security: "#ef4444",
        hr: "#8b5cf6",
        teacher: "#06b6d4",
        parent: "#f97316",
        bom: "#ec4899",
        enterprise: "#facc15",
        moe: "#34d399",
        tsc: "#c026d3",
        ai: "#a855f7",
        archives: "#f59e0b"
      }
    },
    {
      id: "system-contrast",
      label: "System Contrast",
      system: true,
      sections: {
        institution: "#1d4ed8",
        finance: "#065f46",
        security: "#b91c1c",
        hr: "#3730a3",
        teacher: "#047857",
        parent: "#c2410c",
        bom: "#7f1d1d",
        enterprise: "#a16207",
        moe: "#14532d",
        tsc: "#5b21b6",
        ai: "#6d28d9",
        archives: "#92400e"
      }
    },
    {
      id: "aurora-lights",
      label: "Aurora Lights",
      sections: {
        institution: "#38bdf8",
        finance: "#2dd4bf",
        security: "#f472b6",
        hr: "#818cf8",
        teacher: "#4ade80",
        parent: "#fb923c",
        bom: "#f87171",
        enterprise: "#fde047",
        moe: "#34d399",
        tsc: "#c084fc",
        ai: "#67e8f9",
        archives: "#fbbf24",
        learner: "#22d3ee",
        support: "#94a3b8",
        service: "#5eead4"
      }
    },
    {
      id: "royal-jewel",
      label: "Royal Jewel",
      sections: {
        institution: "#1e40af",
        finance: "#0f766e",
        security: "#be123c",
        hr: "#6d28d9",
        teacher: "#15803d",
        parent: "#c2410c",
        bom: "#9f1239",
        enterprise: "#b45309",
        moe: "#166534",
        tsc: "#7e22ce",
        ai: "#9333ea",
        archives: "#d97706",
        learner: "#0891b2",
        support: "#64748b",
        service: "#0e7490"
      }
    },
    {
      id: "pastel-dream",
      label: "Pastel Dream",
      sections: {
        institution: "#93c5fd",
        finance: "#6ee7b7",
        security: "#fda4af",
        hr: "#c4b5fd",
        teacher: "#86efac",
        parent: "#fdba74",
        bom: "#fca5a5",
        enterprise: "#fde68a",
        moe: "#bbf7d0",
        tsc: "#d8b4fe",
        ai: "#a5f3fc",
        archives: "#fcd34d",
        learner: "#99f6e4",
        support: "#cbd5e1",
        service: "#7dd3fc"
      }
    }
  ];

  let paletteIndex = 0;

  function resolveThemeKey(moduleId, scope) {
    const mod = String(moduleId || "").trim();
    if (mod && MODULE_THEME_MAP[mod]) return MODULE_THEME_MAP[mod];
    const sc = String(scope || "").trim().toLowerCase();
    if (sc && SCOPE_THEME_MAP[sc]) return SCOPE_THEME_MAP[sc];
    if (typeof global.isSuperSystemDeveloperPortal === "function" && global.isSuperSystemDeveloperPortal()) {
      return "enterprise";
    }
    if (typeof global.isMoePortal === "function" && global.isMoePortal()) return "moe";
    if (typeof global.isTscPortal === "function" && global.isTscPortal()) return "tsc";
    return "institution";
  }

  function loadPaletteIndex() {
    try {
      const saved = localStorage.getItem(STORAGE_PALETTE);
      if (saved == null) return 0;
      const idx = Number(saved);
      if (!Number.isFinite(idx)) return 0;
      return ((idx % SECTION_PALETTES.length) + SECTION_PALETTES.length) % SECTION_PALETTES.length;
    } catch (_) {
      return 0;
    }
  }

  function savePaletteIndex(idx) {
    try {
      localStorage.setItem(STORAGE_PALETTE, String(idx));
    } catch (_) {
      /* ignore */
    }
  }

  function isLightTheme() {
    return document.body.classList.contains("imis-theme-light");
  }

  function mixWith(hex, amount, target = "#ffffff") {
    const parse = (color) => {
      const raw = String(color || "").trim();
      const m = raw.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
      if (!m) return [15, 56, 96];
      return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
    };
    const a = parse(hex);
    const b = parse(target);
    const t = Math.min(Math.max(Number(amount) || 0, 0), 1);
    const mix = (i) => Math.round(a[i] + (b[i] - a[i]) * t);
    return `#${mix(0).toString(16).padStart(2, "0")}${mix(1).toString(16).padStart(2, "0")}${mix(2)
      .toString(16)
      .padStart(2, "0")}`;
  }

  function applySectionPaletteVars(palette) {
    const p = palette || SECTION_PALETTES[paletteIndex] || SECTION_PALETTES[0];
    const root = document.documentElement;
    root.dataset.imisPalette = p.id;
    root.classList.toggle("imis-palette-system", Boolean(p.system));
    const sections = p.sections || {};
    Object.keys(BASE_ACCENTS).forEach((key) => {
      const val = sections[key] || BASE_ACCENTS[key];
      root.style.setProperty(`--imis-sec-${key}`, val);
    });
    const chromeKeys = ["enterprise", "institution", "finance", "hr", "teacher", "moe", "tsc"];
    chromeKeys.forEach((key, index) => {
      const val = sections[key] || BASE_ACCENTS[key];
      root.style.setProperty(`--imis-chrome-${index + 1}`, val);
    });
    const headerAccent = sections.enterprise || sections.institution || BASE_ACCENTS.enterprise;
    const sidebarAccent = sections.institution || sections.hr || BASE_ACCENTS.institution;
    const pillAccent = sections.finance || sections.teacher || BASE_ACCENTS.finance;
    const systemHeader = mixWith(sidebarAccent, 0.08, "#0a2645");
    const systemHeaderEnd = mixWith(sidebarAccent, 0.22, "#0f3860");
    const systemSidebar = mixWith(sidebarAccent, 0.12, "#0d1b2e");
    const systemMainBg = isLightTheme() ? mixWith(headerAccent, 0.94, "#f8fafc") : "#0a1020";
    root.style.setProperty("--imis-header-accent", headerAccent);
    root.style.setProperty("--imis-sidebar-accent", sidebarAccent);
    root.style.setProperty("--imis-toolbar-pill-accent", pillAccent);
    root.style.setProperty("--imis-system-accent", headerAccent);
    root.style.setProperty("--imis-system-header", systemHeader);
    root.style.setProperty("--imis-system-header-end", systemHeaderEnd);
    root.style.setProperty("--imis-system-sidebar", systemSidebar);
    root.style.setProperty("--imis-system-main-bg", systemMainBg);
    root.style.setProperty("--imis-gold", headerAccent);
    root.style.setProperty("--imis-gold-border", mixWith(headerAccent, 0.35, "#ffffff"));
    root.style.setProperty("--imis-gold-soft", mixWith(headerAccent, 0.12, "#ffffff"));
    root.style.setProperty("--imis-gold-light", mixWith(headerAccent, 0.25, "#ffffff"));
    root.style.setProperty("--imis-gold-dim", mixWith(headerAccent, 0.08, "#ffffff"));
    root.style.setProperty("--imis-module-accent", sidebarAccent);
    root.style.setProperty("--imis-module-accent-soft", mixWith(sidebarAccent, 0.14, "#ffffff"));
    root.style.setProperty("--accent-500", headerAccent);
    root.style.setProperty("--imis-palette-label", `"${p.label}"`);
    document.body.dataset.imisPaletteLabel = p.label;
    document.body.classList.add("imis-full-system-theme");
    document.body.classList.add("imis-section-palette-active");
    return p;
  }

  function applyDashboardTheme(moduleId, scope) {
    const key = resolveThemeKey(moduleId, scope);
    const themeClassMap = {
      learner: "imis-dash-learner",
      "support-staff": "imis-dash-support",
      support: "imis-dash-support",
      "service-provider": "imis-dash-service",
      service: "imis-dash-service"
    };
    const className = themeClassMap[key] || `imis-dash-${key}`;
    document.body.classList.remove(...THEME_CLASSES);
    document.body.classList.add(THEME_CLASSES.includes(className) ? className : "imis-dash-institution");
    document.documentElement.dataset.imisDashTheme = key;
    return key;
  }

  function accentForTheme(key, palette) {
    const p = palette || SECTION_PALETTES[paletteIndex];
    const sections = p?.sections || {};
    return sections[key] || BASE_ACCENTS[key] || BASE_ACCENTS.institution;
  }

  function syncAccent(moduleId, scope) {
    const key = applyDashboardTheme(moduleId, scope);
    const palette = applySectionPaletteVars(SECTION_PALETTES[paletteIndex]);
    const accent = accentForTheme(key, palette);
    document.documentElement.style.setProperty("--imis-dash-accent", accent);
    document.documentElement.style.setProperty("--accent-500", accent);
    document.body.classList.toggle("imis-section-palette-active", isLightTheme());
    return key;
  }

  function setPaletteIndex(idx) {
    paletteIndex = ((Number(idx) % SECTION_PALETTES.length) + SECTION_PALETTES.length) % SECTION_PALETTES.length;
    savePaletteIndex(paletteIndex);
    const palette = applySectionPaletteVars(SECTION_PALETTES[paletteIndex]);
    const themeKey = document.documentElement.dataset.imisDashTheme || "institution";
    const accent = accentForTheme(themeKey, palette);
    document.documentElement.style.setProperty("--imis-dash-accent", accent);
    document.documentElement.style.setProperty("--accent-500", accent);
    document.body.classList.add("imis-section-palette-active");
    const moduleId = global.currentModule || "dashboard-institution";
    const scope = global.currentDashboardScope || global.portalContext?.scope || "institution";
    applyDashboardTheme(moduleId, scope);
    updatePaletteButton(palette);
    updateThemeToggleButton(palette);
    return palette;
  }

  function cycleSectionPalette() {
    return setPaletteIndex(paletteIndex + 1);
  }

  const STORAGE_THEME_CYCLE = "imis_theme_cycle_index";

  function loadThemeCycleIndex() {
    try {
      const saved = Number(localStorage.getItem(STORAGE_THEME_CYCLE));
      return Number.isFinite(saved) ? saved : 0;
    } catch (_) {
      return 0;
    }
  }

  function saveThemeCycleIndex(idx) {
    try {
      localStorage.setItem(STORAGE_THEME_CYCLE, String(idx));
    } catch (_) {
      /* ignore */
    }
  }

  /** Sun/moon button: cycle light palettes then dark, wrap to first. */
  function cycleCombinedTheme() {
    const total = SECTION_PALETTES.length + 1;
    let cycleIdx = (loadThemeCycleIndex() + 1) % total;
    saveThemeCycleIndex(cycleIdx);
    if (cycleIdx < SECTION_PALETTES.length) {
      document.body.classList.toggle("imis-theme-dark", false);
      document.body.classList.toggle("imis-theme-light", true);
      try {
        localStorage.setItem(STORAGE_THEME, "light");
      } catch (_) {
        /* ignore */
      }
      setPaletteIndex(cycleIdx);
    } else {
      document.body.classList.toggle("imis-theme-light", false);
      document.body.classList.toggle("imis-theme-dark", true);
      try {
        localStorage.setItem(STORAGE_THEME, "dark");
      } catch (_) {
        /* ignore */
      }
      onThemeChanged("dark");
    }
    const moduleId = global.currentModule || "dashboard-institution";
    const scope = global.currentDashboardScope || global.portalContext?.scope || "institution";
    syncAccent(moduleId, scope);
    return cycleIdx;
  }

  function updateThemeToggleButton(palette) {
    const btn = document.getElementById("imisThemeToggle");
    if (!btn) return;
    const dark = document.body.classList.contains("imis-theme-dark");
    const p = palette || SECTION_PALETTES[paletteIndex];
    btn.title = dark
      ? "Dark theme (click to cycle colors)"
      : `Theme: ${p?.label || "Light"} (click to cycle colors)`;
    btn.setAttribute("aria-label", btn.title);
    const icon = btn.querySelector("i");
    if (icon) {
      icon.className = dark ? "fa-solid fa-moon" : "fa-solid fa-sun";
    }
  }

  function updatePaletteButton(palette) {
    const btn = document.getElementById("imisAccentCycleToggle");
    if (!btn) return;
    const p = palette || SECTION_PALETTES[paletteIndex];
    btn.title = `Section palette: ${p.label} (click to cycle)`;
    btn.setAttribute("aria-label", `Section palette ${p.label}, click to cycle`);
    btn.dataset.paletteId = p.id;
  }

  function bindPaletteCycle() {
    paletteIndex = loadPaletteIndex();
    applySectionPaletteVars(SECTION_PALETTES[paletteIndex]);
    updatePaletteButton(SECTION_PALETTES[paletteIndex]);
    const btn = document.getElementById("imisAccentCycleToggle");
    if (!btn || btn.dataset.imisPaletteWired === "1") return;
    btn.dataset.imisPaletteWired = "1";
    btn.addEventListener("click", () => cycleSectionPalette());
  }

  function onThemeChanged(theme) {
    const light = theme !== "dark";
    document.body.classList.add("imis-section-palette-active", "imis-full-system-theme");
    if (!light) {
      const systemIdx = SECTION_PALETTES.findIndex((p) => p.system);
      if (systemIdx >= 0) {
        paletteIndex = systemIdx;
        applySectionPaletteVars(SECTION_PALETTES[paletteIndex]);
      }
    } else {
      paletteIndex = loadPaletteIndex();
      applySectionPaletteVars(SECTION_PALETTES[paletteIndex]);
    }
    updatePaletteButton(SECTION_PALETTES[paletteIndex]);
    updateThemeToggleButton(SECTION_PALETTES[paletteIndex]);
  }

  function init() {
    paletteIndex = loadPaletteIndex();
    applySectionPaletteVars(SECTION_PALETTES[paletteIndex]);
    document.body.classList.add("imis-section-palette-active");
    bindPaletteCycle();
    if (document.body.classList.contains("imis-theme-dark")) {
      onThemeChanged("dark");
    }
  }

  global.IMIS_DASHBOARD_THEMES = {
    apply: syncAccent,
    resolveThemeKey,
    accentForTheme,
    cycleSectionPalette,
    cycleCombinedTheme,
    setPaletteIndex,
    onThemeChanged,
    bindPaletteCycle,
    updateThemeToggleButton,
    SECTION_PALETTES,
    THEME_CLASSES,
    MODULE_THEME_MAP,
    STORAGE_PALETTE
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})(typeof window !== "undefined" ? window : globalThis);
