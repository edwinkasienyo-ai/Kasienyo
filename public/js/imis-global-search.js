/* Global search — learners register layout, no dashboard overlay (rev414) */
(function (global) {
  if (!global.document) return;

  const LEARNER_HEADERS = ["#", "Learner Name", "LSI", "UPI No.", "Assessment No.", "Birth Cert. No.", "Grade", "Stream", "Parent/Guardian", "Mobile", "Residence", "Status"];

  function esc(v) {
    return typeof global.escapeHtml === "function" ? global.escapeHtml(v) : String(v ?? "");
  }

  function norm(v) {
    return String(v || "").trim().toLowerCase();
  }

  function hideDashboardForSearch() {
    global.document.body.classList.add("search-results-only");
    const analytics = global.document.getElementById("dashboardAnalyticsPanel");
    if (analytics) {
      analytics.hidden = true;
      analytics.setAttribute("hidden", "");
    }
    const top = global.document.getElementById("dashboardTopArea");
    if (top) top.innerHTML = "";
    const cards = global.document.getElementById("cards");
    if (cards) cards.classList.add("cards--dashboard-hidden");
  }

  function parentCell(row) {
    const name = String(row.parent_full_name || "").trim();
    return name || "— Update parent/guardian in Learner Admission → Bio Data";
  }

  function buildTable(headers, rows) {
    if (!rows.length) return '<p class="small-note">No records available.</p>';
    return `<div class="search-learner-scroll-bar">
      <button type="button" class="search-learner-scroll-btn" data-scroll-target="searchTableWrap" data-scroll-dir="-1" aria-label="Scroll names left">◀ Names</button>
      <button type="button" class="search-learner-scroll-btn" data-scroll-target="searchTableWrap" data-scroll-dir="1" aria-label="Scroll names right">Names ▶</button>
    </div>
    <div id="searchTableWrap" class="dashboard-table-wrap search-register-table-wrap"><table class="dashboard-table search-register-table"><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  function section(title, headers, rows, note) {
    return `<section class="dashboard-section search-scope-table search-scope-table--gold search-scope-table--register"><h4>${esc(title)}</h4>${note ? `<p class="small-note search-scope-note">${esc(note)}</p>` : ""}${buildTable(headers, rows)}</section>`;
  }

  function learnerRows(learners) {
    let i = 0;
    const byGrade = new Map();
    learners.forEach((row) => {
      const grade = String(row.grade || row.form_name || "Ungraded").trim() || "Ungraded";
      const stream = String(row.stream || "").trim() || "No stream";
      if (!byGrade.has(grade)) byGrade.set(grade, new Map());
      if (!byGrade.get(grade).has(stream)) byGrade.get(grade).set(stream, []);
      byGrade.get(grade).get(stream).push(row);
    });
    const out = [];
    [...byGrade.keys()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).forEach((grade) => {
      const sm = byGrade.get(grade);
      [...sm.keys()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).forEach((stream) => {
        const rows = sm.get(stream).slice().sort((a, b) => String(a.full_name || "").localeCompare(String(b.full_name || "")));
        out.push(
          section(
            `Learners Register — ${grade}${stream !== "No stream" ? ` — Stream ${stream}` : ""}`,
            LEARNER_HEADERS,
            rows.map((row) => [
              String(++i),
              row.full_name || "-",
              row.learner_system_id || row.learner_serial_number || "-",
              row.upi_number || "-",
              row.assessment_number || "-",
              row.birth_certificate_number || "-",
              row.grade || row.form_name || "-",
              row.stream || "-",
              parentCell(row),
              row.parent_phone || "-",
              row.residence || row.parent_residence || row.town || "-",
              row.status || "Active"
            ]),
            "Matches Learners Register — no action column."
          )
        );
      });
    });
    return out.join("");
  }

  function wireScrollButtons(root) {
    root?.querySelectorAll("[data-scroll-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-scroll-target");
        const el = global.document.getElementById(id);
        if (!el) return;
        const dir = Number(btn.getAttribute("data-scroll-dir") || 1);
        el.scrollBy({ left: dir * 220, behavior: "smooth" });
      });
    });
  }

  async function fetchSearchApi(target, qRaw) {
    const qEnc = encodeURIComponent(qRaw);
    try {
      return await global.request(
        `/api/search/global?target=${encodeURIComponent(target)}&limit=999999&q=${qEnc}`
      );
    } catch (primaryErr) {
      const isSsd = typeof global.isSuperSystemDeveloperPortal === "function" && global.isSuperSystemDeveloperPortal();
      if (!isSsd) throw primaryErr;
      const qSuffix = qRaw ? `q=${qEnc}` : "";
      const withQ = (path) => (qSuffix ? `${path}?${qSuffix}&limit=999999` : `${path}?limit=999999`);
      if (target === "learners") {
        const rows = await global.request(withQ("/api/admission/learners")).catch(() => []);
        return { learners: Array.isArray(rows) ? rows : [] };
      }
      if (target === "staff" || target === "teachers") {
        const teachers = await global.request(withQ("/api/management/teachers")).catch(() => []);
        const support =
          target === "staff"
            ? await global.request(withQ("/api/management/non-teaching-staff")).catch(() => [])
            : [];
        return {
          teachers: Array.isArray(teachers) ? teachers : [],
          supportStaff: Array.isArray(support) ? support : []
        };
      }
      throw primaryErr;
    }
  }

  async function patchedGlobalSearch() {
    const scopeEl = global.document.getElementById("imisSearchScope") || global.document.getElementById("searchScope");
    const scope = String(scopeEl?.value || "all");
    const mapped = { staff: "staff", teachers: "teachers", learners: "learners", exams: "exams", all: "all" }[scope] || scope;
    const qRaw = String(global.document.getElementById("globalSearch")?.value || "").trim();
    const q = norm(qRaw);

    if (mapped === "learners") {
      hideDashboardForSearch();
      if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton(null);
      global.currentModule = "search";
      if (typeof global.stopDashboardAutoRefresh === "function") global.stopDashboardAutoRefresh();
      const title = global.document.getElementById("moduleTitle");
      if (title) title.textContent = qRaw ? `LEARNERS SEARCH: ${qRaw}` : "LEARNERS REGISTER";
      global.document.getElementById("formArea").innerHTML = `<div id="searchResultsPanels" class="search-results-panels"></div>`;
      const host = global.document.getElementById("searchResultsPanels");
      const res = await fetchSearchApi("learners", qRaw);
      const learners = Array.isArray(res?.learners) ? res.learners : [];
      host.innerHTML =
        learnerRows(learners) ||
        '<section class="dashboard-section search-scope-table search-scope-table--gold"><h4>No Results</h4><p class="small-note">No learners matched.</p></section>';
      wireScrollButtons(host);
      const cards = global.document.getElementById("cards");
      if (cards) cards.innerHTML = `<div class="card stats-card"><h4>Learners Found</h4><p>${learners.length}</p></div>`;
      host.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (["staff", "teachers", "exams"].includes(mapped)) {
      hideDashboardForSearch();
      if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton(null);
      global.currentModule = "search";
      if (typeof global.stopDashboardAutoRefresh === "function") global.stopDashboardAutoRefresh();
      const title = global.document.getElementById("moduleTitle");
      if (title) title.textContent = qRaw ? `SEARCH RESULTS: ${qRaw}` : `SEARCH RESULTS: ${mapped.toUpperCase()}`;
      global.document.getElementById("formArea").innerHTML = `<div id="searchResultsPanels" class="search-results-panels"></div>`;
      const host = global.document.getElementById("searchResultsPanels");
      if (mapped === "exams") {
        host.innerHTML = `<section class="dashboard-section search-scope-table search-scope-table--gold"><h4>Exams — Merit List Generator</h4><p class="small-note">Open Examination &amp; Assessment for ranked results.</p><button type="button" class="ax-btn ax-btn--view ax-btn--sm" id="imisSearchOpenMeritList">Open Merit List Generator</button></section>`;
        global.document.getElementById("imisSearchOpenMeritList")?.addEventListener("click", () => {
          if (typeof global.openModule === "function") global.openModule("system-cbc-editor", { examTab: "merit-list" });
        });
        return;
      }
      const TEACHER_COLS = ["full_name", "tsc_number", "id_number", "category", "major_subject", "phone_number", "email_address", "employment_status"];
      const SUPPORT_COLS = ["full_name", "staff_number", "id_number", "position_department", "phone_number", "email_address", "employment_status"];
      const searchTarget = mapped === "staff" ? "staff" : "teachers";
      const res = await fetchSearchApi(searchTarget, qRaw);
      const teachers = Array.isArray(res?.teachers) ? res.teachers : [];
      const support = mapped === "staff" && Array.isArray(res?.supportStaff) ? res.supportStaff : [];
      const parts = [];
      if (teachers.length || mapped !== "staff") {
        parts.push(
          section(
            "Teachers",
            ["Full Name", "TSC No.", "ID No.", "Category", "Learning Area", "Phone", "Email", "Status"],
            teachers.map((row) => TEACHER_COLS.map((k) => String(row[k] ?? "-") || "-"))
          )
        );
      }
      if (mapped === "staff" && support.length) {
        parts.push(
          section(
            "Support Staff",
            ["Full Name", "Service No.", "ID No.", "Position", "Phone", "Email", "Status"],
            support.map((row) => SUPPORT_COLS.map((k) => String(row[k] ?? "-") || "-"))
          )
        );
      }
      host.innerHTML = parts.join("") || '<p class="small-note">No staff records matched.</p>';
      wireScrollButtons(host);
      return;
    }

    global.document.body.classList.remove("search-results-only");
    if (typeof global.globalSearch === "function") await global.globalSearch();
  }

  global.imisPatchedGlobalSearch = patchedGlobalSearch;

  function wire() {
    const btn = global.document.getElementById("searchButton");
    const input = global.document.getElementById("globalSearch");
    if (btn) {
      btn.addEventListener("click", () => patchedGlobalSearch().catch((e) => global.imisNotify?.(e.message, "error")));
    }
    if (input) {
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          patchedGlobalSearch().catch((err) => global.imisNotify?.(err.message, "error"));
        }
      });
    }
  }

  if (global.document.readyState === "loading") {
    global.document.addEventListener("DOMContentLoaded", wire, { once: true });
  } else {
    wire();
  }
})(window);
