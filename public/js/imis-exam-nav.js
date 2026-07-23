/**
 * IMIS Exam two-level category navigation (Rev 524).
 */
(function (global) {
  const REV = "rev524";

  const CATEGORY_META = [
    { id: "cat-planning", label: "📅 Examination Planning", focusKey: "exam-planning", group: "Examination Planning" },
    { id: "cat-session-reporting", label: "📋 In-session Management", focusKey: "session-reporting", group: "In-session Management" },
    { id: "cat-generation", label: "✏ Exam Generation", focusKey: "exam-generation", group: "Exam Generation" },
    { id: "cat-marking", label: "✍ Exam Entry and Result Processing", focusKey: "marking-entry", group: "Exam Entry and Result Processing" }
  ];

  const HARDCODED_TABS = {
    "cat-planning": [
      { id: "exam-planning-curriculum", label: "Curriculum Design", icon: "📘", menuOrder: 10 },
      { id: "exam-planning-curriculum-database", label: "Curriculum Database", icon: "🗄", menuOrder: 20 },
      { id: "exam-ai-auto-timetable", label: "AI Auto Timetable", icon: "✨", menuOrder: 30 },
      { id: "room-seating", label: "Room & Seating Arrangement", icon: "🪑", menuOrder: 40 },
      { id: "room-seating-database", label: "Room & Seating Database", icon: "🗃", menuOrder: 41 }
    ],
    "cat-session-reporting": [
      { id: "assessment-mapping", label: "AssessmentMapping&Batch No. Generation", icon: "🗺", menuOrder: 10 },
      { id: "batch-number-database", label: "Examination and Assessment Schedule", icon: "🔢", menuOrder: 15 },
      { id: "exam-timetabling", label: "Timetabling", icon: "⏰", menuOrder: 20 },
      { id: "timetabling-database", label: "Timetabling Database", icon: "🗄️", menuOrder: 21 },
      { id: "exam-marking-authorization", label: "Marking Authorization", icon: "⌨", menuOrder: 25 },
      { id: "marking-auth-database", label: "Marking Auth Database", icon: "🗄", menuOrder: 26 },
      { id: "exam-entry-authorization", label: "Entry Authorization", icon: "🔑", menuOrder: 27 },
      { id: "entry-auth-database", label: "Entry Auth Database", icon: "🗃", menuOrder: 28 },
      { id: "exam-registration", label: "Session Setup", icon: "📝", menuOrder: 30 },
      { id: "session-setup-database", label: "Session Setup Database", icon: "🗄", menuOrder: 32 },
      { id: "exam-learners-registration", label: "Learner Reporting", icon: "👥", menuOrder: 35 },
      { id: "exam-nominal-roll", label: "Learners Nominal Roll", icon: "📋", menuOrder: 40 }
    ],
    "cat-generation": [
      { id: "question-bank", label: "Question Bank", icon: "🗃", menuOrder: 10 },
      { id: "question-bank-database", label: "Question Bank Database", icon: "🗄", menuOrder: 11 },
      { id: "ai-exam-generator", label: "AI Exam Generator", icon: "🤖", menuOrder: 20 },
      { id: "exam-generation", label: "Examination Generation", icon: "📄", menuOrder: 30 },
      { id: "exam-database", label: "Exam Database", icon: "📁", menuOrder: 31 },
      { id: "marking-scheme", label: "Marking Scheme Generation", icon: "✅", menuOrder: 40 },
      { id: "answer-sheet-bank", label: "Answer Sheet Bank", icon: "📋", menuOrder: 45 },
      { id: "exam-paper-design", label: "Exam Paper Design", icon: "📐", menuOrder: 50 },
      { id: "exam-paper-design-biodata", label: "Exam Paper Design Biodata", icon: "🪪", menuOrder: 51 }
    ],
    "cat-marking": [
      { id: "batch-status", label: "Batch Status", icon: "🔘" },
      { id: "exam-malpractice", label: "Exam Malpractice Management", icon: "⚠" },
      { id: "exam-entry", label: "Marks Entry", icon: "🔢" },
      { id: "moderation", label: "Exam Moderation and Merit Lists", icon: "⚖" }
    ]
  };

  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function escAttr(t) {
    return String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  function buildFromRegistry() {
    const reg = global.IMIS_EXAM_ENGINE_REGISTRY;
    if (!reg?.modules?.length) return null;

    const byGroup = new Map();
    reg.modules.forEach((m) => {
      if (m.backendOnly || reg.BACKEND_ONLY_TABS?.has(m.examTab)) return;
      if (reg.VISIBLE_SIDEBAR_TABS && !reg.VISIBLE_SIDEBAR_TABS.has(m.examTab)) return;
      if (m.focusKey === "backend") return;
      if (m.roles?.length && reg.isModuleRoleAllowed && !reg.isModuleRoleAllowed(m)) return;
      const cat = CATEGORY_META.find((c) => c.group === m.group || c.focusKey === m.focusKey);
      if (!cat) return;
      if (!byGroup.has(cat.id)) byGroup.set(cat.id, []);
      byGroup.get(cat.id).push({
        id: m.examTab,
        label: m.label,
        icon: m.icon ? "" : "▪",
        section: m.sectionLabel || "",
        menuOrder: m.menuOrder ?? 999
      });
    });

    const categories = CATEGORY_META.map((cat) => ({
      ...cat,
      tabs: (byGroup.get(cat.id) || HARDCODED_TABS[cat.id] || [])
        .slice()
        .sort((a, b) => (a.menuOrder ?? 999) - (b.menuOrder ?? 999))
    }));

    return categories;
  }

  function getCategories() {
    return buildFromRegistry() || CATEGORY_META.map((cat) => ({
      ...cat,
      tabs: HARDCODED_TABS[cat.id] || []
    }));
  }

  const EXAM_NAV_CATEGORIES = getCategories();

  function resolveCategoryForTab(tabKey) {
    const tab = String(tabKey || "").trim().toLowerCase();
    const found = EXAM_NAV_CATEGORIES.find((cat) =>
      cat.tabs.some((t) => String(t.id).toLowerCase() === tab)
    );
    return found?.id || "cat-planning";
  }

  function getFirstTabInCategory(categoryId) {
    const cat = EXAM_NAV_CATEGORIES.find((c) => c.id === categoryId);
    return cat?.tabs?.[0]?.id || "assessment-mapping";
  }

  function renderExamCatNav(activeCategory = "cat-dashboard") {
    return EXAM_NAV_CATEGORIES.map((cat) => {
      const isOn = cat.id === activeCategory;
      return `<button type="button" class="ex-cat-btn ex-cat-chip${isOn ? " active" : ""}" data-ex-cat="${escAttr(cat.id)}"${isOn ? ' aria-current="true"' : ""}>${esc(cat.label)}</button>`;
    }).join("");
  }

  function renderExamSubNav(categoryId, activeTab = "") {
    const cat = EXAM_NAV_CATEGORIES.find((c) => c.id === categoryId) || EXAM_NAV_CATEGORIES[0];
    const active = String(activeTab || "").toLowerCase();
    let lastSection = "";
    return (cat.tabs || []).map((t) => {
      const isOn = String(t.id).toLowerCase() === active;
      const section = t.section || "";
      let sectionHtml = "";
      if (section && section !== lastSection) {
        lastSection = section;
        sectionHtml = `<span class="ex-sub-section-label" role="presentation">${esc(section)}</span>`;
      }
      return `${sectionHtml}<button type="button" class="ex-sub-chip ex-sub-chip--text${isOn ? " active" : ""}" data-ex-sub="${escAttr(t.id)}" title="${escAttr(t.label)}"${isOn ? ' aria-current="page"' : ""}>
        <span>${esc(t.label)}</span>
      </button>`;
    }).join("");
  }

  function wireCategoryNav(container, onSelect) {
    if (!container || container.dataset.exCatWired === "1") return;
    container.dataset.exCatWired = "1";
    container.addEventListener("click", (e) => {
      const btn = e.target.closest?.(".ex-cat-chip, .ex-cat-btn");
      if (!btn || !container.contains(btn)) return;
      const catId = btn.getAttribute("data-ex-cat");
      if (catId && typeof onSelect === "function") onSelect(catId);
    });
  }

  function wireSubNav(container, onSelect) {
    if (!container || container.dataset.exSubWired === "1") return;
    container.dataset.exSubWired = "1";
    container.addEventListener("click", (e) => {
      const chip = e.target.closest?.(".ex-sub-chip");
      if (!chip || !container.contains(chip)) return;
      const tabId = chip.getAttribute("data-ex-sub");
      if (tabId && typeof onSelect === "function") onSelect(tabId);
    });
  }

  function activateExamCat(categoryId) {
    document.querySelectorAll(".ex-cat-btn, .ex-cat-chip").forEach((btn) => {
      const on = btn.getAttribute("data-ex-cat") === categoryId;
      btn.classList.toggle("active", on);
      btn.toggleAttribute("aria-current", on);
    });
  }

  function activateExamTab(tabKey) {
    const tab = String(tabKey || "").toLowerCase();
    document.querySelectorAll(".ex-sub-chip").forEach((chip) => {
      const on = String(chip.getAttribute("data-ex-sub") || "").toLowerCase() === tab;
      chip.classList.toggle("active", on);
      chip.toggleAttribute("aria-current", on);
    });
    activateExamCat(resolveCategoryForTab(tab));
  }

  global.IMIS_EXAM_NAV = {
    REV,
    EXAM_NAV_CATEGORIES,
    CATEGORY_META,
    getCategories,
    resolveCategoryForTab,
    getFirstTabInCategory,
    renderExamCatNav,
    renderExamSubNav,
    wireCategoryNav,
    wireSubNav,
    activateExamCat,
    activateExamTab
  };
})(typeof window !== "undefined" ? window : global);
