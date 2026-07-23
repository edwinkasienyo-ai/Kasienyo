/**
 * IMIS Users Profile and Bio Data Management hub — gold theme v356
 */
(function (global) {
  const CATEGORIES = [
    { key: "management-teachers", label: "Teacher", sidebarId: "staff-teacher-bio" },
    { key: "management-non-teaching", label: "Support Staff", sidebarId: "staff-support-bio" },
    {
      key: "management-teachers",
      label: "TP/VL",
      presetCategory: "TP/PTC/VL",
      sidebarId: "staff-tp-bio"
    },
    { key: "management-bom", label: "BoM", sidebarId: "staff-bom-bio" },
    { key: "management-pa", label: "PA", sidebarId: "staff-pa-bio" },
    { key: "management-sponsors", label: "Sponsors", sidebarId: "staff-sponsors-bio" },
    { key: "management-service-providers", label: "Service Providers", sidebarId: "staff-sp-bio" }
  ];

  const DB_COLUMNS = {
    "management-teachers": [
      { key: "id", label: "Teacher ID" },
      { key: "full_name", label: "Full Name" },
      { key: "tsc_number", label: "TSC No." },
      { key: "id_number", label: "ID No." },
      { key: "category", label: "Category" },
      { key: "phone_number", label: "Phone" },
      { key: "email_address", label: "Email" },
      { key: "biodata_taken", label: "Bio Taken" }
    ],
    "management-non-teaching": [
      { key: "id", label: "Id" },
      { key: "full_name", label: "Full Name" },
      { key: "staff_number", label: "Service No." },
      { key: "id_number", label: "ID No." },
      { key: "phone_number", label: "Phone" },
      { key: "email_address", label: "Email" },
      { key: "position_department", label: "Position" },
      { key: "biodata_taken", label: "Bio Taken" }
    ],
    "management-bom": [
      { key: "id", label: "Id" },
      { key: "full_name", label: "Full Name" },
      { key: "id_number", label: "ID No." },
      { key: "position", label: "Position" },
      { key: "phone_number", label: "Phone" },
      { key: "email_address", label: "Email" },
      { key: "biodata_taken", label: "Bio Taken" }
    ],
    "management-pa": [
      { key: "id", label: "Id" },
      { key: "full_name", label: "Full Name" },
      { key: "id_number", label: "ID No." },
      { key: "position", label: "Position" },
      { key: "phone_number", label: "Phone" },
      { key: "email_address", label: "Email" },
      { key: "biodata_taken", label: "Bio Taken" }
    ],
    "management-sponsors": [
      { key: "id", label: "Id" },
      { key: "full_name", label: "Full Name" },
      { key: "organisation_name", label: "Organisation" },
      { key: "id_number", label: "ID No." },
      { key: "phone_number", label: "Phone" },
      { key: "email_address", label: "Email" },
      { key: "biodata_taken", label: "Bio Taken" }
    ],
    "management-service-providers": [
      { key: "id", label: "Id" },
      { key: "full_name", label: "Full Name" },
      { key: "company_name", label: "Company" },
      { key: "id_number", label: "ID No." },
      { key: "phone_number", label: "Phone" },
      { key: "email_address", label: "Email" },
      { key: "biodata_taken", label: "Bio Taken" }
    ]
  };

  let __uphRegistrySyncTimer = null;

  function stopRegistrySyncTimer() {
    if (__uphRegistrySyncTimer) {
      clearInterval(__uphRegistrySyncTimer);
      __uphRegistrySyncTimer = null;
    }
  }

  async function refreshBiodataFromRegistry(mount, cat) {
    const moduleKey = cat?.key;
    const config = global.moduleConfigs?.[moduleKey];
    if (!config || !mount) return;
    try {
      let rows = await request(staffBiodataEndpoint(cat, config));
      rows = Array.isArray(rows) ? rows : [];
      rows = filterRowsForStaffCategory(rows, cat);
      if (!rows.length) rows = filterRowsForStaffCategory(demoRowsFor(moduleKey), cat);
      await enrichBioStatus(moduleKey, rows);
      rows.sort((a, b) => Number(a.id || 0) - Number(b.id || 0));
      mount.__uphRows = rows;
      global.__uphDatabaseRows = rows.slice();
      const searchQuery = mount.querySelector("#uphBiodataSearch")?.value || "";
      updateBiodataTableBody(mount, rows, moduleKey, searchQuery);
    } catch (_) {
      /* silent background refresh */
    }
  }

  function startRegistrySyncTimer(mount, cat) {
    stopRegistrySyncTimer();
    if (!mount || !cat) return;
    const syncKeys = new Set([
      "management-teachers",
      "management-non-teaching",
      "management-bom",
      "management-pa",
      "management-sponsors",
      "management-service-providers"
    ]);
    if (!syncKeys.has(cat.key)) return;
    __uphRegistrySyncTimer = setInterval(() => {
      const token = Number(global.__uphRenderToken || 0);
      if (!token || !document.getElementById("uphCategoryMount")) {
        stopRegistrySyncTimer();
        return;
      }
      refreshBiodataFromRegistry(mount, cat).catch(() => {});
    }, 5000);
  }

  function staffBiodataEndpoint(cat, config) {
    const base = String(config?.endpoint || "");
    if (cat?.key !== "management-teachers" || !base) return base;
    if (cat.presetCategory === "TP/PTC/VL") return `${base}?bio_category=tp-vl`;
    if (!cat.presetCategory) return `${base}?bio_category=teacher`;
    return base;
  }

  function filterRowsForStaffCategory(rows, cat) {
    if (!Array.isArray(rows) || cat?.key !== "management-teachers") return rows;
    const isTpRow = (row) => {
      const category = String(row.category || "").toUpperCase();
      const role = String(row.user_role || row.registry_role || "").toUpperCase();
      return category.includes("TP/PTC") || category.includes("TP/VL") || role.startsWith("TP_");
    };
    if (cat.presetCategory === "TP/PTC/VL") return rows.filter(isTpRow);
    if (!cat.presetCategory) return rows.filter((row) => !isTpRow(row));
    return rows;
  }

  function biodataTitle(cat) {
    return `${cat.label} Bio Data`;
  }

  function categorySubNavHtml(cat, activeView) {
    const biodata = activeView === "biodata" ? " is-active" : "";
    const profile = activeView === "profile" ? " is-active" : "";
    const database = activeView === "database" ? " is-active" : "";
    return `
      <nav class="imis-uph-subnav imis-uph-subnav--inline imis-uph-subnav--tabs" aria-label="${esc(cat.label)} sub-modules">
        <button type="button" class="imis-uph-subnav-btn imis-uph-subnav-btn--tab${biodata}" data-uph-sub="biodata">${esc(biodataTitle(cat))}</button>
        <button type="button" class="imis-uph-subnav-btn imis-uph-subnav-btn--tab${profile}" data-uph-sub="profile">New / Edit Profile</button>
        <button type="button" class="imis-uph-subnav-btn imis-uph-subnav-btn--tab${database}" data-uph-sub="database">Database</button>
      </nav>`;
  }

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function escAttr(v) {
    return esc(v).replace(/'/g, "&#39;");
  }

  const DEMO_ROWS = {
    "management-teachers": [
      { id: 9001, full_name: "Grace Wanjiku", tsc_number: "482910", id_number: "28471903", category: "Junior Secondary", phone_number: "0712345678", email_address: "grace@demo.imis", employment_status: "Active", is_demo: true },
      { id: 9002, full_name: "Peter Ochieng", tsc_number: "773821", id_number: "30192847", category: "Senior Secondary", phone_number: "0723456789", email_address: "peter@demo.imis", employment_status: "Active", is_demo: true },
      { id: 9003, full_name: "Jane Muthoni", tsc_number: "551204", id_number: "31245678", category: "Primary", phone_number: "0734567890", email_address: "jane@demo.imis", employment_status: "Active", is_demo: true }
    ],
    "management-non-teaching": [
      { id: 9101, full_name: "Mary Akinyi", id_number: "11223344", staff_number: "SS-001", phone_number: "0745678901", email_address: "mary@demo.imis", employment_status: "Active", is_demo: true }
    ],
    "management-bom": [
      { id: 9301, full_name: "Sarah Njeri", id_number: "66778899", position: "Chairperson", phone_number: "0756789012", email_address: "sarah@demo.imis", employment_status: "Active", is_demo: true }
    ],
    "management-pa": [
      { id: 9401, full_name: "Lucy Chebet", id_number: "77889900", position: "Member", phone_number: "0767890123", email_address: "lucy@demo.imis", employment_status: "Active", is_demo: true }
    ],
    "management-sponsors": [
      { id: 9501, full_name: "David Kimani", id_number: "88990011", organisation_name: "THE IMIS ENTERPRISE LIMITED", phone_number: "0778901234", email_address: "david@demo.imis", employment_status: "Active", is_demo: true }
    ],
    "management-service-providers": [
      { id: 9601, full_name: "Bright Supplies Ltd", company_name: "Bright Supplies Ltd", id_number: "SP-001", phone_number: "0789012345", email_address: "info@bright.demo", employment_status: "Active", is_demo: true }
    ]
  };

  function canShowStaffProfileDemos() {
    return Boolean(global.isSuperSystemDeveloperPortal?.()) && !global.IMIS_DISABLE_ALL_DEMOS;
  }

  function isUphDemoRow(rowOrId) {
    const id = typeof rowOrId === "object" && rowOrId ? Number(rowOrId.id) : Number(rowOrId);
    if (!id) return false;
    if (typeof rowOrId === "object" && rowOrId?.is_demo) return true;
    return id >= 9000 && id <= 9699;
  }

  function demoRowsFor(moduleKey) {
    if (!canShowStaffProfileDemos()) return [];
    return Array.isArray(DEMO_ROWS[moduleKey]) ? DEMO_ROWS[moduleKey] : [];
  }

  function resolveCategory(options = {}) {
    const staffCategory = String(options?.staffCategory || "").trim();
    const preset = String(options?.presetCategory || "").trim();
    const sidebarId = String(options?.sidebarId || "").trim();
    if (sidebarId) {
      const bySidebar = CATEGORIES.find((c) => c.sidebarId === sidebarId);
      if (bySidebar) return bySidebar;
    }
    if (!staffCategory) return null;
    return (
      CATEGORIES.find((c) => c.key === staffCategory && (c.presetCategory || "") === preset) ||
      CATEGORIES.find((c) => c.key === staffCategory && !c.presetCategory) ||
      null
    );
  }

  function columnsFor(moduleKey) {
    return DB_COLUMNS[moduleKey] || DB_COLUMNS["management-teachers"];
  }

  function formatStaffDisplayId(value, moduleKey) {
    const raw = String(value ?? "").trim();
    if (!raw || raw === "—") return "—";
    if (/^\d+$/.test(raw)) {
      return String(raw).padStart(3, "0");
    }
    return raw;
  }

  function biodataSearchKeys(moduleKey) {
    if (moduleKey === "management-teachers") {
      return ["id", "full_name", "tsc_number", "id_number"];
    }
    if (moduleKey === "management-non-teaching") {
      return ["id", "full_name", "staff_number", "id_number"];
    }
    return ["id", "full_name", "id_number", "phone_number", "email_address"];
  }

  function filterBiodataRows(rows, queryText, moduleKey) {
    const q = String(queryText || "").trim().toLowerCase();
    if (!q) return rows;
    const keys = biodataSearchKeys(moduleKey);
    return rows.filter((row) =>
      keys.some((key) => {
        const val = key === "id" ? formatStaffDisplayId(row[key], moduleKey) : String(row[key] ?? "");
        return val.toLowerCase().includes(q);
      })
    );
  }

  function biodataGridTemplate(moduleKey, cols) {
    if (moduleKey === "management-teachers") {
      return "46px minmax(118px,1.35fr) 62px 62px 72px 78px minmax(88px,1fr) 58px minmax(250px,auto)";
    }
    const dataCols = cols
      .filter((c) => c.key !== "biodata_taken")
      .map((c) => (c.key === "id" ? "46px" : c.key === "full_name" ? "minmax(118px,1.35fr)" : "minmax(58px,0.9fr)"))
      .join(" ");
    return `${dataCols} 58px minmax(220px,auto)`;
  }

  function bioActionsHtml(recordId, moduleKey) {
    return `<span class="imis-uph-bio-actions imis-uph-bio-actions--xs" data-uph-id="${escAttr(recordId)}" data-uph-module="${escAttr(moduleKey)}">
      <button type="button" class="search-action-icon edit imis-uph-bio-icon" title="Edit" data-uph-action="edit">✎</button>
      <button type="button" class="search-action-icon save imis-uph-bio-icon" title="Save" data-uph-action="save">💾</button>
      <button type="button" class="search-action-icon delete imis-uph-bio-icon" title="Delete" data-uph-action="delete">🗑</button>
      <button type="button" class="search-action-icon view imis-uph-bio-icon" title="View" data-uph-action="view">👁</button>
      <button type="button" class="search-action-icon suspend imis-uph-bio-icon" title="Suspend" data-uph-action="suspend">⏸</button>
      <button type="button" class="search-action-icon desuspend imis-uph-bio-icon" title="Unsuspend" data-uph-action="unsuspend">⏯</button>
      <button type="button" class="search-action-icon deactivate imis-uph-bio-icon" title="Block" data-uph-action="block">⛔</button>
      <button type="button" class="search-action-icon activate imis-uph-bio-icon" title="Unblock" data-uph-action="unblock">▶</button>
    </span>`;
  }

  function rowsToExportObjects(rows, cols) {
    return rows.map((row) => {
      const out = {};
      cols.forEach((col) => {
        out[col.label] = row[col.key] ?? "-";
      });
      return out;
    });
  }

  function printDatabaseRows(title, rows, cols) {
    const w = global.open("", "_blank", "noopener,noreferrer,width=1200,height=800");
    if (!w) {
      alert("Allow pop-ups to print.");
      return;
    }
    const lh = global.IMIS_INSTITUTION_LETTERHEAD;
    const docTitle = String(title || "Bio Data").replace(/\s—\sDatabase.*/i, "").trim();
    const letterheadHtml =
      lh?.buildLetterheadHtml?.({
        documentTitle: `${docTitle.toUpperCase()} — DATABASE`,
        totalCount: rows.length
      }) || `<h2>${esc(title)}</h2>`;
    const lhStyles = lh?.letterheadPrintStyles?.() || "";
    const head = cols.map((c) => `<th>${esc(c.label)}</th>`).join("");
    const body = rows
      .map((row) => `<tr>${cols.map((c) => `<td>${esc(row[c.key] ?? "-")}</td>`).join("")}</tr>`)
      .join("");
    w.document.write(`<!DOCTYPE html><html><head><title>${esc(title)}</title>
      <style>
        @page { size: A4 landscape; margin: 12mm; }
        body { font-family: Arial, sans-serif; font-size: 10px; color: #0f172a; }
        table { border-collapse: collapse; width: 100%; margin-top: 8px; }
        th, td { border: 1px solid #94a3b8; padding: 4px 6px; text-align: left; vertical-align: top; }
        th { background: #b3d9f2; font-weight: 700; }
        ${lhStyles}
      </style></head>
      <body>${letterheadHtml}<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }

  function processDatabaseOutput(moduleKey, catLabel) {
    const rows = global.__uphDatabaseRows || [];
    const cols = columnsFor(moduleKey);
    const mode = String(document.getElementById("uphOutputMode")?.value || "view");
    const method = String(document.getElementById("uphOutputMethod")?.value || "csv");
    if (!rows.length) {
      alert("No records to output.");
      return;
    }
    const title = `${catLabel} — Database`;
    if (mode === "view") {
      const host = document.getElementById("uphOutputPreview");
      if (host) {
        host.hidden = false;
        host.textContent = `${rows.length} record(s) loaded. Use row icons for single-record actions, or Print/Download here for the full institution list.`;
      }
      document.getElementById("uphCategoryMount")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (mode === "print") {
      printDatabaseRows(title, rows, cols);
      return;
    }
    const exportRows = rowsToExportObjects(rows, cols);
    if (method === "pdf") {
      printDatabaseRows(title, rows, cols);
      return;
    }
    if (method === "excel" && typeof global.exportExcel === "function") {
      global.exportExcel();
      return;
    }
    if (typeof global.rowsToCsv === "function" && typeof global.downloadTextFile === "function") {
      global.downloadTextFile(`${catLabel.replace(/\s+/g, "-").toLowerCase()}-database.csv`, global.rowsToCsv(exportRows));
    }
  }

  function wireOutputBar(moduleKey, catLabel) {
    const modeEl = document.getElementById("uphOutputMode");
    const methodEl = document.getElementById("uphOutputMethod");
    const processBtn = document.getElementById("uphOutputProcess");
    const sync = () => {
      const isDownload = modeEl?.value === "download";
      if (methodEl) methodEl.disabled = !isDownload;
      if (processBtn) processBtn.disabled = false;
    };
    modeEl?.addEventListener("change", sync);
    processBtn?.addEventListener("click", () => processDatabaseOutput(moduleKey, catLabel));
    sync();
  }

  function wireBioActions(mount, moduleKey, cat) {
    mount.querySelectorAll("[data-uph-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const action = btn.dataset.uphAction;
        const wrap = btn.closest("[data-uph-id]");
        const id = Number(wrap?.dataset.uphId || 0);
        const config = global.moduleConfigs?.[moduleKey];
        if (action === "save" || action === "edit") {
          if (typeof global.syncCurrentEditId === "function") {
            global.syncCurrentEditId(action === "edit" ? id : null);
          } else {
            global.currentEditId = action === "edit" ? id : null;
          }
          global.currentModule = moduleKey;
          if (typeof global.openModule === "function") {
            global.openModule("management-staff-service", {
              staffCategory: moduleKey,
              presetCategory: cat?.presetCategory || "",
              staffView: "profile",
              sidebarId: cat?.sidebarId || "",
              editStaffId: action === "edit" ? id : undefined
            });
          }
          return;
        }
        if (!id) return;
        if (action === "view") {
          try {
            const recordUrl =
              typeof global.moduleRecordEndpoint === "function" && config
                ? global.moduleRecordEndpoint(config, id)
                : `${config?.endpoint}/${id}`;
            const row = await request(recordUrl);
            const cols = columnsFor(moduleKey);
            const lines = cols
              .filter((c) => c.key !== "biodata_taken")
              .map((c) => `${c.label}: ${row[c.key] ?? "—"}`)
              .join("\n");
            alert(`${row.full_name || "Profile"}\n\n${lines}\nBio Taken: ${row.biodata_taken || "No"}`);
          } catch (e) {
            alert(e.message);
          }
          return;
        }
        if (action === "delete") {
          if (isUphDemoRow(id)) {
            global.imisNotify?.("Demo records cannot be deleted from the server — disable demos or remove locally.", "warn");
            return;
          }
          if (!window.confirm("Move this profile to recycle bin / delete?")) return;
          try {
            const recordUrl =
              typeof global.moduleRecordEndpoint === "function" && config
                ? global.moduleRecordEndpoint(config, id)
                : `${config?.endpoint}/${id}`;
            await request(recordUrl, { method: "DELETE" });
            global.imisNotify?.("Record deleted.", "success");
            await renderBiodataPanel(document.getElementById("uphCategoryMount"), cat);
          } catch (e) {
            global.imisNotify?.(e.message || "Delete failed.", "error");
          }
        }
      });
    });
  }

  async function enrichBioStatus(moduleKey, rows) {
    const personType = global.IMIS_BIOMETRIC_ENROLLMENT?.personTypeFromModule?.(moduleKey) || "teacher";
    await Promise.all(
      rows.map(async (row) => {
        if (Number(row.id) < 0) {
          row.biodata_taken = "No";
          return;
        }
        try {
          const s = await request(`/api/biometric/profile/${encodeURIComponent(personType)}/${encodeURIComponent(row.id)}`);
          row.biodata_taken = s?.face_enrolled ? "Yes" : "No";
        } catch (_) {
          row.biodata_taken = "No";
        }
      })
    );
  }

  function buildBiodataTableBody(rows, moduleKey, searchQuery = "") {
    const cols = columnsFor(moduleKey);
    const filtered = filterBiodataRows(rows, searchQuery, moduleKey);
    const gridStyle = biodataGridTemplate(moduleKey, cols);
    const head = cols.map((c) => `<span>${esc(c.label)}</span>`).join("");
    const body = filtered
      .map((row) => {
        const cells = cols.map((c) => {
          const raw = row[c.key] ?? "—";
          const val = c.key === "id" ? formatStaffDisplayId(raw, moduleKey) : raw;
          const cls =
            c.key === "biodata_taken"
              ? `imis-uph-bio-status-col ${String(val).toLowerCase() === "yes" ? "imis-uph-bio-yes" : "imis-uph-bio-no"}`
              : c.key === "id" || c.key === "full_name"
                ? "imis-uph-bio-primary-col"
                : "";
          return `<span class="${cls}" title="${escAttr(val)}">${esc(val)}</span>`;
        }).join("");
        return `<div class="imis-uph-biodata-line" data-uph-id="${escAttr(row.id)}" data-uph-module="${escAttr(moduleKey)}" style="grid-template-columns:${gridStyle}">
          ${cells}
          <span class="imis-uph-biodata-actions">${bioActionsHtml(row.id, moduleKey)}</span>
        </div>`;
      })
      .join("");
    return {
      gridStyle,
      head,
      body
    };
  }

  function updateBiodataTableBody(mount, rows, moduleKey, searchQuery = "") {
    const wrap = mount.querySelector(".imis-uph-biodata-wrap");
    if (!wrap) return;
    const { gridStyle, head, body } = buildBiodataTableBody(rows, moduleKey, searchQuery);
    wrap.innerHTML = `
      <div class="imis-uph-biodata-head imis-uph-biodata-line" style="grid-template-columns:${gridStyle}">${head}<span>Actions</span></div>
      ${body || `<p class="small-note">No matching records — adjust search or use New / Edit Profile.</p>`}`;
    wireBioActions(mount, moduleKey, mount.__uphCat || { key: moduleKey });
    if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(wrap);
  }

  function renderBiodataTable(mount, rows, moduleKey, cat, searchQuery = "") {
    const existingSearch = mount.querySelector("#uphBiodataSearch");
    const preservedQuery = existingSearch ? existingSearch.value : searchQuery;
    const { gridStyle, head, body } = buildBiodataTableBody(rows, moduleKey, preservedQuery);
    mount.__uphCat = cat;
    mount.__uphRows = rows;
    mount.__uphModuleKey = moduleKey;

    if (!existingSearch) {
      mount.innerHTML = `
        <div class="imis-uph-biodata-search">
          <label for="uphBiodataSearch">Search</label>
          <input id="uphBiodataSearch" type="search" placeholder="Name, ID, TSC…" value="${escAttr(preservedQuery)}" autocomplete="off" />
          <button type="button" id="uphBiodataDownloadBtn" class="ax-btn ax-btn--download ax-btn--sm">Download</button>
          <button type="button" id="uphBiodataPrintBtn" class="ax-btn ax-btn--print ax-btn--sm">Print</button>
        </div>
        <div class="imis-uph-biodata-wrap">
          <div class="imis-uph-biodata-head imis-uph-biodata-line" style="grid-template-columns:${gridStyle}">${head}<span>Actions</span></div>
          ${body || `<p class="small-note">No matching records — adjust search or use New / Edit Profile.</p>`}
        </div>`;
      const searchInput = mount.querySelector("#uphBiodataSearch");
      const runFilteredExport = (mode) => {
        const q = String(searchInput?.value || "").trim();
        const filtered = filterBiodataRows(mount.__uphRows || rows, q, moduleKey);
        const cols = columnsFor(moduleKey);
        if (!filtered.length) {
          alert("No matching records to export.");
          return;
        }
        if (mode === "print") {
          printDatabaseRows(`${cat?.label || moduleKey} — Search results`, filtered, cols);
          return;
        }
        const exportRows = rowsToExportObjects(filtered, cols);
        if (typeof global.rowsToCsv === "function" && typeof global.downloadTextFile === "function") {
          global.downloadTextFile(
            `${String(cat?.label || moduleKey).replace(/\s+/g, "-").toLowerCase()}-search.csv`,
            global.rowsToCsv(exportRows),
            "text/csv;charset=utf-8"
          );
        }
      };
      searchInput?.addEventListener("input", (ev) => {
        updateBiodataTableBody(mount, mount.__uphRows || rows, mount.__uphModuleKey || moduleKey, ev.target.value);
      });
      mount.querySelector("#uphBiodataDownloadBtn")?.addEventListener("click", () => runFilteredExport("download"));
      mount.querySelector("#uphBiodataPrintBtn")?.addEventListener("click", () => runFilteredExport("print"));
      wireBioActions(mount, moduleKey, cat);
      if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(mount);
      return;
    }

    updateBiodataTableBody(mount, rows, moduleKey, preservedQuery);
  }

  async function renderBiodataPanel(mount, cat) {
    const moduleKey = cat.key;
    const config = global.moduleConfigs?.[moduleKey];
    if (!config) {
      mount.innerHTML = `<p class="form-notice error">Module configuration missing.</p>`;
      return;
    }
    mount.innerHTML = `<p class="small-note">Loading ${esc(biodataTitle(cat))}…</p>`;
    try {
      let rows = await request(staffBiodataEndpoint(cat, config));
      rows = Array.isArray(rows) ? rows : [];
      rows = filterRowsForStaffCategory(rows, cat);
      if (!rows.length) rows = filterRowsForStaffCategory(demoRowsFor(moduleKey), cat);
      global.__uphDatabaseRows = rows.slice();
      rows.sort((a, b) => Number(a.id || 0) - Number(b.id || 0));
      await enrichBioStatus(moduleKey, rows);
      renderBiodataTable(mount, rows, moduleKey, cat);
      startRegistrySyncTimer(mount, cat);
    } catch (error) {
      const rows = demoRowsFor(moduleKey);
      if (rows.length) {
        global.__uphDatabaseRows = rows.slice();
        rows.forEach((r) => { r.biodata_taken = r.biodata_taken || "No"; });
        renderBiodataTable(mount, rows, moduleKey, cat);
        return;
      }
      mount.innerHTML = `<p class="form-notice error">${esc(error.message)}</p>`;
    }
  }

  function showPanelLoading(formArea, message) {
    const mount = formArea?.querySelector("#uphCategoryMount");
    if (mount) {
      mount.innerHTML = `<p class="small-note imis-uph-loading">${esc(message || "Loading…")}</p>`;
    }
  }

  function wireSubNav(formArea, cat) {
    if (!formArea || formArea.__uphSubNavBound) return;
    formArea.__uphSubNavBound = true;
    formArea.addEventListener("click", async (ev) => {
      const btn = ev.target.closest("[data-uph-sub]");
      if (!btn || !formArea.contains(btn)) return;
      const view = String(btn.dataset.uphSub || "biodata");
      const navKey = `${cat.key}|${cat.presetCategory || ""}|${view}`;
      const repeatClick = formArea.__uphLastNav === navKey;
      if (formArea.__uphNavBusy && !repeatClick) return;
      formArea.__uphLastNav = navKey;
      formArea.__uphNavBusy = true;
      showPanelLoading(formArea, `Loading ${cat.label}…`);
      btn.classList.add("is-loading");
      btn.disabled = true;
      formArea.querySelectorAll("[data-uph-sub]").forEach((b) => {
        if (b !== btn) b.classList.remove("is-active");
      });
      btn.classList.add("is-active");
      const busyTimeout = setTimeout(() => {
        formArea.__uphNavBusy = false;
      }, 15000);
      try {
        if (typeof global.openModule === "function") {
          await global.openModule("management-staff-service", {
            staffCategory: cat.key,
            presetCategory: cat.presetCategory || "",
            staffView: view,
            sidebarId: cat.sidebarId || "",
            editStaffId: view === "profile" ? global.currentEditId || undefined : undefined,
            forceStaffRefresh: repeatClick
          });
        }
      } catch (error) {
        alert(error.message || "Could not open sub-module. Hard refresh (Ctrl+F5) and try again.");
      } finally {
        clearTimeout(busyTimeout);
        btn.classList.remove("is-loading");
        btn.disabled = false;
        formArea.__uphNavBusy = false;
      }
    });
  }

  async function request(url, options) {
    if (typeof global.request === "function") return global.request(url, options);
    throw new Error("API client unavailable.");
  }

  function renderDatabaseTable(mount, rows, moduleKey) {
    const cols = columnsFor(moduleKey);
    const gridClass = cols.length > 6 ? "imis-uph-db-row--wide" : "";
    mount.innerHTML = `
      <div class="imis-uph-db-grid">
        ${rows
          .map((row) => {
            return `<div class="imis-uph-db-row ${gridClass}">
              ${cols
                .map(
                  (c) =>
                    `<div class="imis-uph-db-cell"><span class="cell-lbl">${esc(c.label)}</span><span class="cell-val">${esc(row[c.key] ?? "-")}</span></div>`
                )
                .join("")}
              <div class="imis-uph-db-cell imis-uph-db-cell--actions"><span class="cell-lbl">Actions</span>${bioActionsHtml(row.id, moduleKey)}</div>
            </div>`;
          })
          .join("")}
      </div>`;
    wireBioActions(mount, moduleKey, { key: moduleKey, label: global.__uphCatLabel || moduleKey });
    if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(mount);
  }

  async function renderDatabasePanel(mount, cat) {
    const moduleKey = cat.key;
    global.__uphCatLabel = cat.label;
    const config = global.moduleConfigs?.[moduleKey];
    if (!config) {
      mount.innerHTML = `<p class="form-notice error">Module configuration missing.</p>`;
      return;
    }
    mount.innerHTML = `<p class="small-note">Loading ${esc(cat.label)} records…</p>`;
    try {
      let rows = await request(staffBiodataEndpoint(cat, config));
      rows = Array.isArray(rows) ? rows : [];
      rows = filterRowsForStaffCategory(rows, cat);
      if (!rows.length) rows = filterRowsForStaffCategory(demoRowsFor(moduleKey), cat);
      global.__uphDatabaseRows = rows.slice();
      if (!rows.length) {
        mount.innerHTML = `<p class="small-note">No records in this category.</p>`;
        return;
      }
      renderDatabaseTable(mount, rows, moduleKey);
    } catch (error) {
      const rows = demoRowsFor(moduleKey);
      if (rows.length) {
        global.__uphDatabaseRows = rows.slice();
        renderDatabaseTable(mount, rows, moduleKey);
        return;
      }
      mount.innerHTML = `<p class="form-notice error">${esc(error.message)}</p>`;
    }
  }

  function wireTeacherCategory(mount, presetCategory) {
    if (!mount) return;
    const categoryInput = mount.querySelector("#field-category");
    if (categoryInput && presetCategory) categoryInput.value = presetCategory;
    const syncTeacherLearningAreas = () => {
      const category = String(mount.querySelector("#field-category")?.value || "").trim();
      const hideAreas = !category || /primary/i.test(category);
      const saved = global.__uphLastEditRow || {};
      ["major_subject", "other_subject"].forEach((fieldName) => {
        const input = mount.querySelector(`#field-${fieldName}`);
        if (!input) return;
        const fieldWrap = input.closest(".imis-staff-field");
        const label = input.previousElementSibling;
        if (fieldWrap) fieldWrap.style.display = hideAreas ? "none" : "";
        input.style.display = "";
        input.disabled = hideAreas;
        if (hideAreas) {
          input.value = category && /primary/i.test(category) ? "ALL" : saved[fieldName] || "";
        } else if (saved[fieldName] != null && String(saved[fieldName]).trim() !== "") {
          input.value = saved[fieldName];
        }
        if (label && label.tagName === "LABEL") label.style.display = hideAreas ? "none" : "";
      });
      if (typeof global.wireTeacherOtherLearningAreaSelect === "function") global.wireTeacherOtherLearningAreaSelect(mount);
    };
    mount.querySelector("#field-category")?.addEventListener("change", syncTeacherLearningAreas);
    syncTeacherLearningAreas();
    if (typeof global.attachPostalCodeTownHelper === "function") global.attachPostalCodeTownHelper(mount);
  }

  async function waitForStaffProfileForm(root, maxMs = 4000) {
    const scope = root?.querySelector ? root : document;
    const started = Date.now();
    while (Date.now() - started < maxMs) {
      if (scope.querySelector("#field-full_name")) return true;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    return Boolean(scope.querySelector("#field-full_name"));
  }

  async function loadStaffProfileRowForEdit(cat, editId) {
    const config = global.moduleConfigs?.[cat.key];
    if (!config || !editId) return null;
    if (Number(editId) < 0) {
      const cached = (global.__uphDatabaseRows || []).find((row) => Number(row.id) === Number(editId));
      if (cached) return { ...cached };
    }
    const recordUrl =
      typeof global.moduleRecordEndpoint === "function"
        ? global.moduleRecordEndpoint(config, editId)
        : `${config.endpoint}/${editId}`;
    return request(recordUrl);
  }

  function applyRowToProfileForm(cat, row, root) {
    const config = global.moduleConfigs?.[cat.key];
    if (!config || !row) return;
    global.__uphLastEditRow = { ...row };
    if (typeof global.applyStaffProfileRowToForm === "function") {
      global.applyStaffProfileRowToForm(config, row, root);
      return;
    }
    config.fields.forEach((field) => {
      const el = root.querySelector(`#field-${field.name}`);
      if (el) el.value = row[field.name] ?? "";
    });
  }

  async function mountProfileForm(mount, cat, options = {}) {
    if (typeof global.syncStaffProfileModuleKey === "function") {
      global.syncStaffProfileModuleKey(cat.key);
    } else {
      global.currentModule = cat.key;
      global.__uphStaffCategory = cat.key;
    }
    global.__uphPresetCategory = cat.presetCategory || "";
    document.getElementById("tableHead").innerHTML = "";
    document.getElementById("tableBody").innerHTML = "";
    const tableArea = document.querySelector(".main-content .table-area");
    if (tableArea) tableArea.style.display = "none";
    mount.innerHTML = `<div id="uphCrudMount" class="imis-uph-mount" data-staff-profile-form></div>`;
    const crudMount = mount.querySelector("#uphCrudMount");
    if (typeof global.renderCrudModule === "function") {
      global.renderCrudModule(cat.key, { container: crudMount, preserveCards: true, hideStaffHeader: true });
    }
    const editId = Number(options?.editStaffId || global.currentEditId || 0);
    if (typeof global.syncCurrentEditId === "function") {
      global.syncCurrentEditId(editId || null);
    } else {
      global.currentEditId = editId || null;
    }
    let editRowData = null;
    if (editId) {
      if (typeof global.syncCurrentEditId === "function") {
        global.syncCurrentEditId(editId);
      } else {
        global.currentEditId = editId;
      }
      global.currentModule = cat.key;
      const ready = await waitForStaffProfileForm(crudMount);
      if (ready) {
        try {
          editRowData = await loadStaffProfileRowForEdit(cat, editId);
          if (editRowData) {
            applyRowToProfileForm(cat, editRowData, crudMount);
            const notice = document.createElement("p");
            notice.className = "small-note imis-uph-edit-banner";
            notice.textContent = `Editing: ${editRowData.full_name || "profile"} (ID ${editId}) — fields loaded from the system register.`;
            crudMount.prepend(notice);
            global.imisNotify?.(`Loaded ${editRowData.full_name || "profile"} for edit.`, "success");
          }
        } catch (error) {
          if (typeof global.editRow === "function") {
            try {
              await global.editRow(editId);
              editRowData = global.__uphLastEditRow || null;
            } catch (_) {
              alert(error.message);
            }
          } else {
            alert(error.message);
          }
        }
      }
    }
    const reapplyEditRow = () => {
      if (editRowData) applyRowToProfileForm(cat, editRowData, crudMount);
    };
    setTimeout(() => {
      if (cat.key === "management-teachers") wireTeacherCategory(crudMount || mount, cat.presetCategory || "");
      else if (typeof global.attachPostalCodeTownHelper === "function") global.attachPostalCodeTownHelper(crudMount || mount);
      if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(mount);
      if (typeof global.wireStaffProfileBiometric === "function") {
        global.wireStaffProfileBiometric(crudMount || mount, cat.key);
      }
      if (cat.key === "management-teachers" && typeof global.wireTeacherOtherLearningAreasMulti === "function") {
        global.wireTeacherOtherLearningAreasMulti(crudMount || mount);
      }
      reapplyEditRow();
    }, 80);
    setTimeout(reapplyEditRow, 220);
  }

  function blankShell(message) {
    return `<div class="imis-uph-shell submodule-section-gold"><p class="small-note">${message}</p></div>`;
  }

  function viewPickerHtml(cat) {
    return `
      <div class="imis-uph-shell submodule-section-gold">
        <h3>${esc(cat.label)}</h3>
        <div class="imis-uph-view-picker">
          <button type="button" class="imis-uph-view-btn" data-uph-view="profile">Profile & Face Biometric</button>
          <button type="button" class="imis-uph-view-btn" data-uph-view="database">Database</button>
        </div>
      </div>`;
  }

  function databaseHeaderHtml(cat) {
    return `
      <div class="imis-uph-header-row imis-uph-header-row--database">
        <h3>${esc(cat.label)} — Database</h3>
        <div class="imis-uph-output-bar imis-uph-output-bar--inline">
          <span class="imis-uph-bio-label">Output</span>
          <select id="uphOutputMode" aria-label="Output mode">
            <option value="view">View</option>
            <option value="print">Print</option>
            <option value="download">Download</option>
          </select>
          <select id="uphOutputMethod" aria-label="Download method" disabled>
            <option value="csv">CSV</option>
            <option value="pdf">PDF</option>
            <option value="excel">Excel</option>
          </select>
          <button type="button" id="uphOutputProcess" class="search-action-icon save imis-icon--xs" title="Process" disabled>⚙</button>
        </div>
      </div>
      <p id="uphOutputPreview" class="small-note imis-uph-output-preview" hidden></p>`;
  }

  async function renderUsersProfileHub(options = {}) {
    if (typeof global.stopDashboardAutoRefresh === "function") global.stopDashboardAutoRefresh();
    stopRegistrySyncTimer();
    const hubToken = (global.__uphRenderToken = (Number(global.__uphRenderToken) || 0) + 1);
    if (typeof global.syncCurrentEditId === "function") {
      global.syncCurrentEditId(Number(options?.editStaffId || 0) || null);
    } else {
      global.currentEditId = Number(options?.editStaffId || 0) || null;
    }
    global.setActiveSidebarButton?.("management-staff-service");

    const cat = resolveCategory(options);
    let staffView = String(options?.staffView || "").toLowerCase();
    if (!staffView && options?.staffCategory) staffView = "biodata";
    const moduleTitle = document.getElementById("moduleTitle");
    const cards = document.getElementById("cards");
    const formArea = document.getElementById("formArea");
    if (!formArea) {
      alert("Dashboard form area not found. Hard refresh (Ctrl+F5).");
      return;
    }

    try {
    if (cards) cards.innerHTML = "";
    if (typeof global.resetDataTable === "function") global.resetDataTable("");
    const tableArea = document.querySelector(".main-content .table-area");
    if (tableArea) tableArea.style.display = "none";

    if (!cat) {
      if (staffView === "duty" || staffView === "devotion") {
        if (moduleTitle) moduleTitle.textContent = staffView === "duty" ? "Teacher on Duty" : "Devotion";
        formArea.innerHTML = `
          <div class="imis-uph-shell submodule-section-gold">
            <div id="uphCategoryMount"><p class="small-note imis-uph-loading">Loading…</p></div>
          </div>`;
        const dutyMount = document.getElementById("uphCategoryMount");
        if (global.IMIS_DUTY_DEVOTION_PANEL?.renderDutyDevotionPanel) {
          await global.IMIS_DUTY_DEVOTION_PANEL.renderDutyDevotionPanel(dutyMount, { mode: staffView });
        } else {
          dutyMount.innerHTML = `<p class="small-note">Duty &amp; devotion panel not loaded. Hard refresh (Ctrl+F5).</p>`;
        }
        return;
      }
      if (moduleTitle) moduleTitle.textContent = "Users Profile and Bio Data Management";
      formArea.innerHTML = blankShell(
        "Select a category from the sidebar — Teacher, Support Staff, Staff on TP/PTC/VL, BoM, PA, Sponsors, or Service Providers."
      );
      return;
    }

    if (moduleTitle) moduleTitle.textContent = biodataTitle(cat);

    formArea.innerHTML = `
      <div class="imis-uph-shell submodule-section-gold imis-uph-shell--tabbed">
        ${categorySubNavHtml(cat, staffView)}
        <div class="imis-uph-panel imis-uph-panel--active" id="uphPanelMount">
          ${staffView === "database" ? databaseHeaderHtml(cat) : ""}
          <div id="uphCategoryMount"><p class="small-note imis-uph-loading">Loading ${esc(cat.label)}…</p></div>
        </div>
      </div>`;

    wireSubNav(formArea, cat);

    const mount = document.getElementById("uphCategoryMount");

    if (staffView === "database") {
      wireOutputBar(cat.key, cat.label);
      await renderDatabasePanel(mount, cat);
    } else if (staffView === "profile") {
      await mountProfileForm(mount, cat, { editStaffId: options?.editStaffId });
    } else {
      await renderBiodataPanel(mount, cat);
    }
    if (hubToken !== global.__uphRenderToken) return;
    } catch (error) {
      formArea.innerHTML = `<p class="form-notice error">${esc(error.message || "Users Profile module failed to load.")}</p>`;
      console.error("[IMIS Users Profile Hub]", error);
    }
  }

  global.renderUsersProfileHub = renderUsersProfileHub;
  global.IMIS_USERS_PROFILE_HUB = {
    renderUsersProfileHub,
    renderBiodataPanel,
    stopRegistrySyncTimer,
    startRegistrySyncTimer,
    CATEGORIES,
    DB_COLUMNS,
    isUphDemoRow,
    canShowStaffProfileDemos
  };
})(typeof window !== "undefined" ? window : globalThis);
