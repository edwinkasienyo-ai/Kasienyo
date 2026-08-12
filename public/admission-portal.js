(function () {
  const statusEl = document.getElementById("portalStatusLine");
  const show = (msg, type) => PortalApi.showStatus(statusEl, msg, type);
  const portalErr = (msg) => show(msg, "error");

  const PRIVATE_PORTAL_NAME_PATTERNS = [/the\s*imis\s*enterprise/i, /imis\s*enterprise/i, /mwendegu/i, /super\s*system\s*developer/i, /system\s*developer\s*console/i];
  const PRIVATE_PORTAL_CODE_PATTERNS = [/^0*001$/i, /\/0*001$/i];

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

  function clearAdmissionForm() {
    document.getElementById("learnerName").value = "";
    document.getElementById("gradeOrForm").value = "";
    document.getElementById("parentNameNew").value = "";
    document.getElementById("parentResidence").value = "";
    document.getElementById("parentEmergency").value = "";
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
    const mode = String(document.getElementById("learnerType").value || "").toUpperCase();
    document.getElementById("newGradeSection").classList.toggle("hidden", mode !== "NEW");
    document.getElementById("newLearnerExtras").classList.toggle("hidden", mode !== "NEW");
    document.getElementById("transferExtras").classList.toggle("hidden", mode !== "TRANSFER");
  }

  async function refreshVacancyAlert(institutionId) {
    const alertEl = document.getElementById("admissionVacancyAlert");
    if (!alertEl || !institutionId) {
      alertEl?.classList.add("hidden");
      return;
    }
    try {
      const res = await fetch(`/api/public/online-admission/grade-vacancies?institution_id=${encodeURIComponent(institutionId)}`, {
        credentials: "same-origin"
      });
      if (!res.ok) throw new Error("Vacancies unavailable");
      const body = await res.json();
      const rows = Array.isArray(body.vacancies) ? body.vacancies : [];
      if (!rows.length) {
        alertEl.classList.add("hidden");
        alertEl.textContent = "";
        return;
      }
      alertEl.classList.remove("hidden");
      alertEl.textContent = `ADMISSION VACANCIES OPEN — ${rows
        .map((r) => `${r.grade_or_form}: ${r.open_seats} seat(s)`)
        .join(" · ")}`;
    } catch (_) {
      alertEl.classList.add("hidden");
    }
  }

  async function bootstrapInstitutions() {
    const pick = document.getElementById("institutionPick");
    try {
      const res = await fetch("/api/public/online-admission/institutions-summary", { credentials: "same-origin" });
      if (!res.ok) throw new Error("Unable to load institutions.");
      const body = await res.json();
      const rows = filterPublicPortalInstitutions(Array.isArray(body.institutions) ? body.institutions : []);
      pick.innerHTML =
        `<option value="">Choose institution…</option>` +
        rows.map((r) => `<option value="${r.id}">${r.institution_name} (${r.institution_code})</option>`).join("");
      show(`${rows.length} institution(s) available.`, "success");
      pick.addEventListener("change", () => refreshVacancyAlert(Number(pick.value || 0)));
    } catch (e) {
      show(e.message || "Institution list failed.", "error");
    }
  }

  PortalApi.bindBusyButton(document.getElementById("submitAdmissionBtn"), async () => {
    const institution_id = Number(document.getElementById("institutionPick").value || 0);
    const learner_type = document.getElementById("learnerType").value;
    const grade_or_form = document.getElementById("gradeOrForm").value.trim();
    const applicant_email = document.getElementById("applicantEmail").value.trim();
    const payload_json = {};
    if (learner_type === "NEW") {
      payload_json.parent_guardian_full_name = document.getElementById("parentNameNew").value.trim();
      payload_json.residence = document.getElementById("parentResidence").value.trim();
      payload_json.emergency_contact = document.getElementById("parentEmergency").value.trim();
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
    if (data.upload_token) {
      window.__imisAdmissionUploadToken = data.upload_token;
      window.__imisAdmissionUploadTokenExpiresAt = data.upload_token_expires_at || null;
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
    out.textContent = [
      `Institution: ${payload.institution_name || "—"}`,
      `Learner: ${payload.learner_name || "—"}`,
      `Grade: ${payload.grade_or_form || "—"}`,
      `Status: ${payload.status || "—"}`,
      `Submitted: ${payload.submitted_at || "—"}`
    ].join("\n");
    const status = String(payload.status || "").toUpperCase();
    if (status === "REJECTED" || status === "DECLINED") {
      showAdmissionReapplyBar();
      show("Application was not accepted. You may submit a new application.", "error");
    }
  }, { onError: portalErr });

  ["admissionNewAppBtn", "admissionUnlimitedBtn", "admissionTrackNewBtn", "admissionTrackUnlimitedBtn"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", clearAdmissionForm);
  });

  document.getElementById("learnerType").addEventListener("change", toggleWorkflowPanels);
  toggleWorkflowPanels();
  bootstrapInstitutions();
})();
