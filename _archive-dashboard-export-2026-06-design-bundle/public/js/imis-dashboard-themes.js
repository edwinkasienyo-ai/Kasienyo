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
    "imis-dash-bom"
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
    "enterprise-security": "security",
    "enterprise-control": "security",
    "enterprise-ai": "ai",
    "system-recycle-bin": "archives"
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
        archives: "#d97706"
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
    root.style.setProperty("--imis-palette-label", `"${p.label}"`);
    return p;
  }

  function applyDashboardTheme(moduleId, scope) {
    const key = resolveThemeKey(moduleId, scope);
    const className = `imis-dash-${key}`;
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
    document.body.classList.toggle("imis-section-palette-active", true);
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
