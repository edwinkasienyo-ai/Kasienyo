/**

 * SSD-only — Public Resource Store admin (payment, upload, pricing).

 */

(function (global) {

  const SSD_ROLE = "SUPER_SYSTEM_DEVELOPER";



  const RESOURCE_TYPES = [

    ["scheme_of_work", "Scheme of Work"],

    ["lesson_plan", "Lesson Plan"],

    ["lesson_notes", "Teacher Notes"],

    ["record_of_work", "Record of Work"],

    ["exam_paper", "Exam Paper"],

    ["revision_notes", "Revision Notes"],

    ["assessment_tool", "Assessment Tool"],

    ["other", "Other"]

  ];



  const GRADES = [

    "PP1", "PP2", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5",

    "Grade 6", "Grade 7", "Grade 8", "Grade 9"

  ];



  const FALLBACK_GRADE_LA = {

    PP1: ["Language Activities", "Mathematical Activities", "Environmental Activities", "Psychomotor and Creative Activities", "Religious Education Activities"],

    PP2: ["Language Activities", "Mathematical Activities", "Environmental Activities", "Psychomotor and Creative Activities", "Religious Education Activities"],

    "Grade 1": ["Literacy", "Kiswahili", "Mathematical Activities", "Environmental Activities", "Hygiene and Nutrition", "Creative Activities", "Christian Religious Education"],

    "Grade 2": ["Literacy", "Kiswahili", "Mathematical Activities", "Environmental Activities", "Hygiene and Nutrition", "Creative Activities", "Christian Religious Education"],

    "Grade 3": ["Literacy", "Kiswahili", "Mathematical Activities", "Environmental Activities", "Hygiene and Nutrition", "Creative Activities", "Christian Religious Education"],

    "Grade 4": ["English", "Kiswahili", "Mathematics", "Science and Technology", "Social Studies", "Christian Religious Education", "Agriculture and Nutrition"],

    "Grade 5": ["English", "Kiswahili", "Mathematics", "Science and Technology", "Social Studies", "Christian Religious Education", "Agriculture and Nutrition"],

    "Grade 6": ["English", "Kiswahili", "Mathematics", "Science and Technology", "Social Studies", "Christian Religious Education", "Agriculture and Nutrition"],

    "Grade 7": ["English", "Kiswahili", "Mathematics", "Integrated Science", "Social Studies", "Christian Religious Education", "Agriculture", "Pre-Technical Studies"],

    "Grade 8": ["English", "Kiswahili", "Mathematics", "Integrated Science", "Social Studies", "Christian Religious Education", "Agriculture", "Pre-Technical Studies"],

    "Grade 9": ["English", "Kiswahili", "Mathematics", "Integrated Science", "Social Studies", "Christian Religious Education", "Agriculture", "Pre-Technical Studies", "Business Studies"]

  };



  function authHeaders() {

    return {

      Accept: "application/json",

      Authorization: `Bearer ${global.localStorage?.getItem("token") || ""}`

    };

  }



  function authJsonHeaders() {

    return { ...authHeaders(), "Content-Type": "application/json" };

  }



  function isSsd() {

    const ctxRole = String(global.portalContext?.role || "").toUpperCase();

    if (ctxRole === SSD_ROLE) return true;

    try {

      const token = global.localStorage?.getItem("token") || "";

      if (token) {

        const payload = JSON.parse(atob(token.split(".")[1] || ""));

        return String(payload?.role || "").toUpperCase() === SSD_ROLE;

      }

    } catch (_) { /* ignore */ }

    return false;

  }



  function readCsrfCookie() {

    const m = String(document.cookie || "").split("; ").find((c) => c.startsWith("imis_csrf="));

    return m ? decodeURIComponent(m.split("=")[1] || "") : "";

  }



  async function ensureCsrfTokenLocal() {

    if (typeof global.ensureCsrfToken === "function") return global.ensureCsrfToken();

    let v = readCsrfCookie();

    if (v && v.length >= 16) return v;

    try {

      const res = await fetch("/api/csrf-token", { credentials: "same-origin", cache: "no-store" });

      if (res.ok) {

        const j = await res.json().catch(() => ({}));

        v = j.csrf_token || readCsrfCookie();

      }

    } catch (_) { /* ignore */ }

    return v || "";

  }



  async function fetchJson(url, options = {}, csrfRetry = false) {

    const method = String(options.method || "GET").toUpperCase();

    const headers = { ...authJsonHeaders(), ...(options.headers || {}) };

    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {

      const csrf = await ensureCsrfTokenLocal();

      if (csrf) headers["X-CSRF-Token"] = csrf;

    }

    const res = await fetch(url, { ...options, credentials: "same-origin", headers });

    const data = await res.json().catch(() => ({}));

    if (res.status === 419 && !csrfRetry) {

      await fetch("/api/csrf-token", { credentials: "same-origin", cache: "no-store" });

      return fetchJson(url, options, true);

    }

    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);

    return data;

  }



  async function fetchAuth(url, options = {}, csrfRetry = false) {

    const method = String(options.method || "GET").toUpperCase();

    const headers = { ...authHeaders(), ...(options.headers || {}) };

    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {

      const csrf = await ensureCsrfTokenLocal();

      if (csrf) headers["X-CSRF-Token"] = csrf;

    }

    const res = await fetch(url, { ...options, credentials: "same-origin", headers });

    if (res.status === 419 && !csrfRetry) {

      await fetch("/api/csrf-token", { credentials: "same-origin", cache: "no-store" });

      return fetchAuth(url, options, true);

    }

    return res;

  }



  function escapeHtml(s) {

    return String(s || "")

      .replace(/&/g, "&amp;")

      .replace(/</g, "&lt;")

      .replace(/>/g, "&gt;")

      .replace(/"/g, "&quot;");

  }



  function iconActions(block) {

    return `<div class="prl-icon-actions">

      <button type="button" class="prl-icon-btn prl-icon-save" data-save-block="${block}" title="Save"><i class="fa fa-save"></i></button>

      <button type="button" class="prl-icon-btn prl-icon-edit" data-edit-block="${block}" title="Edit"><i class="fa fa-edit"></i></button>

      <button type="button" class="prl-icon-btn prl-icon-del" data-clear-block="${block}" title="Delete"><i class="fa fa-trash"></i></button>

    </div>`;

  }



  function injectGoldStyles() {

    if (document.getElementById("prlGoldStyles")) return;

    const style = document.createElement("style");

    style.id = "prlGoldStyles";

    style.textContent = `

      #prlRoot.prl-root {

        background: linear-gradient(135deg,#fff9e6 0%,#fffef8 40%,#fde68a33 100%);

        border-radius:12px; padding:14px; border:2px solid #C9A227;

        box-shadow:0 0 28px rgba(201,162,39,.4), inset 0 1px 0 rgba(255,255,255,.85);

        color:#7a5c0a;

      }

      #prlRoot .prl-gold-card {

        background: linear-gradient(180deg,#fffef8,#fff6d6);

        border:2px solid rgba(201,162,39,.6); border-radius:10px; padding:14px; margin-bottom:14px;

        box-shadow:0 6px 22px rgba(201,162,39,.28);

        animation: prlShine 3s ease-in-out infinite;

      }

      @keyframes prlShine {

        0%,100%{ box-shadow:0 6px 22px rgba(201,162,39,.28); }

        50%{ box-shadow:0 10px 32px rgba(232,204,90,.5); }

      }

      #prlRoot .prl-gold-title {

        font-weight:900; color:#92710d; font-size:1.05rem; margin:0 0 10px;

        text-shadow:0 1px 0 #fde68a, 0 0 12px rgba(245,230,168,.45);

        animation: prlGoldText 2.5s ease-in-out infinite;

      }

      @keyframes prlGoldText {

        0%,100%{ filter:brightness(1); }

        50%{ filter:brightness(1.12); }

      }

      #prlRoot .small-note, #prlRoot p.small-note {

        color:#a8861f !important; font-weight:700 !important; font-size:0.78rem !important;

      }

      #prlRoot .prl-pay-stack { display:flex; flex-direction:column; gap:10px; margin-top:8px; }

      #prlRoot .prl-field-line {

        display:flex; flex-wrap:nowrap; align-items:center; gap:8px;

        padding:8px 10px; border-radius:8px;

        background:linear-gradient(90deg,#fff,#fff9e6);

        border:1px solid rgba(201,162,39,.45);

        overflow-x:auto;

      }

      #prlRoot .prl-field-label {

        flex:0 0 auto; font-size:0.68rem; font-weight:900; color:#92710d;

        text-transform:uppercase; white-space:nowrap;

        text-shadow:0 0 6px rgba(201,162,39,.25);

      }

      #prlRoot .prl-field-line input,

      #prlRoot .prl-field-line select,

      #prlRoot .prl-upload-line input,

      #prlRoot .prl-upload-line select,

      #prlRoot .prl-upload-line textarea {

        flex:0 1 auto; min-width:90px; max-width:180px;

        padding:5px 8px !important; border:1px solid #d4b44a !important; border-radius:6px !important;

        font-size:0.8rem !important; background:#fffef8 !important; color:#1e293b !important;

        width:auto !important; margin:0 !important; display:inline-block !important;

      }

      #prlRoot .prl-upload-line textarea { min-width:140px; max-width:220px; min-height:34px; resize:horizontal; }

      #prlRoot .prl-upload-line input[type=file] { max-width:130px; font-size:0.72rem !important; }

      #prlRoot .prl-icon-actions {

        display:inline-flex !important; flex:0 0 auto; gap:4px; margin-left:auto;

      }

      #prlRoot button.prl-icon-btn {

        width:28px !important; height:28px !important; min-width:28px !important; max-width:28px !important;

        padding:0 !important; margin:0 !important; line-height:1 !important;

        display:inline-flex !important; align-items:center !important; justify-content:center !important;

        border-radius:6px !important; cursor:pointer !important; font-size:0.72rem !important;

        box-shadow:none !important; text-transform:none !important; letter-spacing:0 !important;

      }

      #prlRoot button.prl-icon-save {

        background:linear-gradient(180deg,#f0d060,#C9A227) !important;

        border:1px solid #a8861f !important; color:#1e293b !important;

      }

      #prlRoot button.prl-icon-edit {

        background:#fff9e6 !important; border:1px solid #d4b44a !important; color:#92710d !important;

      }

      #prlRoot button.prl-icon-del {

        background:#fee2e2 !important; border:1px solid #fca5a5 !important; color:#991b1b !important;

      }

      #prlRoot button.prl-icon-btn:hover { filter:brightness(1.08); }

      #prlRoot .prl-upload-line {

        display:flex; flex-wrap:nowrap; align-items:flex-end; gap:8px;

        overflow-x:auto; padding-bottom:4px; margin-top:8px;

      }

      #prlRoot .prl-upload-field {

        flex:0 0 auto; display:flex; flex-direction:column; gap:2px; min-width:0;

      }

      #prlRoot .prl-upload-field span {

        font-size:0.62rem; font-weight:900; color:#92710d; text-transform:uppercase; white-space:nowrap;

      }

      #prlRoot .prl-search-row { display:flex; gap:8px; flex-wrap:wrap; margin:8px 0; align-items:center; }

      #prlRoot .prl-search-row input, #prlRoot .prl-search-row select {

        padding:6px 10px; border:1px solid #d4b44a; border-radius:6px; font-size:0.82rem; background:#fffef8;

      }

      #prlRoot .prl-search-row input { flex:1; min-width:140px; }

      #prlRoot button.prl-btn-gold {

        background:linear-gradient(180deg,#f0d060,#C9A227) !important; color:#1e293b !important;

        font-weight:800 !important; border:1px solid #a8861f !important; border-radius:6px !important;

        padding:8px 14px !important; cursor:pointer !important; font-size:0.8rem !important;

        width:auto !important; display:inline-block !important; margin:0 !important;

      }

      #prlRoot .prl-pwd-box {

        background:linear-gradient(135deg,#1e293b,#334155); color:#fde68a; padding:10px 12px;

        border-radius:8px; font-family:monospace; font-size:0.95rem; margin-top:8px; border:2px solid #C9A227;

        text-shadow:0 0 8px rgba(253,230,138,.35);

      }

      #prlRoot table.data-table th { color:#92710d; font-weight:900; }

      #prlRoot table.data-table td { color:#5c4a0a; }

      #prlRoot .prl-table-actions { display:inline-flex; gap:4px; }

      #prlRoot .prl-msg-success { color:#15803d !important; font-weight:900 !important; }

      #prlRoot .prl-field-line--locked input { background:#f8fafc !important; color:#64748b !important; }

      #prlRoot button.prl-icon-btn,
      #prlRoot button.prl-icon-btn.ax-btn {
        all: unset; box-sizing: border-box !important;
        width:28px !important; height:28px !important; min-width:28px !important; max-width:28px !important;
        padding:0 !important; margin:0 !important; line-height:1 !important;
        display:inline-flex !important; align-items:center !important; justify-content:center !important;
        border-radius:6px !important; cursor:pointer !important; font-size:0.72rem !important;
        box-shadow:none !important; text-transform:none !important; letter-spacing:0 !important;
        background:linear-gradient(180deg,#f0d060,#C9A227) !important; color:#1e293b !important;
        border:1px solid #a8861f !important;
      }

      #prlRoot button.prl-icon-btn::before,
      #prlRoot button.prl-icon-btn::after { content:none !important; display:none !important; }

      #prlRoot button.prl-icon-edit,
      #prlRoot button.prl-icon-edit.ax-btn { background:#fff9e6 !important; border:1px solid #d4b44a !important; color:#92710d !important; }

      #prlRoot button.prl-icon-del,
      #prlRoot button.prl-icon-del.ax-btn { background:#fee2e2 !important; border:1px solid #fca5a5 !important; color:#991b1b !important; }

      #prlRoot .prl-pay-req { border:1px solid rgba(201,162,39,.35); border-radius:8px; padding:6px 8px; margin-bottom:6px; background:#fffdf5; }
      #prlRoot .prl-pay-req-line { display:flex; flex-wrap:nowrap; align-items:center; gap:6px; font-size:0.65rem; overflow-x:auto; white-space:nowrap; padding-bottom:2px; }
      #prlRoot .prl-pay-req-line strong { color:#7a5c0a; flex-shrink:0; }
      #prlRoot .prl-pay-req-line > span { flex-shrink:0; }
      #prlRoot .prl-pay-req-line .prl-pay-doc-inline { color:#334155; font-weight:600; }
      #prlRoot .prl-pay-req-actions { display:inline-flex; flex-shrink:0; margin-left:4px; }
      #prlRoot .prl-pay-doc { font-size:0.65rem; white-space:nowrap; }
      #prlRoot .prl-pay-note { width:100%; font-size:0.68rem; margin:4px 0 0; border:1px solid #cbd5e1; border-radius:6px; padding:4px 6px; box-sizing:border-box; }

    `;

    document.head.appendChild(style);

  }



  const PAYMENT_FIELDS = {

    pochi: ["mpesa_phone"],

    paybill: ["mpesa_paybill", "mpesa_account"],

    till: ["mpesa_business_number"],

    bank: ["bank_name", "bank_account", "bank_branch", "bank_swift"]

  };



  function populateLearningAreaSelect(selectEl, grade, matrix) {

    if (!selectEl) return;

    const areas = (grade && matrix?.grade_learning_areas?.[grade]) || [];

    selectEl.innerHTML = areas.length

      ? `<option value="">— Learning area —</option>${areas.map((a) => `<option value="${escapeHtml(a)}">${escapeHtml(a)}</option>`).join("")}`

      : `<option value="">Select grade first</option>`;

  }



  async function renderAdminPanel(host) {

    if (!host) return;

    injectGoldStyles();

    if (!isSsd()) {

      host.innerHTML = `<p class="small-note">Super System Developer (SSD) access required.</p>`;

      return;

    }



    host.innerHTML = `<div class="prl-root" id="prlRoot">

      <div class="prl-gold-card">

        <div class="prl-gold-title"><i class="fa fa-lock"></i> PDF Edit Password (SSD only)</div>

        <p class="small-note">All public downloads are password-protected PDFs. Users must enter this password to edit or convert.</p>

        <div id="prlPdfPasswordBox" class="prl-pwd-box">Loading…</div>

      </div>

      <div class="prl-gold-card">

        <div class="prl-gold-title"><i class="fa fa-clipboard-check"></i> Payment Confirmation</div>

        <p class="small-note">Verify M-Pesa / bank references before download unlocks. Approve only the documents paid for.</p>

        <div class="prl-search-row">

          <select id="prlPayReqFilter">

            <option value="all">All requests</option>

            <option value="pending">Pending</option>

            <option value="approved">Approved</option>

            <option value="rejected">Rejected</option>

            <option value="amended">Amended</option>

          </select>

          <button type="button" class="prl-btn-gold" id="prlPayReqRefresh">Refresh</button>

        </div>

        <div id="prlPayReqWrap"><p class="small-note">Loading…</p></div>

      </div>

      <div class="prl-gold-card">

        <div class="prl-gold-title"><i class="fa fa-list-alt"></i> Resource Store Access Log (SSD)</div>

        <p class="small-note">Login and download events from public resource-store accounts. Records persist until manually deleted.</p>

        <div class="prl-search-row">

          <input type="text" id="prlAccessLogEmail" placeholder="Filter by email" />

          <button type="button" class="prl-btn-gold" id="prlAccessLogRefresh">Refresh</button>

          <button type="button" class="prl-btn-gold" id="prlAccessLogBulkDelete">Delete selected</button>

        </div>

        <div id="prlAccessLogWrap"><p class="small-note">Loading…</p></div>

      </div>

      <div class="prl-gold-card">

        <div class="prl-gold-title"><i class="fa fa-mobile-alt"></i> Payment Settings — M-Pesa &amp; Bank</div>

        <form id="prlStoreConfigForm">

          <div class="prl-pay-stack">

            <div class="prl-field-line" data-block="pochi">

              <span class="prl-field-label">M-Pesa Phone</span>

              <input name="mpesa_phone" type="text" placeholder="07XXXXXXXX" autocomplete="off" />

              ${iconActions("pochi")}

            </div>

            <div class="prl-field-line" data-block="paybill">

              <span class="prl-field-label">Paybill No.</span>

              <input name="mpesa_paybill" type="text" placeholder="522522" autocomplete="off" />

              <span class="prl-field-label">Account No.</span>

              <input name="mpesa_account" type="text" placeholder="THEIMIS" autocomplete="off" />

              ${iconActions("paybill")}

            </div>

            <div class="prl-field-line" data-block="till">

              <span class="prl-field-label">Till / Business No.</span>

              <input name="mpesa_business_number" type="text" placeholder="123456" autocomplete="off" />

              ${iconActions("till")}

            </div>

            <div class="prl-field-line" data-block="bank">

              <span class="prl-field-label">Bank</span>

              <input name="bank_name" type="text" autocomplete="off" placeholder="Bank name" />

              <span class="prl-field-label">Account</span>

              <input name="bank_account" type="text" autocomplete="off" placeholder="Account no." />

              <span class="prl-field-label">Branch</span>

              <input name="bank_branch" type="text" autocomplete="off" placeholder="Branch" />

              <span class="prl-field-label">SWIFT</span>

              <input name="bank_swift" type="text" autocomplete="off" placeholder="SWIFT" />

              ${iconActions("bank")}

            </div>

            <div class="prl-field-line" data-block="support">

              <span class="prl-field-label">Support Email</span>

              <input name="support_email" type="email" placeholder="support@theimis.com" autocomplete="off" style="max-width:220px;" />

              <span class="prl-field-label">Secondary Email</span>

              <input name="secondary_support_email" type="email" placeholder="edwinkasienyo@gmail.com" value="edwinkasienyo@gmail.com" autocomplete="off" style="max-width:220px;" />

              ${iconActions("support")}

            </div>

          </div>

        </form>

        <p id="prlStoreConfigMsg" class="small-note" hidden></p>

      </div>

      <div class="prl-gold-card">

        <div class="prl-gold-title"><i class="fa fa-cloud-upload-alt"></i> Upload &amp; Publish Resource (Term 3)</div>

        <form id="prlUploadForm" enctype="multipart/form-data">

          <div class="prl-upload-line">

            <div class="prl-upload-field"><span>Document Type</span><select name="resource_type" required>${RESOURCE_TYPES.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></div>

            <div class="prl-upload-field"><span>Title</span><input name="title" type="text" required autocomplete="off" /></div>

            <div class="prl-upload-field"><span>Grade</span><select name="grade" id="prlGradeSelect"><option value="">—</option>${GRADES.map((g) => `<option value="${g}">${g}</option>`).join("")}</select></div>

            <div class="prl-upload-field"><span>Learning Area</span><select name="learning_area" id="prlLearningArea"><option value="">Select grade first</option></select></div>

            <div class="prl-upload-field"><span>Term</span><input name="term" type="text" value="Term 3" readonly /></div>

            <div class="prl-upload-field"><span>Year</span><input name="academic_year" type="text" value="2026" autocomplete="off" /></div>

            <div class="prl-upload-field"><span>Price KES</span><input name="price_kes" type="number" min="0" value="0" /></div>

            <div class="prl-upload-field"><span>Subtype</span><input name="document_subtype" type="text" autocomplete="off" /></div>

            <div class="prl-upload-field"><span>File</span><input name="file" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt" /></div>

            <div class="prl-upload-field"><span>Paste</span><textarea name="paste_content" placeholder="Paste content…" autocomplete="off"></textarea></div>

          </div>

          <button type="submit" class="prl-btn-gold" style="margin-top:10px;">Publish to Public Library</button>

        </form>

        <p id="prlUploadMsg" class="small-note" hidden></p>

      </div>

      <div class="prl-gold-card">

        <div class="prl-gold-title"><i class="fa fa-tags"></i> Published Resources — Pricing &amp; Search</div>

        <div class="prl-search-row">

          <input type="search" id="prlCatalogSearch" placeholder="Search title…" autocomplete="off" />

          <select id="prlFilterType"><option value="">All types</option>${RESOURCE_TYPES.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select>

          <select id="prlFilterGrade"><option value="">All grades</option>${GRADES.map((g) => `<option value="${g}">${g}</option>`).join("")}</select>

          <select id="prlFilterLa"><option value="">All learning areas</option></select>

          <button type="button" class="prl-btn-gold" id="prlRefreshCatalog">Refresh</button>

        </div>

        <div id="prlPricingTableWrap"><p class="small-note">Loading…</p></div>

      </div>

    </div>`;



    const cfgForm = host.querySelector("#prlStoreConfigForm");

    const cfgMsg = host.querySelector("#prlStoreConfigMsg");

    const uploadForm = host.querySelector("#prlUploadForm");

    const uploadMsg = host.querySelector("#prlUploadMsg");

    const tableWrap = host.querySelector("#prlPricingTableWrap");

    const searchInput = host.querySelector("#prlCatalogSearch");

    const filterType = host.querySelector("#prlFilterType");

    const filterGrade = host.querySelector("#prlFilterGrade");

    const filterLa = host.querySelector("#prlFilterLa");

    const gradeSelect = host.querySelector("#prlGradeSelect");

    const learningAreaSelect = host.querySelector("#prlLearningArea");

    let catalogRows = [];

    let catalogMatrix = { grade_learning_areas: {} };



    try {

      catalogMatrix = await fetchJson("/api/resource-library/catalog-matrix");

    } catch (_) {

      catalogMatrix = { grade_learning_areas: FALLBACK_GRADE_LA };

    }

    if (!catalogMatrix.grade_learning_areas || !Object.keys(catalogMatrix.grade_learning_areas).length) {

      catalogMatrix.grade_learning_areas = FALLBACK_GRADE_LA;

    }



    function allLearningAreas() {

      const set = new Set();

      Object.values(catalogMatrix.grade_learning_areas || {}).forEach((areas) => {

        areas.forEach((a) => set.add(a));

      });

      return [...set].sort();

    }



    function populateFilterLa(grade) {

      const areas = grade

        ? (catalogMatrix.grade_learning_areas?.[grade] || [])

        : allLearningAreas();

      filterLa.innerHTML = `<option value="">All learning areas</option>${areas.map((a) => `<option value="${escapeHtml(a)}">${escapeHtml(a)}</option>`).join("")}`;

    }

    populateFilterLa("");



    gradeSelect?.addEventListener("change", () => {

      populateLearningAreaSelect(learningAreaSelect, gradeSelect.value, catalogMatrix);

    });



    filterGrade?.addEventListener("change", () => {

      populateFilterLa(filterGrade.value || "");

      renderCatalogTable(filteredCatalog());

    });



    try {

      const pwdData = await fetchJson("/api/resource-library/pdf-edit-password");

      host.querySelector("#prlPdfPasswordBox").textContent = pwdData.password || "—";

    } catch (_) {

      host.querySelector("#prlPdfPasswordBox").textContent = "Could not load password.";

    }



    async function loadConfig() {

      const cfgData = await fetchJson("/api/resource-library/store-config");

      const cfg = cfgData.config || {};

      Object.keys(cfg).forEach((key) => {

        const input = cfgForm.querySelector(`[name="${key}"]`);

        if (input) input.value = cfg[key] || "";

      });

    }



    try { await loadConfig(); lockAllBlocks(); } catch (err) {

      cfgMsg.hidden = false;

      cfgMsg.textContent = err.message || "Could not load config.";

    }



    function blockFields(block) {

      return block === "support" ? ["support_email", "secondary_support_email"] : (PAYMENT_FIELDS[block] || []);

    }



    function blockHasData(block) {

      return blockFields(block).some((f) => String(cfgForm.querySelector(`[name="${f}"]`)?.value || "").trim());

    }



    function lockBlock(block) {

      const line = host.querySelector(`.prl-field-line[data-block="${block}"]`);

      line?.querySelectorAll("input").forEach((inp) => inp.setAttribute("readonly", "readonly"));

      line?.classList.add("prl-field-line--locked");

    }



    function unlockBlock(block) {

      const line = host.querySelector(`.prl-field-line[data-block="${block}"]`);

      line?.querySelectorAll("input").forEach((inp) => inp.removeAttribute("readonly"));

      line?.classList.remove("prl-field-line--locked");

      line?.querySelector("input")?.focus();

    }



    function lockAllBlocks() {

      ["pochi", "paybill", "till", "bank", "support"].forEach(lockBlock);

    }



    function showCfgMsg(text, ok = false) {

      cfgMsg.hidden = false;

      cfgMsg.textContent = text;

      cfgMsg.classList.toggle("prl-msg-success", ok);

    }



    async function saveConfig(partial = null) {

      const body = partial || Object.fromEntries(new FormData(cfgForm).entries());

      await fetchJson("/api/resource-library/store-config", { method: "PUT", body: JSON.stringify(body) });

    }



    host.querySelectorAll("[data-save-block]").forEach((btn) => {

      btn.addEventListener("click", async () => {

        const block = btn.dataset.saveBlock;

        if (!blockHasData(block)) {

          showCfgMsg(`No ${block} data to save. Enter details first.`);

          return;

        }

        showCfgMsg("Saving…");

        try {

          await saveConfig();

          lockBlock(block);

          showCfgMsg(`${block} settings saved successfully.`, true);

        } catch (err) {

          showCfgMsg(err.message || "Save failed.");

        }

      });

    });



    host.querySelectorAll("[data-edit-block]").forEach((btn) => {

      btn.addEventListener("click", () => {

        const block = btn.dataset.editBlock;

        unlockBlock(block);

        showCfgMsg(`${block} fields unlocked — edit then press Save.`);

      });

    });



    host.querySelectorAll("[data-clear-block]").forEach((btn) => {

      btn.addEventListener("click", async () => {

        const block = btn.dataset.clearBlock;

        const fields = block === "support" ? ["support_email", "secondary_support_email"] : (PAYMENT_FIELDS[block] || []);

        if (!fields.length || !confirm(`Clear ${block} settings?`)) return;

        const partial = Object.fromEntries(new FormData(cfgForm).entries());

        fields.forEach((f) => {

          partial[f] = "";

          const inp = cfgForm.querySelector(`[name="${f}"]`);

          if (inp) inp.value = "";

        });

        try {

          await saveConfig(partial);

          lockBlock(block);

          showCfgMsg(`${block} settings cleared successfully.`, true);

        } catch (err) {

          alert(err.message);

        }

      });

    });



    uploadForm.addEventListener("submit", async (e) => {

      e.preventDefault();

      uploadMsg.hidden = false;

      uploadMsg.textContent = "Publishing…";

      const fd = new FormData(uploadForm);

      fd.set("term", "Term 3");

      if (!fd.get("file")?.name && !String(fd.get("paste_content") || "").trim()) {

        uploadMsg.textContent = "Choose a file or paste content.";

        return;

      }

      try {

        const res = await fetchAuth("/api/resource-library/ssd-publish", { method: "POST", body: fd });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) throw new Error(data.error || "Publish failed.");

        uploadMsg.textContent = data.message || "Published.";

        uploadForm.reset();

        uploadForm.querySelector("[name=term]").value = "Term 3";

        uploadForm.querySelector("[name=academic_year]").value = "2026";

        populateLearningAreaSelect(learningAreaSelect, "", catalogMatrix);

        await loadCatalog();

      } catch (err) {

        uploadMsg.textContent = err.message || "Publish failed.";

      }

    });



    function filteredCatalog() {

      const q = String(searchInput?.value || "").trim().toLowerCase();

      const type = filterType?.value || "";

      const grade = filterGrade?.value || "";

      const la = filterLa?.value || "";

      return catalogRows.filter((r) => {

        if (type && r.resource_type !== type) return false;

        if (grade && r.grade !== grade) return false;

        if (la && r.learning_area !== la) return false;

        if (q && ![r.title, r.resource_type, r.grade, r.learning_area].some((v) => String(v || "").toLowerCase().includes(q))) return false;

        return true;

      });

    }



    function renderCatalogTable(rows) {

      if (!rows.length) {

        tableWrap.innerHTML = `<p class="small-note">No resources match filters.</p>`;

        return;

      }

      tableWrap.innerHTML = `

        <p class="small-note">${rows.length} resource(s) · Term 3 catalog</p>

        <table class="data-table" style="width:100%;font-size:0.82rem;">

          <thead><tr><th>Title</th><th>Type</th><th>Grade</th><th>LA</th><th>Price</th><th>Actions</th></tr></thead>

          <tbody>${rows.slice(0, 200).map((r) => `

            <tr data-resource-id="${r.id}">

              <td>${escapeHtml(r.title || "")}</td>

              <td>${escapeHtml(r.resource_type || "")}</td>

              <td>${escapeHtml(r.grade || "")}</td>

              <td>${escapeHtml(r.learning_area || "")}</td>

              <td><input type="number" min="0" class="prl-price-input" value="${Number(r.price_kes || 0)}" style="width:70px;" /></td>

              <td><div class="prl-table-actions">

                <button type="button" class="prl-icon-btn prl-icon-save prl-save-price" title="Save price"><i class="fa fa-save"></i></button>

                <button type="button" class="prl-icon-btn prl-icon-edit prl-ssd-download" title="Download"><i class="fa fa-download"></i></button>

                <button type="button" class="prl-icon-btn prl-icon-del prl-delete-resource" title="Delete"><i class="fa fa-trash"></i></button>

              </div></td>

            </tr>`).join("")}</tbody>

        </table>`;



      tableWrap.querySelectorAll(".prl-ssd-download").forEach((btn) => {

        btn.addEventListener("click", async () => {

          const id = Number(btn.closest("tr")?.dataset.resourceId || 0);

          if (!id) return;

          try {

            const res = await fetch(`/api/public/resource-library/${id}/download`, { headers: authHeaders() });

            if (!res.ok) throw new Error("Download failed.");

            const blob = await res.blob();

            const a = document.createElement("a");

            a.href = URL.createObjectURL(blob);

            a.download = `resource-${id}.pdf`;

            a.click();

            URL.revokeObjectURL(a.href);

          } catch (err) {

            alert(err.message);

          }

        });

      });



      tableWrap.querySelectorAll(".prl-delete-resource").forEach((btn) => {

        btn.addEventListener("click", async () => {

          const id = Number(btn.closest("tr")?.dataset.resourceId || 0);

          if (!id || !confirm("Delete this resource permanently?")) return;

          try {

            await fetchJson(`/api/resource-library/${id}`, { method: "DELETE" });

            catalogRows = catalogRows.filter((r) => r.id !== id);

            renderCatalogTable(filteredCatalog());

          } catch (err) {

            alert(err.message);

          }

        });

      });



      tableWrap.querySelectorAll(".prl-save-price").forEach((btn) => {

        btn.addEventListener("click", async () => {

          const tr = btn.closest("tr");

          const id = Number(tr?.dataset.resourceId || 0);

          const price = Number(tr?.querySelector(".prl-price-input")?.value || 0);

          try {

            await fetchJson(`/api/resource-library/${id}/pricing`, { method: "PATCH", body: JSON.stringify({ price_kes: price }) });

            btn.classList.add("prl-icon-save");

            setTimeout(() => { /* saved */ }, 900);

          } catch (err) {

            alert(err.message);

          }

        });

      });

    }



    async function loadCatalog() {

      tableWrap.innerHTML = `<p class="small-note">Loading…</p>`;

      try {

        const catalog = await fetchJson("/api/resource-library/approved");

        catalogRows = catalog.rows || [];

        renderCatalogTable(filteredCatalog());

      } catch (err) {

        tableWrap.innerHTML = `<p class="small-note">${escapeHtml(err.message)}</p>`;

      }

    }



    [searchInput, filterType, filterLa].forEach((el) => {

      el?.addEventListener("input", () => renderCatalogTable(filteredCatalog()));

      el?.addEventListener("change", () => renderCatalogTable(filteredCatalog()));

    });

    host.querySelector("#prlRefreshCatalog")?.addEventListener("click", () => loadCatalog());

    const payReqWrap = host.querySelector("#prlPayReqWrap");
    const payReqFilter = host.querySelector("#prlPayReqFilter");
    let payReqBusy = false;

    function statusBadge(status) {
      const s = String(status || "").toLowerCase();
      const colors = { pending: "#92710d", approved: "#059669", rejected: "#dc2626", amended: "#ca8a04" };
      return `<span style="font-size:0.68rem;font-weight:800;color:${colors[s] || "#64748b"};text-transform:uppercase;">${escapeHtml(s || "—")}</span>`;
    }

    function renderPaymentRequests(rows) {
      if (!payReqWrap) return;
      if (!rows.length) {
        payReqWrap.innerHTML = `<p class="small-note">No payment requests in this filter.</p>`;
        return;
      }
      payReqWrap.innerHTML = rows.map((r) => {
        const canAct = r.status === "pending" || r.status === "amended";
        const docLabels = (r.items || []).map((it) =>
          `${escapeHtml(it.resource_title || "Resource")} · KES ${Number(it.amount_kes || 0).toFixed(0)}`
        ).join(" · ");
        const docChecks = canAct
          ? (r.items || []).map((it) =>
            `<label class="prl-pay-doc" hidden><input type="checkbox" class="prl-pay-item-cb" data-item-id="${it.id}" checked /></label>`
          ).join("")
          : "";
        return `<div class="prl-pay-req" data-request-id="${r.id}">
          <div class="prl-pay-req-line">
            <strong>#${r.id}</strong>
            <span>${escapeHtml(r.customer_name || "—")}</span>
            <span>${escapeHtml(r.customer_email || "")}</span>
            <span>KES ${Number(r.total_amount_kes || 0).toFixed(0)}</span>
            ${statusBadge(r.status)}
            <span><strong>Code:</strong> ${escapeHtml(r.mpesa_receipt || r.bank_reference || "—")}</span>
            <span><strong>Phone:</strong> ${escapeHtml(r.payer_phone || "—")}</span>
            <span>${escapeHtml(r.created_at_eat || "—")}</span>
            <span class="prl-pay-doc-inline">${docLabels || "—"}</span>
            ${docChecks}
            <div class="prl-icon-actions prl-pay-req-actions">
              ${canAct ? `<button type="button" class="prl-icon-btn prl-icon-save prl-pay-approve" title="Approve"><i class="fa fa-check"></i></button>
              <button type="button" class="prl-icon-btn prl-icon-del prl-pay-reject" title="Reject"><i class="fa fa-times"></i></button>
              <button type="button" class="prl-icon-btn prl-icon-edit prl-pay-amend" title="Amend"><i class="fa fa-pen"></i></button>` : ""}
              <button type="button" class="prl-icon-btn prl-icon-del prl-pay-delete" title="Delete"><i class="fa fa-trash"></i></button>
            </div>
          </div>
          <textarea class="prl-pay-note" rows="1" placeholder="Note for customer…">${escapeHtml(r.ssd_note || "")}</textarea>
        </div>`;
      }).join("");

      payReqWrap.querySelectorAll(".prl-pay-approve").forEach((btn) => {
        btn.addEventListener("click", () => void reviewPaymentRequest(btn, "approve"));
      });
      payReqWrap.querySelectorAll(".prl-pay-reject").forEach((btn) => {
        btn.addEventListener("click", () => void reviewPaymentRequest(btn, "reject"));
      });
      payReqWrap.querySelectorAll(".prl-pay-amend").forEach((btn) => {
        btn.addEventListener("click", () => void reviewPaymentRequest(btn, "amend"));
      });
      payReqWrap.querySelectorAll(".prl-pay-delete").forEach((btn) => {
        btn.addEventListener("click", () => void deletePaymentRequestRow(btn));
      });
    }

    async function deletePaymentRequestRow(btn) {
      const box = btn.closest(".prl-pay-req");
      const id = Number(box?.dataset.requestId || 0);
      if (!id || !confirm(`Remove payment request #${id} from the list?`)) return;
      try {
        await fetchJson(`/api/resource-library/payment-requests/${id}`, { method: "DELETE" });
        await loadPaymentRequests();
      } catch (err) {
        alert(err.message || "Delete failed.");
      }
    }

    async function reviewPaymentRequest(btn, action) {
      if (payReqBusy) return;
      const box = btn.closest(".prl-pay-req");
      const id = Number(box?.dataset.requestId || 0);
      if (!id) return;
      const note = box?.querySelector(".prl-pay-note")?.value?.trim() || "";
      const approvedItemIds = [];
      box?.querySelectorAll(".prl-pay-item-cb:checked").forEach((cb) => {
        approvedItemIds.push(Number(cb.dataset.itemId || 0));
      });
      if (action === "approve" && !approvedItemIds.length) {
        alert("Select at least one document to approve.");
        return;
      }
      if ((action === "reject" || action === "amend") && !note) {
        alert("Enter a note explaining the rejection or amendment.");
        return;
      }
      payReqBusy = true;
      btn.disabled = true;
      try {
        const data = await fetchJson(`/api/resource-library/payment-requests/${id}/review`, {
          method: "POST",
          body: JSON.stringify({ action, note, approved_item_ids: approvedItemIds })
        });
        const msg = host.querySelector("#prlStoreConfigMsg");
        if (msg) {
          msg.hidden = false;
          msg.textContent = data.message || "Sent successfully.";
          msg.style.color = "#059669";
        }
        await loadPaymentRequests();
      } catch (err) {
        alert(err.message || "Review failed.");
      } finally {
        payReqBusy = false;
      }
    }

    async function loadPaymentRequests() {
      if (!payReqWrap) return;
      payReqWrap.innerHTML = `<p class="small-note">Loading…</p>`;
      const status = payReqFilter?.value || "all";
      try {
        const data = await fetchJson(`/api/resource-library/payment-requests?status=${encodeURIComponent(status)}`);
        renderPaymentRequests(data.rows || []);
      } catch (err) {
        payReqWrap.innerHTML = `<p class="small-note">${escapeHtml(err.message)}</p>`;
      }
    }

    payReqFilter?.addEventListener("change", () => void loadPaymentRequests());
    host.querySelector("#prlPayReqRefresh")?.addEventListener("click", () => void loadPaymentRequests());
    await loadPaymentRequests();

    const accessLogWrap = host.querySelector("#prlAccessLogWrap");
    const accessLogEmail = host.querySelector("#prlAccessLogEmail");

    function renderAccessLog(rows) {
      if (!accessLogWrap) return;
      if (!rows.length) {
        accessLogWrap.innerHTML = `<p class="small-note">No access log entries.</p>`;
        return;
      }
      accessLogWrap.innerHTML = `<table class="prl-table"><thead><tr>
        <th><input type="checkbox" id="prlAccessLogSelectAll" /></th>
        <th>When (EAT)</th><th>Name</th><th>Email</th><th>Mobile</th><th>Document</th><th></th>
      </tr></thead><tbody>${rows.map((r) => `<tr>
        <td><input type="checkbox" class="prl-access-log-cb" data-log-id="${r.id}" /></td>
        <td>${escapeHtml(r.login_at || "—")}</td>
        <td>${escapeHtml(r.user_full_name || "—")}</td>
        <td>${escapeHtml(r.email || "—")}</td>
        <td>${escapeHtml(r.mobile_number || "—")}</td>
        <td>${escapeHtml(r.document_requested || "—")}</td>
        <td><button type="button" class="prl-btn-gold prl-access-log-del" data-log-id="${r.id}">Delete</button></td>
      </tr>`).join("")}</tbody></table>`;
      accessLogWrap.querySelector("#prlAccessLogSelectAll")?.addEventListener("change", (e) => {
        accessLogWrap.querySelectorAll(".prl-access-log-cb").forEach((cb) => {
          cb.checked = e.target.checked;
        });
      });
      accessLogWrap.querySelectorAll(".prl-access-log-del").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = Number(btn.dataset.logId || 0);
          if (!id || !confirm("Delete this access log entry?")) return;
          try {
            await fetchJson(`/api/resource-library/access-log/${id}`, { method: "DELETE" });
            await loadAccessLog();
          } catch (err) {
            alert(err.message || "Delete failed.");
          }
        });
      });
    }

    async function loadAccessLog() {
      if (!accessLogWrap) return;
      accessLogWrap.innerHTML = `<p class="small-note">Loading…</p>`;
      const email = accessLogEmail?.value?.trim() || "";
      try {
        const q = email ? `?email=${encodeURIComponent(email)}&limit=200` : "?limit=200";
        const data = await fetchJson(`/api/resource-library/access-log${q}`);
        renderAccessLog(data.rows || []);
      } catch (err) {
        accessLogWrap.innerHTML = `<p class="small-note">${escapeHtml(err.message)}</p>`;
      }
    }

    host.querySelector("#prlAccessLogRefresh")?.addEventListener("click", () => void loadAccessLog());
    accessLogEmail?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") void loadAccessLog();
    });
    host.querySelector("#prlAccessLogBulkDelete")?.addEventListener("click", async () => {
      const ids = [];
      accessLogWrap?.querySelectorAll(".prl-access-log-cb:checked").forEach((cb) => {
        ids.push(Number(cb.dataset.logId || 0));
      });
      if (!ids.length) {
        alert("Select log entries to delete.");
        return;
      }
      if (!confirm(`Delete ${ids.length} access log entry(ies)?`)) return;
      try {
        await fetchJson("/api/resource-library/access-log/bulk-delete", {
          method: "POST",
          body: JSON.stringify({ ids })
        });
        await loadAccessLog();
      } catch (err) {
        alert(err.message || "Bulk delete failed.");
      }
    });
    await loadAccessLog();

    await loadCatalog();

  }



  global.IMIS_RESOURCE_STORE_ADMIN = { renderAdminPanel, isSsd };

})(typeof window !== "undefined" ? window : globalThis);


