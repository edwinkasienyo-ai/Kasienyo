(function () {
  let iaToken = "";
  let iaApplicant = null;
  let lastReference = "";
  let statusPollHandle = null;
  const statusEl = document.getElementById("iaGlobalStatus");
  const show = (msg, type) => PortalApi.showStatus(statusEl, msg, type);

  const els = {
    applicationCard: document.getElementById("iaApplicationCard"),
    formPanel: document.getElementById("iaFormPanel"),
    reviewPanel: document.getElementById("iaReviewPanel"),
    confirmPanel: document.getElementById("iaConfirmPanel"),
    statusSection: document.getElementById("iaStatusSection")
  };

  const STATUS_LABELS = {
    SUBMITTED: "Submitted successfully",
    PENDING: "Pending",
    UNDER_REVIEW: "Under review",
    ACCEPTED: "Accepted",
    APPROVED: "Approved",
    REGISTERED: "Registered",
    REJECTED: "Rejected"
  };

  function statusBadgeClass(status) {
    const normalized = String(status || "").toUpperCase();
    if (normalized === "APPROVED" || normalized === "REGISTERED" || normalized === "ACCEPTED") return "portal-status-badge--approved";
    if (normalized === "REJECTED") return "portal-status-badge--rejected";
    if (normalized === "UNDER_REVIEW") return "portal-status-badge--review";
    return "portal-status-badge--pending";
  }

  function renderApplicationStatus(data = {}) {
    if (!els.statusSection) return;
    els.statusSection.classList.remove("hidden");
    const status = String(data.status || "PENDING").toUpperCase();
    const badge = document.getElementById("iaStatusBadge");
    if (badge) {
      badge.textContent = STATUS_LABELS[status] || status.replace(/_/g, " ");
      badge.className = `portal-status-badge ${statusBadgeClass(status)}`;
    }
    const ref = data.reference_number || lastReference || "—";
    document.getElementById("iaStatusRef").textContent = ref;
    document.getElementById("iaStatusSubmitted").textContent = data.submitted_at || "—";
    document.getElementById("iaStatusReviewed").textContent = data.reviewed_at || "Awaiting Super System Developer action.";
    document.getElementById("iaStatusComment").textContent = data.reviewer_comment || "—";
    if (data.reference_number) lastReference = data.reference_number;
  }

  function resolveApplicationType() {
    const sel = document.getElementById("iaApplicationType")?.value.trim() || "";
    if (sel === "Others") {
      return document.getElementById("iaApplicationTypeOther")?.value.trim() || "";
    }
    return sel;
  }

  function collectForm() {
    return {
      application_date: document.getElementById("iaDate").value || new Date().toISOString().slice(0, 10),
      application_type: resolveApplicationType(),
      school_level: document.getElementById("iaSchoolLevel").value.trim(),
      description: document.getElementById("iaDescription").value.trim()
    };
  }

  function clearApplicationForm() {
    document.getElementById("iaDate").value = new Date().toISOString().slice(0, 10);
    const typeSel = document.getElementById("iaApplicationType");
    if (typeSel) typeSel.value = "";
    const otherWrap = document.getElementById("iaApplicationTypeOtherWrap");
    const otherInput = document.getElementById("iaApplicationTypeOther");
    if (otherWrap) otherWrap.classList.add("hidden");
    if (otherInput) {
      otherInput.value = "";
      otherInput.required = false;
    }
    const levelSel = document.getElementById("iaSchoolLevel");
    if (levelSel) levelSel.value = "";
    const desc = document.getElementById("iaDescription");
    if (desc) desc.value = "";
  }

  function showPersistentActionBar() {
    const bar = document.getElementById("iaPersistentActionBar");
    if (bar) bar.hidden = false;
  }

  function resetApplicationFlow() {
    els.confirmPanel?.classList.add("hidden");
    els.reviewPanel?.classList.add("hidden");
    els.formPanel?.classList.remove("hidden");
    document.getElementById("iaStep1")?.classList.add("active");
    document.getElementById("iaStep2")?.classList.remove("active");
    document.getElementById("iaStep3")?.classList.remove("active");
    clearApplicationForm();
    showPersistentActionBar();
    show("Start a new application below. Previous submissions remain on record.", "success");
  }

  function showLoggedInUi() {
    els.applicationCard.classList.remove("hidden");
    clearApplicationForm();
    showPersistentActionBar();
    if (els.statusSection) els.statusSection.classList.remove("hidden");
  }

  function showPostSubmitActions(message, type = "success") {
    els.reviewPanel?.classList.add("hidden");
    els.confirmPanel?.classList.remove("hidden");
    document.getElementById("iaStep3")?.classList.add("active");
    const msgEl = document.getElementById("iaConfirmMsg");
    if (msgEl) {
      msgEl.textContent = message;
      msgEl.className = `portal-status ${type === "error" ? "error" : type === "success" ? "success" : ""}`;
    }
    showPersistentActionBar();
    show(message, type);
  }

  async function refreshStatus() {
    if (!iaToken) return;
    const data = await PortalApi.postJson("/api/public/institution-applications/my-status", { token: iaToken });
    if (!data?.has_application) {
      renderApplicationStatus({ status: "PENDING", reviewer_comment: "No application submitted yet." });
      return;
    }
    renderApplicationStatus(data);
  }

  function startStatusPolling() {
    if (statusPollHandle) clearInterval(statusPollHandle);
    statusPollHandle = setInterval(() => {
      refreshStatus().catch(() => {});
    }, 45000);
  }

  const portalErr = (msg) => show(msg, "error");

  PortalApi.bindPasswordHints(document.getElementById("iaPassword"), document.getElementById("iaPasswordHint"));

  PortalApi.bindBusyButton(document.getElementById("iaRegisterBtn"), async () => {
    const reqErr = PortalApi.requireFields([
      ["Full name", document.getElementById("iaFullName").value],
      ["Institution name", document.getElementById("iaInstitutionName").value],
      ["Email", document.getElementById("iaEmail").value],
      ["Password", document.getElementById("iaPassword").value]
    ]);
    if (reqErr) return show(reqErr, "error");
    const password = document.getElementById("iaPassword").value;
    const confirm = document.getElementById("iaConfirmPassword").value;
    if (password !== confirm) return show("Passwords do not match.", "error");
    const pwErr = PortalApi.validatePassword(password);
    if (pwErr) return show(pwErr, "error");
    const data = await PortalApi.postJson("/api/public/institution-applications/register", {
      full_name: document.getElementById("iaFullName").value.trim(),
      institution_name: document.getElementById("iaInstitutionName").value.trim(),
      position: document.getElementById("iaPosition").value.trim(),
      mobile_number: document.getElementById("iaMobile").value.trim(),
      email: document.getElementById("iaEmail").value.trim(),
      password,
      confirm_password: confirm
    });
    show(data.message || "Registered. Check your email to verify, then log in.", "success");
  }, { onError: portalErr });

  PortalApi.bindBusyButton(document.getElementById("iaLoginBtn"), async () => {
    const data = await PortalApi.postJson("/api/public/institution-applications/login", {
      email: document.getElementById("iaLoginEmail").value.trim(),
      password: document.getElementById("iaLoginPassword").value
    });
    iaToken = data.token || "";
    iaApplicant = data.applicant || null;
    show("Login successful. Complete your application below.", "success");
    showLoggedInUi();
    await refreshStatus();
    startStatusPolling();
  }, { onError: portalErr });

  let iaOtpWidget = null;

  PortalApi.bindBusyButton(document.getElementById("iaForgotRequestBtn"), async () => {
    const mobile = document.getElementById("iaForgotMobile")?.value.trim();
    if (mobile) {
      const widgetEl = document.getElementById("iaForgotOtpWidget");
      iaOtpWidget = PortalApi.mountOtpInput({
        container: widgetEl,
        phone: mobile,
        email: document.getElementById("iaForgotEmail")?.value.trim(),
        purpose: "reset",
        onVerified: () => show("Phone OTP verified. Complete password reset below.", "success"),
        onError: (msg) => show(msg, "error")
      });
      await iaOtpWidget.send();
      show("SMS OTP sent to your phone.", "success");
      return;
    }
    const data = await PortalApi.postJson("/api/public/institution-applications/forgot-password", {
      email: document.getElementById("iaForgotEmail").value.trim(),
      mode: "request"
    });
    show(data.message || "OTP sent.", "success");
  }, { onError: portalErr });

  PortalApi.bindBusyButton(document.getElementById("iaForgotResetBtn"), async () => {
    const np = document.getElementById("iaForgotNewPassword").value;
    const cp = document.getElementById("iaForgotConfirm").value;
    if (np !== cp) return show("New passwords do not match.", "error");
    const pwErr = PortalApi.validatePassword(np);
    if (pwErr) return show(pwErr, "error");
    const mobile = document.getElementById("iaForgotMobile")?.value.trim();
    const otpFromWidget = iaOtpWidget?.readCode?.() || "";
    const otp = otpFromWidget || document.getElementById("iaForgotOtp").value.trim();
    if (mobile && otpFromWidget) {
      await PortalApi.verifyOtp({ phone: mobile, otp: otpFromWidget, purpose: "reset" });
    }
    const data = await PortalApi.postJson("/api/public/institution-applications/forgot-password", {
      email: document.getElementById("iaForgotEmail").value.trim(),
      otp,
      new_password: np,
      mode: "verify"
    });
    show(data.message || "Password reset successful. Log in with your new password.", "success");
  }, { onError: portalErr });

  document.getElementById("iaApplicationType")?.addEventListener("change", (e) => {
    const wrap = document.getElementById("iaApplicationTypeOtherWrap");
    const other = document.getElementById("iaApplicationTypeOther");
    const isOther = e.target.value === "Others";
    if (wrap) wrap.classList.toggle("hidden", !isOther);
    if (other) other.required = isOther;
  });

  ["iaNewApplicationBtn", "iaReapplyBtn", "iaConfirmNewBtn", "iaConfirmReapplyBtn", "iaBarNewBtn", "iaBarReapplyBtn"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", resetApplicationFlow);
  });

  document.getElementById("iaViewBtn").addEventListener("click", () => {
    const f = collectForm();
    if (!f.application_type || !f.school_level) return show("Select application type and institution level.", "error");
    document.getElementById("iaReviewText").textContent = [
      `Applicant: ${iaApplicant?.full_name || "—"}`,
      `Institution: ${iaApplicant?.institution_name || "—"}`,
      `Email: ${iaApplicant?.email || "—"}`,
      `Date: ${f.application_date}`,
      `Application: ${f.application_type}`,
      `Level: ${f.school_level}`,
      `Description: ${f.description || "—"}`
    ].join("\n");
    els.formPanel.classList.add("hidden");
    els.reviewPanel.classList.remove("hidden");
    document.getElementById("iaStep2").classList.add("active");
  });

  document.getElementById("iaBackBtn").addEventListener("click", () => {
    els.reviewPanel.classList.add("hidden");
    els.formPanel.classList.remove("hidden");
  });

  PortalApi.bindBusyButton(document.getElementById("iaSubmitBtn"), async () => {
    if (!iaToken) return show("Log in first.", "error");
    const f = collectForm();
    try {
      const data = await PortalApi.postJson("/api/public/institution-applications/submit", {
        token: iaToken,
        application_date: f.application_date,
        application_type: f.application_type,
        school_level: f.school_level,
        description: f.description,
        requested_modules: f.description
      });
      lastReference = data.reference_number || "";
      const msg = (data.message || "Application submitted successfully.") + (lastReference ? `\nReference: ${lastReference}` : "");
      showPostSubmitActions(msg, "success");
      renderApplicationStatus({
        status: data.status || "SUBMITTED",
        reference_number: lastReference,
        submitted_at: new Date().toISOString().slice(0, 19).replace("T", " "),
        reviewer_comment: "Awaiting Super System Developer review."
      });
      startStatusPolling();
    } catch (err) {
      showPostSubmitActions(err.message || "Submission failed. You may re-apply below.", "error");
    }
  }, {
    onError: (msg) => showPostSubmitActions(msg || "Submission failed. You may re-apply below.", "error")
  });

  document.getElementById("iaRefreshStatusBtn").addEventListener("click", () => refreshStatus().catch((e) => show(e.message, "error")));

  const params = new URLSearchParams(window.location.search);
  const verifyToken = params.get("verify_token") || "";
  if (verifyToken) {
    fetch(`/api/public/institution-applications/verify?verify_token=${encodeURIComponent(verifyToken)}`, { credentials: "same-origin" })
      .then((r) => r.json())
      .then((d) => show(d.message || "Email verified.", "success"))
      .catch(() => show("Verification failed.", "error"));
  }
})();
