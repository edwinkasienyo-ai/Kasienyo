/**
 * Vacancy Advertisement Management — v329 (Vacancies module)
 */
(function (global) {
  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function escAttr(v) {
    return esc(v).replace(/'/g, "&#39;");
  }

  function learningAreaOptions() {
    const base =
      typeof getDashboardLearningAreaCatalog === "function"
        ? getDashboardLearningAreaCatalog()
        : Array.isArray(global.meta?.subjectOptions)
          ? global.meta.subjectOptions
          : [];
    const extras = ["ALL", "Any"];
    return [...extras, ...base.filter((a) => a && !extras.includes(a))];
  }

  function buildHubHtml() {
    const areas = learningAreaOptions()
      .map((a) => `<option value="${escAttr(a)}">${esc(a)}</option>`)
      .join("");
    return `
    <section id="vacancyAdvertisementSection" class="dashboard-section admission-av-hub submodule-section-gold">
      <h4>Vacancy Advertisement Management</h4>
      <div class="av-hub-form">
        <div class="av-hub-row">
          <label class="av-hub-field"><span>Type</span>
            <select id="vaVacancyType">
              <option value="">Select type</option>
              <option value="teacher">Teacher Vacancy</option>
              <option value="support_staff">Support Staff Vacancy</option>
              <option value="bom">BoM Membership</option>
            </select>
          </label>
        </div>
        <div class="av-hub-row av-hub-row--teacher" hidden>
          <label class="av-hub-field"><span>Deployment Category</span>
            <select id="vaDeployCategory">
              <option value="">Select</option>
              <option>ECD</option><option>Primary</option><option>Junior Secondary</option><option>Senior Secondary</option><option>International School</option>
            </select>
          </label>
          <label class="av-hub-field av-hub-major-wrap"><span>Major Learning Area</span>
            <select id="vaMajorArea"><option value="">Select</option>${areas}</select>
          </label>
          <label class="av-hub-field av-hub-other-wrap"><span>Other Learning Area</span>
            <select id="vaOtherArea"><option value="">Select</option>${areas}</select>
          </label>
        </div>
        <div class="av-hub-row av-hub-row--support" hidden>
          <label class="av-hub-field av-hub-field--grow"><span>Vacancy Description</span>
            <input id="vaSupportDesc" type="text" placeholder="Describe the role" />
          </label>
          <label class="av-hub-field"><span>Position Advertised</span>
            <input id="vaPositionAdv" type="text" placeholder="e.g. Cook" />
          </label>
        </div>
        <div class="av-hub-row av-hub-row--slots" hidden>
          <label class="av-hub-field"><span>No. of Vacancies</span>
            <input id="vaSlots" type="number" min="1" value="1" />
          </label>
          <label class="av-hub-field"><span>Opening Date</span>
            <input id="vaOpenDate" type="date" />
          </label>
          <label class="av-hub-field"><span>Closing Date</span>
            <input id="vaCloseDate" type="date" />
          </label>
          <label class="av-hub-field av-hub-field--grow"><span>Comment</span>
            <input id="vaComment" type="text" placeholder="Optional notes" />
          </label>
          <label class="av-hub-field av-hub-field--icon">
            <span>Save</span>
            <button type="button" id="vaSaveBtn" class="search-action-icon save" title="Save">💾</button>
          </label>
        </div>
      </div>
    </section>
    <section id="vacancyAdvertisementDatabaseSection" class="dashboard-section admission-av-db">
      <h4>Vacancy Advertisement Database</h4>
      <div id="vaVacancyDatabase" class="av-vacancy-db-list"></div>
    </section>`;
  }

  function isPrimaryOrEcd(deploy) {
    const d = String(deploy || "").toLowerCase();
    return d === "ecd" || d === "primary";
  }

  function syncTeacherFields() {
    const deploy = document.getElementById("vaDeployCategory")?.value || "";
    const hideSubjects = isPrimaryOrEcd(deploy);
    document.querySelectorAll("#vacancyAdvertisementSection .av-hub-major-wrap, #vacancyAdvertisementSection .av-hub-other-wrap").forEach((el) => {
      el.hidden = hideSubjects;
      el.querySelector("select")?.toggleAttribute("disabled", hideSubjects);
    });
    if (hideSubjects) {
      const m = document.getElementById("vaMajorArea");
      const o = document.getElementById("vaOtherArea");
      if (m) m.value = "ALL";
      if (o) o.value = "ALL";
    }
    syncSlotsRow();
  }

  function syncSlotsRow() {
    const type = String(document.getElementById("vaVacancyType")?.value || "");
    const slotsRow = document.querySelector("#vacancyAdvertisementSection .av-hub-row--slots");
    if (!type) {
      if (slotsRow) slotsRow.hidden = true;
      return;
    }
    if (type === "teacher") {
      const deploy = document.getElementById("vaDeployCategory")?.value || "";
      if (!deploy) {
        if (slotsRow) slotsRow.hidden = true;
        return;
      }
      if (!isPrimaryOrEcd(deploy)) {
        const major = document.getElementById("vaMajorArea")?.value || "";
        const other = document.getElementById("vaOtherArea")?.value || "";
        if (!major || !other) {
          if (slotsRow) slotsRow.hidden = true;
          return;
        }
      }
    }
    if (type === "support_staff") {
      const desc = String(document.getElementById("vaSupportDesc")?.value || "").trim();
      const pos = String(document.getElementById("vaPositionAdv")?.value || "").trim();
      if (!desc || !pos) {
        if (slotsRow) slotsRow.hidden = true;
        return;
      }
    }
    if (slotsRow) slotsRow.hidden = false;
  }

  function syncTypePanels() {
    const type = String(document.getElementById("vaVacancyType")?.value || "");
    const teacherRow = document.querySelector("#vacancyAdvertisementSection .av-hub-row--teacher");
    const supportRow = document.querySelector("#vacancyAdvertisementSection .av-hub-row--support");
    const slotsRow = document.querySelector("#vacancyAdvertisementSection .av-hub-row--slots");
    if (teacherRow) teacherRow.hidden = type !== "teacher";
    if (supportRow) supportRow.hidden = type !== "support_staff";
    if (type === "bom") syncSlotsRow();
    else if (type === "teacher") syncTeacherFields();
    else if (type === "support_staff") syncSlotsRow();
    else if (slotsRow) slotsRow.hidden = true;
  }

  function rowLabel(key) {
    if (typeof toLabel === "function") return toLabel(key);
    return String(key || "").replace(/_/g, " ");
  }

  function paintDatabase(rows = []) {
    const host = document.getElementById("vaVacancyDatabase");
    if (!host) return;
    if (!rows.length) {
      host.innerHTML = `<p class="small-note">No vacancy advertisements yet.</p>`;
      return;
    }
    const keys = [
      "vacancy_type",
      "deployment_category",
      "major_learning_area",
      "other_learning_area",
      "position_advertised",
      "description_text",
      "slots",
      "opening_date",
      "deadline_date",
      "comment_text"
    ];
    host.innerHTML = rows
      .map((row) => {
        const cells = keys
          .filter((k) => row[k] !== null && row[k] !== undefined && String(row[k]).trim() !== "")
          .map(
            (k) => `<div class="av-vacancy-db-cell">
              <span class="av-vacancy-db-label">${esc(rowLabel(k))}</span>
              <span class="av-vacancy-db-value">${esc(row[k])}</span>
            </div>`
          )
          .join("");
        const id = Number(row.id || 0);
        const demo = row.is_demo ? " (demo)" : "";
        return `<div class="av-vacancy-db-row" data-va-id="${id}">
          <div class="av-vacancy-db-grid">${cells || `<span>${esc(row.title || "Vacancy")}${demo}</span>`}</div>
          <span class="av-vacancy-db-actions">
            <button type="button" class="search-action-icon view" data-va-view="${id}" title="View">👁</button>
            <button type="button" class="search-action-icon delete" data-va-del="${id}" title="Delete">🗑</button>
          </span>
        </div>`;
      })
      .join("");
    host.querySelectorAll("[data-va-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.dataset.vaDel || 0);
        if (!id || id < 0 || !window.confirm("Delete this vacancy?")) return;
        try {
          await request(`/api/vacancies/vacancy-advertisements/${id}`, { method: "DELETE" });
          await loadDatabase();
        } catch (e) {
          alert(e.message);
        }
      });
    });
    host.querySelectorAll("[data-va-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const row = rows.find((r) => Number(r.id) === Number(btn.dataset.vaView));
        alert(JSON.stringify(row, null, 2));
      });
    });
  }

  async function loadDatabase() {
    const DEMO_ROWS = [
      { id: -9001, vacancy_type: "teacher", deployment_category: "Junior Secondary", major_learning_area: "Mathematics", other_learning_area: "Any", slots: 2, opening_date: new Date().toISOString().slice(0, 10), deadline_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10), comment_text: "Demo teacher vacancy", title: "Teacher — Mathematics", status: "open", is_demo: 1 },
      { id: -9002, vacancy_type: "support_staff", description_text: "Kitchen assistant required", position_advertised: "Cook", slots: 1, opening_date: new Date().toISOString().slice(0, 10), deadline_date: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10), comment_text: "Demo support vacancy", title: "Support — Cook", status: "open", is_demo: 1 },
      { id: -9003, vacancy_type: "bom", slots: 2, opening_date: new Date().toISOString().slice(0, 10), deadline_date: new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10), comment_text: "Demo BoM vacancy", title: "BoM Membership", status: "open", is_demo: 1 }
    ];

    function isVacanciesDemoViewer() {
      if (typeof global.isVacanciesDemoViewer === "function") return global.isVacanciesDemoViewer();
      const r = String(portalContext?.role || global.portalContext?.role || "").toUpperCase();
      return (typeof isSuperSystemDeveloperPortal === "function" && isSuperSystemDeveloperPortal()) ||
        r === "SYSTEM_ADMINISTRATOR" || r === "ICT_MANAGER";
    }

    function setDemoBadge(showBadge) {
      const section = document.getElementById("vacancyAdvertisementDatabaseSection");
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

    try {
      const data = await request("/api/vacancies/vacancy-advertisements");
      let rows = Array.isArray(data?.rows) ? data.rows : [];
      let usedDemo = false;
      if (!rows.length && isVacanciesDemoViewer()) {
        rows = DEMO_ROWS.slice();
        usedDemo = true;
      }
      setDemoBadge(usedDemo);
      global.__vaVacancyRows = rows;
      paintDatabase(rows);
    } catch (e) {
      if (isVacanciesDemoViewer()) {
        setDemoBadge(true);
        global.__vaVacancyRows = DEMO_ROWS.slice();
        paintDatabase(DEMO_ROWS);
      } else {
        setDemoBadge(false);
        global.__vaVacancyRows = [];
        paintDatabase([]);
      }
    }
  }

  async function saveVacancy() {
    const type = String(document.getElementById("vaVacancyType")?.value || "");
    if (!type) {
      alert("Select vacancy type.");
      return;
    }
    const body = {
      vacancy_type: type,
      slots: Number(document.getElementById("vaSlots")?.value || 1),
      opening_date: document.getElementById("vaOpenDate")?.value || null,
      closing_date: document.getElementById("vaCloseDate")?.value || null,
      comment: document.getElementById("vaComment")?.value || ""
    };
    if (type === "teacher") {
      body.deployment_category = document.getElementById("vaDeployCategory")?.value || "";
      body.major_learning_area = document.getElementById("vaMajorArea")?.value || "";
      body.other_learning_area = document.getElementById("vaOtherArea")?.value || "";
      body.title = `Teacher — ${body.deployment_category || "General"}`;
    } else if (type === "support_staff") {
      body.vacancy_description = document.getElementById("vaSupportDesc")?.value || "";
      body.position_advertised = document.getElementById("vaPositionAdv")?.value || "";
      body.title = `Support — ${body.position_advertised || "Staff"}`;
    } else {
      body.title = "BoM Membership";
    }
    try {
      await request("/api/vacancies/vacancy-advertisements", { method: "POST", body: JSON.stringify(body) });
      alert("Vacancy saved.");
      await loadDatabase();
    } catch (e) {
      alert(e.message);
    }
  }

  function wireVacancyAdvertisementHub() {
    const section = document.getElementById("vacancyAdvertisementSection");
    if (!section || section.dataset.vaWired === "1") {
      loadDatabase();
      return;
    }
    section.dataset.vaWired = "1";
    document.getElementById("vaVacancyType")?.addEventListener("change", syncTypePanels);
    document.getElementById("vaDeployCategory")?.addEventListener("change", syncTeacherFields);
    document.getElementById("vaMajorArea")?.addEventListener("change", syncSlotsRow);
    document.getElementById("vaOtherArea")?.addEventListener("change", syncSlotsRow);
    document.getElementById("vaSupportDesc")?.addEventListener("input", syncSlotsRow);
    document.getElementById("vaPositionAdv")?.addEventListener("input", syncSlotsRow);
    document.getElementById("vaSaveBtn")?.addEventListener("click", saveVacancy);
    loadDatabase();
  }

  global.IMIS_VACANCY_ADVERTISEMENT_HUB = { buildHubHtml, wireVacancyAdvertisementHub };
  global.wireVacancyAdvertisementHub = wireVacancyAdvertisementHub;
})(typeof window !== "undefined" ? window : globalThis);
