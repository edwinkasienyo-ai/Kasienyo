/**

 * IMIS National Engine Registry — client navigation catalog (rev254).

 */

(function (global) {

  const REV = "rev254";



  const STANDARD_STRIP = [

    "learner-lifecycle",

    "academic",

    "examination",

    "attendance-intelligence",

    "lesson-coverage",

    "teacher-performance",

    "finance",

    "capitation",

    "enterprise"

  ];



  const ENGINES = [

    { id: "learner-lifecycle", label: "Learner Lifecycle", icon: "fa-user-graduate", module: "learners-hub", apiPrefix: "/api/learners" },

    { id: "academic", label: "Academic", icon: "fa-book-open", module: "system-cbc-editor", apiPrefix: "/api/exam-engine" },

    { id: "examination", label: "Examination", icon: "fa-file-circle-check", module: "system-cbc-editor", options: { examTab: "entry" }, apiPrefix: "/api/exam-engine" },

    { id: "attendance-intelligence", label: "Attendance Intelligence", icon: "fa-clipboard-user", module: "learner-daily-register", apiPrefix: "/api/attendance-intelligence" },

    { id: "lesson-coverage", label: "Lesson Coverage", icon: "fa-chalkboard", module: "timetable-hub", apiPrefix: "/api/lesson-coverage" },

    { id: "teacher-performance", label: "Teacher Performance", icon: "fa-chalkboard-user", module: "teacher-professional", apiPrefix: "/api/governance/tsc" },

    { id: "finance", label: "Finance", icon: "fa-coins", module: "finance-fee-status", apiPrefix: "/api/finance" },

    { id: "capitation", label: "Capitation", icon: "fa-hand-holding-dollar", module: "finance-fee-status", options: { financeFocus: "capitation" }, apiPrefix: "/api/finance" },

    { id: "enterprise", label: "Enterprise", icon: "fa-building-shield", module: "dashboard-enterprise", apiPrefix: "/api/enterprise", ssdOnly: true },

    { id: "governance", label: "Governance", icon: "fa-landmark", module: "governance-hub", apiPrefix: "/api/governance" }

  ];



  function isSsdPortal() {

    if (typeof isSuperSystemDeveloperPortal === "function") return isSuperSystemDeveloperPortal();

    if (typeof shouldShowTechnicalDashboardFingerprint === "function") return shouldShowTechnicalDashboardFingerprint();

    return false;

  }



  function esc(t) {

    if (typeof escapeHtml === "function") return escapeHtml(t);

    const d = document.createElement("div");

    d.textContent = String(t ?? "");

    return d.innerHTML;

  }



  function escAttr(t) {

    return String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

  }



  function resolveStripIds(filterIds = null) {

    const base = filterIds?.length ? filterIds : STANDARD_STRIP;

    const ssd = isSsdPortal();

    return ENGINES.filter((e) => {

      if (!base.includes(e.id)) return false;

      if (e.ssdOnly && !ssd) return false;

      return true;

    });

  }



  function renderNavStrip(container, filterIds = null) {

    if (!container) return;

    const list = resolveStripIds(filterIds);

    container.innerHTML = `

      <nav class="imis-national-engines imis-national-engines--single-line" aria-label="National engines">

        ${list.map((e) =>

          `<button type="button" class="ax-btn ax-btn--view ax-btn--xs imis-national-engine-btn"

            data-national-engine="${escAttr(e.id)}"

            data-national-module="${escAttr(e.module)}"

            data-national-options='${escAttr(JSON.stringify(e.options || {}))}'

            title="${escAttr(e.label)}">

            <i class="fa-solid ${escAttr(e.icon)}" aria-hidden="true"></i> ${esc(e.label)}

          </button>`

        ).join("")}

      </nav>`;

    container.querySelectorAll("[data-national-engine]").forEach((btn) => {

      btn.addEventListener("click", () => {

        const mod = btn.getAttribute("data-national-module");

        let opts = {};

        try { opts = JSON.parse(btn.getAttribute("data-national-options") || "{}"); } catch (_) { opts = {}; }

        if (typeof global.openModule === "function") void global.openModule(mod, opts);

      });

    });

  }



  async function fetchRegistry() {

    try {

      const token = String(localStorage.getItem("token") || "").trim();

      const res = await fetch("/api/enterprise/engines", {

        headers: token ? { Authorization: `Bearer ${token}` } : {}

      });

      if (!res.ok) return { engines: ENGINES, rev: REV };

      return res.json();

    } catch (_) {

      return { engines: ENGINES, rev: REV };

    }

  }



  global.IMIS_NATIONAL_ENGINES = {

    REV,

    STANDARD_STRIP,

    ENGINES,

    renderNavStrip,

    fetchRegistry,

    getEngine: (id) => ENGINES.find((e) => e.id === id) || null

  };

})(typeof window !== "undefined" ? window : globalThis);

