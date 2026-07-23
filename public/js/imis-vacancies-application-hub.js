/**
 * Vacancies Application Hub — teaching & support staff — v330
 */
(function (global) {
  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  const TEACHING_DEMO = [
    {
      id: -701,
      applicant_name: "Demo Teacher",
      id_number: "28471903",
      mobile_number: "0712345678",
      applicant_email: "demo.teacher@example.com",
      tracking_number: "DEMO-VAC-TCH-2026",
      deployment_category: "Junior Secondary",
      created_at: "2026-06-10",
      major_learning_area: "Mathematics",
      other_learning_area: "Physics",
      status: "UNDER_REVIEW"
    },
    {
      id: -702,
      applicant_name: "Grace Wanjiku",
      id_number: "30192847",
      mobile_number: "0723456789",
      applicant_email: "grace@demo.imis",
      deployment_category: "Primary",
      created_at: "2026-06-09",
      major_learning_area: "ALL",
      other_learning_area: "ALL",
      status: "SUBMITTED"
    }
  ];

  const SUPPORT_DEMO = [
    {
      id: -801,
      applicant_name: "Demo Support Staff",
      id_number: "11223344",
      mobile_number: "0745678901",
      applicant_email: "demo.support@example.com",
      tracking_number: "DEMO-VAC-SUP-2026",
      job_type: "Cook",
      deployment_category: "Support",
      created_at: "2026-06-11",
      major_learning_area: "-",
      other_learning_area: "-",
      status: "SUBMITTED"
    }
  ];

  function isVacanciesDemoViewer() {
    if (typeof global.isVacanciesDemoViewer === "function") return global.isVacanciesDemoViewer();
    const r = String(portalContext?.role || global.portalContext?.role || "").toUpperCase();
    return (typeof isSuperSystemDeveloperPortal === "function" && isSuperSystemDeveloperPortal()) ||
      r === "SYSTEM_ADMINISTRATOR" || r === "ICT_MANAGER";
  }

  function staffType(options = {}) {
    return String(options?.vacanciesStaffType || "teaching").toLowerCase() === "support" ? "support" : "teaching";
  }

  function categoryParam(type) {
    return type === "support" ? "support_staff" : "teaching_staff";
  }

  function hubTitle(type) {
    return type === "support" ? "Vacancies Application Hub (Support Staff)" : "Vacancies Application Hub (Teaching)";
  }

  function demoFor(type) {
    return type === "support" ? SUPPORT_DEMO : TEACHING_DEMO;
  }

  function setDemoBadge(showBadge) {
    const section = document.getElementById("vacanciesApplicationHubSection");
    if (!section) return;
    let badge = section.querySelector(".imis-demo-ssd-badge");
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "imis-demo-ssd-badge";
      section.querySelector("h4")?.insertAdjacentElement("afterend", badge);
    }
    badge.textContent = "Demo preview (SSD)";
    badge.hidden = !showBadge;
  }

  function buildHubHtml(options = {}) {
    const type = staffType(options);
    const prefix = type === "support" ? "vahs" : "vaht";
    return `
    <section id="vacanciesApplicationHubSection" class="dashboard-section imis-gold-hub submodule-section-gold" data-vah-staff="${esc(type)}">
      <h4>${esc(hubTitle(type))}</h4>
      <p class="small-note">Applications received from the vacancies portal.</p>
      <div class="imis-gold-hub__toolbar">
        <label class="av-hub-field"><span>Status</span>
          <select id="${prefix}StatusFilter">
            <option value="">All</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="UNDER_REVIEW">Under review</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </label>
        <button type="button" id="${prefix}RefreshBtn" class="search-action-icon view" title="Refresh">↻</button>
      </div>
      <div class="imis-gold-hub__table-wrap">
        <table class="dashboard-table imis-gold-hub__table">
          <thead><tr>
            <th>No</th><th>Name</th><th>Mobile No.</th><th>Email</th><th>Deployment Category</th><th>Date</th><th>Major LA</th><th>Other LA</th><th>Status</th>
          </tr></thead>
          <tbody id="${prefix}TableBody"></tbody>
        </table>
      </div>
    </section>`;
  }

  function renderRows(prefix, rows = []) {
    const tbody = document.getElementById(`${prefix}TableBody`);
    if (!tbody) return;
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="small-note">No applications.</td></tr>`;
      return;
    }
    tbody.innerHTML = rows
      .map((row, idx) => {
        const date = String(row.created_at || "").slice(0, 10);
        const deploy = row.deployment_category || row.level_name || row.job_type || "-";
        const mobile = row.mobile_number || row.applicant_phone || "-";
        return `<tr>
          <td>${idx + 1}</td>
          <td>${esc(row.applicant_name || "-")}</td>
          <td>${esc(mobile)}</td>
          <td>${esc(row.applicant_email || "-")}</td>
          <td>${esc(deploy)}</td>
          <td>${esc(date)}</td>
          <td>${esc(row.major_learning_area || "-")}</td>
          <td>${esc(row.other_learning_area || row.other_learning_areas || "-")}</td>
          <td>${esc(row.status || "-")}</td>
        </tr>`;
      })
      .join("");
  }

  async function loadRows(options = {}) {
    const type = staffType(options);
    const prefix = type === "support" ? "vahs" : "vaht";
    const status = document.getElementById(`${prefix}StatusFilter`)?.value || "";
    const cat = categoryParam(type);
    const qsParts = [`category=${encodeURIComponent(cat)}`];
    if (status) qsParts.push(`status=${encodeURIComponent(status)}`);
    let usedDemo = false;
    try {
      const data = await request(`/api/vacancies/applications?${qsParts.join("&")}`);
      let rows = Array.isArray(data?.applications) ? data.applications : [];
      if (!rows.length && isVacanciesDemoViewer()) {
        rows = status
          ? demoFor(type).filter((r) => String(r.status || "").toUpperCase() === status.toUpperCase())
          : demoFor(type).slice();
        usedDemo = rows.length > 0;
      }
      setDemoBadge(usedDemo);
      renderRows(prefix, rows);
    } catch (e) {
      if (isVacanciesDemoViewer()) {
        setDemoBadge(true);
        renderRows(prefix, demoFor(type));
      } else {
        setDemoBadge(false);
        renderRows(prefix, []);
      }
    }
  }

  function wireVacanciesApplicationHub(options = {}) {
    const type = staffType(options);
    const prefix = type === "support" ? "vahs" : "vaht";
    const section = document.getElementById("vacanciesApplicationHubSection");
    if (!section || section.dataset.vahWired === "1") {
      loadRows(options);
      return;
    }
    section.dataset.vahWired = "1";
    global.__vahStaffType = type;
    document.getElementById(`${prefix}RefreshBtn`)?.addEventListener("click", () => loadRows(options));
    document.getElementById(`${prefix}StatusFilter`)?.addEventListener("change", () => loadRows(options));
    loadRows(options);
  }

  global.IMIS_VACANCIES_APPLICATION_HUB = {
    buildHubHtml,
    wireVacanciesApplicationHub,
    TEACHING_DEMO,
    SUPPORT_DEMO
  };
  global.wireVacanciesApplicationHub = wireVacanciesApplicationHub;
})(typeof window !== "undefined" ? window : globalThis);
