/**

 * IMIS Admission extensions — progression, inactive learners, demos, auto-promote (rev301).

 */

(function (global) {

  function imisNotify(message, tone = "info") {

    const text = String(message ?? "").trim();

    if (!text) return;

    document.querySelectorAll(".imis-notify-toast").forEach((el) => el.remove());

    const toast = document.createElement("div");

    toast.className = `imis-notify-toast imis-notify-toast--${tone === "success" || tone === "warn" || tone === "error" ? tone : "info"}`;

    toast.setAttribute("role", "status");

    toast.textContent = text;

    document.body.appendChild(toast);

    setTimeout(() => toast.remove(), 4200);

  }

  function canUseAdmissionDemos() {
    return Boolean(global.isSuperSystemDeveloperPortal?.()) && !global.IMIS_DISABLE_ALL_DEMOS;
  }

  global.imisNotify = imisNotify;

  const TERMINAL_STATUSES = [

    { value: "alumni", label: "Alumni" },

    { value: "transferred", label: "Transferred" },

    { value: "deceased", label: "Deceased" },

    { value: "deserter", label: "Deserter" },

    { value: "transition", label: "Transition" },

    { value: "inactive", label: "Inactive" }

  ];



  const PROGRESSION_TYPES = [

    { value: "promotion", label: "Promotion" },

    { value: "transition", label: "Transition" },

    { value: "transferred", label: "Transfer" },

    { value: "deceased", label: "Deceased" },

    { value: "deserter", label: "Deserter" },

    { value: "alumni", label: "Alumni" }

  ];



  const EXIT_STATUS_OPTIONS = [

    { value: "", label: "All statuses" },

    ...PROGRESSION_TYPES.map((t) => ({ value: t.value, label: t.label })),

    ...TERMINAL_STATUSES.map((s) => ({ value: s.value, label: s.label }))

  ];



  const ALL_GRADES = Array.from({ length: 12 }, (_, index) => `Grade ${index + 1}`);

  const BIOMETRIC_STAFF_ROLE_OPTIONS = [
    "",
    "Teacher",
    "Mathematics",
    "Clerk",
    "Support Staff",
    "Administrator",
    "Security"
  ];

  function staffRoleOptionsHtml(rows = []) {
    const list = Array.isArray(rows) && rows.length ? rows : BIOMETRIC_STAFF_ROLE_OPTIONS.filter(Boolean);
    return ['<option value="">All staff types</option>']
      .concat(
        list.map((entry) => {
          const value = typeof entry === "string" ? entry : entry.value || entry.label || "";
          const label = typeof entry === "string" ? entry : entry.label || entry.value || "";
          return `<option value="${escapeHtmlAttribute(value)}">${escapeHtml(label)}</option>`;
        })
      )
      .join("");
  }

  async function populateBiometricStaffRoleSelect() {
    const staffRoleSel = document.getElementById("imisBioPendingStaffRole");
    if (!staffRoleSel) return;
    try {
      const data = await request("/api/admission/portal-staff-roles");
      const all = Array.isArray(data?.all) ? data.all : [];
      if (all.length) {
        const groups = [
          { key: "teaching", label: "Teaching staff" },
          { key: "support", label: "Support staff" },
          { key: "bom", label: "BoM / PA" },
          { key: "community", label: "Community" },
          { key: "platform", label: "Platform" }
        ];
        const byValue = new Map(all.map((entry) => [entry.value || entry.id, entry]));
        const buckets = { teaching: [], support: [], bom: [], community: [], platform: [], other: [] };
        all.forEach((entry) => {
          const cat = String(entry.category || "").toLowerCase();
          if (cat.includes("teaching")) buckets.teaching.push(entry);
          else if (cat.includes("support")) buckets.support.push(entry);
          else if (cat.includes("bom") || cat.includes("pa")) buckets.bom.push(entry);
          else if (["parent", "learner", "service-provider"].includes(cat)) buckets.community.push(entry);
          else if (["developer", "tsc", "moe"].includes(cat)) buckets.platform.push(entry);
          else buckets.other.push(entry);
        });
        const opts = ['<option value="">Select staff type</option>'];
        groups.forEach(({ key, label }) => {
          const list = buckets[key];
          if (!list?.length) return;
          opts.push(`<optgroup label="${escapeHtmlAttribute(label)}">`);
          list.forEach((entry) => {
            opts.push(
              `<option value="${escapeHtmlAttribute(entry.value || entry.id || "")}">${escapeHtml(entry.label || entry.value || "")}</option>`
            );
          });
          opts.push("</optgroup>");
        });
        if (buckets.other.length) {
          opts.push('<optgroup label="Other">');
          buckets.other.forEach((entry) => {
            if (!byValue.has(entry.value)) return;
            opts.push(
              `<option value="${escapeHtmlAttribute(entry.value || "")}">${escapeHtml(entry.label || entry.value || "")}</option>`
            );
          });
          opts.push("</optgroup>");
        }
        staffRoleSel.innerHTML = opts.join("");
        staffRoleSel.dataset.populated = "1";
        staffRoleSel.dataset.roleCount = String(all.length);
        return;
      }
      staffRoleSel.innerHTML = staffRoleOptionsHtml(all);
      staffRoleSel.dataset.populated = "1";
    } catch (_) {
      if (!staffRoleSel.dataset.populated) {
        staffRoleSel.innerHTML = staffRoleOptionsHtml();
        staffRoleSel.dataset.populated = "1";
      }
    }
  }

  function setAdmissionModalOpen(el, open) {
    if (!el) return;
    if (open) {
      el.classList.add("is-open");
      el.removeAttribute("aria-hidden");
    } else {
      el.classList.remove("is-open");
      el.setAttribute("aria-hidden", "true");
    }
  }

  function getResolvedGradeList(meta) {

    const fromMeta = Array.isArray(meta?.gradeOptions) ? meta.gradeOptions.filter(Boolean) : [];

    if (fromMeta.length) return fromMeta;

    const ladder = global.INSTITUTION_GRADE_LADDER;

    if (Array.isArray(ladder) && ladder.length) return ladder.slice();

    return ALL_GRADES.slice();

  }

  function normalizeStreamLabel(value = "") {

    return String(value || "").trim().toLowerCase();

  }

  function learnerFirstName(name = "") {

    return String(name || "").trim().split(/\s+/)[0] || "";

  }

  function sortLearnersForStream(rows = [], stream = "") {

    const filtered = stream

      ? rows.filter((row) => normalizeStreamLabel(row.stream) === normalizeStreamLabel(stream))

      : rows.slice();

    return filtered.sort((a, b) => {

      if (!stream) {

        const streamCmp = normalizeStreamLabel(a.stream).localeCompare(normalizeStreamLabel(b.stream), undefined, {

          sensitivity: "base"

        });

        if (streamCmp !== 0) return streamCmp;

      }

      return learnerFirstName(a.full_name).localeCompare(learnerFirstName(b.full_name), undefined, {

        sensitivity: "base"

      });

    });

  }



  function gradeOptionsHtml(meta, { includeAll = true } = {}) {

    const grades = getResolvedGradeList(meta);

    const options = includeAll ? ['<option value="">All grades</option>'] : ['<option value="">Select grade</option>'];

    return options

      .concat(grades.map((g) => `<option value="${escapeHtmlAttribute(g)}">${escapeHtml(g)}</option>`))

      .join("");

  }



  function escapeHtml(value) {

    return String(value ?? "")

      .replace(/&/g, "&amp;")

      .replace(/</g, "&lt;")

      .replace(/>/g, "&gt;")

      .replace(/"/g, "&quot;");

  }



  function escapeHtmlAttribute(value) {

    return escapeHtml(value).replace(/'/g, "&#39;");

  }



  function buildRegistrationDashboardHtml() {

    return `<section class="imis-reg-dashboard" id="imisRegDashboard">

      <h4 class="imis-reg-dashboard__title">Registration Dashboard</h4>

      <div class="imis-vacancies-kpi-grid" id="imisRegKpiGrid"><p class="small-note">Loading registration metrics…</p></div>

      <canvas id="imisRegChartGender" height="120" style="max-width:100%;margin-top:10px"></canvas>

    </section>`;

  }



  async function wireRegistrationDashboard() {

    const grid = document.getElementById("imisRegKpiGrid");

    if (!grid) return;

    try {

      const stats = await request("/api/admission/learners/registration-dashboard");

      grid.innerHTML = `

        <div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${Number(stats.total || 0)}</span><span class="imis-vacancies-kpi__label">Total learners</span></div>

        <div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${Number(stats.male || 0)}</span><span class="imis-vacancies-kpi__label">Male</span></div>

        <div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${Number(stats.female || 0)}</span><span class="imis-vacancies-kpi__label">Female</span></div>

        <div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${Number(stats.with_biometric || 0)}</span><span class="imis-vacancies-kpi__label">Biometric registered</span></div>

        <div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${Number(stats.admissions_this_term || 0)}</span><span class="imis-vacancies-kpi__label">Admissions this term</span></div>`;

      if (typeof Chart !== "undefined") {

        const ctx = document.getElementById("imisRegChartGender");

        if (ctx) {

          new Chart(ctx, {

            type: "bar",

            data: {

              labels: (stats.by_grade || []).map((g) => g.grade || "-"),

              datasets: [{ label: "Learners", data: (stats.by_grade || []).map((g) => Number(g.count || 0)), backgroundColor: "#c9a227" }]

            },

            options: { plugins: { legend: { display: false } }, maintainAspectRatio: false }

          });

        }

      }

    } catch (error) {

      grid.innerHTML = `<p class="small-note error">${escapeHtml(error.message || "Dashboard unavailable.")}</p>`;

    }

  }



  function buildProgressionPanelHtml() {

    return `

    <section id="learnersProgressionSection" class="dashboard-section imis-progression-panel">

      <h4>Learners Progression</h4>

      <div class="adm-toolbar-grid imis-progression-toolbar" data-keep-button-style="1">

        <div class="reg-field"><label>Grade</label><select id="progressionGradeFilter"></select></div>

        <div class="reg-field"><label>Stream</label><select id="progressionStreamFilter"><option value="">All streams</option></select></div>

        <button type="button" id="progressionLoadBtn" class="adm-grid-btn ax-btn ax-btn--view" title="Load learners">Load</button>

        <button type="button" id="progressionPromoteSelectedBtn" class="adm-grid-btn ax-btn ax-btn--process" title="Promote selected">Promote</button>

        <button type="button" id="progressionPromoteAllBtn" class="adm-grid-btn ax-btn ax-btn--save" title="Promote all in grade">All Grade</button>

        <button type="button" id="progressionAutoPromoteBtn" class="adm-grid-btn ax-btn ax-btn--process" title="Run auto-promote">Auto</button>

      </div>

      <div class="dashboard-table-wrap imis-table-wrap--no-scroll">

        <table class="dashboard-table imis-progression-table">

          <thead><tr><th><input type="checkbox" id="progressionSelectAll" title="Select all" /></th><th>LSI</th><th>Name</th><th>Grade</th><th>Stream</th><th>Actions</th></tr></thead>

          <tbody id="progressionTableBody"><tr><td colspan="6" class="small-note">Select grade and load learners.</td></tr></tbody>

        </table>

      </div>

    </section>`;

  }



  function buildBiometricDashboardHtml() {

    return `<section class="dashboard-section imis-bio-pending-panel submodule-section-gold" id="imisBiometricDashboard">

      <h4>Biometric Management</h4>

      <div class="imis-vacancies-kpi-grid imis-bio-kpi-grid--compact" id="imisBioKpiGrid"><p class="small-note">Loading…</p></div>

      <div class="imis-bio-pending-toolbar imis-flat-toolbar imis-inline-icon-toolbar" data-keep-button-style="1">

        <div class="reg-field"><label>Kind</label>

          <select id="imisBioPendingKind">

            <option value="learner" selected>Learner</option>

            <option value="staff">Staff</option>

          </select>

        </div>

        <div class="reg-field imis-bio-pending-grade-field" id="imisBioGradeField"><label>Grade</label><select id="imisBioPendingGrade"></select></div>

        <div class="reg-field imis-bio-pending-staff-field" id="imisBioStaffRoleField" hidden><label>Staff type</label><select id="imisBioPendingStaffRole"></select></div>

        <div class="reg-field admission-reg-search"><label>Search</label><input id="imisBioPendingSearch" placeholder="Name, grade, or role" /></div>

        <button type="button" id="imisBioPendingRefresh" class="ax-btn ax-btn--view ax-btn--sm imis-toolbar-btn-mini" title="Refresh queue" data-keep-button-style="1">↻</button>

      </div>

      <div class="dashboard-table-wrap imis-bio-pending-table-wrap">

        <table class="dashboard-table imis-bio-pending-table" id="imisBioPendingTable">

          <thead id="imisBioPendingHead"></thead>

          <tbody id="imisBioPendingBody"><tr><td colspan="4" class="small-note">Loading pending biometrics…</td></tr></tbody>

        </table>

      </div>

    </section>`;

  }



  const BIOMETRIC_PENDING_DEMO_LEARNERS = [

    { id: -101, full_name: "Demo Achieng Mary", grade: "Grade 6", stream: "A", status: "Active", learner_system_id: "001/6/A", biometric_status: "none", kind: "learner", is_demo: 1 },

    { id: -102, full_name: "Demo Omondi Kevin", grade: "Grade 6", stream: "A", status: "Active", learner_system_id: "002/6/A", biometric_status: "pending", kind: "learner", is_demo: 1 },

    { id: -103, full_name: "Demo Alumni Sample", grade: "Grade 4", stream: "", status: "Alumni", learner_system_id: "003/4", biometric_status: "none", kind: "learner", is_demo: 1 }

  ];



  const BIOMETRIC_PENDING_DEMO_STAFF = [

    { id: -201, full_name: "Demo Teacher", role: "Teacher", staff_type: "TEACHER", status: "Active", biometric_status: "none", kind: "staff", is_demo: 1 },

    { id: -202, full_name: "Demo Support Staff", role: "Clerk", staff_type: "NTS_ACCOUNTS_CLERK", status: "Active", biometric_status: "partial", kind: "staff", is_demo: 1 },

    { id: -203, full_name: "Demo Maths Teacher", role: "Mathematics", staff_type: "SUBJECT_TEACHER", status: "Active", biometric_status: "none", kind: "staff", is_demo: 1 },

    { id: -204, full_name: "Demo Bursar", role: "Bursar", staff_type: "NTS_BURSAR", status: "Active", biometric_status: "none", kind: "staff", is_demo: 1 },

    { id: -205, full_name: "Demo Admissions Officer", role: "Admissions Officer", staff_type: "NTS_ADMISSIONS_OFFICER", status: "Active", biometric_status: "pending", kind: "staff", is_demo: 1 },

    { id: -206, full_name: "Demo ICT Manager", role: "ICT Manager", staff_type: "ICT_MANAGER", status: "Active", biometric_status: "none", kind: "staff", is_demo: 1 }

  ];



  const INACTIVE_DEMO_LEARNERS = [

    { id: -701, learner_system_id: "014/8", full_name: "Demo Alumni — Wanjiku", grade: "Grade 8", stream: "A", reason_for_leaving: "Graduated", status: "alumni" },

    { id: -702, learner_system_id: "015/7", full_name: "Demo Transfer — Otieno", grade: "Grade 7", stream: "B", reason_for_leaving: "Family relocation", status: "transferred" },

    { id: -703, learner_system_id: "016/6", full_name: "Demo Deceased — Kimani", grade: "Grade 6", stream: "", reason_for_leaving: "Recorded", status: "deceased" },

    { id: -704, learner_system_id: "017/5", full_name: "Demo Deserter — Amina", grade: "Grade 5", stream: "C", reason_for_leaving: "Absent 30+ days", status: "deserter" }

  ];



  const PROGRESSION_DEMO_LEARNERS = [

    { id: -301, learner_system_id: "018/7", full_name: "Demo Promote — Njeri", grade: "Grade 7", stream: "A" },

    { id: -302, learner_system_id: "019/7", full_name: "Demo Promote — Kamau", grade: "Grade 7", stream: "B" },

    { id: -303, learner_system_id: "020/6", full_name: "Demo Promote — Hassan", grade: "Grade 6", stream: "A" }

  ];



  const ADMISSION_PARENT_DEMO_ROWS = [

    { parent_name: "Demo Parent Guardian", parent_id: "12345678", parent_mobile: "0711000000", learner_name: "Demo Learner", learner_grade: "Grade 7", learner_stream: "Blue", learner_id: -401, parent_slot: 1 },

    { parent_name: "Demo Guardian Two", parent_id: "87654321", parent_mobile: "0722000000", learner_name: "Demo Learner", learner_grade: "Grade 7", learner_stream: "Blue", learner_id: -401, parent_slot: 2 }

  ];



  const REGISTER_DEMO_LEARNERS = [

    {
      id: -401,
      first_name: "Demo",
      last_name: "Learner",
      full_name: "Demo Learner",
      admission_number: "DEMO-ADM-401",
      grade: "Grade 7",
      stream: "Blue",
      learner_system_id: "001/7/B",
      learner_serial_number: 1,
      birth_certificate_number: "DEMO-BC-401",
      status: "Active",
      parent_full_name: "Demo Parent Guardian",
      parent_phone: "0711000000",
      parent_id_number: "12345678",
      parent_relationship: "Mother",
      parent_email: "demo.parent@example.com",
      parent_nationality: "Kenyan",
      parent_residence: "Nairobi",
      parent_occupation: "Business",
      is_demo: 1
    },

    {
      id: -402,
      first_name: "Demo",
      last_name: "Achieng Mary",
      full_name: "Demo Achieng Mary",
      admission_number: "DEMO-ADM-402",
      grade: "Grade 6",
      stream: "A",
      learner_system_id: "002/6/A",
      learner_serial_number: 2,
      birth_certificate_number: "DEMO-BC",
      status: "Active",
      parent_full_name: "Demo Guardian",
      parent_phone: "0711000002",
      parent_id_number: "99887766",
      parent_relationship: "Father",
      parent_email: "guardian@demo.com",
      parent_nationality: "Kenyan",
      parent_residence: "Kisumu",
      parent_occupation: "Teacher",
      is_demo: 1
    }

  ];



  function isAdmissionDemoId(id) {

    return Number(id) < 0;

  }



  function getRegisterRowById(id) {

    if (typeof global.getAdmissionRegisterSourceRows === "function") {

      const rows = global.getAdmissionRegisterSourceRows();

      return rows.find((r) => Number(r.id) === Number(id)) || null;

    }

    return REGISTER_DEMO_LEARNERS.find((r) => Number(r.id) === Number(id)) || null;

  }



  function patchRegisterDemoRow(id, patch) {

    const row = REGISTER_DEMO_LEARNERS.find((r) => Number(r.id) === Number(id));

    if (row) Object.assign(row, patch);

  }



  function removeRegisterDemoRow(id) {

    const idx = REGISTER_DEMO_LEARNERS.findIndex((r) => Number(r.id) === Number(id));

    if (idx >= 0) REGISTER_DEMO_LEARNERS.splice(idx, 1);

  }



  function getOnlineDemoRowById(id) {

    return ONLINE_REQUEST_DEMO_ROWS.find((r) => Number(r.id) === Number(id)) || null;

  }



  function patchParentDemoRow(learnerId, slot, patch) {

    const rows = canUseAdmissionDemos() && Array.isArray(global.__admissionParentDemoRows)
      ? global.__admissionParentDemoRows
      : canUseAdmissionDemos()
        ? ADMISSION_PARENT_DEMO_ROWS
        : [];

    const row = rows.find(

      (r) => Number(r.learner_id) === Number(learnerId) && Number(r.parent_slot || 1) === Number(slot || 1)

    );

    if (row) Object.assign(row, patch);

  }



  function removeParentDemoRow(learnerId, slot) {

    if (!Array.isArray(global.__admissionParentDemoRows)) return;

    global.__admissionParentDemoRows = global.__admissionParentDemoRows.filter(

      (r) => !(Number(r.learner_id) === Number(learnerId) && Number(r.parent_slot || 1) === Number(slot || 1))

    );

  }



  const ONLINE_REQUEST_DEMO_ROWS = [

    { id: -501, learner_name: "Demo Online Applicant", learner_type: "new", grade_or_form: "Grade 7", stream: "Blue", applicant_email: "demo.parent@example.com", applicant_phone: "0711000001", learning_areas_summary: "Mathematics, English, Science", status: "PENDING" },

    { id: -502, learner_name: "Demo Transfer Applicant", learner_type: "transfer", grade_or_form: "Grade 8", stream: "A", applicant_email: "demo.transfer@example.com", applicant_phone: "0722000002", learning_areas_summary: "Kiswahili, Social Studies", status: "WAITLIST" }

  ];

  const ADMISSION_PROCESSING_DATABASE = [];

  const ADMISSION_PROCESSING_DEMO_SEED = [
    {
      id: -601,
      source_request_id: -590,
      learner_name: "Demo Approved — Wanjiku",
      learner_type: "new",
      grade_or_form: "Grade 7",
      stream: "A",
      applicant_email: "approved@demo.com",
      applicant_phone: "0711111001",
      learning_areas_summary: "Mathematics, English",
      status: "APPROVED",
      review_comment: "Application approved. Welcome pack will follow.",
      interview: { datetime: "", venue: "", documents_needed: "", scheduled_at: "" },
      processed_at: new Date().toISOString()
    },
    {
      id: -602,
      source_request_id: -591,
      learner_name: "Demo Rejected — Otieno",
      learner_type: "new",
      grade_or_form: "Grade 6",
      stream: "B",
      applicant_email: "rejected@demo.com",
      applicant_phone: "0722222002",
      learning_areas_summary: "Science, Kiswahili",
      status: "REJECTED",
      review_comment: "Grade capacity full for requested stream.",
      interview: { datetime: "", venue: "", documents_needed: "", scheduled_at: "" },
      processed_at: new Date().toISOString()
    },
    {
      id: -603,
      source_request_id: -592,
      learner_name: "Demo Waitlist — Amina",
      learner_type: "transfer",
      grade_or_form: "Grade 8",
      stream: "C",
      applicant_email: "waitlist@demo.com",
      applicant_phone: "0733333003",
      learning_areas_summary: "Social Studies, CRE",
      status: "WAITLIST",
      review_comment: "On waiting list — review after term opening.",
      interview: { datetime: "", venue: "", documents_needed: "", scheduled_at: "" },
      processed_at: new Date().toISOString()
    },
    {
      id: -604,
      source_request_id: -593,
      learner_name: "Demo Interview — Kamau",
      learner_type: "new",
      grade_or_form: "Grade 7",
      stream: "A",
      applicant_email: "interview@demo.com",
      applicant_phone: "0744444004",
      learning_areas_summary: "Mathematics, Science",
      status: "SCHEDULED_FOR_INTERVIEW",
      review_comment: "Shortlisted for interview.",
      interview: {
        datetime: "2026-07-15T10:00",
        venue: "Main Hall — Room 3",
        documents_needed: "Birth certificate, previous report form, passport photo",
        scheduled_at: new Date().toISOString()
      },
      processed_at: new Date().toISOString()
    },
    {
      id: -605,
      source_request_id: -594,
      learner_name: "Demo Passed — Njeri",
      learner_type: "new",
      grade_or_form: "Grade 5",
      stream: "A",
      applicant_email: "passed@demo.com",
      applicant_phone: "0755555005",
      learning_areas_summary: "English, Mathematics",
      status: "PASSED_INTERVIEW",
      review_comment: "Interview passed — proceed to admission.",
      interview: {
        datetime: "2026-06-20T09:00",
        venue: "Admin block",
        documents_needed: "ID copies",
        scheduled_at: new Date().toISOString()
      },
      processed_at: new Date().toISOString()
    }
  ];

  function seedAdmissionProcessingDemo() {
    if (ADMISSION_PROCESSING_DATABASE.length) return;
    if (!canUseAdmissionDemos()) return;
    ADMISSION_PROCESSING_DEMO_SEED.forEach((row) => ADMISSION_PROCESSING_DATABASE.push({ ...row }));
  }

  const ADMISSION_WORKFLOW_STATUSES = [

    { value: "APPROVED", label: "Approved" },

    { value: "REJECTED", label: "Rejected" },

    { value: "WAITLIST", label: "Wait list" }

  ];

  const ADMISSION_NOTIFY_TEMPLATES = {

    workflowDecision: ({ learnerName, status, comment, institutionName = "your institution" }) => {

      const label = ADMISSION_WORKFLOW_STATUSES.find((s) => s.value === status)?.label || status;

      return {

        emailSubject: `Admission update — ${learnerName}`,

        emailBody: `Dear parent/guardian,\n\nYour admission application for ${learnerName} at ${institutionName} has been updated to: ${label}.\n\n${comment ? `Officer comment: ${comment}\n\n` : ""}Thank you.`,

        smsBody: `IMIS: ${learnerName} admission status is now ${label}.${comment ? ` Note: ${comment}` : ""}`

      };

    },

    interviewScheduled: ({ learnerName, datetime, venue, documents, institutionName = "your institution" }) => ({

      emailSubject: `Interview scheduled — ${learnerName}`,

      emailBody: `Dear parent/guardian,\n\nAn interview for ${learnerName} at ${institutionName} is scheduled.\n\nDate & time: ${datetime}\nVenue: ${venue}\n\nPlease bring/prepare:\n${documents}\n\nThank you.`,

      smsBody: `IMIS: Interview for ${learnerName} on ${datetime} at ${venue}. Bring: ${documents}`

    }),

    interviewOutcome: ({ learnerName, passed, institutionName = "your institution" }) => {

      const outcome = passed ? "passed the interview" : "did not pass the interview";

      return {

        emailSubject: `Interview outcome — ${learnerName}`,

        emailBody: `Dear parent/guardian,\n\n${learnerName} ${outcome} at ${institutionName}. We will follow up with next steps shortly.\n\nThank you.`,

        smsBody: `IMIS: ${learnerName} ${outcome}.`

      };

    }

  };

  function admissionWorkflowStatusLabel(status = "") {

    const raw = String(status || "").trim();

    if (!raw) return "-";

    const mapped = {

      APPROVED: "Approved",

      REJECTED: "Rejected",

      WAITLIST: "Wait list",

      SCHEDULED_FOR_INTERVIEW: "Scheduled for Interview",

      PASSED_INTERVIEW: "Passed Interview",

      FAILED_INTERVIEW: "Failed Interview"

    };

    return mapped[raw.toUpperCase()] || raw;

  }

  function getAdmissionProcessingRowById(id) {

    return ADMISSION_PROCESSING_DATABASE.find((row) => Number(row.id) === Number(id)) || null;

  }

  function notifyAdmissionApplicant(row, templates) {

    const email = String(row.applicant_email || "").trim();

    const phone = String(row.applicant_phone || "").trim();

    if (email) imisNotify(`Email draft → ${email}: ${templates.emailSubject}`, "info");

    if (phone) imisNotify(`SMS draft → ${phone}: ${templates.smsBody}`, "info");

    if (!email && !phone) imisNotify("No applicant email/phone on file for notification.", "warn");

  }

  function copyInboxRowToProcessingRecord(sourceRow, status, comment) {

    const nextId = -600 - ADMISSION_PROCESSING_DATABASE.length;

    const record = {

      id: nextId,

      source_request_id: Number(sourceRow.id || 0),

      learner_name: sourceRow.learner_name || "-",

      learner_type: sourceRow.learner_type || "-",

      grade_or_form: sourceRow.grade_or_form || "-",

      stream: sourceRow.stream || "-",

      applicant_email: sourceRow.applicant_email || "",

      applicant_phone: sourceRow.applicant_phone || "",

      learning_areas_summary: sourceRow.learning_areas_summary || "",

      status: String(status || "APPROVED").trim().toUpperCase(),

      review_comment: String(comment || "").trim(),

      interview: { datetime: "", venue: "", documents_needed: "", scheduled_at: "" },

      processed_at: new Date().toISOString()

    };

    ADMISSION_PROCESSING_DATABASE.push(record);

    return record;

  }

  function filterInboxDemoRows(rows = []) {

    const processedIds = new Set(

      ADMISSION_PROCESSING_DATABASE.map((row) => Number(row.source_request_id || 0)).filter(Boolean)

    );

    return rows.filter((row) => !processedIds.has(Number(row.id || 0)));

  }

  function renderAdmissionProcessingDatabaseTable() {

    const tbody = document.getElementById("admissionProcessingDatabaseBody");

    if (!tbody) return;

    const rows = ADMISSION_PROCESSING_DATABASE.slice();

    if (!rows.length) {

      tbody.innerHTML = `<tr><td colspan="8" class="small-note">No processed records yet. Use Workflow on an inbox row to save here.</td></tr>`;

      return;

    }

    tbody.innerHTML = rows

      .map((row) => {

        const rid = Number(row.id || 0);

        const st = String(row.status || "").toUpperCase();

        const passedActive = st === "PASSED_INTERVIEW" ? " is-active" : "";

        const failedActive = st === "FAILED_INTERVIEW" ? " is-active" : "";

        return `<tr data-admission-db-id="${rid}">

          <td>${escapeHtml(row.learner_name || "-")}</td>

          <td>${escapeHtml(row.learner_type || "-")}</td>

          <td>${escapeHtml(row.grade_or_form || "-")}</td>

          <td>${escapeHtml(row.stream || "-")}</td>

          <td class="small-note">${escapeHtml(row.applicant_email || "-")}</td>

          <td class="small-note">${escapeHtml(row.applicant_phone || "-")}</td>

          <td><span class="imis-admission-db-status imis-admission-db-status--${escapeHtmlAttribute(st.toLowerCase())}">${escapeHtml(admissionWorkflowStatusLabel(row.status))}</span></td>

          <td class="table-actions-cell imis-admission-db-actions">

            <button type="button" class="imis-row-icon-btn" data-admission-db-action="status" data-admission-db-id="${rid}" title="Change status" aria-label="Change status">🔄</button>

            <button type="button" class="imis-row-icon-btn" data-admission-db-action="interview" data-admission-db-id="${rid}" title="Interview schedule" aria-label="Interview schedule">📅</button>

            <button type="button" class="imis-row-icon-btn imis-admission-pass-btn${passedActive}" data-admission-db-action="pass" data-admission-db-id="${rid}" title="Passed interview" aria-label="Passed interview">✅</button>

            <button type="button" class="imis-row-icon-btn imis-admission-fail-btn${failedActive}" data-admission-db-action="fail" data-admission-db-id="${rid}" title="Failed interview" aria-label="Failed interview">❌</button>

          </td>

        </tr>`;

      })

      .join("");

  }

  function wireAdmissionProcessingDatabase(loadInboxRows) {

    const tbody = document.getElementById("admissionProcessingDatabaseBody");

    if (!tbody || tbody.dataset.admissionDbWired === "1") return;

    tbody.dataset.admissionDbWired = "1";

    const interviewBackdrop = document.getElementById("admissionOnlineInterviewBackdrop");

    const interviewApplicant = document.getElementById("admissionOnlineInterviewApplicant");

    const interviewDatetime = document.getElementById("admissionOnlineInterviewDatetime");

    const interviewVenue = document.getElementById("admissionOnlineInterviewVenue");

    const interviewDocs = document.getElementById("admissionOnlineInterviewDocs");

    const interviewStepVenue = document.getElementById("admissionOnlineInterviewStepVenue");

    const interviewStepDocs = document.getElementById("admissionOnlineInterviewStepDocs");

    const interviewNextBtn = document.getElementById("admissionOnlineInterviewNext");

    const interviewSaveBtn = document.getElementById("admissionOnlineInterviewSave");

    const interviewCloseBtn = document.getElementById("admissionOnlineInterviewClose");

    let interviewTargetId = 0;

    let interviewStep = 1;

    const hideInterview = () => {

      setAdmissionModalOpen(interviewBackdrop, false);

      interviewTargetId = 0;

      interviewStep = 1;

    };

    const resetInterviewForm = () => {

      if (interviewDatetime) interviewDatetime.value = "";

      if (interviewVenue) interviewVenue.value = "";

      if (interviewDocs) interviewDocs.value = "";

      if (interviewStepVenue) interviewStepVenue.hidden = true;

      if (interviewStepDocs) interviewStepDocs.hidden = true;

      if (interviewNextBtn) interviewNextBtn.hidden = false;

      if (interviewSaveBtn) interviewSaveBtn.hidden = true;

      interviewStep = 1;

    };

    const showInterview = (row) => {

      if (!interviewBackdrop || !row) return;

      interviewTargetId = Number(row.id || 0);

      resetInterviewForm();

      if (interviewApplicant) {

        interviewApplicant.textContent = `${row.learner_name || "Applicant"} — ${row.applicant_email || "no email"} / ${row.applicant_phone || "no phone"}`;

      }

      setAdmissionModalOpen(interviewBackdrop, true);

    };

    interviewCloseBtn?.addEventListener("click", hideInterview);

    setAdmissionModalOpen(interviewBackdrop, false);

    interviewBackdrop?.addEventListener("click", (evt) => {

      if (evt.target === interviewBackdrop) hideInterview();

    });

    interviewNextBtn?.addEventListener("click", () => {

      if (interviewStep === 1) {

        if (!String(interviewDatetime?.value || "").trim()) {

          imisNotify("Enter interview date and time.", "warn");

          return;

        }

        if (interviewStepVenue) interviewStepVenue.hidden = false;

        interviewStep = 2;

        return;

      }

      if (interviewStep === 2) {

        if (!String(interviewVenue?.value || "").trim()) {

          imisNotify("Enter interview venue.", "warn");

          return;

        }

        if (interviewStepDocs) interviewStepDocs.hidden = false;

        if (interviewNextBtn) interviewNextBtn.hidden = true;

        if (interviewSaveBtn) interviewSaveBtn.hidden = false;

        interviewStep = 3;

      }

    });

    interviewSaveBtn?.addEventListener("click", () => {

      const row = getAdmissionProcessingRowById(interviewTargetId);

      if (!row) return;

      const datetime = String(interviewDatetime?.value || "").trim();

      const venue = String(interviewVenue?.value || "").trim();

      const documents = String(interviewDocs?.value || "").trim();

      if (!datetime || !venue) {

        imisNotify("Complete date/time and venue before saving.", "warn");

        return;

      }

      row.interview = {

        datetime,

        venue,

        documents_needed: documents,

        scheduled_at: new Date().toISOString()

      };

      row.status = "SCHEDULED_FOR_INTERVIEW";

      const templates = ADMISSION_NOTIFY_TEMPLATES.interviewScheduled({

        learnerName: row.learner_name,

        datetime,

        venue,

        documents: documents || "(none specified)"

      });

      notifyAdmissionApplicant(row, templates);

      renderAdmissionProcessingDatabaseTable();

      hideInterview();

      imisNotify("Interview scheduled. Email/SMS drafts sent (demo).", "success");

      loadInboxRows?.();

    });

    tbody.addEventListener("click", (evt) => {

      const btn = evt.target.closest("[data-admission-db-action]");

      if (!btn) return;

      const action = btn.getAttribute("data-admission-db-action");

      const id = Number(btn.getAttribute("data-admission-db-id") || 0);

      const row = getAdmissionProcessingRowById(id);

      if (!row) return;

      if (action === "status") {

        const options = ADMISSION_WORKFLOW_STATUSES.map((s) => s.value).join(" | ");

        const next = window.prompt(`Set status (${options}):`, row.status || "APPROVED");

        if (!next) return;

        const normalized = String(next).trim().toUpperCase();

        if (!ADMISSION_WORKFLOW_STATUSES.some((s) => s.value === normalized)) {

          imisNotify("Use Approved, Rejected, or Wait list.", "warn");

          return;

        }

        row.status = normalized;

        const comment = window.prompt("Optional comment for applicant:", row.review_comment || "") ?? row.review_comment;

        row.review_comment = String(comment || "").trim();

        const templates = ADMISSION_NOTIFY_TEMPLATES.workflowDecision({

          learnerName: row.learner_name,

          status: normalized,

          comment: row.review_comment

        });

        notifyAdmissionApplicant(row, templates);

        renderAdmissionProcessingDatabaseTable();

        imisNotify("Status updated.", "success");

        return;

      }

      if (action === "interview") {

        showInterview(row);

        return;

      }

      if (action === "pass" || action === "fail") {

        const passed = action === "pass";

        row.status = passed ? "PASSED_INTERVIEW" : "FAILED_INTERVIEW";

        const templates = ADMISSION_NOTIFY_TEMPLATES.interviewOutcome({

          learnerName: row.learner_name,

          passed

        });

        notifyAdmissionApplicant(row, templates);

        renderAdmissionProcessingDatabaseTable();

        imisNotify(passed ? "Marked as passed interview." : "Marked as failed interview.", "success");

      }

    });

    seedAdmissionProcessingDemo();

    renderAdmissionProcessingDatabaseTable();

  }

  async function saveAdmissionWorkflowInline(sourceRow, status, comment, loadInboxRows) {

    const activeRequestId = Number(sourceRow?.id || 0);

    if (!activeRequestId || !sourceRow) return;

    try {

      await request(`/api/admission/online-requests/${activeRequestId}`, {

        method: "PATCH",

        body: JSON.stringify({ status, review_comment: comment })

      });

      copyInboxRowToProcessingRecord(sourceRow, status, comment);

      notifyAdmissionApplicant(

        sourceRow,

        ADMISSION_NOTIFY_TEMPLATES.workflowDecision({

          learnerName: sourceRow.learner_name,

          status,

          comment

        })

      );

      imisNotify("Admission workflow saved.", "success");

      await loadInboxRows?.();

      renderAdmissionProcessingDatabaseTable();

    } catch (error) {

      if (global.isSuperSystemDeveloperPortal?.()) {

        copyInboxRowToProcessingRecord(sourceRow, status, comment);

        notifyAdmissionApplicant(

          sourceRow,

          ADMISSION_NOTIFY_TEMPLATES.workflowDecision({

            learnerName: sourceRow.learner_name,

            status,

            comment

          })

        );

        imisNotify(`Demo workflow saved — ${admissionWorkflowStatusLabel(status)}.`, "success");

        await loadInboxRows?.();

        renderAdmissionProcessingDatabaseTable();

      } else {

        imisNotify(error.message || "Unable to save workflow.", "error");

      }

    }

  }

  function wireAdmissionWorkflowModal(loadInboxRows) {

    const backdrop = document.getElementById("admissionOnlineWorkflowBackdrop");

    const applicantEl = document.getElementById("admissionOnlineWorkflowApplicant");

    const statusSel = document.getElementById("admissionOnlineWorkflowStatus");

    const commentEl = document.getElementById("admissionOnlineWorkflowComment");

    const saveBtn = document.getElementById("admissionOnlineWorkflowSave");

    const closeBtn = document.getElementById("admissionOnlineWorkflowClose");

    if (!backdrop || backdrop.dataset.workflowWired === "1") return;

    backdrop.dataset.workflowWired = "1";

    let activeRequestId = 0;

    let activeSourceRow = null;

    const hide = () => {

      setAdmissionModalOpen(backdrop, false);

      activeRequestId = 0;

      activeSourceRow = null;

    };

    closeBtn?.addEventListener("click", hide);

    backdrop.addEventListener("click", (evt) => {

      if (evt.target === backdrop) hide();

    });

    saveBtn?.addEventListener("click", async () => {

      const status = String(statusSel?.value || "APPROVED").trim();

      const comment = String(commentEl?.value || "").trim();

      if (!activeRequestId || !activeSourceRow) return;

      try {

        await request(`/api/admission/online-requests/${activeRequestId}`, {

          method: "PATCH",

          body: JSON.stringify({ status, review_comment: comment })

        });

        copyInboxRowToProcessingRecord(activeSourceRow, status, comment);

        const templates = ADMISSION_NOTIFY_TEMPLATES.workflowDecision({

          learnerName: activeSourceRow.learner_name,

          status,

          comment

        });

        notifyAdmissionApplicant(activeSourceRow, templates);

        imisNotify("Admission workflow saved.", "success");

        hide();

        await loadInboxRows?.();

        renderAdmissionProcessingDatabaseTable();

      } catch (error) {

        if (activeSourceRow && global.isSuperSystemDeveloperPortal?.()) {

          copyInboxRowToProcessingRecord(activeSourceRow, status, comment);

          const templates = ADMISSION_NOTIFY_TEMPLATES.workflowDecision({

            learnerName: activeSourceRow.learner_name,

            status,

            comment

          });

          notifyAdmissionApplicant(activeSourceRow, templates);

          imisNotify(`Demo workflow saved — ${admissionWorkflowStatusLabel(status)}.`, "success");

          hide();

          await loadInboxRows?.();

          renderAdmissionProcessingDatabaseTable();

        } else {

          imisNotify(error.message || "Unable to save workflow.", "error");

        }

      }

    });

    global.__showAdmissionWorkflowModal = (id, sourceRow = null) => {

      activeRequestId = Number(id || 0);

      activeSourceRow = sourceRow;

      if (!activeRequestId || !activeSourceRow) return;

      const label = sourceRow?.learner_name || `Request #${activeRequestId}`;

      if (applicantEl) applicantEl.textContent = `Applicant: ${label}`;

      if (statusSel) statusSel.value = "APPROVED";

      if (commentEl) commentEl.value = sourceRow?.review_comment || "";

      setAdmissionModalOpen(backdrop, true);

    };

    global.__saveAdmissionWorkflowInline = (sourceRow, status, comment) =>

      saveAdmissionWorkflowInline(sourceRow, status, comment, loadInboxRows);

  }



  function biometricPendingStatusLabel(row = {}) {

    const status = String(row.status || "").trim();

    if (status && !/^none$/i.test(status)) return status.charAt(0).toUpperCase() + status.slice(1);

    const raw = String(row.biometric_status || "none").trim();

    if (!raw || raw.toLowerCase() === "none") return "Pending";

    return raw.charAt(0).toUpperCase() + raw.slice(1);

  }



  function renderBiometricPendingTable(rows = [], kind = "learner") {

    const head = document.getElementById("imisBioPendingHead");

    const body = document.getElementById("imisBioPendingBody");

    if (!head || !body) return;

    if (kind === "staff") {

      head.innerHTML = `<tr><th>Name</th><th>Role</th><th>Status</th><th>Actions</th></tr>`;

    } else {

      head.innerHTML = `<tr><th>Name</th><th>Grade</th><th>Status</th><th>Actions</th></tr>`;

    }

    if (!rows.length) {

      body.innerHTML = `<tr><td colspan="4" class="table-empty-state">No pending biometric captures for this filter.</td></tr>`;

      return;

    }

    body.innerHTML = rows

      .map((row) => {

        const id = Number(row.id || 0);

        const demoFlag = row.is_demo ? "1" : "0";

        const midCol =

          kind === "staff"

            ? escapeHtml(row.role || "-")

            : escapeHtml(row.grade || row.form_name || "-");

        return `<tr data-bio-pending-id="${id}" data-bio-pending-demo="${demoFlag}" data-bio-pending-kind="${escapeHtmlAttribute(kind)}">

          <td>${escapeHtml(row.full_name || "-")}</td>

          <td>${midCol}</td>

          <td><span class="adm-status-pill adm-status--default">${escapeHtml(biometricPendingStatusLabel(row))}</span></td>

          <td class="table-actions-cell imis-bio-pending-actions">

            <button type="button" class="ax-btn ax-btn--view ax-btn--xs" data-bio-pending-action="fingerprint" data-bio-pending-id="${id}" data-bio-pending-demo="${demoFlag}" title="Fingerprint scan">👆</button>

            <button type="button" class="ax-btn ax-btn--view ax-btn--xs" data-bio-pending-action="face" data-bio-pending-id="${id}" data-bio-pending-demo="${demoFlag}" title="Face scan">📷</button>

            <button type="button" class="ax-btn ax-btn--save ax-btn--xs" data-bio-pending-action="save" data-bio-pending-id="${id}" data-bio-pending-demo="${demoFlag}" title="Save capture">💾</button>

            <button type="button" class="ax-btn ax-btn--edit ax-btn--xs" data-bio-pending-action="edit" data-bio-pending-id="${id}" data-bio-pending-demo="${demoFlag}" title="Edit record">✎</button>

          </td>

        </tr>`;

      })

      .join("");

  }



  async function loadBiometricPendingRows() {

    const kind = String(document.getElementById("imisBioPendingKind")?.value || "learner").toLowerCase();

    const grade = String(document.getElementById("imisBioPendingGrade")?.value || "").trim();

    const staffRole = String(document.getElementById("imisBioPendingStaffRole")?.value || "").trim();

    const q = String(document.getElementById("imisBioPendingSearch")?.value || "").trim();

    const params = new URLSearchParams({ kind });

    if (grade && kind === "learner") params.set("grade", grade);

    if (staffRole && kind === "staff") params.set("role", staffRole);

    if (q) params.set("q", q);

    try {

      const data = await request(`/api/admission/learners/biometric-pending?${params.toString()}`);

      let rows = Array.isArray(data?.rows) ? data.rows : [];

      if (canUseAdmissionDemos() && !rows.length) {

        rows = kind === "staff" ? [...BIOMETRIC_PENDING_DEMO_STAFF] : [...BIOMETRIC_PENDING_DEMO_LEARNERS];

        if (grade && kind === "learner") {

          rows = rows.filter((r) => String(r.grade || "").trim() === grade);

        }

        if (staffRole && kind === "staff") {

          const needle = staffRole.toLowerCase();

          rows = rows.filter((r) => {

            const blob = [r.role, r.staff_type, r.full_name].map((v) => String(v || "").toLowerCase()).join(" ");

            return blob.includes(needle);

          });

        }

        if (q) {

          const needle = q.toLowerCase();

          rows = rows.filter((r) => String(r.full_name || "").toLowerCase().includes(needle));

        }

      }

      renderBiometricPendingTable(rows, kind);

      return rows;

    } catch (error) {

      const body = document.getElementById("imisBioPendingBody");

      if (body) body.innerHTML = `<tr><td colspan="4" class="small-note error">${escapeHtml(error.message)}</td></tr>`;

      throw error;

    }

  }



  async function completeBiometricPendingRow(id, demoFlag) {

    const rowId = Number(id || 0);

    const isDemo = demoFlag === "1" || rowId < 0;

    if (!isDemo && rowId > 0) {

      await request(`/api/admission/learners/${rowId}`, {

        method: "PUT",

        body: JSON.stringify({ biometric_status: "complete" })

      });

    }

    document.querySelector(`#imisBioPendingBody tr[data-bio-pending-id="${rowId}"]`)?.remove();

    const body = document.getElementById("imisBioPendingBody");

    if (body && !body.querySelector("tr")) {

      body.innerHTML = `<tr><td colspan="4" class="table-empty-state">No pending biometric captures for this filter.</td></tr>`;

    }

    await wireBiometricDashboard();

  }



  function wireBiometricPendingDelegation() {

    const table = document.getElementById("imisBioPendingTable");

    if (!table || table.dataset.bioPendingDelegation === "1") return;

    table.dataset.bioPendingDelegation = "1";

    table.addEventListener("click", async (evt) => {

      const btn = evt.target.closest("[data-bio-pending-action]");

      if (!btn) return;

      const action = btn.getAttribute("data-bio-pending-action");

      const id = btn.getAttribute("data-bio-pending-id");

      const demoFlag = btn.getAttribute("data-bio-pending-demo") || "0";

      const isDemo = demoFlag === "1" || Number(id) < 0;

      try {

        if (action === "fingerprint") {

          imisNotify(isDemo ? "Demo fingerprint scan captured." : "Fingerprint scan started — place finger on reader.", isDemo ? "success" : "info");

          if (isDemo) await completeBiometricPendingRow(id, demoFlag);

          return;

        }

        if (action === "face") {

          imisNotify(isDemo ? "Demo face scan captured." : "Face scan started — look at the camera.", isDemo ? "success" : "info");

          if (isDemo) await completeBiometricPendingRow(id, demoFlag);

          return;

        }

        if (action === "save") {

          await completeBiometricPendingRow(id, demoFlag);

          imisNotify("Biometric capture saved — removed from pending queue.", "success");

          return;

        }

        if (action === "edit") {

          if (Number(id) > 0 && typeof global.editRow === "function") {

            window.__admissionFocusMode = "bio";

            global.openModule?.("admission", { admissionFocus: "bio" });

            setTimeout(() => global.editRow(Number(id)), 160);

            imisNotify("Opening learner bio form for edit.", "info");

          } else {

            imisNotify("Demo record — edit opens on live learner rows only.", "info");

          }

        }

      } catch (error) {

        imisNotify(error.message || "Biometric action failed.", "error");

      }

    });

  }



  function buildInactivePanelHtml() {

    return `

    <section id="learnersInactiveSection" class="dashboard-section imis-inactive-learners-panel">

      <h4>Exit Management</h4>

      <p class="small-note">Filter by grade, stream and name. Change learner status using the inline actions — select status then press Process.</p>

      <div class="adm-toolbar-grid imis-exit-toolbar" data-keep-button-style="1">

        <div class="reg-field"><label>Grade</label><select id="exitGradeFilter"><option value="">All grades</option></select></div>

        <div class="reg-field"><label>Stream</label><select id="exitStreamFilter"><option value="">All streams</option></select></div>

        <div class="reg-field"><label>Search name</label><input id="exitNameSearch" type="search" placeholder="Learner name" autocomplete="off" /></div>

        <div class="reg-field"><label>Status</label>

          <select id="inactiveStatusFilter">

            ${EXIT_STATUS_OPTIONS.map((s) => `<option value="${escapeHtmlAttribute(s.value)}">${escapeHtml(s.label)}</option>`).join("")}

          </select>

        </div>

        <button type="button" id="exitLoadBtn" class="adm-grid-btn ax-btn ax-btn--view" title="Load learners">Load</button>

        <button type="button" id="exitRefreshBtn" class="adm-grid-btn ax-btn ax-btn--refresh" title="Refresh list">Refresh</button>

      </div>

      <div class="dashboard-table-wrap imis-table-wrap--no-scroll">

        <table class="dashboard-table imis-inactive-table">

          <thead><tr><th>LSI</th><th>Name</th><th>Grade</th><th>Stream</th><th>Status</th><th>Actions</th></tr></thead>

          <tbody id="inactiveTableBody"><tr><td colspan="6" class="small-note">Loading…</td></tr></tbody>

        </table>

      </div>

      <div id="inactiveDetailPanel" class="imis-inactive-detail-panel" hidden>

        <h5 class="admission-parent-detail-panel__title" id="inactiveDetailTitle">Record details</h5>

        <div id="inactiveDetailBody" class="imis-inactive-detail-grid"></div>

      </div>

    </section>`;

  }



  async function loadProgressionRows() {

    const tbody = document.getElementById("progressionTableBody");

    if (!tbody) return;

    const grade = String(document.getElementById("progressionGradeFilter")?.value || "").trim();

    const stream = String(document.getElementById("progressionStreamFilter")?.value || "").trim();

    const params = new URLSearchParams();

    if (grade) params.set("grade", grade);

    if (stream) params.set("stream", stream);

    const qs = params.toString() ? `?${params.toString()}` : "";

    try {

      const data = await request(`/api/learners/progression${qs}`);

      let rows = Array.isArray(data?.learners) ? data.learners : [];

      if (!rows.length && canUseAdmissionDemos()) {

        rows = PROGRESSION_DEMO_LEARNERS.filter((row) => {

          if (grade && !String(row.grade || "").toLowerCase().includes(grade.toLowerCase())) return false;

          if (stream && String(row.stream || "").toLowerCase() !== stream.toLowerCase()) return false;

          return true;

        });

      }

      rows = sortLearnersForStream(rows, stream);

      if (!rows.length) {

        tbody.innerHTML = `<tr><td colspan="6" class="small-note">No active learners for this filter.</td></tr>`;

        return;

      }

      tbody.innerHTML = rows

        .map((row) => {

          const id = Number(row.id || 0);

          const opts = PROGRESSION_TYPES.map(

            (t) => `<option value="${t.value}">${t.label}</option>`

          ).join("");

          return `<tr>

            <td><input type="checkbox" class="imis-progression-select" data-learner-id="${id}" /></td>

            <td>${escapeHtml(row.learner_system_id || "-")}</td>

            <td>${escapeHtml(row.full_name || "-")}</td>

            <td>${escapeHtml(row.grade || row.form_name || "-")}</td>

            <td>${escapeHtml(row.stream || "-")}</td>

            <td class="imis-inline-actions-cell table-actions-cell">

              <select class="imis-progression-status-select imis-compact-select" data-learner-id="${id}" title="Change status">${opts}</select>

              <button type="button" class="ax-btn ax-btn--process ax-btn--sm imis-progression-apply" data-learner-id="${id}" title="Process" data-keep-button-style="1">⚙</button>

            </td>

          </tr>`;

        })

        .join("");

    } catch (error) {

      tbody.innerHTML = `<tr><td colspan="6" class="small-note error">${escapeHtml(error.message || "Load failed.")}</td></tr>`;

    }

  }



  function getInactiveRowsSource() {

    if (Array.isArray(global.__inactiveDemoRows) && global.__inactiveDemoRows.length) {

      return global.__inactiveDemoRows.slice();

    }

    return INACTIVE_DEMO_LEARNERS.slice();

  }



  function getInactiveRowByKey(key) {

    const rows = getInactiveRowsSource();

    return rows.find((row) => inactiveRowKey(row) === String(key || "")) || null;

  }



  function inactiveRowKey(row = {}) {

    return String(row.id || row.learner_system_id || row.full_name || "");

  }



  function patchInactiveDemoRow(key, patch) {

    if (!Array.isArray(global.__inactiveDemoRows)) {

      global.__inactiveDemoRows = INACTIVE_DEMO_LEARNERS.map((row) => ({ ...row }));

    }

    const row = global.__inactiveDemoRows.find((item) => inactiveRowKey(item) === String(key || ""));

    if (row) Object.assign(row, patch);

  }



  function renderInactiveDetailPanel(row, mode = "view") {

    const panel = document.getElementById("inactiveDetailPanel");

    const title = document.getElementById("inactiveDetailTitle");

    const body = document.getElementById("inactiveDetailBody");

    if (!panel || !body || !row) return;

    const key = inactiveRowKey(row);

    if (title) title.textContent = mode === "edit" ? `Edit — ${row.full_name || "Record"}` : `View — ${row.full_name || "Record"}`;

    const fields = [

      { key: "learner_system_id", label: "LSI" },

      { key: "full_name", label: "Name" },

      { key: "grade", label: "Grade" },

      { key: "stream", label: "Stream" },

      { key: "reason_for_leaving", label: "Reason" },

      { key: "status", label: "Status", type: "select", options: TERMINAL_STATUSES.map((s) => s.value) }

    ];

    body.innerHTML = fields

      .map((field) => {

        const value = row[field.key] || row.form_name || "";

        if (mode === "edit") {

          if (field.type === "select") {

            const opts = (field.options || []).map((opt) => `<option value="${escapeHtmlAttribute(opt)}"${String(value).toLowerCase() === String(opt).toLowerCase() ? " selected" : ""}>${escapeHtml(opt)}</option>`).join("");

            return `<div class="reg-field"><label>${escapeHtml(field.label)}</label><select data-inactive-field="${escapeHtmlAttribute(field.key)}">${opts}</select></div>`;

          }

          return `<div class="reg-field"><label>${escapeHtml(field.label)}</label><input data-inactive-field="${escapeHtmlAttribute(field.key)}" value="${escapeHtmlAttribute(value)}" /></div>`;

        }

        return `<div class="reg-field"><label>${escapeHtml(field.label)}</label><span>${escapeHtml(value || "-")}</span></div>`;

      })

      .join("");

    if (mode === "edit") {

      body.insertAdjacentHTML(

        "beforeend",

        `<div class="imis-toolbar-row" style="grid-column:1/-1;margin-top:8px;"><button type="button" class="ax-btn ax-btn--save ax-btn--sm" data-inactive-save="${escapeHtmlAttribute(key)}">Save corrections</button></div>`

      );

    }

    panel.hidden = false;

  }



  async function loadInactiveRows() {

    const tbody = document.getElementById("inactiveTableBody");

    if (!tbody) return;

    const status = String(document.getElementById("inactiveStatusFilter")?.value || "").trim();

    const grade = String(document.getElementById("exitGradeFilter")?.value || "").trim();

    const stream = String(document.getElementById("exitStreamFilter")?.value || "").trim();

    const nameSearch = String(document.getElementById("exitNameSearch")?.value || "").trim().toLowerCase();

    const params = new URLSearchParams();

    if (status) params.set("status", status);

    if (grade) params.set("grade", grade);

    if (stream) params.set("stream", stream);

    const qs = params.toString() ? `?${params.toString()}` : "";

    try {

      const data = await request(`/api/learners/inactive${qs}`);

      let rows = Array.isArray(data?.learners) ? data.learners : [];

      if (grade) {

        rows = rows.filter(

          (row) => String(row.grade || row.form_name || "").trim() === grade

        );

      }

      if (stream) {

        rows = rows.filter((row) => normalizeStreamLabel(row.stream) === normalizeStreamLabel(stream));

      }

      rows = rows.map((row) => ({

        ...row,

        status: String(row.status || "").trim() || "active"

      }));

      if (nameSearch) {

        rows = rows.filter((row) => String(row.full_name || "").toLowerCase().includes(nameSearch));

      }

      if (!rows.length && canUseAdmissionDemos()) {

        rows = getInactiveRowsSource().filter((row) => {

          if (status && String(row.status || "").toLowerCase() !== status.toLowerCase()) return false;

          if (grade && String(row.grade || row.form_name || "") !== grade) return false;

          if (stream && String(row.stream || "") !== stream) return false;

          if (nameSearch && !String(row.full_name || "").toLowerCase().includes(nameSearch)) return false;

          return true;

        });

      }

      if (!rows.length) {

        tbody.innerHTML = `<tr><td colspan="6" class="small-note">No records for this filter.</td></tr>`;

        return;

      }

      rows = sortLearnersForStream(rows, stream);

      tbody.innerHTML = rows

        .map((row) => {

          const st = String(row.status || "active").toLowerCase() || "active";

          const key = escapeHtmlAttribute(inactiveRowKey(row));

          const id = Number(row.id || 0);

          const statusOptsWithCurrent = PROGRESSION_TYPES.map(

            (t) => `<option value="${t.value}" ${st === t.value ? "selected" : ""}>${t.label}</option>`

          ).join("") + TERMINAL_STATUSES.map(

            (t) => `<option value="${t.value}" ${st === t.value ? "selected" : ""}>${t.label}</option>`

          ).join("");

          return `<tr class="imis-inactive-row imis-inactive-row--${escapeHtmlAttribute(st)}" data-inactive-key="${key}">

            <td>${escapeHtml(row.learner_system_id || "-")}</td>

            <td>${escapeHtml(row.full_name || "-")}</td>

            <td>${escapeHtml(row.grade || row.form_name || "-")}</td>

            <td>${escapeHtml(row.stream || "-")}</td>

            <td><span class="imis-status-badge imis-status-badge--${escapeHtmlAttribute(st)}">${escapeHtml(row.status || "-")}</span></td>

            <td class="imis-inline-actions-cell table-actions-cell imis-parent-row-actions">

              <select class="imis-exit-status-select imis-compact-select" data-learner-id="${id}" title="Status">${statusOptsWithCurrent}</select>

              <button type="button" class="ax-btn ax-btn--process ax-btn--sm imis-exit-process" data-learner-id="${id}" title="Process" data-keep-button-style="1">⚙</button>

              <button type="button" class="imis-row-icon-btn" data-inactive-action="edit" data-inactive-key="${key}" title="Edit" aria-label="Edit">✎</button>

              <button type="button" class="imis-row-icon-btn" data-inactive-action="delete" data-inactive-key="${key}" data-learner-id="${id}" title="Delete" aria-label="Delete">🗑</button>

            </td>

          </tr>`;

        })

        .join("");

    } catch (error) {

      tbody.innerHTML = `<tr><td colspan="6" class="small-note error">${escapeHtml(error.message || "Load failed.")}</td></tr>`;

    }

  }



  async function promoteLearners(ids, changeType = "promotion") {

    let ok = 0;

    for (const learnerId of ids) {

      try {

        await request("/api/learners/progression", {

          method: "POST",

          body: JSON.stringify({ learner_id: learnerId, change_type: changeType })

        });

        ok += 1;

      } catch (_) { /* continue */ }

    }

    return ok;

  }



  function wireProgressionPanel(meta) {

    const section = document.getElementById("learnersProgressionSection");

    if (section && section.dataset.progressionWired === "1") {

    loadProgressionRows().catch(() => {});

    if (typeof global.applyCompactIconButtons === "function") {

      global.applyCompactIconButtons(section);

    }

    return;

    }

    if (section) section.dataset.progressionWired = "1";

    const gradeSel = document.getElementById("progressionGradeFilter");

    if (gradeSel && !gradeSel.dataset.populated) {

      gradeSel.dataset.populated = "1";

      gradeSel.innerHTML = gradeOptionsHtml(meta, { includeAll: false });

    }

    const loadProgressionStreams = async () => {

      const streamSel = document.getElementById("progressionStreamFilter");

      const grade = String(gradeSel?.value || "").trim();

      if (!streamSel) return;

      streamSel.innerHTML = `<option value="">All streams</option>`;

      if (!grade) return;

      try {

        const data = await request(`/api/institutions/streams?grade=${encodeURIComponent(grade)}`);

        const streams = (Array.isArray(data?.streams) ? data.streams : [])

          .map((row) => String(row.stream_name || row.name || row.stream || "").trim())

          .filter(Boolean);

        streamSel.innerHTML = `<option value="">All streams</option>${streams.map((name) => `<option value="${escapeHtmlAttribute(name)}">${escapeHtml(name)}</option>`).join("")}`;

      } catch (_) { /* optional */ }

    };

    gradeSel?.addEventListener("change", async () => {

      await loadProgressionStreams();

      await loadProgressionRows();

    });

    document.getElementById("progressionStreamFilter")?.addEventListener("change", () => {

      loadProgressionRows().catch(() => {});

    });

    document.getElementById("progressionLoadBtn")?.addEventListener("click", loadProgressionRows);

    document.getElementById("progressionSelectAll")?.addEventListener("change", (evt) => {

      document.querySelectorAll(".imis-progression-select").forEach((cb) => {

        cb.checked = evt.target.checked;

      });

    });

    document.getElementById("progressionPromoteSelectedBtn")?.addEventListener("click", async () => {

      const ids = Array.from(document.querySelectorAll(".imis-progression-select:checked")).map((cb) =>

        Number(cb.getAttribute("data-learner-id") || 0)

      ).filter(Boolean);

      if (!ids.length) return imisNotify("Select learners first.", "warn");

      const ok = await promoteLearners(ids, "promotion");

      imisNotify(`Promoted ${ok} learner(s).`, "success");

      await loadProgressionRows();

    });

    document.getElementById("progressionPromoteAllBtn")?.addEventListener("click", async () => {

      await loadProgressionRows();

      const ids = Array.from(document.querySelectorAll(".imis-progression-select")).map((cb) =>

        Number(cb.getAttribute("data-learner-id") || 0)

      ).filter(Boolean);

      if (!ids.length) return imisNotify("Load learners for a grade first.", "warn");

      if (!window.confirm(`Promote all ${ids.length} learner(s) in this grade?`)) return;

      const ok = await promoteLearners(ids, "promotion");

      imisNotify(`Promoted ${ok} learner(s).`, "success");

      await loadProgressionRows();

    });

    document.getElementById("progressionAutoPromoteBtn")?.addEventListener("click", async () => {

      if (!window.confirm("Run auto-promotion now? (Normally runs 1 January.)")) return;

      try {

        const result = await request("/api/learners/auto-promote", {

          method: "POST",

          body: JSON.stringify({ manual: true, force: true })

        });

        imisNotify(`Auto-promote: ${result.promoted || 0} promoted, ${result.graduated || 0} graduated to alumni.`, "success");

        await loadProgressionRows();

      } catch (error) {

        imisNotify(error.message || "Auto-promote failed.", "error");

      }

    });

    const tbody = document.getElementById("progressionTableBody");

    tbody?.addEventListener("click", async (evt) => {

      const btn = evt.target.closest(".imis-progression-apply");

      if (!btn) return;

      const learnerId = Number(btn.getAttribute("data-learner-id") || 0);

      const select = tbody.querySelector(`.imis-progression-status-select[data-learner-id="${learnerId}"]`);

      const changeType = String(select?.value || "").trim();

      if (!learnerId || !changeType) return;

      if (learnerId < 0) {

        imisNotify(`Demo: ${changeType} applied to sample learner (no database change).`, "success");

        return;

      }

      try {

        await request("/api/learners/progression", {

          method: "POST",

          body: JSON.stringify({ learner_id: learnerId, change_type: changeType })

        });

        imisNotify("Status updated.", "success");

        await loadProgressionRows();

      } catch (error) {

        imisNotify(error.message || "Update failed.", "error");

      }

    });

    loadProgressionRows().catch(() => {});

  }



  async function wireBiometricDashboard() {

    const grid = document.getElementById("imisBioKpiGrid");

    if (!grid) return;

    const panel = document.getElementById("imisBiometricDashboard");

    if (panel && panel.dataset.bioWired !== "1") {

      panel.dataset.bioWired = "1";

      const kindSel = document.getElementById("imisBioPendingKind");

      const gradeField = document.getElementById("imisBioGradeField");

      const staffRoleField = document.getElementById("imisBioStaffRoleField");

      const syncKindUi = () => {

        const kind = String(kindSel?.value || "learner").toLowerCase();

        if (gradeField) gradeField.hidden = kind !== "learner";

        if (staffRoleField) staffRoleField.hidden = kind !== "staff";

      };

      kindSel?.addEventListener("change", () => {

        syncKindUi();

        loadBiometricPendingRows().catch(() => {});

      });

      syncKindUi();

      document.getElementById("imisBioPendingRefresh")?.addEventListener("click", () => {

        loadBiometricPendingRows()

          .then((rows) => imisNotify(`Pending queue: ${rows.length} row(s).`, "info"))

          .catch((error) => imisNotify(error.message, "error"));

      });

      document.getElementById("imisBioPendingSearch")?.addEventListener("input", () => {

        loadBiometricPendingRows().catch(() => {});

      });

      document.getElementById("imisBioPendingGrade")?.addEventListener("change", () => {

        loadBiometricPendingRows().catch(() => {});

      });

      document.getElementById("imisBioPendingStaffRole")?.addEventListener("change", () => {

        loadBiometricPendingRows().catch(() => {});

      });

      wireBiometricPendingDelegation();

    }

    const gradeSel = document.getElementById("imisBioPendingGrade");

    if (gradeSel && !gradeSel.dataset.populated) {

      gradeSel.dataset.populated = "1";

      gradeSel.innerHTML = gradeOptionsHtml(global.meta || {});

    }

    const staffRoleSel = document.getElementById("imisBioPendingStaffRole");

    if (staffRoleSel && !staffRoleSel.dataset.populated) {

      await populateBiometricStaffRoleSelect();

    }



    try {

      const stats = await request("/api/admission/learners/biometric-dashboard");

      grid.innerHTML = `

        <div class="imis-vacancies-kpi imis-bio-kpi--compact"><span class="imis-vacancies-kpi__value">${Number(stats.registered || 0)}</span><span class="imis-vacancies-kpi__label">Registered</span></div>

        <div class="imis-vacancies-kpi imis-bio-kpi--compact"><span class="imis-vacancies-kpi__value">${Number(stats.missing || 0)}</span><span class="imis-vacancies-kpi__label">Missing</span></div>

        <div class="imis-vacancies-kpi imis-bio-kpi--compact"><span class="imis-vacancies-kpi__value">${Number(stats.partial || 0)}</span><span class="imis-vacancies-kpi__label">Partial</span></div>

        <div class="imis-vacancies-kpi imis-bio-kpi--compact"><span class="imis-vacancies-kpi__value">${Number(stats.pending || 0)}</span><span class="imis-vacancies-kpi__label">Deferred (Later)</span></div>`;

    } catch (error) {

      grid.innerHTML = `<p class="small-note error">${escapeHtml(error.message)}</p>`;

    }



    await loadBiometricPendingRows();

  }



  function wireInactivePanel(meta = {}) {

    const section = document.getElementById("learnersInactiveSection");

    if (section && section.dataset.inactiveWired !== "1") {

      section.dataset.inactiveWired = "1";

      const gradeSel = document.getElementById("exitGradeFilter");

      if (gradeSel && !gradeSel.dataset.populated) {

        gradeSel.dataset.populated = "1";

        gradeSel.innerHTML = gradeOptionsHtml(meta || global.meta || {});

      }

      const loadExitStreams = async () => {

        const streamSel = document.getElementById("exitStreamFilter");

        const grade = String(gradeSel?.value || "").trim();

        if (!streamSel) return;

        streamSel.innerHTML = `<option value="">All streams</option>`;

        if (!grade) return;

        try {

          const data = await request(`/api/institutions/streams?grade=${encodeURIComponent(grade)}`);

          const streams = Array.isArray(data?.streams) ? data.streams : Array.isArray(data) ? data : [];

          streamSel.innerHTML = `<option value="">All streams</option>${streams.map((s) => {

            const name = String(s.stream_name || s.name || s.stream || s).trim();

            return name ? `<option value="${escapeHtmlAttribute(name)}">${escapeHtml(name)}</option>` : "";

          }).join("")}`;

        } catch (_) { /* optional */ }

      };

      gradeSel?.addEventListener("change", async () => {

        await loadExitStreams();

        await loadInactiveRows();

      });

      document.getElementById("exitStreamFilter")?.addEventListener("change", () => {

        loadInactiveRows().catch(() => {});

      });

      document.getElementById("inactiveStatusFilter")?.addEventListener("change", loadInactiveRows);

      document.getElementById("exitNameSearch")?.addEventListener("input", () => {

        clearTimeout(wireInactivePanel._searchTimer);

        wireInactivePanel._searchTimer = setTimeout(loadInactiveRows, 350);

      });

      section.addEventListener("click", async (evt) => {

        const processBtn = evt.target.closest(".imis-exit-process");

        if (processBtn) {

          const learnerId = Number(processBtn.getAttribute("data-learner-id") || 0);

          const row = processBtn.closest("tr");

          const select = row?.querySelector(".imis-exit-status-select");

          const changeType = String(select?.value || "").trim();

          if (!learnerId || !changeType) return imisNotify("Select a status first.", "warn");

          if (learnerId < 0) {

            imisNotify(`Demo: status changed to ${changeType}.`, "success");

            return;

          }

          try {

            await request("/api/learners/progression", {

              method: "POST",

              body: JSON.stringify({ learner_id: learnerId, change_type: changeType })

            });

            imisNotify("Learner status updated.", "success");

            await loadInactiveRows();

          } catch (error) {

            imisNotify(error.message || "Status update failed.", "error");

          }

          return;

        }

        const deleteBtn = evt.target.closest('[data-inactive-action="delete"]');

        if (deleteBtn) {

          const learnerId = Number(deleteBtn.getAttribute("data-learner-id") || 0);

          if (!learnerId || !window.confirm("Delete this learner exit record?")) return;

          if (learnerId < 0) {

            imisNotify("Demo record removed.", "success");

            await loadInactiveRows();

            return;

          }

          try {

            await request(`/api/admission/learners/${learnerId}`, { method: "DELETE" });

            imisNotify("Record deleted.", "success");

            await loadInactiveRows();

          } catch (error) {

            imisNotify(error.message || "Delete failed.", "error");

          }

          return;

        }

        const btn = evt.target.closest("[data-inactive-action]");

        if (btn) {

          const action = btn.getAttribute("data-inactive-action");

          const key = btn.getAttribute("data-inactive-key");

          const row = getInactiveRowByKey(key);

          if (!row) return imisNotify("Record not found.", "warn");

          if (action === "view") {

            renderInactiveDetailPanel(row, "view");

            return;

          }

          if (action === "edit") {

            renderInactiveDetailPanel(row, "edit");

            return;

          }

          if (action === "print") {

            renderInactiveDetailPanel(row, "view");

            window.print();

            return;

          }

          if (action === "download") {

            const blob = JSON.stringify(row, null, 2);

            const a = document.createElement("a");

            a.href = URL.createObjectURL(new Blob([blob], { type: "application/json" }));

            a.download = `inactive-${inactiveRowKey(row)}.json`;

            a.click();

            URL.revokeObjectURL(a.href);

            return;

          }

        }

        const saveBtn = evt.target.closest("[data-inactive-save]");

        if (saveBtn) {

          const key = saveBtn.getAttribute("data-inactive-save");

          const row = getInactiveRowByKey(key);

          const panel = document.getElementById("inactiveDetailBody");

          if (!row || !panel) return;

          const patch = {};

          panel.querySelectorAll("[data-inactive-field]").forEach((el) => {

            patch[el.getAttribute("data-inactive-field")] = String(el.value || "").trim();

          });

          if (Number(row.id) < 0 || global.isSuperSystemDeveloperPortal?.()) {

            patchInactiveDemoRow(key, patch);

            imisNotify("Inactive record updated (demo).", "success");

            loadInactiveRows();

            renderInactiveDetailPanel({ ...row, ...patch }, "view");

            return;

          }

          imisNotify("Live inactive record edit requires learner API update.", "info");

        }

      });

    }

    if (canUseAdmissionDemos() && !global.__inactiveDemoRows) {

      global.__inactiveDemoRows = INACTIVE_DEMO_LEARNERS.map((row) => ({ ...row }));

    }

    loadInactiveRows();

  }



  async function runJanFirstAutoPromoteCheck() {

    const now = new Date();

    if (now.getMonth() !== 0 || now.getDate() !== 1) return;

    const key = `imis_auto_promote_${now.getFullYear()}`;

    if (sessionStorage.getItem(key)) return;

    try {

      await request("/api/learners/auto-promote", { method: "POST", body: JSON.stringify({ auto: true }) });

      sessionStorage.setItem(key, "1");

    } catch (_) { /* noop */ }

  }



  async function createAdmissionDemo(type) {

    const result = await request("/api/admission/demo-data", {

      method: "POST",

      body: JSON.stringify({ type })

    });

    return result;

  }



  const DEMO_BUTTONS_BY_FOCUS = {

    bio: [{ type: "learner", label: "Create demo learner" }],

    register: [{ type: "learner", label: "Create demo learner" }],

    "parent-guardian": [{ type: "parent", label: "Create demo parent" }],

    form: [

      { type: "form-template", label: "Demo form template" },

      { type: "learner", label: "Seed demo learner" }

    ],

    letter: [

      { type: "letter", label: "Demo letter preview" },

      { type: "learner", label: "Seed demo learner" }

    ],

    "application-hub": [{ type: "online-request", label: "Create demo online request" }],
    "application-process": [{ type: "online-request", label: "Create demo online request" }],

    progression: [{ type: "progression-sample", label: "Load progression demo" }],

    biometric: [{ type: "biometric-sample", label: "Refresh biometric demo" }],

    inactive: [{ type: "inactive-sample", label: "Load inactive demo" }]

  };



  function appendDemoToolbar(host, focus) {

    if (!host || host.querySelector("[data-imis-admission-demo-toolbar]")) return;

    if (!canUseAdmissionDemos()) return;

    const buttons = DEMO_BUTTONS_BY_FOCUS[String(focus || "").toLowerCase()] || [];

    if (!buttons.length) return;

    host.insertAdjacentHTML(

      "beforeend",

      `<div class="imis-demo-toolbar" data-imis-admission-demo-toolbar data-keep-button-style="1">

        ${buttons

          .map(

            (b) =>

              `<button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-admission-demo="${escapeHtmlAttribute(b.type)}">${escapeHtml(b.label)}</button>`

          )

          .join("")}

      </div>`

    );

    host.querySelectorAll("[data-admission-demo]").forEach((btn) => {

      btn.addEventListener("click", async () => {

        const demoType = btn.getAttribute("data-admission-demo");

        try {

          if (demoType === "progression-sample") {

            const tbody = document.getElementById("progressionTableBody");

            if (tbody) {

              const rows = PROGRESSION_DEMO_LEARNERS;

              tbody.innerHTML = rows.map((row) => {

                const id = Number(row.id || 0);

                const opts = PROGRESSION_TYPES.map((t) => `<option value="${t.value}">${t.label}</option>`).join("");

                return `<tr>

            <td><input type="checkbox" class="imis-progression-select" data-learner-id="${id}" /></td>

            <td>${escapeHtml(row.learner_system_id || "-")}</td>

            <td>${escapeHtml(row.full_name || "-")}</td>

            <td>${escapeHtml(row.grade || "-")}</td>

            <td>${escapeHtml(row.stream || "-")}</td>

            <td><select class="imis-progression-status-select" data-learner-id="${id}">${opts}</select></td>

            <td><button type="button" class="ax-btn ax-btn--process ax-btn--sm imis-progression-apply" data-learner-id="${id}" data-keep-button-style="1">Apply</button></td>

          </tr>`;

              }).join("");

            }

            imisNotify("Progression demo learners loaded.", "success");

            return;

          }

          if (demoType === "biometric-sample") {

            await wireBiometricDashboard();

            imisNotify("Biometric pending queue refreshed with demo rows.", "success");

            return;

          }

          if (demoType === "inactive-sample") {

            const tbody = document.getElementById("inactiveTableBody");

            if (tbody) {

              tbody.innerHTML = INACTIVE_DEMO_LEARNERS.map((row) => {

                const st = String(row.status || "").toLowerCase();

                return `<tr class="imis-inactive-row imis-inactive-row--${escapeHtmlAttribute(st)}">

            <td>${escapeHtml(row.learner_system_id || "-")}</td>

            <td>${escapeHtml(row.full_name || "-")}</td>

            <td>${escapeHtml(row.grade || "-")}</td>

            <td>${escapeHtml(row.stream || "-")}</td>

            <td>${escapeHtml(row.reason_for_leaving || "-")}</td>

            <td><span class="imis-status-badge imis-status-badge--${escapeHtmlAttribute(st)}">${escapeHtml(row.status || "-")}</span></td>

          </tr>`;

              }).join("");

            }

            imisNotify("Inactive learner demo records loaded.", "success");

            return;

          }

          if (demoType === "parent" && typeof global.renderAdmissionParentGuardianTable === "function") {

            global.__admissionParentDemoRows = ADMISSION_PARENT_DEMO_ROWS.slice();

            global.renderAdmissionParentGuardianTable();

            imisNotify("Demo parent/guardian rows loaded.", "success");

            return;

          }



          const result = await createAdmissionDemo(demoType);

          if (demoType === "letter" && result?.letter_text) {

            imisNotify(result.letter_text.slice(0, 200), "info");

          } else if (demoType === "form-template") {

            imisNotify("Demo form template loaded.", "success");

            console.info(result.template || result);

          } else if (demoType === "online-request") {

            imisNotify(result.message || "Demo online request created.", "success");
            document.getElementById("admissionOnlineRefreshBtn")?.click();
          } else {

            imisNotify(result.message || "Demo data created.", "success");

          }

          if (demoType === "learner" || demoType === "parent") {

            if (typeof loadModuleData === "function" && moduleConfigs?.admission) {

              loadModuleData(moduleConfigs.admission);

            }

            if (typeof renderAdmissionParentGuardianTable === "function") renderAdmissionParentGuardianTable();

            if (typeof renderAdmissionRegisterTable === "function") renderAdmissionRegisterTable();

          }

        } catch (error) {

          imisNotify(error.message || "Demo failed.", "error");

        }

      });

    });

  }



  global.IMIS_ADMISSION_EXT = {

    buildRegistrationDashboardHtml,

    wireRegistrationDashboard,

    buildProgressionPanelHtml,

    buildInactivePanelHtml,

    buildBiometricDashboardHtml,

    wireProgressionPanel,

    wireInactivePanel,

    wireBiometricDashboard,

    runJanFirstAutoPromoteCheck,

    appendDemoToolbar,

    imisNotify,

    DEMO_BUTTONS_BY_FOCUS,

    INACTIVE_DEMO_LEARNERS,

    PROGRESSION_DEMO_LEARNERS,

    ADMISSION_PARENT_DEMO_ROWS,

    REGISTER_DEMO_LEARNERS,

    ONLINE_REQUEST_DEMO_ROWS,

    ADMISSION_PROCESSING_DATABASE,

    ADMISSION_NOTIFY_TEMPLATES,

    ALL_GRADES,

    getResolvedGradeList,

    gradeOptionsHtml,

    filterInboxDemoRows,

    renderAdmissionProcessingDatabaseTable,

    wireAdmissionProcessingDatabase,

    saveAdmissionWorkflowInline,

    wireAdmissionWorkflowModal,

    seedAdmissionProcessingDemo,

    setAdmissionModalOpen,

    staffRoleOptionsHtml,

    isAdmissionDemoId,

    getRegisterRowById,

    patchRegisterDemoRow,

    removeRegisterDemoRow,

    getOnlineDemoRowById,

    patchParentDemoRow,

    removeParentDemoRow

  };

})(typeof window !== "undefined" ? window : globalThis);


