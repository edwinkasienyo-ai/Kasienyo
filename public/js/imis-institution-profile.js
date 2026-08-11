/**
 * Institution Profile & Learner List Import — multitenant (rev168).
 */
(function (global) {
  const REV = "rev168-v1";
  const API = "/api/institutions/profile";

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function escAttr(v) {
    if (typeof escapeHtmlAttribute === "function") return escapeHtmlAttribute(v);
    return esc(v).replace(/"/g, "&quot;");
  }

  async function apiRequest(path, options = {}) {
    if (typeof request === "function") return request(path, options);
    const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
    const headers = { ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body && !(options.body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(path, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    return data;
  }

  function listFieldHtml(label, id, placeholder) {
    return `<div class="ip-list-field" data-ip-list="${escAttr(id)}">
      <label>${esc(label)}</label>
      <div class="ip-list-rows" id="${escAttr(id)}Rows"></div>
      <button type="button" class="ax-btn ax-btn--sm" data-ip-add="${escAttr(id)}">+ Add ${esc(label)}</button>
    </div>`;
  }

  function paintListRows(containerId, values = []) {
    const host = document.getElementById(`${containerId}Rows`);
    if (!host) return;
    const rows = (values.length ? values : [""]).map(
      (val, idx) => `<div class="ip-list-row reg-inline-row reg-inline-row--2" style="margin-bottom:8px;">
        <input type="text" class="ip-list-input" data-ip-list-id="${escAttr(containerId)}" data-ip-index="${idx}" value="${escAttr(val)}" placeholder="${escAttr(containerId === "ipPhones" ? "07xx xxx xxx" : "email@school.ac.ke")}" />
        <button type="button" class="ax-btn ax-btn--delete ax-btn--sm" data-ip-remove="${escAttr(containerId)}" data-ip-index="${idx}">Remove</button>
      </div>`
    );
    host.innerHTML = rows.join("");
  }

  function readListValues(containerId) {
    return Array.from(document.querySelectorAll(`input[data-ip-list-id="${containerId}"]`))
      .map((el) => String(el.value || "").trim())
      .filter(Boolean);
  }

  function bindListControls(containerId) {
    document.querySelectorAll(`[data-ip-add="${containerId}"]`).forEach((btn) => {
      btn.onclick = () => {
        const current = readListValues(containerId);
        current.push("");
        paintListRows(containerId, current);
        bindListControls(containerId);
      };
    });
    document.querySelectorAll(`[data-ip-remove="${containerId}"]`).forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.getAttribute("data-ip-index"));
        const current = readListValues(containerId);
        current.splice(idx, 1);
        paintListRows(containerId, current.length ? current : [""]);
        bindListControls(containerId);
      };
    });
  }

  function renderPreviewTable(rows = []) {
    if (!rows.length) {
      return `<p class="small-note">No names parsed yet. Upload Excel, Word, PDF, or CSV.</p>`;
    }
    return `<div class="icc-table-wrap"><table class="icc-table"><thead><tr><th>#</th><th>Full name</th><th>Grade</th></tr></thead><tbody>
      ${rows
        .map(
          (row, i) =>
            `<tr><td>${i + 1}</td><td>${esc(row.full_name || "")}</td><td>${esc(row.grade || "")}</td></tr>`
        )
        .join("")}
    </tbody></table></div>`;
  }

  async function renderInstitutionProfileModule(options = {}) {
    global.currentModule = "institution-profile-settings";
    const focusImport = String(options.profileFocus || options.admissionFocus || "").toLowerCase() === "learner-import";
    const sidebarId = focusImport ? "admission-learner-list-import" : "gov-profile";
    if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton(sidebarId);
    const titleEl = document.getElementById("moduleTitle");
    if (titleEl) titleEl.textContent = focusImport ? "Import Learner List" : "Institution Profile";

    const cards = document.getElementById("cards");
    if (cards) {
      cards.innerHTML = `
        <div class="card stats-card metric-emphasis"><h4>Institution Profile</h4><p>Logo, motto, postal address, phones, and emails — scoped to your institution only.</p></div>
        <div class="card stats-card"><h4>Learner List Import</h4><p>Upload Excel, Word, PDF, or CSV; preview names, then import into learners data.</p></div>`;
    }

    const formArea = document.getElementById("formArea");
    if (!formArea) return;
    formArea.innerHTML = `
      <div class="module-header-card submodule-section-gold">
        <h3>${focusImport ? "Import Learner List" : "Institution Profile & Branding"}</h3>
        <p class="small-note">Multitenant: changes and imports apply only to the active institution. Photo uploads are stored; use Excel, Word, or PDF for automatic name extraction.</p>
        <div class="imis-toolbar-row" data-keep-button-style="1" style="margin-top:10px;">
          <button type="button" class="ax-btn ax-btn--sm${focusImport ? "" : " ax-btn--primary"}" id="ipTabProfile">Profile & Branding</button>
          <button type="button" class="ax-btn ax-btn--sm${focusImport ? " ax-btn--primary" : ""}" id="ipTabImport">Import Learner List</button>
        </div>
      </div>
      <div id="ipProfilePanel" class="module-header-card submodule-section-gold"${focusImport ? ' hidden style="display:none;"' : ""}>
        <div class="letterhead-branding-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;">
          <section>
            <h4>School Logo</h4>
            <div id="ipLogoPreview" class="letterhead-preview-box" style="min-height:140px;display:flex;align-items:center;justify-content:center;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:8px;padding:12px;margin-bottom:10px;"><p class="small-note">No logo uploaded.</p></div>
            <label class="ax-btn ax-btn--upload ax-btn--sm" for="ipLogoInput">Upload logo</label>
            <input id="ipLogoInput" type="file" accept=".png,.jpg,.jpeg,.webp,.gif,.bmp" hidden />
          </section>
          <section>
            <h4>Institution Details</h4>
            <div class="form-grid">
              <div class="reg-field"><label>Motto</label><input id="ipMotto" type="text" placeholder="Strive to Excel" /></div>
              <div class="reg-field"><label>Postal / P.O. Box Address</label><input id="ipPostal" type="text" placeholder="P. O. BOX 243-40305; MBITA" /></div>
            </div>
            ${listFieldHtml("Mobile number(s)", "ipPhones", "07xx xxx xxx")}
            ${listFieldHtml("Email address(es)", "ipEmails", "school@example.com")}
            <div class="imis-toolbar-row" data-keep-button-style="1" style="margin-top:12px;">
              <button type="button" id="ipSaveProfile" class="ax-btn ax-btn--primary ax-btn--sm">Save profile</button>
            </div>
            <p id="ipProfileStatus" class="small-note"></p>
          </section>
        </div>
      </div>
      <div id="ipImportPanel" class="module-header-card submodule-section-gold"${focusImport ? "" : ' hidden style="display:none;"'}>
        <div class="form-grid reg-inline-row reg-inline-row--3">
          <div class="reg-field"><label>Default grade for import</label>
            <select id="ipImportGrade">
              <option value="">Select grade…</option>
              <option>Grade 1</option><option>Grade 2</option><option>Grade 3</option><option>Grade 4</option>
              <option>Grade 5</option><option>Grade 6</option><option>Grade 7</option><option>Grade 8</option><option>Grade 9</option>
            </select>
          </div>
          <div class="reg-field"><label>Document</label>
            <input id="ipImportFile" type="file" accept=".xlsx,.xls,.csv,.docx,.doc,.pdf,.png,.jpg,.jpeg,.webp" />
          </div>
          <div class="reg-field" style="align-self:end;">
            <button type="button" id="ipParseDoc" class="ax-btn ax-btn--sm">Parse document</button>
          </div>
        </div>
        <p id="ipImportStatus" class="small-note"></p>
        <div id="ipImportPreview">${renderPreviewTable([])}</div>
        <div class="imis-toolbar-row" data-keep-button-style="1" style="margin-top:12px;">
          <button type="button" id="ipImportRows" class="ax-btn ax-btn--primary ax-btn--sm" disabled>Import parsed learners</button>
        </div>
      </div>`;

    let parsedRows = [];

    const profilePanel = document.getElementById("ipProfilePanel");
    const importPanel = document.getElementById("ipImportPanel");
    document.getElementById("ipTabProfile").onclick = () => {
      profilePanel.hidden = false;
      profilePanel.style.display = "";
      importPanel.hidden = true;
      importPanel.style.display = "none";
    };
    document.getElementById("ipTabImport").onclick = () => {
      importPanel.hidden = false;
      importPanel.style.display = "";
      profilePanel.hidden = true;
      profilePanel.style.display = "none";
    };

    bindListControls("ipPhones");
    bindListControls("ipEmails");

    const profileStatus = document.getElementById("ipProfileStatus");
    const logoPreview = document.getElementById("ipLogoPreview");

    const paintProfile = (payload = {}) => {
      const profile = payload.profile || {};
      document.getElementById("ipMotto").value = profile.motto || "";
      document.getElementById("ipPostal").value = profile.postal_address || payload.postal_address || "";
      paintListRows("ipPhones", profile.phones || []);
      paintListRows("ipEmails", profile.emails || []);
      bindListControls("ipPhones");
      bindListControls("ipEmails");
      const logo = profile.logo_file_path || payload.letterhead_file_path || "";
      const logoPreviewUrl = logo && /institution-profile\//i.test(logo) && !/-(thumb|medium|full)\.webp$/i.test(logo.split("?")[0])
        ? logo.replace(/\.[^./?]+$/, "-thumb.webp")
        : logo.replace(/-(medium|full)\.webp/i, "-thumb.webp");
      logoPreview.innerHTML = logo
        ? `<img src="${escAttr(logoPreviewUrl)}" data-full-src="${escAttr(logo)}" alt="Logo" style="max-width:100%;max-height:120px;object-fit:contain;" />`
        : `<p class="small-note">No logo uploaded.</p>`;
    };

    const loadProfile = async () => {
      if (profileStatus) profileStatus.textContent = "Loading…";
      try {
        const data = await apiRequest(API);
        paintProfile(data);
        if (profileStatus) profileStatus.textContent = "Profile loaded.";
      } catch (err) {
        if (profileStatus) profileStatus.textContent = err.message || "Could not load profile.";
      }
    };

    document.getElementById("ipSaveProfile").onclick = async () => {
      if (profileStatus) profileStatus.textContent = "Saving…";
      try {
        await apiRequest(API, {
          method: "PATCH",
          body: JSON.stringify({
            motto: document.getElementById("ipMotto").value,
            postal_address: document.getElementById("ipPostal").value,
            phones: readListValues("ipPhones"),
            emails: readListValues("ipEmails")
          })
        });
        await loadProfile();
        if (profileStatus) profileStatus.textContent = "Profile saved.";
      } catch (err) {
        if (profileStatus) profileStatus.textContent = err.message || "Save failed.";
      }
    };

    document.getElementById("ipLogoInput").onchange = async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      if (profileStatus) profileStatus.textContent = "Uploading logo…";
      const fd = new FormData();
      fd.append("logo", file);
      try {
        const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
        const res = await fetch(`${API}/logo`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: fd
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Upload failed.");
        await loadProfile();
        if (profileStatus) profileStatus.textContent = "Logo uploaded.";
      } catch (err) {
        if (profileStatus) profileStatus.textContent = err.message || "Logo upload failed.";
      } finally {
        ev.target.value = "";
      }
    };

    const importStatus = document.getElementById("ipImportStatus");
    const importPreview = document.getElementById("ipImportPreview");
    const importBtn = document.getElementById("ipImportRows");

    document.getElementById("ipParseDoc").onclick = async () => {
      const file = document.getElementById("ipImportFile").files?.[0];
      const grade = document.getElementById("ipImportGrade").value;
      if (!file) {
        if (importStatus) importStatus.textContent = "Choose a document first.";
        return;
      }
      if (!grade) {
        if (importStatus) importStatus.textContent = "Select the default grade for this list.";
        return;
      }
      if (importStatus) importStatus.textContent = "Parsing document…";
      const fd = new FormData();
      fd.append("document", file);
      fd.append("default_grade", grade);
      try {
        const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
        const res = await fetch(`${API}/learners/parse-document`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: fd
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Parse failed.");
        parsedRows = Array.isArray(data.rows) ? data.rows : [];
        importPreview.innerHTML = renderPreviewTable(parsedRows);
        importBtn.disabled = !parsedRows.length;
        if (importStatus) {
          importStatus.textContent = data.message || (parsedRows.length ? `Parsed ${parsedRows.length} name(s).` : "No names found.");
        }
      } catch (err) {
        if (importStatus) importStatus.textContent = err.message || "Parse failed.";
      }
    };

    importBtn.onclick = async () => {
      if (!parsedRows.length) return;
      if (importStatus) importStatus.textContent = "Importing learners…";
      importBtn.disabled = true;
      try {
        const result = await apiRequest(`${API}/learners/import-rows`, {
          method: "POST",
          body: JSON.stringify({ rows: parsedRows })
        });
        if (importStatus) {
          importStatus.textContent = result.message || `Imported ${result.created || 0} learner(s). Skipped ${result.skipped || 0}.`;
        }
        if (typeof global.dispatchLearnerBiodataUpdated === "function") {
          global.dispatchLearnerBiodataUpdated({ source: "institution-profile-import", institutionId: global.portalContext?.institution_id || null });
        }
      } catch (err) {
        if (importStatus) importStatus.textContent = err.message || "Import failed.";
      } finally {
        importBtn.disabled = !parsedRows.length;
      }
    };

    await loadProfile();
  }

  global.renderInstitutionProfileModule = renderInstitutionProfileModule;
  global.IMIS_INSTITUTION_PROFILE = { renderInstitutionProfileModule, REV };
})(typeof window !== "undefined" ? window : global);
