(function () {
  var PortalApi = window.PortalApi;
  if (!PortalApi) {
    var failEl = document.getElementById("vpGlobalStatus");
    if (failEl) {
      failEl.hidden = false;
      failEl.textContent = "Portal scripts failed to load. Hard refresh (Ctrl+F5).";
      failEl.className = "portal-status portal-status--pinned error";
    }
    return;
  }

  const DOC_ROW1 = ["ID", "KRA Pin", "Resume", "SHA No.", "NSSF No.", "Transcripts", "Certificate"];
  const DOC_ROW2 = ["Passport", "Professional certificates", "Other"];
  const DEMO_INSTITUTIONS = [
    { id: 99001, institution_name: "Demo Primary School", institution_code: "DEMO-PRI" },
    { id: 99002, institution_name: "Demo Junior Secondary Academy", institution_code: "DEMO-JSS" }
  ];
  const PRIVATE_PORTAL_NAME_PATTERNS = [/the\s*imis\s*enterprise/i, /imis\s*enterprise/i, /mwendegu/i, /super\s*system\s*developer/i, /system\s*developer\s*console/i];
  const PRIVATE_PORTAL_CODE_PATTERNS = [/^0*001$/i, /\/0*001$/i];

  let vpToken = "";
  let vpApplicant = null;
  let vpPurpose = "";
  let vpAdvertisedRows = [];

  const statusEl = document.getElementById("vpGlobalStatus");
  const show = (msg, type) => PortalApi.showStatus(statusEl, msg, type);
  const portalErr = (msg) => show(msg, "error");
  const validatePw = (p) => (PortalApi.validateVacancyPortalPassword ? PortalApi.validateVacancyPortalPassword(p) : PortalApi.validatePassword(p));

  function isPrivatePortalInstitution(row = {}) {
    const name = String(row.institution_name || "").trim();
    const code = String(row.institution_code || "").trim().toUpperCase();
    if (PRIVATE_PORTAL_NAME_PATTERNS.some((pattern) => pattern.test(name))) return true;
    if (/THE IMIS ENTERPRISE|IMIS ENTERPRISE|MWENDEGU/i.test(name) && PRIVATE_PORTAL_CODE_PATTERNS.some((pattern) => pattern.test(code))) return true;
    if (code === "0001" && /ENTERPRISE|DEVELOPER|SYSTEM/i.test(name)) return true;
    return false;
  }

  function filterPublicPortalInstitutions(rows = []) {
    return rows.filter((row) => !isPrivatePortalInstitution(row));
  }

  function vacancyTypeLabel(type) {
    const t = String(type || "").toLowerCase();
    if (t === "teacher") return "Teacher";
    if (t === "support_staff") return "Support Staff";
    if (t === "bom") return "BoM Membership";
    return type || "Vacancy";
  }

  function formatAdvertisedVacancy(row = {}) {
    const type = vacancyTypeLabel(row.vacancy_type);
    const parts = [`${type}: ${row.slots || 1} slot(s)`];
    if (row.deployment_category) parts.push(row.deployment_category);
    if (row.major_learning_area) parts.push(`Major: ${row.major_learning_area}`);
    if (row.position_advertised) parts.push(row.position_advertised);
    if (row.description_text) parts.push(row.description_text);
    if (row.deadline_date) parts.push(`Closes ${row.deadline_date}`);
    return parts.join(" · ");
  }

  function isPrimaryOrEcd(level) {
    const d = String(level || "").toLowerCase();
    return d === "ecd" || d === "primary";
  }

  function syncSubmissionGate() {
    const isStaff = vpPurpose === "teaching" || vpPurpose === "support";
    const loggedIn = Boolean(vpToken);
    const instId = Number(document.getElementById("vpInstitution")?.value || 0);
    const fieldset = document.getElementById("vpSubmissionFieldset");
    const note = document.getElementById("vpLoginRequiredNote");
    if (!isStaff) return;
    if (note) note.classList.toggle("hidden", loggedIn);
    if (fieldset) fieldset.disabled = !loggedIn || !instId;
  }

  function syncLearningAreaVisibility() {
    const level = document.getElementById("vpLevel")?.value || "";
    const hide = isPrimaryOrEcd(level);
    ["vpMajorWrap", "vpOtherWrap"].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.toggle("hidden", hide || vpPurpose !== "teaching");
      el.querySelector("select")?.toggleAttribute("disabled", hide);
    });
    if (hide && vpPurpose === "teaching") {
      const m = document.getElementById("vpMajorArea");
      const o = document.getElementById("vpOtherArea");
      if (m) m.value = "ALL";
      if (o) o.value = "ALL";
    }
  }

  function paintAdvertisedList(rows = []) {
    const host = document.getElementById("vpAdvertisedList");
    if (!host) return;
    if (!rows.length) {
      host.classList.remove("hidden");
      host.innerHTML = `<p class="vp-advertised-empty">No Vacancy available for this institution.</p>`;
      return;
    }
    host.classList.remove("hidden");
    host.innerHTML =
      `<p class="vp-advertised-heading">Advertised positions</p>` +
      `<ul class="vp-advertised-items">${rows.map((r) => `<li>${formatAdvertisedVacancy(r)}</li>`).join("")}</ul>`;
  }

  function syncSupportPositionPick() {
    const pick = document.getElementById("vpSupportPositionPick");
    const manual = document.getElementById("vpJobType");
    if (!pick || !manual) return;
    const supportRows = vpAdvertisedRows.filter((r) => String(r.vacancy_type || "").toLowerCase() === "support_staff");
    if (supportRows.length) {
      pick.classList.remove("hidden");
      pick.innerHTML =
        `<option value="">Select position</option>` +
        supportRows
          .map((r) => `<option value="${String(r.position_advertised || r.title || "").replace(/"/g, "&quot;")}">${r.position_advertised || r.title || "Support role"}</option>`)
          .join("") +
        `<option value="__other__">Other</option>`;
      manual.classList.add("hidden");
    } else {
      pick.classList.add("hidden");
      manual.classList.remove("hidden");
      manual.placeholder = "Enter position (no vacancies advertised)";
    }
  }

  async function refreshInstitutionVacancies(institutionId) {
    const host = document.getElementById("vpAdvertisedList");
    vpAdvertisedRows = [];
    if (!institutionId || (vpPurpose !== "teaching" && vpPurpose !== "support")) {
      host?.classList.add("hidden");
      syncSubmissionGate();
      return;
    }
    try {
      const advRes = await fetch(`/api/public/vacancies/advertised?institution_id=${encodeURIComponent(institutionId)}`, {
        credentials: "same-origin"
      });
      if (advRes.ok) {
        const advBody = await advRes.json();
        const advRows = Array.isArray(advBody.vacancies) ? advBody.vacancies : [];
        vpAdvertisedRows = advRows.filter((r) => {
          const t = String(r.vacancy_type || "").toLowerCase();
          if (vpPurpose === "teaching") return t === "teacher" || t === "bom";
          if (vpPurpose === "support") return t === "support_staff";
          return false;
        });
      }
    } catch (_) {}
    paintAdvertisedList(vpAdvertisedRows);
    if (vpPurpose === "support") syncSupportPositionPick();
    syncSubmissionGate();
  }

  function syncPurposeUi() {
    vpPurpose = String(document.getElementById("vpPurpose")?.value || "");
    const isStaff = vpPurpose === "teaching" || vpPurpose === "support";
    const isAdmission = vpPurpose === "learner_admission";
    const loggedIn = Boolean(vpToken);
    const hint = document.getElementById("vpPurposeHint");

    if (hint) {
      if (!vpPurpose) {
        hint.classList.add("hidden");
        hint.textContent = "";
      } else {
        hint.classList.remove("hidden");
        if (isStaff) {
          hint.textContent = loggedIn
            ? "You are signed in. Select an institution to view advertised vacancies and submit your application."
            : "Sign up and log in below, then select an institution to view vacancies and apply.";
        } else if (isAdmission) {
          hint.textContent = "Complete the learner admission form below. Select an institution to check grade vacancies.";
        }
      }
    }

    ["vpSignupCard", "vpLoginCard", "vpForgotCard"].forEach((id) => {
      document.getElementById(id)?.classList.toggle("hidden", !isStaff);
    });
    document.getElementById("vpRequestCard")?.classList.toggle("hidden", !isStaff || !loggedIn);
    document.getElementById("vpTrackCard")?.classList.toggle("hidden", !isStaff);
    document.getElementById("vpAdmissionCard")?.classList.toggle("hidden", !isAdmission);
    document.getElementById("vpAdmissionTrackCard")?.classList.toggle("hidden", !isAdmission);

    syncStaffFormUi();
    syncSubmissionGate();
    const instId = isAdmission
      ? Number(document.getElementById("institutionPick")?.value || 0)
      : Number(document.getElementById("vpInstitution")?.value || 0);
    if (instId && isStaff) refreshInstitutionVacancies(instId);
    else if (isAdmission && instId) refreshLearnerVacancyAlert(instId);
  }

  async function refreshLearnerVacancyAlert(institutionId) {
    const alertEl = document.getElementById("vpVacancyAlert");
    if (!alertEl || !institutionId) {
      alertEl?.classList.add("hidden");
      return;
    }
    const lines = [];
    try {
      const gradeRes = await fetch(`/api/public/online-admission/grade-vacancies?institution_id=${encodeURIComponent(institutionId)}`, {
        credentials: "same-origin"
      });
      if (gradeRes.ok) {
        const gradeBody = await gradeRes.json();
        const gradeRows = Array.isArray(gradeBody.vacancies) ? gradeBody.vacancies : [];
        gradeRows.forEach((r) => lines.push(`${r.grade_or_form}: ${r.open_seats} learner seat(s)`));
      }
    } catch (_) {}
    if (!lines.length) {
      alertEl.classList.add("hidden");
      alertEl.textContent = "";
      return;
    }
    alertEl.classList.remove("hidden");
    alertEl.textContent = `LEARNER ADMISSION VACANCIES — ${lines.join(" · ")}`;
  }

  function syncStaffFormUi() {
    const teaching = vpPurpose === "teaching";
    const support = vpPurpose === "support";
    document.getElementById("vpTscFlagWrap")?.classList.toggle("hidden", !teaching);
    document.getElementById("vpTscNoWrap")?.classList.toggle("hidden", !teaching);
    document.getElementById("vpLevelWrap")?.classList.toggle("hidden", !teaching);
    document.getElementById("vpJobTypeWrap")?.classList.toggle("hidden", !support);
    if (teaching) {
      const tscFlag = document.getElementById("vpTscFlag");
      const tscNo = document.getElementById("vpTscNo");
      if (tscNo && tscFlag) tscNo.disabled = tscFlag.value !== "yes";
      syncLearningAreaVisibility();
    }
    if (support) syncSupportPositionPick();
  }

  function showLoggedIn() {
    syncPurposeUi();
  }

  function buildDocUploadRows() {
    const row1 = document.getElementById("vpDocRow1");
    const row2 = document.getElementById("vpDocRow2");
    if (!row1 || !row2) return;

    function slotHtml(type) {
      return `<div class="vp-doc-slot" data-doc-slot="${type}">
        <label>${type}</label>
        <input type="file" data-upload-type="${type}" accept="*/*" />
        <button type="button" class="vp-doc-remove hidden" data-doc-remove="${type}" title="Remove">Remove</button>
        <span class="vp-doc-name small-note"></span>
      </div>`;
    }

    row1.innerHTML = DOC_ROW1.map(slotHtml).join("");
    row2.innerHTML = DOC_ROW2.map(slotHtml).join("");

    document.querySelectorAll(".vp-doc-slot input[type=file]").forEach((input) => {
      input.addEventListener("change", () => {
        const slot = input.closest(".vp-doc-slot");
        const type = input.getAttribute("data-upload-type");
        const removeBtn = slot?.querySelector(`[data-doc-remove="${type}"]`);
        const nameEl = slot?.querySelector(".vp-doc-name");
        if (input.files?.[0]) {
          removeBtn?.classList.remove("hidden");
          if (nameEl) nameEl.textContent = input.files[0].name;
        } else {
          removeBtn?.classList.add("hidden");
          if (nameEl) nameEl.textContent = "";
        }
      });
    });

    document.querySelectorAll("[data-doc-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const type = btn.getAttribute("data-doc-remove");
        const slot = document.querySelector(`[data-doc-slot="${type}"]`);
        const input = slot?.querySelector("input[type=file]");
        if (input) {
          input.value = "";
          btn.classList.add("hidden");
          const nameEl = slot.querySelector(".vp-doc-name");
          if (nameEl) nameEl.textContent = "";
        }
      });
    });
  }

  async function loadInstitutions() {
    let rows = [];
    try {
      const res = await fetch("/api/public/online-admission/institutions-summary", { credentials: "same-origin" });
      if (!res.ok) throw new Error("Unable to load institutions.");
      const data = await res.json();
      rows = filterPublicPortalInstitutions(Array.isArray(data.institutions) ? data.institutions : []);
    } catch (e) {
      show(e.message || "Institution list unavailable.", "error");
    }
    if (!rows.length) {
      rows = DEMO_INSTITUTIONS.slice();
      show("Using demo institutions for preview.", "success");
    }
    const options =
      `<option value="">Select institution</option>` +
      rows.map((r) => `<option value="${r.id}">${r.institution_name} (${r.institution_code})</option>`).join("");
    const vpInst = document.getElementById("vpInstitution");
    const apPick = document.getElementById("institutionPick");
    if (vpInst) vpInst.innerHTML = options;
    if (apPick) apPick.innerHTML = `<option value="">Choose institution…</option>` + rows.map((r) => `<option value="${r.id}">${r.institution_name} (${r.institution_code})</option>`).join("");
  }

  async function loadLearningAreas() {
    let areas = [];
    try {
      const res = await fetch("/api/public/learning-areas", { credentials: "same-origin" });
      const data = await res.json();
      areas = data.learning_areas || [];
    } catch (_) {
      areas = ["Mathematics", "English", "Kiswahili", "Science and Technology"];
    }
    ["ALL", "Any"].forEach((x) => {
      if (!areas.includes(x)) areas.unshift(x);
    });
    const major = document.getElementById("vpMajorArea");
    const other = document.getElementById("vpOtherArea");
    if (major) major.innerHTML = `<option value="">Select major area</option>` + areas.map((a) => `<option>${a}</option>`).join("");
    if (other) other.innerHTML = `<option value="">Select</option>` + areas.map((a) => `<option>${a}</option>`).join("");
  }

  function resolveSupportPosition() {
    const pick = document.getElementById("vpSupportPositionPick");
    const manual = document.getElementById("vpJobType");
    if (pick && !pick.classList.contains("hidden")) {
      const val = pick.value;
      if (val === "__other__") {
        manual.classList.remove("hidden");
        return manual.value.trim();
      }
      manual.classList.add("hidden");
      return val;
    }
    return manual?.value.trim() || "";
  }

  function clearAdmissionForm() {
    document.getElementById("learnerName").value = "";
    document.getElementById("gradeOrForm").value = "";
    document.getElementById("parentNameNew").value = "";
    document.getElementById("parentResidence").value = "";
    document.getElementById("parentEmergency").value = "";
    document.getElementById("parentEmailInline").value = "";
    document.getElementById("priorSchoolName").value = "";
    document.getElementById("priorCounty").value = "";
    document.getElementById("assessmentNumber").value = "";
    document.getElementById("upiNumber").value = "";
    document.getElementById("priorAdmissionNumber").value = "";
    document.getElementById("transferReason").value = "";
    document.getElementById("learnerType").value = "NEW";
    toggleWorkflowPanels();
    window.scrollTo({ top: 0, behavior: "smooth" });
    show("Form cleared — submit another application below.", "success");
  }

  function showAdmissionReapplyBar() {
    document.getElementById("admissionPostSubmitBar")?.classList.remove("hidden");
    document.getElementById("admissionTrackActionBar")?.classList.remove("hidden");
  }

  function toggleWorkflowPanels() {
    const mode = String(document.getElementById("learnerType")?.value || "").toUpperCase();
    document.getElementById("newGradeSection")?.classList.toggle("hidden", mode !== "NEW");
    document.getElementById("newLearnerExtras")?.classList.toggle("hidden", mode !== "NEW");
    document.getElementById("transferExtras")?.classList.toggle("hidden", mode !== "TRANSFER");
  }

  if (PortalApi.bindVacancyPortalPasswordHints) {
    PortalApi.bindVacancyPortalPasswordHints(document.getElementById("vpPassword"), document.getElementById("vpPasswordHint"));
  } else {
    PortalApi.bindPasswordHints(document.getElementById("vpPassword"), document.getElementById("vpPasswordHint"));
  }

  PortalApi.bindBusyButton(document.getElementById("vpSignupBtn"), async () => {
    const reqErr = PortalApi.requireFields([
      ["Full name", document.getElementById("vpFullName").value],
      ["Email", document.getElementById("vpEmail").value],
      ["Password", document.getElementById("vpPassword").value]
    ]);
    if (reqErr) return show(reqErr, "error");
    const password = document.getElementById("vpPassword").value;
    const confirm = document.getElementById("vpConfirm").value;
    if (password !== confirm) return show("Passwords do not match.", "error");
    const pwErr = validatePw(password);
    if (pwErr) return show(pwErr, "error");
    const data = await PortalApi.postJson("/api/public/vacancies/register", {
      full_name: document.getElementById("vpFullName").value.trim(),
      mobile_number: document.getElementById("vpMobile").value.trim(),
      email: document.getElementById("vpEmail").value.trim(),
      password,
      confirm_password: confirm
    });
    show(data.message || "Signed up. Verify email then log in.", "success");
  }, { onError: portalErr });

  PortalApi.bindBusyButton(document.getElementById("vpLoginBtn"), async () => {
    const data = await PortalApi.postJson("/api/public/vacancies/login", {
      email: document.getElementById("vpLoginEmail").value.trim(),
      password: document.getElementById("vpLoginPassword").value
    });
    vpToken = data.token;
    vpApplicant = data.applicant;
    show("Login successful.", "success");
    showLoggedIn();
  }, { onError: portalErr });

  PortalApi.bindBusyButton(document.getElementById("vpForgotRequestBtn"), async () => {
    const data = await PortalApi.postJson("/api/public/vacancies/forgot-password", {
      email: document.getElementById("vpForgotEmail").value.trim(),
      mode: "request"
    });
    show(data.message || "OTP sent.", "success");
  }, { onError: portalErr });

  PortalApi.bindBusyButton(document.getElementById("vpForgotResetBtn"), async () => {
    const np = document.getElementById("vpForgotNewPassword").value;
    const cp = document.getElementById("vpForgotConfirm").value;
    if (np !== cp) return show("Passwords do not match.", "error");
    const pwErr = validatePw(np);
    if (pwErr) return show(pwErr, "error");
    const data = await PortalApi.postJson("/api/public/vacancies/forgot-password", {
      email: document.getElementById("vpForgotEmail").value.trim(),
      otp: document.getElementById("vpForgotOtp").value.trim(),
      new_password: np,
      mode: "verify"
    });
    show(data.message || "Password reset successful.", "success");
  }, { onError: portalErr });

  PortalApi.bindBusyButton(document.getElementById("vpSubmitBtn"), async () => {
    if (!vpToken) return show("Sign up and log in first.", "error");
    const institutionId = Number(document.getElementById("vpInstitution").value);
    const category = vpPurpose === "support" ? "support_staff" : "teaching_staff";
    if (!institutionId) return show("Select institution first.", "error");
    const docEntries = [];
    for (const input of document.querySelectorAll(".vp-doc-slot input[type=file]")) {
      const file = input.files?.[0];
      const docType = input.getAttribute("data-upload-type");
      if (!file) continue;
      const fd = new FormData();
      fd.append("token", vpToken);
      fd.append("files", file);
      fd.append("document_type", docType);
      const up = await fetch("/api/public/vacancies/upload", { method: "POST", body: fd, credentials: "same-origin" });
      const upData = await up.json().catch(() => ({}));
      if (!up.ok) throw new Error(upData.error || `Upload failed for ${docType}`);
      (upData.files || []).forEach((f) => docEntries.push({ type: docType, ...f }));
    }
    const jobType = vpPurpose === "support" ? resolveSupportPosition() : "";
    if (vpPurpose === "support" && !jobType) return show("Select or enter Position Applying For.", "error");
    const data = await PortalApi.postJson("/api/public/vacancies/submit", {
      token: vpToken,
      institution_id: institutionId,
      category,
      id_number: document.getElementById("vpIdNo").value.trim(),
      is_registered_teacher: document.getElementById("vpTscFlag").value === "yes" ? "1" : "0",
      tsc_number: document.getElementById("vpTscNo").value.trim(),
      level_name: document.getElementById("vpLevel").value,
      job_type: jobType,
      major_learning_area: document.getElementById("vpMajorArea").value,
      other_learning_areas: document.getElementById("vpOtherArea").value,
      description_text: document.getElementById("vpDesc").value.trim(),
      documents: docEntries
    });
    const box = document.getElementById("vpSubmitConfirm");
    box.classList.remove("hidden");
    box.textContent = `${data.message || "Submitted successfully."}\nTracking Number: ${data.tracking_number || data.request_id}`;
    show("Application submitted successfully.", "success");
    if (data.tracking_number || data.request_id) {
      document.getElementById("vpTrackId").value = String(data.tracking_number || data.request_id);
      document.getElementById("vpTrackEmail").value = vpApplicant?.email || document.getElementById("vpLoginEmail").value.trim();
    }
  }, { onError: portalErr });

  function formatVacancyTrackResult(data = {}, rawTrack = "") {
    return [
      `Status: ${data.status || "—"}`,
      `Tracking: ${data.tracking_number || rawTrack}`,
      `Institution: ${data.institution_name || "—"}`,
      `Submitted: ${data.submitted_at || data.created_at || "—"}`,
      data.reviewer_comment ? `Comment: ${data.reviewer_comment}` : "",
      data.demo_preview ? "(SSD demo preview)" : ""
    ]
      .filter(Boolean)
      .join("\n");
  }

  function formatAdmissionTrackResult(data = {}) {
    return [
      `Institution: ${data.institution_name || "—"}`,
      `Learner: ${data.learner_name || "—"}`,
      `Grade: ${data.grade_or_form || "—"}`,
      `Status: ${data.status || "—"}`,
      `Submitted: ${data.submitted_at || "—"}`,
      data.demo_preview ? "(SSD demo preview)" : ""
    ]
      .filter(Boolean)
      .join("\n");
  }

  async function applyDemoPreview(purpose) {
    const res = await fetch(`/api/vacancies/portal-demo-preview?purpose=${encodeURIComponent(purpose)}`, {
      credentials: "same-origin"
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "Demo preview unavailable.");
    const submit = body.submit_success || {};
    const status = body.status_lookup || {};

    if (purpose === "learner_admission") {
      document.getElementById("vpPurpose").value = "learner_admission";
      syncPurposeUi();
      document.getElementById("applicantEmail").value = status.applicant_email || "demo.parent@example.com";
      document.getElementById("learnerName").value = status.learner_name || "Wanjiku Kamau";
      document.getElementById("gradeOrForm").value = status.grade_or_form || "Grade 7";
      show(submit.message || "Demo admission submitted.", "success");
      document.getElementById("trackRequestId").value = String(submit.request_id || status.request_id || 900001);
      document.getElementById("trackApplicantEmail").value = status.applicant_email || "demo.parent@example.com";
      document.getElementById("trackResult").textContent = formatAdmissionTrackResult(status);
      return;
    }

    document.getElementById("vpPurpose").value = purpose;
    syncPurposeUi();
    const email = status.applicant_email || (purpose === "support" ? "demo.support@example.com" : "demo.teacher@example.com");
    document.getElementById("vpEmail").value = email;
    document.getElementById("vpLoginEmail").value = email;
    document.getElementById("vpTrackEmail").value = email;
    document.getElementById("vpTrackId").value = String(submit.tracking_number || status.tracking_number || "");
    const box = document.getElementById("vpSubmitConfirm");
    if (box) {
      box.classList.remove("hidden");
      box.textContent = `${submit.message || "Submitted successfully."}\nTracking Number: ${submit.tracking_number || submit.request_id}`;
    }
    document.getElementById("vpTrackResult").textContent = formatVacancyTrackResult(status, submit.tracking_number);
    show("SSD demo preview loaded.", "success");
  }

  async function initSsdDemoPanel() {
    const panel = document.getElementById("vpSsdDemoPanel");
    if (!panel) return;
    const params = new URLSearchParams(window.location.search);
    const ssdDemoUrl = params.get("ssd_demo") === "1";
    let eligible = false;
    try {
      const res = await fetch("/api/vacancies/portal-demo-eligible", { credentials: "same-origin" });
      if (res.ok) {
        const body = await res.json();
        eligible = Boolean(body.eligible);
      }
    } catch (_) {}
    if (!eligible) {
      panel.classList.add("hidden");
      return;
    }
    panel.classList.remove("hidden");
    panel.querySelectorAll("[data-vp-demo-purpose]").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyDemoPreview(btn.getAttribute("data-vp-demo-purpose")).catch((e) => show(e.message, "error"));
      });
    });
    const purposeParam = params.get("purpose");
    if (ssdDemoUrl && purposeParam && ["teaching", "support", "learner_admission"].includes(purposeParam)) {
      panel.open = true;
      applyDemoPreview(purposeParam).catch((e) => show(e.message, "error"));
    }
  }

  PortalApi.bindBusyButton(document.getElementById("vpTrackBtn"), async () => {
    const raw = document.getElementById("vpTrackId").value.trim();
    const email = document.getElementById("vpTrackEmail").value.trim();
    if (!raw || !email) return show("Enter tracking number/ID and email.", "error");
    const requestId = /^\d+$/.test(raw) ? Number(raw) : 0;
    try {
      const data = await PortalApi.postJson("/api/public/vacancies/status", {
        request_id: requestId || undefined,
        tracking_number: requestId ? undefined : raw,
        email
      });
      const lines = formatVacancyTrackResult(data, raw);
      document.getElementById("vpTrackResult").textContent = lines;
      show("Application status loaded.", "success");
    } catch (err) {
      document.getElementById("vpTrackResult").textContent = "";
      throw err;
    }
  }, { onError: portalErr });

  PortalApi.bindBusyButton(document.getElementById("submitAdmissionBtn"), async () => {
    const institution_id = Number(document.getElementById("institutionPick").value || 0);
    const learner_type = document.getElementById("learnerType").value;
    const grade_or_form = document.getElementById("gradeOrForm").value.trim();
    const applicant_email = document.getElementById("applicantEmail").value.trim();
    const parent_email_inline = document.getElementById("parentEmailInline")?.value.trim() || "";
    const payload_json = {};
    if (learner_type === "NEW") {
      payload_json.parent_guardian_full_name = document.getElementById("parentNameNew").value.trim();
      payload_json.residence = document.getElementById("parentResidence").value.trim();
      payload_json.emergency_contact = document.getElementById("parentEmergency").value.trim();
      payload_json.parent_guardian_contact = document.getElementById("parentEmergency").value.trim();
      if (parent_email_inline) payload_json.parent_email = parent_email_inline;
    } else {
      payload_json.previous_school_name = document.getElementById("priorSchoolName").value.trim();
      payload_json.previous_school_county = document.getElementById("priorCounty").value.trim();
      payload_json.assessment_number = document.getElementById("assessmentNumber").value.trim();
      payload_json.upi_number = document.getElementById("upiNumber").value.trim();
      payload_json.prior_admission_number = document.getElementById("priorAdmissionNumber").value.trim();
      payload_json.transfer_reason = document.getElementById("transferReason").value.trim();
    }
    if (!institution_id) return show("Pick an institution.", "error");
    if (!document.getElementById("learnerName").value.trim()) return show("Learner name is required.", "error");
    if (learner_type === "NEW" && !grade_or_form) return show("Select a grade.", "error");
    if (!applicant_email) return show("Email is required for tracking.", "error");
    const consentEl = document.getElementById("guardianConsentGiven");
    if (consentEl && !consentEl.checked) {
      return show("Parent/guardian consent is required before submitting.", "error");
    }
    payload_json.guardian_consent_given = true;
    payload_json.guardian_consent_method = "online_admission_portal";
    const data = await PortalApi.postJson("/api/public/online-admission-requests", {
      applicant_email,
      applicant_mobile: document.getElementById("applicantPhone").value.trim(),
      institution_id,
      learner_full_name: document.getElementById("learnerName").value.trim(),
      learner_type,
      grade_or_form,
      stream: "",
      learning_areas: [],
      payload_json
    });
    show(data.message || "Request sent successfully.", "success");
    showAdmissionReapplyBar();
    if (data.request_id) {
      document.getElementById("trackRequestId").value = String(data.request_id);
      document.getElementById("trackApplicantEmail").value = applicant_email;
    }
  }, {
    onError: (msg) => {
      show(msg, "error");
      showAdmissionReapplyBar();
    }
  });

  PortalApi.bindBusyButton(document.getElementById("lookupStatusBtn"), async () => {
    const request_id = Number(document.getElementById("trackRequestId").value.trim() || 0);
    const applicant_email = document.getElementById("trackApplicantEmail").value.trim();
    const out = document.getElementById("trackResult");
    if (!request_id || !applicant_email) {
      out.textContent = "Enter Reference ID and email.";
      return;
    }
    const payload = await PortalApi.postJson("/api/public/online-admission/lookup-status", { request_id, applicant_email });
    out.textContent = formatAdmissionTrackResult(payload);
    const status = String(payload.status || "").toUpperCase();
    if (status === "REJECTED" || status === "DECLINED") {
      showAdmissionReapplyBar();
      show("Application was not accepted. You may submit a new application.", "error");
    }
  }, { onError: portalErr });

  document.getElementById("vpPurpose")?.addEventListener("change", syncPurposeUi);
  document.getElementById("vpInstitution")?.addEventListener("change", (e) => refreshInstitutionVacancies(Number(e.target.value || 0)));
  document.getElementById("institutionPick")?.addEventListener("change", (e) => refreshLearnerVacancyAlert(Number(e.target.value || 0)));
  document.getElementById("vpLevel")?.addEventListener("change", syncLearningAreaVisibility);
  document.getElementById("vpSupportPositionPick")?.addEventListener("change", () => {
    const pick = document.getElementById("vpSupportPositionPick");
    const manual = document.getElementById("vpJobType");
    if (pick?.value === "__other__") {
      manual?.classList.remove("hidden");
      manual?.focus();
    } else {
      manual?.classList.add("hidden");
    }
  });
  document.getElementById("vpTscFlag")?.addEventListener("change", () => {
    document.getElementById("vpTscNo").disabled = document.getElementById("vpTscFlag").value !== "yes";
  });
  document.getElementById("learnerType")?.addEventListener("change", toggleWorkflowPanels);

  ["admissionNewAppBtn", "admissionUnlimitedBtn", "admissionTrackNewBtn", "admissionTrackUnlimitedBtn"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", clearAdmissionForm);
  });

  buildDocUploadRows();
  loadInstitutions()
    .then(() => show("Institutions loaded.", "success"))
    .catch((e) => show(e.message, "error"));
  loadLearningAreas();
  toggleWorkflowPanels();

  const params = new URLSearchParams(window.location.search);
  const purposeParam = params.get("purpose");
  if (purposeParam === "learner_admission" || purposeParam === "admission") {
    document.getElementById("vpPurpose").value = "learner_admission";
  } else if (purposeParam === "teaching") {
    document.getElementById("vpPurpose").value = "teaching";
  } else if (purposeParam === "support") {
    document.getElementById("vpPurpose").value = "support";
  }
  syncPurposeUi();

  initSsdDemoPanel();

  window.IMIS_VACANCIES_PORTAL = { syncPurposeUi, getPurpose: () => vpPurpose, applyDemoPreview };

  const verifyToken = params.get("verify_token");
  if (verifyToken) {
    fetch(`/api/public/vacancies/verify?verify_token=${encodeURIComponent(verifyToken)}`, { credentials: "same-origin" })
      .then((r) => r.json())
      .then((d) => show(d.message || "Verified.", "success"))
      .catch(() => {});
  }
})();
