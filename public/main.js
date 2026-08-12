const API_BASE = "";
const AUTH_TOKEN_STORAGE_KEY = "token";
const AUTH_TOKEN_PENDING_KEY = "auth_token_pending";

function getAuthToken() {
  return (
    String(sessionStorage.getItem(AUTH_TOKEN_PENDING_KEY) || "").trim() ||
    String(localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) || "").trim()
  );
}

function setPendingAuthToken(token) {
  const value = String(token || "").trim();
  if (!value) return;
  sessionStorage.setItem(AUTH_TOKEN_PENDING_KEY, value);
  localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
}

function promoteAuthToken(token) {
  const value = String(token || "").trim();
  if (!value) return;
  localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, value);
  sessionStorage.removeItem(AUTH_TOKEN_PENDING_KEY);
}

function clearAuthTokens() {
  localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  sessionStorage.removeItem(AUTH_TOKEN_PENDING_KEY);
}

/** Relative asset URLs — strips localhost/127.0.0.1 so LAN phones resolve against server host. */
function normalizePublicAssetUrl(rawUrl, fallback = "/uploads/index-hero.jpg?v=20260502") {
  const raw = String(rawUrl || "").trim();
  if (!raw) return fallback;
  try {
    if (/^https?:\/\//i.test(raw)) {
      const parsed = new URL(raw, window.location.origin);
      const loopback =
        parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1" ||
        parsed.hostname.endsWith(".local");
      if (loopback || parsed.origin === window.location.origin) {
        return parsed.pathname + parsed.search + parsed.hash;
      }
      return raw;
    }
  } catch (_) {
    return fallback;
  }
  if (raw.startsWith("/") || raw.startsWith("./") || raw.startsWith("../")) return raw;
  return `/${raw.replace(/^\/+/, "")}`;
}

/** Mobile stack: native click. Mobile fit / desktop: IMIS_BIND_TAP for scaled canvas. */
function bindImisTap(el, handler) {
  if (!el || typeof handler !== "function") return;
  if (el.dataset.imisTapBound === "1") return;
  el.dataset.imisTapBound = "1";
  const stackMode = document.documentElement.classList.contains("imis-mobile-stack");
  const mobileFit = Boolean(window.IMIS_MOBILE_FIT?.active);
  if (stackMode || !mobileFit) {
    el.addEventListener("click", handler);
    return;
  }
  if (typeof window.IMIS_BIND_TAP === "function") {
    window.IMIS_BIND_TAP(el, handler);
    return;
  }
  el.addEventListener("click", handler);
}

let faceLoginAvailable = false;
let passwordValidatedForMfa = false;
let credentialsVerifiedForOtp = false;
/** Login MFA requirement is loaded from /api/public/auth-config at runtime. */
let loginOtpRequired = true;

function resetFaceLoginState() {
  faceLoginAvailable = false;
  passwordValidatedForMfa = false;
  credentialsVerifiedForOtp = false;
}

function applyFaceLoginFlags(data = {}) {
  credentialsVerifiedForOtp = Boolean(data.credentials_verified || data.otp_sent);
  passwordValidatedForMfa = Boolean(
    data.credentials_verified || data.otp_required || data.face_login_available || data.face_login_ready
  );
  faceLoginAvailable = Boolean(data.face_login_available);
}

function resetOtpGateState() {
  credentialsVerifiedForOtp = false;
  passwordValidatedForMfa = false;
  faceLoginAvailable = false;
  localStorage.removeItem("pendingUsername");
  sessionStorage.removeItem("imis_login_otp_step");
  const otpSection = document.getElementById("otpSection");
  const otpEl = document.getElementById("otp");
  if (otpSection) {
    otpSection.hidden = true;
    otpSection.classList.add("section-muted");
  }
  if (otpEl) {
    otpEl.value = "";
    otpEl.disabled = true;
    resetOtpFieldMask();
  }
  ["generateOtpButton", "verifyButton", "resendOtpButton"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = true;
  });
}

function storeLoginToken(token, requiresPasswordChange = false) {
  if (requiresPasswordChange) {
    setPendingAuthToken(token);
    return;
  }
  promoteAuthToken(token);
}

/** CSRF token from imis_csrf cookie, sent as X-CSRF-Token on mutating requests. */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
function readCsrfCookieValue() {
  const m = String(document.cookie || "").split("; ").find((c) => c.startsWith("imis_csrf="));
  if (!m) return "";
  return decodeURIComponent(m.split("=")[1] || "");
}
async function ensureCsrfTokenPublic() {
  let v = readCsrfCookieValue();
  if (v && v.length >= 16) return v;
  try {
    const res = await fetch(`${API_BASE}/api/csrf-token`, { credentials: "same-origin", cache: "no-store" });
    if (res.ok) {
      const j = await res.json().catch(() => null);
      v = (j && j.csrf_token) || readCsrfCookieValue();
    }
  } catch (_) { /* ignore */ }
  return v || "";
}

async function request(path, options = {}) {
  const isAuthPath = path.includes("/api/auth/");
  const defaultTimeout = isAuthPath ? 90000 : 25000;
  const maxAttempts = Number(options.maxAttempts || (isAuthPath ? 3 : 1));
  let lastErr = null;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timeoutMs = options.timeoutMs || defaultTimeout;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const method = String(options?.method || "GET").toUpperCase();
    const headers = {
      "Content-Type": "application/json",
      ...(options.headers || {})
    };
    if (!SAFE_METHODS.has(method)) {
      const csrf = await ensureCsrfTokenPublic();
      if (csrf) headers["X-CSRF-Token"] = csrf;
    }
    const authToken = getAuthToken();
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        credentials: "same-origin",
        ...options,
        headers,
        signal: controller.signal
      });
      if (response.status === 419) {
        try { await fetch(`${API_BASE}/api/csrf-token`, { credentials: "same-origin", cache: "no-store" }); } catch (_) {}
        const retryCsrf = readCsrfCookieValue();
        if (retryCsrf) headers["X-CSRF-Token"] = retryCsrf;
        response = await fetch(`${API_BASE}${path}`, {
          credentials: "same-origin",
          ...options,
          headers,
          signal: controller.signal
        });
      }
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      const retryable =
        isAuthPath &&
        attempt < maxAttempts - 1 &&
        (err?.name === "AbortError" || /network|fetch|failed|timeout/i.test(String(err?.message || err)));
      if (retryable) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(4000, 800 * (attempt + 1))));
        continue;
      }
      if (err && err.name === "AbortError") {
        throw new Error(
          isAuthPath
            ? "Login timed out on your network. Check connection and try again (Starlink/fibre may need a few seconds)."
            : "Network timeout. Server slow or unreachable. Check the dev terminal for errors."
        );
      }
      throw new Error(
        `Network error: ${err?.message || "failed to fetch"}. Is the server running at ${window.location.origin}?`
      );
    }
    clearTimeout(timer);
    const rawText = await response.text();
    let data = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch (_) {
      data = null;
    }
    if (!response.ok) {
      let message =
        (data && typeof data === "object" && data.error) ||
        (rawText && rawText.length < 400 ? rawText.trim() : "") ||
        `Request failed (${response.status})`;
      if (
        data &&
        typeof data === "object" &&
        data.details &&
        !String(message).includes(String(data.details))
      ) {
        message += `: ${data.details}`;
      }
      const err = new Error(message);
      if (data && typeof data === "object" && data.error_code) {
        err.error_code = data.error_code;
      }
      if (data && typeof data === "object" && data.field) {
        err.field = data.field;
      }
      throw err;
    }
    return data;
  }
  if (lastErr && lastErr.name === "AbortError") {
    throw new Error("Login timed out on your network. Check connection and try again.");
  }
  throw lastErr || new Error("Request failed.");
}

async function loadBuildStampLogin() {
  const el = document.getElementById("iimsBuildLineLogin");
  if (!el) return;
  try {
    let response = await fetch("/api/build-info");
    if (!response.ok) {
      response = await fetch("/api/building-info");
    }
    const data = response.ok ? await response.json() : null;
    if (data?.build_identifiers_hidden) {
      el.textContent =
        "Release identifiers hidden by server policy (IMIS_HIDE_BUILD_STAMP_FROM_CLIENTS). Sign in normally.";
      return;
    }
    const stamp = data?.build_stamp || "unknown";
    el.textContent = `Release: ${stamp} · Login UI rev632-dash-gov-security`;
  } catch (err) {
    const origin = window.location.origin || "this URL";
    el.textContent = `Server unreachable at ${origin}. Start IMIS with npm start (PORT=5080 in .env) and hard-refresh this page.`;
    el.classList.add("server-offline-notice");
  }
}

async function loadPublicHeroImage() {
  const heroImageEl = document.querySelector(".hero-image");
  if (!heroImageEl) return;
  const HERO_FALLBACK = "/uploads/index-hero.jpg?v=20260502";
  const fallbackUrl = heroImageEl.getAttribute("src") || HERO_FALLBACK;
  const roleSelect = document.getElementById("loginPortalRole");
  const usernameInput = document.getElementById("username");
  const institutionCodeInput = document.getElementById("forgotPasswordInstitutionCode");
  let profileLookupPromise = null;
  const resolveInstitutionCodeFromUsername = async (usernameValue) => {
    const trimmed = String(usernameValue || "").trim();
    if (!trimmed) return null;
    if (!profileLookupPromise) {
      profileLookupPromise = request(`/api/public/profile/by-username?username=${encodeURIComponent(trimmed)}`)
        .then((profile) => profile?.institution_code || null)
        .catch(() => null)
        .finally(() => {
          profileLookupPromise = null;
        });
    }
    return profileLookupPromise;
  };
  const loadWithContext = async () => {
    const institutionCodeHint = String(institutionCodeInput?.value || "").trim();
    const usernameHint = String(usernameInput?.value || "").trim();
    const institutionCode =
      institutionCodeHint ||
      (await resolveInstitutionCodeFromUsername(usernameHint)) ||
      "";
    const params = new URLSearchParams();
    if (institutionCode) {
      params.set("institution_code", institutionCode);
    }
    const endpoint = `/api/public/branding/hero-image${params.toString() ? `?${params.toString()}` : ""}`;
    let data = null;
    try {
      data = await request(endpoint);
    } catch (_) {
      data = null;
    }
    const resolvedUrl = normalizePublicAssetUrl(
      data && data.hero_image_url ? data.hero_image_url : fallbackUrl || HERO_FALLBACK,
      HERO_FALLBACK
    );
    heroImageEl.onerror = function onHeroLoadError() {
      if (!this.dataset.fallbackApplied) {
        this.dataset.fallbackApplied = "1";
        this.src = normalizePublicAssetUrl(HERO_FALLBACK, HERO_FALLBACK);
        return;
      }
      if (!this.dataset.fallback2Applied) {
        this.dataset.fallback2Applied = "1";
        this.src = normalizePublicAssetUrl("/uploads/index.jpg", HERO_FALLBACK);
        return;
      }
      if (!this.dataset.fallback3Applied) {
        this.dataset.fallback3Applied = "1";
        this.src = normalizePublicAssetUrl("/assets/imis-crest.svg", HERO_FALLBACK);
        this.style.objectFit = "contain";
        this.style.padding = "24px";
        this.style.background = "linear-gradient(135deg, #0a2540 0%, #1e3a5f 100%)";
        return;
      }
      this.onerror = null;
      this.style.display = "block";
      this.style.visibility = "visible";
      this.style.opacity = "1";
    };
    heroImageEl.src = normalizePublicAssetUrl(resolvedUrl || fallbackUrl || HERO_FALLBACK, HERO_FALLBACK);
  };
  try {
    await loadWithContext();
  } catch (_) {
    heroImageEl.src = normalizePublicAssetUrl(fallbackUrl || HERO_FALLBACK, HERO_FALLBACK);
  }
  const debouncedLoadWithContext = (() => {
    let timer = null;
    return () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void loadWithContext();
      }, 600);
    };
  })();
  roleSelect?.addEventListener("change", debouncedLoadWithContext);
  usernameInput?.addEventListener("blur", debouncedLoadWithContext);
  institutionCodeInput?.addEventListener("blur", debouncedLoadWithContext);
}

function setAuthNotice(message, type = "info") {
  const el = document.getElementById("authNotice");
  if (!el) return;
  el.textContent = message || "";
  el.className = `small-note auth-notice ${type}`;
}

function normalizeRoleValue(role) {
  const normalized = String(role || "").trim().toUpperCase().replaceAll(/[\s-]+/g, "_");
  if (normalized === "NON_TEACHING" || normalized === "NONTEACHING" || normalized === "NON_TEACHING_STAFF") {
    return "NON_TEACHING_STAFF";
  }
  if (normalized.startsWith("NTS_")) {
    return "NON_TEACHING_STAFF";
  }
  if (
    normalized === "CLASS_TEACHER" ||
    normalized === "SUBJECT_TEACHER" ||
    normalized === "ICT_TEACHER" ||
    normalized === "SNE_TEACHER" ||
    normalized === "GUIDANCE_TEACHER" ||
    normalized.startsWith("TCHR_")
  ) {
    return "TEACHER";
  }
  if (normalized === "STRETCH_TEACHER") {
    return "SENIOR_TEACHER";
  }
  if (normalized === "EXAMINATION_OFFICER" || normalized === "DOS_EXAM_OFFICER") {
    return "DIRECTOR_OF_STUDIES";
  }
  if (normalized === "ICT_OFFICER") {
    return "ICT_MANAGER";
  }
  if (normalized === "SUPPORT_STAFF") {
    return "NON_TEACHING_STAFF";
  }
  if (normalized === "HEAD" || normalized === "HEAD_OF_SCHOOL") {
    return "HEAD_OF_INSTITUTION";
  }
  if (
    normalized === "HOI" ||
    normalized === "HOI_ADMINISTRATOR" ||
    normalized === "HOI_ADMIN" ||
    normalized === "ADMINISTRATOR" ||
    normalized === "PRINCIPAL"
  ) {
    return "HEAD_OF_INSTITUTION";
  }
  if (
    normalized === "D_HOI" ||
    normalized === "DEPUTY_HOI" ||
    normalized === "DEPUTY_HEAD_OF_INSTITUTION" ||
    normalized === "D_PRINCIPAL_HOI" ||
    normalized === "AD_PRINCIPAL_HOI"
  ) {
    return "DEPUTY_HEAD_OF_INSTITUTION";
  }
  if (normalized === "BOARD_OF_MANAGEMENT") {
    return "BOM";
  }
  if (normalized === "BOM_MEMBER") {
    return "BOM";
  }
  if (normalized === "PARENT_GUARDIAN") {
    return "PARENT";
  }
  if (
    normalized === "SUPPLIER" ||
    normalized === "CONTRACTOR" ||
    normalized === "SUPPLIERS_CONTRACTORS_SERVICE_PROVIDERS" ||
    normalized === "SUPPLIERS_CONTUCTORS_SERVICE_PROVIDERS" ||
    normalized === "SUPPLIER_CONTRACTOR_SERVICE_PROVIDER" ||
    normalized === "SERVICE_PROVIDER"
  ) {
    return "SERVICE_PROVIDER";
  }
  if (normalized === "TSC_SCD" || normalized === "TSC_CD" || normalized === "TSC_RD") {
    return "TSC";
  }
  if (normalized === "MOE_SCD" || normalized === "MOE_CD" || normalized === "MOE_RD") {
    return "MOD";
  }
  if (normalized === "MOE" || normalized === "MINISTRY_OF_EDUCATION_MOE") {
    return "MOD";
  }
  if (normalized === "SYSTEMDEVELOPER" || normalized === "SYSTEM_DEVELOPER" || normalized === "SYTEM_DEVELOPER") {
    return "SYSTEM_DEVELOPER";
  }
  if (normalized === "SUPER_SYSTEMDEVELOPER") {
    return "SUPER_SYSTEM_DEVELOPER";
  }
  if (normalized === "SYSTEM_ADMINISTRATOR" || normalized === "SYSTEM_ADMIN") return "ICT_MANAGER";
  if (normalized === "SENIOR_TEACHER") {
    return "SENIOR_TEACHER";
  }
  if (normalized === "HEAD_OF_DEPARTMENT" || normalized === "HOD") {
    return "HEAD_OF_DEPARTMENT";
  }
  return normalized;
}

/** Treat Principal/HOI and legacy ADMIN as interchangeable at login (same account, two portal labels). */
function isReservedSsdUsername(value = "") {
  return String(value || "").trim().toUpperCase() === "ANYAMA254";
}

function portalRoleMatchesSelection(selectedRole, accountRole, loginData = null) {
  const s = normalizeRoleValue(selectedRole);
  const a = normalizeRoleValue(accountRole);
  if (!s) return true;
  if (s === a) return true;
  const hoiPrincipalGroup = new Set(["ADMIN", "HEAD_OF_INSTITUTION"]);
  if (hoiPrincipalGroup.has(s) && hoiPrincipalGroup.has(a)) return true;
  if (s === "HEAD_OF_INSTITUTION_2" && a === "HEAD_OF_INSTITUTION_2") return true;
  const ictGroup = new Set(["ICT_MANAGER"]);
  if (ictGroup.has(s) && ictGroup.has(a)) return true;
  if (s === "SUPER_SYSTEM_DEVELOPER" && (loginData?.is_super_system_developer || a === "SUPER_SYSTEM_DEVELOPER")) {
    return true;
  }
  return false;
}

function portalRoleLabelForAccount(role) {
  const normalized = normalizeRoleValue(role);
  const allOptions = [
    ...Object.values(PORTAL_ROLE_OPTIONS).flat(),
    ...Object.values(FIXED_PORTAL_ROLE_TABS)
  ];
  const hit = allOptions.find((opt) => normalizeRoleValue(opt.value) === normalized);
  return hit?.label || String(role || "").replaceAll("_", " ");
}

function formatPortalRoleMismatchError(accountRole, selectedRole) {
  const accountNorm = normalizeRoleValue(accountRole);
  const selectedNorm = normalizeRoleValue(selectedRole);
  const accountLabel = portalRoleLabelForAccount(accountNorm);
  if (accountNorm === "SUPER_SYSTEM_DEVELOPER") {
    return (
      `Portal role does not match your account (${accountLabel}). ` +
      "SSD accounts must use the SSD portal tab. " +
      'To access an institution as ICT Manager, sign in with the username issued at registration, choose "ICT Manager", and enter your institution code.'
    );
  }
  if (accountNorm === "ICT_MANAGER") {
    return (
      `Portal role does not match your account (${accountLabel}). ` +
      'On Staff / BoM / PA Portal, choose "ICT Manager" and your institution code.'
    );
  }
  if (["ADMIN", "HEAD_OF_INSTITUTION"].includes(accountNorm)) {
    return (
      `Portal role does not match your account (${accountLabel}). ` +
      'Choose "Principal / HOI" (not AD / Principal / HOI or ICT Manager).'
    );
  }
  if (accountNorm === "DEPUTY_HEAD_OF_INSTITUTION") {
    return (
      `Portal role does not match your account (${accountLabel}). ` +
      'Choose "Deputy Principal / HOI".'
    );
  }
  if (selectedNorm && accountNorm) {
    return (
      `Portal role does not match your account (${accountLabel}). ` +
      `Choose the portal role that matches your registration.`
    );
  }
  return `Portal role does not match your account (${accountRole}).`;
}

function isServiceProviderPortalRole(role) {
  return normalizeRoleValue(role) === "SERVICE_PROVIDER";
}

function validateUsernameValue(username, fieldLabel = "Username", portalRole = "") {
  const value = String(username || "").trim().toUpperCase();
  const role = normalizeRoleValue(portalRole);
  if (["PARENT", "LEARNER", "SERVICE_PROVIDER"].includes(role)) {
    if (!value) return `${fieldLabel} is required.`;
    if (role === "SERVICE_PROVIDER" && !/^\d+$/.test(value)) {
      return `${fieldLabel} must be a numeric provider ID for Service Provider login.`;
    }
    return null;
  }
  if (!value) return `${fieldLabel} is required.`;
  if (value.length < 5) return `${fieldLabel} must be at least 5 characters.`;
  if (!/^[A-Z0-9._-]+$/.test(value)) {
    return `${fieldLabel} can only contain letters, numbers, dot, underscore, or dash.`;
  }
  return null;
}

const FIXED_PORTAL_ROLE_TABS = {
  developer: { value: "SUPER_SYSTEM_DEVELOPER", label: "SSD" },
  "system-developer": { value: "SYSTEM_DEVELOPER", label: "SD" },
  learner: { value: "LEARNER", label: "Learner" },
  parent: { value: "PARENT", label: "Parent / Guardian" },
  "service-provider": { value: "SERVICE_PROVIDER", label: "Service Provider" },
  tsc: { value: "TSC", label: "Teacher Service Commission" },
  moe: { value: "MOD", label: "Ministry of Education" }
};

const PORTAL_ROLE_OPTIONS = {
  "teaching-staff": [
  { value: "HEAD_OF_INSTITUTION", label: "Principal / HOI" },
  { value: "HEAD_OF_INSTITUTION_2", label: "Principal / HOI 2" },
  { value: "DEPUTY_HEAD_OF_INSTITUTION", label: "Deputy Principal / HOI" },
    { value: "ICT_MANAGER", label: "ICT Manager" },
    { value: "ICT_OFFICER", label: "ICT Officer" },
    { value: "ICT_TEACHER", label: "ICT Teacher" },
    { value: "DIRECTOR_OF_STUDIES", label: "Director of Studies" },
    { value: "EXAMINATION_OFFICER", label: "Examination Officer" },
    { value: "HEAD_OF_DEPARTMENT", label: "Head of Department" },
    { value: "TEACHER", label: "Teacher" },
    { value: "SENIOR_TEACHER", label: "Senior Teacher" },
    { value: "STRETCH_TEACHER", label: "Stretch Teacher" },
    { value: "CLASS_TEACHER", label: "Class Teacher" },
    { value: "SUBJECT_TEACHER", label: "Subject Teacher" },
    { value: "SNE_TEACHER", label: "SNE Teacher" },
    { value: "GUIDANCE_TEACHER", label: "Guidance Teacher" },
    { value: "ADMIN", label: "Administrator" }
  ],
  "support-staff": [
    { value: "NTS_MATRON", label: "Matron" },
    { value: "NTS_BOARDING_MASTER", label: "Boarding Master" },
    { value: "NTS_WARDEN", label: "Warden" },
    { value: "NTS_RECEPTIONIST", label: "Receptionist" },
    { value: "NTS_BURSAR", label: "Bursar" },
    { value: "NTS_ACCOUNTANT", label: "Accountant" },
    { value: "NTS_ACCOUNTS_CLERK", label: "Accounts Clerk" },
    { value: "NTS_CASHIER", label: "Cashier" },
    { value: "NTS_REGISTRAR", label: "Registrar" },
    { value: "NTS_ADMISSIONS_OFFICER", label: "Admissions Officer" },
    { value: "NTS_INSTITUTION_SECRETARY", label: "Institution Secretary" },
    { value: "NTS_LIBRARIAN", label: "Librarian" },
    { value: "NTS_LAB_TECH", label: "Laboratory Technician" },
    { value: "NTS_STOREKEEPER", label: "Storekeeper" },
    { value: "NTS_SCHOOL_NURSE", label: "School Nurse" },
    { value: "NTS_SECURITY_OFFICER", label: "Security Officer" },
    { value: "NTS_WATCHMAN", label: "Watchman" },
    { value: "NTS_COOK", label: "Cook" },
    { value: "NTS_KITCHEN_ASSISTANT", label: "Kitchen Assistant" },
    { value: "NTS_DISHWASHER", label: "Dishwasher" },
    { value: "NTS_GROUNDSMAN", label: "Groundsman" },
    { value: "NTS_GROUNDSWOMAN", label: "Groundswoman" },
    { value: "NTS_GARDENER", label: "Gardener" },
    { value: "NTS_CLEANER", label: "Cleaner" },
    { value: "NTS_JANITOR", label: "Janitor" },
    { value: "NTS_DRIVER", label: "Driver" },
    { value: "NTS_PORTER", label: "Porter" },
    { value: "NTS_CARETAKER", label: "Caretaker" },
    { value: "NTS_LAUNDRY_STAFF", label: "Laundry Staff" },
    { value: "NTS_PLUMBER", label: "Plumber" },
    { value: "NTS_ELECTRICIAN", label: "Electrician" },
    { value: "NTS_CARPENTER", label: "Carpenter" },
    { value: "NTS_PAINTER", label: "Painter" },
    { value: "NTS_CASUAL_STAFF", label: "Casual Staff" }
  ],
  "bom-pa": [
    { value: "BOM_CHAIRPERSON", label: "Chairperson" },
    { value: "BOM_VICE_CHAIRPERSON", label: "Vice Chairperson" },
    { value: "BOM_MEMBER", label: "Member" },
    { value: "BOM_OTHER", label: "Other" },
    { value: "BOM_COOPTED", label: "Co-opted Member" },
    { value: "PA_CHAIRPERSON", label: "PA Chairperson" },
    { value: "PA_VICE_CHAIRPERSON", label: "PA Vice Chairperson" },
    { value: "PA_MEMBER", label: "PA Member" },
    { value: "PA_OTHER", label: "PA Other" },
    { value: "PA_COOPTED", label: "PA Co-opted Member" }
  ],
  "tp-ptc-vl-at": [
    { value: "TP_STUDENT", label: "Student on Teaching Practice/Practicum" },
    { value: "TP_VOLUNTEER", label: "Volunteers" },
    { value: "TP_ATTACHEE", label: "Attachees" },
    { value: "TP_OTHER", label: "Others" }
  ]
};

const PERSONA_PORTAL_GUIDES = {
  learner: {
    title: "Learner Portal — IMIS for Basic Education",
    portalTab: "learner",
    portalRole: "LEARNER",
    html: `
      <p><strong>Learners</strong> use IMIS to follow timetables, assignments, assessments, results, attendance, and school announcements for their registered grade and stream.</p>
      <ul>
        <li>View daily lessons, CBC learning areas, and term performance.</li>
        <li>Receive institution alerts, homework, and examination schedules.</li>
        <li>Access only learners linked to the correct institution code and learner account.</li>
      </ul>
      <p class="persona-guide__cta">Would you like to open the <strong>Learner Portal</strong> now?</p>
    `
  },
  teacher: {
    title: "Teaching Staff Portal — Teachers & Professional Staff",
    portalTab: "teaching-staff",
    portalRole: "TEACHER",
    html: `
      <p><strong>Teachers and professional staff</strong> manage lessons, registers, assessments, marks, schemes of work, professional documents, and class analytics inside the institution tenant.</p>
      <ul>
        <li>Record attendance, lesson coverage, and CBC assessment outcomes.</li>
        <li>Collaborate with HoD, DoS, ICT Manager, and Principal on academic operations.</li>
        <li>Sign in with your institution username, portal role, and institution code.</li>
      </ul>
      <p class="persona-guide__cta">Would you like to open the <strong>Teaching Staff Portal</strong> now?</p>
    `
  },
  partner: {
    title: "Service Provider Portal",
    portalTab: "service-provider",
    portalRole: "SERVICE_PROVIDER",
    html: `
      <p><strong>Partners and service providers</strong> respond to institution tenders, supply goods and services, and track engagement with registered schools on IMIS.</p>
      <ul>
        <li>Submit bids, upload compliance documents, and monitor award status.</li>
        <li>Coordinate deliveries, maintenance, and contracted school services.</li>
        <li>Use your registered service-provider username to access assigned opportunities.</li>
      </ul>
      <p class="persona-guide__cta">Would you like to open the <strong>Service Provider Portal</strong> now?</p>
    `
  },
  admin: {
    title: "Parent / Guardian Portal",
    portalTab: "parent",
    portalRole: "PARENT",
    html: `
      <p><strong>Parents and guardians</strong> monitor learner progress, fees, attendance, discipline, and school communication for children registered under their parent/guardian ID.</p>
      <ul>
        <li>View results, fee statements, and institution announcements.</li>
        <li>Receive alerts on admissions, examinations, and learner welfare.</li>
        <li>Access is limited to learners officially linked to your parent/guardian identity.</li>
      </ul>
      <p class="persona-guide__cta">Would you like to open the <strong>Parent / Guardian Portal</strong> now?</p>
    `
  }
};

const PORTAL_REDIRECTS = {
  application: {
    title: "Institution Application",
    text: "Register your institution, verify your email, and submit onboarding requests through the dedicated application portal.",
    href: "/institution-application.html",
    icon: "&#128196;"
  },
  vacancies: {
    title: "Vacancies Portal",
    text: "Browse teaching and support staff vacancies, submit learner admission requests, and track applications — all in one portal.",
    href: "/vacancies-portal.html",
    icon: "&#128188;"
  }
};

function getActivePortalTab() {
  return document.getElementById("loginBox")?.dataset.portalTab || "teaching-staff";
}

function isStaffPortalTab(tab = getActivePortalTab()) {
  return tab === "teaching-staff" || tab === "support-staff";
}

function setActivePortalTab(tab) {
  const box = document.getElementById("loginBox");
  if (box) box.dataset.portalTab = tab;
  document.querySelectorAll(".portal-tab[data-portal-tab]").forEach((el) => {
    el.classList.toggle("is-active", el.getAttribute("data-portal-tab") === tab);
  });
  document.querySelectorAll(".portal-external-section__btn[data-portal-tab], .portal-quick-link[data-portal-tab]").forEach((el) => {
    el.classList.toggle("is-active", el.getAttribute("data-portal-tab") === tab);
  });
  const portalCategory = document.getElementById("loginPortalCategory");
  if (portalCategory && portalCategory.value !== tab && [...portalCategory.options].some((o) => o.value === tab)) {
    portalCategory.value = tab;
  }
}

function isFixedPortalRoleTab(tab = getActivePortalTab()) {
  return Boolean(FIXED_PORTAL_ROLE_TABS[tab]);
}

function resolveSelectedPortalRole(tab = getActivePortalTab()) {
  const selectValue = document.getElementById("loginPortalRole")?.value || "";
  if (selectValue) return normalizeRoleValue(selectValue);
  const fixed = FIXED_PORTAL_ROLE_TABS[tab];
  if (fixed) return normalizeRoleValue(fixed.value);
  if (tab === "developer") return "SUPER_SYSTEM_DEVELOPER";
  return "";
}

function populatePortalRoleOptions(tab) {
  const select = document.getElementById("loginPortalRole");
  if (!select) return;
  const normalizedTab = String(tab || getActivePortalTab() || "teaching-staff").trim();
  const previous = select.value;
  const fixed = FIXED_PORTAL_ROLE_TABS[normalizedTab];
  if (fixed) {
    select.innerHTML = "";
    const node = document.createElement("option");
    node.value = fixed.value;
    node.textContent = fixed.label;
    select.appendChild(node);
    select.value = fixed.value;
    select.disabled = true;
    updateLoginFieldState();
    return;
  }
  select.disabled = false;
  select.innerHTML = '<option value="">Choose portal role</option>';
  const options = [...(PORTAL_ROLE_OPTIONS[normalizedTab] || [])].sort((a, b) =>
    String(a.label || "").localeCompare(String(b.label || ""), undefined, { sensitivity: "base" })
  );
  options.forEach((opt) => {
    const node = document.createElement("option");
    node.value = opt.value;
    node.textContent = opt.label;
    select.appendChild(node);
  });
  if (previous && [...select.options].some((o) => o.value === previous)) {
    select.value = previous;
  } else {
    select.value = "";
  }
  updateLoginFieldState();
}

function isRedirectPortalTab(tab = getActivePortalTab()) {
  return Boolean(PORTAL_REDIRECTS[tab]);
}

function isLearnerPortalRole(role) {
  return normalizeRoleValue(role) === "LEARNER";
}

function isParentPortalRole(role) {
  const normalized = normalizeRoleValue(role);
  return normalized === "PARENT" || normalized === "GUARDIAN";
}

function isBomPortalRole(role) {
  return normalizeRoleValue(role) === "BOM";
}

function isDirectLoginPortal(tab = getActivePortalTab(), role = "") {
  if (tab === "developer" || tab === "system-developer") return true;
  if (["parent", "learner"].includes(tab)) return true;
  if (tab === "bom-pa" && isBomPortalRole(role)) return true;
  return isLearnerPortalRole(role) || isParentPortalRole(role) || isBomPortalRole(role);
}

function portalRequiresInstitutionCode(tab = getActivePortalTab(), role = "") {
  const normalized = normalizeRoleValue(role);
  if (tab === "developer" || tab === "system-developer") return false;
  if (tab === "tsc" || tab === "moe") return false;
  if (tab === "service-provider") return false;
  if (["teaching-staff", "support-staff", "bom-pa", "tp-ptc-vl-at", "parent", "learner"].includes(tab)) return true;
  return !isEnterpriseDirectLoginRole(normalized) && !isCrossTenantOversightRole(normalized);
}

function isSystemDeveloperPortalRole(role = "") {
  const normalized = normalizeRoleValue(role);
  return normalized === "SUPER_SYSTEM_DEVELOPER" || normalized === "SYSTEM_DEVELOPER";
}

function portalUsesOtp(tab = getActivePortalTab(), role = "") {
  if (!loginOtpRequired) return false;
  if (tab === "developer" && isSystemDeveloperPortalRole(role)) return false;
  return !isDirectLoginPortal(tab, role);
}

/** Login verification settings from /api/public/auth-config */
let loginAuthConfig = {
  otp_default_channel: "email",
  otp_email_enabled: true,
  otp_sms_enabled: true,
  otp_channels: ["email", "sms", "sms_email"]
};

async function loadLoginAuthConfig() {
  try {
    const response = await fetch("/api/public/auth-config");
    if (!response.ok) return;
    const data = await response.json();
    loginAuthConfig = { ...loginAuthConfig, ...data };
    if (typeof data?.login_otp_required === "boolean") {
      loginOtpRequired = data.login_otp_required;
    }
    applyLoginOtpChannelDefaults();
  } catch (_) {
    /* keep default (OTP required, email channel) */
  }
}

function applyLoginOtpChannelDefaults() {
  const hidden = document.getElementById("otpChannel");
  let defaultChannel = "email";
  const channels = ["email", "sms", "sms_email"];
  if (hidden) hidden.value = defaultChannel;
  document.querySelectorAll(".otp-btn[data-otp-channel]").forEach((btn) => {
    const ch = String(btn.getAttribute("data-otp-channel") || "").toLowerCase();
    if (ch === "console") return;
    if (ch === "email") {
      btn.hidden = false;
      btn.style.display = "";
    }
    if (ch === "sms") {
      const show = loginAuthConfig?.otp_sms_enabled !== false;
      btn.hidden = !show;
      btn.style.display = show ? "" : "none";
    }
    if (ch === "sms_email") {
      const show = loginAuthConfig?.otp_sms_enabled !== false;
      btn.hidden = !show;
      btn.style.display = show ? "" : "none";
    }
    const match = ch === defaultChannel || (defaultChannel === "face" && ch === "biometric");
    btn.classList.toggle("is-active", match);
  });
  updateMfaMethodLabel(defaultChannel);
}

function isLocalDevHost() {
  const host = String(window.location.hostname || "").toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host.endsWith(".local");
}

function configureOtpMethodButtons(tab, role) {
  const bothBtn = document.querySelector('.otp-btn[data-otp-channel="sms_email"]');
  const bioBtn = document.querySelector('.otp-btn[data-otp-channel="biometric"]');
  const consoleBtn = document.getElementById("otpConsoleDevBtn");
  const showAllForDeveloper = tab === "developer";
  if (bothBtn) {
    const showBoth =
      showAllForDeveloper || ["teaching-staff", "support-staff", "bom-pa", "tsc", "moe"].includes(tab);
    bothBtn.hidden = !showBoth;
    bothBtn.style.display = showBoth ? "" : "none";
  }
  if (bioBtn) {
    const showBioPortal =
      showAllForDeveloper ||
      (["teaching-staff", "support-staff", "bom-pa", "tsc", "moe"].includes(tab) && !isDirectLoginPortal(tab, role));
    const showBio = showBioPortal && passwordValidatedForMfa && faceLoginAvailable;
    bioBtn.hidden = !showBioPortal;
    if (showBioPortal) {
      bioBtn.removeAttribute("hidden");
      bioBtn.style.display = "";
    } else {
      bioBtn.style.display = "none";
    }
    bioBtn.disabled = !showBio;
  }
  if (consoleBtn) {
    consoleBtn.hidden = true;
    consoleBtn.style.display = "none";
    consoleBtn.disabled = true;
  }
}

function syncLearnerPasswordMirror() {
  const role = normalizeRoleValue(document.getElementById("loginPortalRole")?.value || "");
  const usernameEl = document.getElementById("username");
  const passwordEl = document.getElementById("password");
  if ((!isLearnerPortalRole(role) && !isServiceProviderPortalRole(role)) || !usernameEl || !passwordEl) return;
  passwordEl.value = String(usernameEl.value || "").trim();
}

function getPortalEmbedUrl(href) {
  const pathOnly = String(href || "").startsWith("/") ? String(href) : `/${href}`;
  const joiner = pathOnly.includes("?") ? "&" : "?";
  return `${pathOnly}${joiner}embedded=1`;
}

function portalEmbedHasContent(frame) {
  try {
    const doc = frame?.contentDocument;
    if (!doc?.body) return false;
    const text = String(doc.body.innerText || "").trim();
    if (text.length > 80) return true;
    return Boolean(
      doc.querySelector(".portal-shell, .portal-card, main.portal-shell, body.portal-page, #vpPurpose, #iaSignupCard")
    );
  } catch (_) {
    return false;
  }
}

function hidePortalEmbedFallback() {
  const fallback = document.getElementById("portalEmbedFallback");
  const frame = document.getElementById("portalEmbedFrame");
  if (fallback) {
    fallback.hidden = true;
    fallback.setAttribute("hidden", "");
  }
  if (frame) {
    frame.hidden = false;
    frame.removeAttribute("hidden");
  }
}

function showPortalEmbedFallback(tab, href) {
  const fallback = document.getElementById("portalEmbedFallback");
  const link = document.getElementById("portalEmbedFallbackLink");
  const frame = document.getElementById("portalEmbedFrame");
  if (frame) {
    frame.hidden = true;
    frame.setAttribute("hidden", "");
  }
  if (fallback) {
    fallback.hidden = false;
    fallback.removeAttribute("hidden");
  }
  if (link) {
    link.href = getPortalEmbedUrl(href);
    link.textContent = `Open ${PORTAL_REDIRECTS[tab]?.title || "portal"} in a new tab`;
  }
  const fallbackText = document.querySelector("#portalEmbedFallback .portal-embed-fallback__text");
  if (fallbackText) {
    const origin = String(window.location.origin || "").trim();
    const example = origin || "this server’s URL";
    fallbackText.innerHTML = `Portal could not load. Open the IMIS app at the same address as this page (for example <strong>${example}</strong>), not as a saved file, then try again.`;
  }
}

function showPortalEmbedPanel(tab) {
  const config = PORTAL_REDIRECTS[tab];
  const loginSection = document.getElementById("loginFormSection");
  const recoveryLinks = document.getElementById("loginRecoveryLinks");
  const redirectSection = document.getElementById("portalRedirectSection");
  const embedSection = document.getElementById("portalEmbedSection");
  const frame = document.getElementById("portalEmbedFrame");
  const loginBox = document.getElementById("loginBox");
  const loginFormCard = document.querySelector(".login-form-card");
  const portalExternalRow = document.getElementById("portalExternalRow");
  const rightFooter = document.querySelector(".right-footer, .login-footer");
  const rightFit = document.querySelector(".right-fit");
  const rightInner = document.querySelector(".right-inner");
  if (!config || !embedSection || !frame) return;
  if (loginSection) loginSection.hidden = true;
  if (recoveryLinks) recoveryLinks.hidden = true;
  if (redirectSection) redirectSection.hidden = true;
  embedSection.hidden = false;
  loginBox?.classList.add("login-box--embed-mode");
  loginFormCard?.classList.add("login-form-card--embed-mode");
  rightFit?.classList.add("right-fit--embed-mode");
  rightInner?.classList.add("right-inner--embed-mode");
  if (portalExternalRow) portalExternalRow.hidden = true;
  if (rightFooter) rightFooter.hidden = false;
  hidePortalEmbedFallback();
  const baseSrc = getPortalEmbedUrl(config.href);
  const absoluteBase = `${window.location.origin}${baseSrc.startsWith("/") ? baseSrc : `/${baseSrc}`}`;
  const nextSrc = `${absoluteBase}${absoluteBase.includes("?") ? "&" : "?"}_=${Date.now()}`;
  frame.setAttribute("title", config.title);
  frame.removeAttribute("hidden");
  if (frame._portalEmbedTimer) clearTimeout(frame._portalEmbedTimer);
  let loaded = false;
  frame.onload = function onPortalEmbedLoad() {
    const src = String(frame.getAttribute("src") || "");
    if (!src || src === "about:blank") return;
    loaded = true;
    if (frame._portalEmbedTimer) {
      clearTimeout(frame._portalEmbedTimer);
      frame._portalEmbedTimer = null;
    }
    const checkReady = () => {
      if (portalEmbedHasContent(frame)) {
        hidePortalEmbedFallback();
        try {
          const doc = frame.contentDocument;
          const win = frame.contentWindow;
          win?.scrollTo(0, 0);
          doc.documentElement.scrollTop = 0;
          doc.body.scrollTop = 0;
        } catch (_) {
          /* cross-origin or chrome error page */
        }
        return true;
      }
      return false;
    };
    if (checkReady()) return;
    setTimeout(checkReady, 400);
    setTimeout(() => {
      if (!checkReady()) showPortalEmbedFallback(tab, config.href);
    }, 1800);
  };
  frame.setAttribute("src", nextSrc);
  frame._portalEmbedTimer = setTimeout(() => {
    if (!loaded) showPortalEmbedFallback(tab, config.href);
  }, 12000);
  setAuthNotice("", "info");
}

function showLoginFormPanel(tab) {
  const loginSection = document.getElementById("loginFormSection");
  const recoveryLinks = document.getElementById("loginRecoveryLinks");
  const redirectSection = document.getElementById("portalRedirectSection");
  const embedSection = document.getElementById("portalEmbedSection");
  const frame = document.getElementById("portalEmbedFrame");
  const credentialRow = document.getElementById("credentialRow");
  const loginBox = document.getElementById("loginBox");
  const loginFormCard = document.querySelector(".login-form-card");
  const portalExternalRow = document.getElementById("portalExternalRow");
  const rightFooter = document.querySelector(".right-footer, .login-footer");
  const rightFit = document.querySelector(".right-fit");
  const rightInner = document.querySelector(".right-inner");
  if (loginSection) loginSection.hidden = false;
  if (recoveryLinks) recoveryLinks.hidden = false;
  if (redirectSection) redirectSection.hidden = true;
  if (embedSection) embedSection.hidden = true;
  loginBox?.classList.remove("login-box--embed-mode");
  loginFormCard?.classList.remove("login-form-card--embed-mode");
  rightFit?.classList.remove("right-fit--embed-mode");
  rightInner?.classList.remove("right-inner--embed-mode");
  if (portalExternalRow) {
    portalExternalRow.hidden = false;
    portalExternalRow.removeAttribute("aria-hidden");
  }
  if (rightFooter) rightFooter.hidden = false;
  if (frame) {
    if (frame._portalEmbedTimer) clearTimeout(frame._portalEmbedTimer);
    frame.removeAttribute("src");
    frame.onload = null;
  }
  hidePortalEmbedFallback();
  if (credentialRow) credentialRow.hidden = false;
  setAuthNotice("", "info");
  configureOtpMethodButtons(tab, resolveSelectedPortalRole(tab));
}

function switchPortalTab(tab) {
  setActivePortalTab(tab);
  localStorage.removeItem("pendingUsername");
  document.getElementById("otp") && (document.getElementById("otp").value = "");
  if (isRedirectPortalTab(tab)) {
    showPortalEmbedPanel(tab);
    return;
  }
  showLoginFormPanel(tab);
  updateLoginFieldState();
}

function bindPortalTabs() {
  const bindPortalSwitch = (el) => {
    const handler = () => switchPortalTab(el.getAttribute("data-portal-tab") || "teaching-staff");
    bindImisTap(el, handler);
  };
  document.querySelectorAll(".portal-tab[data-portal-tab]").forEach(bindPortalSwitch);
  document.querySelectorAll(".portal-external-section__btn[data-portal-tab], .portal-quick-link[data-portal-tab]").forEach(bindPortalSwitch);
  const portalCategory = document.getElementById("loginPortalCategory");
  if (portalCategory && portalCategory.dataset.bound !== "1" && !portalCategory.hidden) {
    portalCategory.dataset.bound = "1";
    portalCategory.addEventListener("change", () => {
      const tab = portalCategory.value || "teaching-staff";
      switchPortalTab(tab);
      populatePortalRoleOptions(tab);
    });
  }
}

function bindPortalsDropdown() {
  /* Portal selection is via #loginPortalCategory (see bindPortalTabs). */
}

function bindPersonaTiles() {
  document.querySelectorAll(".persona-tile[data-persona]").forEach((btn) => {
    const handler = () => openPersonaGuideModal(btn.getAttribute("data-persona") || "");
    bindImisTap(btn, handler);
  });
}

function openPersonaGuideModal(personaKey = "") {
  const modal = document.getElementById("featureDetailModal");
  const titleEl = document.getElementById("featureDetailModalTitle");
  const bodyEl = document.getElementById("featureDetailModalBody");
  const guide = PERSONA_PORTAL_GUIDES[personaKey];
  if (!modal || !titleEl || !bodyEl || !guide) return;
  titleEl.textContent = guide.title;
  bodyEl.innerHTML = `
    ${guide.html}
    <div class="persona-guide__actions">
      <button type="button" class="otp-btn persona-guide__open" data-persona-open="${personaKey}">Yes — open portal</button>
      <button type="button" class="link-btn" data-feature-modal-close>Not now</button>
    </div>`;
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  bodyEl.querySelector("[data-persona-open]")?.addEventListener("click", () => {
    closeFeatureDetailModal();
    switchPortalTab(guide.portalTab);
    const roleSelect = document.getElementById("loginPortalRole");
    if (roleSelect && guide.portalRole) {
      roleSelect.value = guide.portalRole;
      roleSelect.dispatchEvent(new Event("change"));
    }
    updateLoginFieldState();
    document.getElementById("loginBox")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  modal.querySelector(".feature-modal__close")?.focus({ preventScroll: true });
}

function syncOtpConsoleOption() {
  const tab = getActivePortalTab();
  const role = normalizeRoleValue(
    document.getElementById("loginPortalRole")?.value || resolveSelectedPortalRole(tab) || ""
  );
  const sel = document.getElementById("otpChannel");
  if (!sel) return;
  const consoleOpt = sel.querySelector("option[data-sysdev-only=\"1\"]");
  if (!consoleOpt) return;
  const show = tab === "developer" || role === "SUPER_SYSTEM_DEVELOPER" || role === "SYSTEM_DEVELOPER";
  consoleOpt.hidden = !show;
  if (!show && sel.value === "console") {
    sel.value = "sms_email";
  }
}

function getSelectedOtpChannel() {
  const hidden = document.getElementById("otpChannel");
  if (hidden?.value) return hidden.value;
  return loginAuthConfig?.otp_default_channel || "email";
}

function updateMfaMethodLabel(channel = getSelectedOtpChannel()) {
  const label = document.getElementById("mfaMethodLabel");
  if (!label) return;
  const map = {
    email: "MFA Email",
    sms: "MFA SMS",
    sms_email: "MFA Email & SMS",
    face: "MFA Face Biometric",
    biometric: "MFA Face Biometric",
    console: "MFA Console (dev)"
  };
  label.textContent = map[String(channel || "").toLowerCase()] || "MFA";
}

function otpChannelDestinationLabel(channel) {
  const c = String(channel || "email").toLowerCase();
  if (c === "sms") return "your registered mobile number";
  if (c === "sms_email") return "your registered email and mobile number";
  if (c === "console") return "the server console (development only)";
  return "your registered email";
}

function resolveOtpAutofillCode(data) {
  const host = String(window.location.hostname || "").toLowerCase();
  const isLocalDev = host === "localhost" || host === "127.0.0.1";
  if (!isLocalDev) return null;
  return data?.dev_otp || null;
}

function formatOtpGeneratedNotice(data, opts = {}) {
  const channel = String(data?.otp_channel_used || data?.otp_channel || getSelectedOtpChannel() || "email").toLowerCase();
  const mins = Math.max(1, Math.round(Number(data?.otp_expires_in_seconds || 300) / 60));
  const autofillCode = resolveOtpAutofillCode(data);
  const autofilled = Boolean(opts.autofilled && autofillCode);
  const dest = otpChannelDestinationLabel(channel);

  if (channel === "face" || channel === "biometric") {
    return "Password verified. Tap Verify Face & Start Session, or choose Email/SMS/Both for OTP.";
  }
  if (autofillCode && autofilled) {
    return `OTP generated for local development only. It has been filled in below but is hidden — tap View OTP to reveal it. Valid for ${mins} minutes.`;
  }
  if (channel === "console") {
    return `OTP successfully generated. Check your registered email or SMS and enter the code manually within ${mins} minutes.`;
  }
  const checkHint =
    channel === "sms"
      ? "Check your phone and enter the code manually"
      : channel === "sms_email"
        ? "Check your email and phone, then enter the code manually"
        : "Check your email and enter the code manually";
  return `OTP successfully generated and sent to ${dest}. ${checkHint} within ${mins} minutes.`;
}

function resetOtpFieldMask() {
  const otpEl = document.getElementById("otp");
  const toggleBtn = document.getElementById("otpViewToggle");
  const wrap = document.querySelector(".otp-input-wrap");
  if (otpEl) {
    otpEl.type = "text";
    otpEl.classList.remove("is-autofilled");
  }
  if (wrap) wrap.classList.remove("otp-input-wrap--masked");
  if (toggleBtn) {
    toggleBtn.hidden = true;
    toggleBtn.disabled = true;
    toggleBtn.textContent = "View OTP";
    toggleBtn.setAttribute("aria-label", "Show OTP");
  }
}

function applyOtpAutofill(code) {
  const otpEl = document.getElementById("otp");
  const toggleBtn = document.getElementById("otpViewToggle");
  const wrap = document.querySelector(".otp-input-wrap");
  if (!otpEl || !code) return false;
  otpEl.value = String(code);
  otpEl.type = "password";
  otpEl.classList.add("is-autofilled");
  if (wrap) wrap.classList.add("otp-input-wrap--masked");
  if (toggleBtn) {
    toggleBtn.hidden = false;
    toggleBtn.disabled = false;
    toggleBtn.textContent = "View OTP";
    toggleBtn.setAttribute("aria-label", "Show OTP");
  }
  return true;
}

function bindOtpViewToggle() {
  const otpEl = document.getElementById("otp");
  const toggleBtn = document.getElementById("otpViewToggle");
  if (!otpEl || !toggleBtn || toggleBtn.dataset.bound === "1") return;
  toggleBtn.dataset.bound = "1";
  toggleBtn.addEventListener("click", () => {
    if (otpEl.disabled || toggleBtn.hidden) return;
    const showing = otpEl.type === "text";
    otpEl.type = showing ? "password" : "text";
    toggleBtn.textContent = showing ? "View OTP" : "Hide OTP";
    toggleBtn.setAttribute("aria-label", showing ? "Show OTP" : "Hide OTP");
  });
}

function bindOtpChannelButtons() {
  const buttons = document.querySelectorAll(".otp-btn[data-otp-channel]:not(.otp-btn--console)");
  const hidden = document.getElementById("otpChannel");
  if (!buttons.length || !hidden) return;
  buttons.forEach((btn) => {
    bindImisTap(btn, async () => {
      if (btn.disabled) return;
      const channel = btn.getAttribute("data-otp-channel") || "sms_email";
      hidden.value = channel === "biometric" ? "face" : channel;
      buttons.forEach((b) => b.classList.toggle("is-active", b === btn));
      updateMfaMethodLabel(hidden.value);
      updateLoginFieldState();
    });
  });
}

function isEnterpriseDirectLoginRole(role) {
  return role === "SUPER_SYSTEM_DEVELOPER";
}

function isCrossTenantOversightRole(role) {
  return role === "TSC" || role === "MOD";
}

function getInstitutionCodeValue() {
  return normalizeInstitutionCodeForCompare(document.getElementById("institutionCode")?.value || "");
}

function enforceInstitutionCodeUppercaseInput() {
  const input = document.getElementById("institutionCode");
  if (!input || input.dataset.uppercaseBound === "1") return;
  input.dataset.uppercaseBound = "1";
  input.addEventListener("input", () => {
    const cursor = input.selectionStart;
    const upper = String(input.value || "").toUpperCase();
    if (input.value !== upper) {
      input.value = upper;
      try {
        input.setSelectionRange(cursor, cursor);
      } catch (_) {
        /* ignore */
      }
    }
    updateLoginFieldState();
  });
  input.addEventListener("blur", () => {
    fetchInstitutionRegistry(true).catch(() => {});
  });
}

function normalizeInstitutionCodeForCompare(code = "") {
  return String(code || "").trim().toUpperCase();
}

function normalizeLoginUsername(value = "") {
  return String(value || "").trim().toUpperCase();
}

let institutionRegistryCache = [];
let institutionRegistryPromise = null;
let institutionRegistryFetchedAt = 0;

async function fetchInstitutionRegistry(force = false) {
  const stale = Date.now() - institutionRegistryFetchedAt > 30000;
  if (!force && institutionRegistryCache.length && !stale) return institutionRegistryCache;
  if (!force && institutionRegistryPromise) return institutionRegistryPromise;
  institutionRegistryPromise = fetch("/api/public/online-admission/institutions-summary", {
    credentials: "same-origin"
  })
    .then((response) => (response.ok ? response.json() : { institutions: [] }))
    .then((data) => {
      institutionRegistryCache = Array.isArray(data?.institutions) ? data.institutions : [];
      institutionRegistryFetchedAt = Date.now();
      institutionRegistryPromise = null;
      if (typeof updateLoginFieldState === "function") updateLoginFieldState();
      return institutionRegistryCache;
    })
    .catch(() => {
      institutionRegistryPromise = null;
      return institutionRegistryCache;
    });
  return institutionRegistryPromise;
}

function findInstitutionByCodeInRegistry(codeValue, list = institutionRegistryCache) {
  const norm = normalizeInstitutionCodeForCompare(codeValue);
  if (!norm) return null;
  return (
    list.find((row) => normalizeInstitutionCodeForCompare(row?.institution_code) === norm) || null
  );
}

function institutionCodeMatchesRegistry(codeValue, entry) {
  if (!entry) return false;
  const entered = String(codeValue || "").trim();
  if (!entered) return false;
  return (
    normalizeInstitutionCodeForCompare(entered) ===
    normalizeInstitutionCodeForCompare(entry.institution_code)
  );
}

function evaluateInstitutionLoginFields(showInstitution, selectedPortalRole) {
  if (!showInstitution) {
    return { codeValid: true, matched: null, instOk: true };
  }
  const codeValue = getInstitutionCodeValue();
  const hasCode = Boolean(codeValue) && codeValue.length >= 2;
  const codeEntry = hasCode ? findInstitutionByCodeInRegistry(codeValue) : null;
  if (!selectedPortalRole) {
    return { codeValid: false, matched: codeEntry, instOk: false };
  }
  // Activate username/password once role + institution code are entered; registry match is validated at login.
  const instOk = hasCode;
  return { codeValid: instOk, matched: codeEntry, instOk };
}

function setInstitutionFieldState(input, placeholder, disabled) {
  if (!input || input.tagName !== "INPUT") return;
  input.placeholder = placeholder;
  input.disabled = disabled;
}

function bindPasswordToggle() {
  const passwordEl = document.getElementById("password");
  const toggleBtn = document.getElementById("passwordToggle");
  if (!passwordEl || !toggleBtn || toggleBtn.dataset.bound === "1") return;
  toggleBtn.dataset.bound = "1";
  toggleBtn.addEventListener("click", () => {
    if (passwordEl.disabled) return;
    const showing = passwordEl.type === "text";
    passwordEl.type = showing ? "password" : "text";
    toggleBtn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    toggleBtn.textContent = showing ? "\u{1F441}" : "\u{1F648}";
  });
}

function clearLoginCredentialFieldsOnPageLoad() {
  if (sessionStorage.getItem("imis_login_otp_step") === "1") return;
  localStorage.removeItem("pendingUsername");
  ["institutionCode", "username", "password"].forEach((fieldId) => {
    const el = document.getElementById(fieldId);
    if (el) el.value = "";
  });
}

function bindLoginAntiAutofill() {
  ["institutionCode", "username", "password"].forEach((fieldId) => {
    const el = document.getElementById(fieldId);
    if (!el || el.dataset.antiAutofillBound === "1") return;
    el.dataset.antiAutofillBound = "1";
    el.setAttribute("readonly", "readonly");
    el.addEventListener("focus", () => el.removeAttribute("readonly"), { once: true });
  });
}

function bindCredentialUppercaseFields() {
  ["institutionCode", "username", "forgotPasswordInstitutionCode", "forgotPasswordUsername"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el || el.dataset.upperBound === "1") return;
    el.dataset.upperBound = "1";
    el.addEventListener("input", () => {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      el.value = String(el.value || "").toUpperCase();
      if (typeof start === "number" && typeof end === "number") {
        el.setSelectionRange(start, end);
      }
    });
    el.addEventListener("blur", () => {
      el.value = String(el.value || "").trim().toUpperCase();
    });
  });
}

let credentialVerifyInFlight = false;
let autoVerifyDebounceTimer = null;
let loginGeoHint = null;

const INCORRECT_CREDENTIALS_MESSAGE =
  "Incorrect credentials. Kindly enter the correct details, or consult the Head of Institution or the Software Developer.";

async function probeLoginGeoHint() {
  if (loginGeoHint !== null) return loginGeoHint;
  loginGeoHint = {};
  try {
    if (navigator.geolocation) {
      const pos = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          timeout: 8000,
          maximumAge: 600000,
          enableHighAccuracy: false
        });
      });
      const lat = Number(pos.coords.latitude).toFixed(5);
      const lng = Number(pos.coords.longitude).toFixed(5);
      loginGeoHint = {
        geo_city: `${lat}, ${lng}`,
        geo_country: "GPS",
        location: `${lat}, ${lng}`
      };
    }
  } catch (_) {
    loginGeoHint = {};
  }
  return loginGeoHint;
}

function collectLoginCredentialPayload() {
  const geo = loginGeoHint && typeof loginGeoHint === "object" ? loginGeoHint : {};
  return {
    institution_code: String(document.getElementById("institutionCode")?.value || "").trim().toUpperCase(),
    username: String(document.getElementById("username")?.value || "").trim().toUpperCase(),
    password: String(document.getElementById("password")?.value || "").trim(),
    geo_country: geo.geo_country || undefined,
    geo_city: geo.geo_city || undefined,
    location: geo.location || undefined
  };
}

async function postAuthRequest(path, payload, options = {}) {
  try {
    return await request(path, {
      method: "POST",
      body: JSON.stringify(payload),
      ...options
    });
  } catch (err) {
    const missingEndpoint = /endpoint not found|404/i.test(String(err?.message || ""));
    if (!missingEndpoint) throw err;
    if (path === "/api/auth/verify-credentials") {
      return request("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ ...payload, credentials_only: true }),
        timeoutMs: options.timeoutMs || 2000,
        maxAttempts: 1
      });
    }
    if (path === "/api/auth/request-login-otp") {
      return request("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ ...payload, request_otp_only: true }),
        timeoutMs: options.timeoutMs || 45000,
        maxAttempts: options.maxAttempts || 2
      });
    }
    throw err;
  }
}

function credentialsFormComplete(payload = collectLoginCredentialPayload()) {
  return Boolean(payload.institution_code && payload.username && payload.password);
}

function activateOtpUiAfterCredentialVerify(data = {}, { autofilledOtp = false } = {}) {
  applyFaceLoginFlags(data);
  credentialsVerifiedForOtp = true;
  passwordValidatedForMfa = true;
  const otpSection = document.getElementById("otpSection");
  const otpEl = document.getElementById("otp");
  if (otpSection) {
    otpSection.hidden = false;
    otpSection.classList.remove("section-muted");
  }
  document.querySelectorAll("#otpMethodButtons .otp-btn[data-otp-channel]").forEach((btn) => {
    if (btn.hidden || btn.style.display === "none") return;
    btn.disabled = false;
  });
  const generateBtn = document.getElementById("generateOtpButton");
  const resendBtn = document.getElementById("resendOtpButton");
  if (generateBtn) generateBtn.disabled = false;
  if (resendBtn) resendBtn.disabled = true;
  if (otpEl) {
    otpEl.disabled = true;
    if (!autofilledOtp) {
      otpEl.value = "";
      resetOtpFieldMask();
    }
  }
  updateLoginFieldState();
}

function applyOtpDeliveryResponse(data = {}) {
  const otpEl = document.getElementById("otp");
  const resendBtn = document.getElementById("resendOtpButton");
  const loginOtp = resolveOtpAutofillCode(data);
  if (otpEl) {
    otpEl.disabled = false;
    const didAutofill = Boolean(loginOtp) && applyOtpAutofill(loginOtp);
    if (!didAutofill) {
      resetOtpFieldMask();
      otpEl.value = "";
    }
    if (!data?.face_login_ready) otpEl.focus();
  }
  if (resendBtn) resendBtn.disabled = false;
  setAuthNotice(formatOtpGeneratedNotice(data, { autofilled: Boolean(loginOtp) }), "success");
  updateLoginFieldState();
}

async function verifyCredentials(options = {}) {
  const auto = Boolean(options.auto);
  if (credentialVerifyInFlight) return false;
  const payload = collectLoginCredentialPayload();
  if (!credentialsFormComplete(payload)) {
    if (!auto) setAuthNotice("Institution code, username, and password are required.", "error");
    return false;
  }
  const usernameValidationError = validateUsernameValue(payload.username, "Username", "");
  if (usernameValidationError) {
    if (!auto) setAuthNotice(usernameValidationError, "error");
    return false;
  }

  credentialVerifyInFlight = true;
  const verifyBtn = document.getElementById("verifyCredentialButton");
  if (verifyBtn) verifyBtn.disabled = true;
  setAuthNotice("Verifying credentials…", "info");
  try {
    resetOtpGateState();
    const data = await postAuthRequest("/api/auth/verify-credentials", payload, {
      timeoutMs: 2000,
      maxAttempts: 1
    });
    if (data?.token) {
      finalizeLoginFromAuthResponse(data, payload.password);
      return true;
    }
    localStorage.setItem("pendingUsername", payload.username);
    sessionStorage.setItem("imis_login_otp_step", "1");
    activateOtpUiAfterCredentialVerify(data);
    setAuthNotice(data?.message || "Correct login credentials.", "success");
    if (options.autoGenerateOtp !== false && (auto || options.autoGenerateOtp)) {
      await requestLoginOtp({ silent: true });
    }
    return true;
  } catch (error) {
    resetOtpGateState();
    const incorrect =
      String(error?.error_code || "").toUpperCase() === "INCORRECT_CREDENTIALS" ||
      /incorrect credentials/i.test(String(error?.message || ""));
    const message = incorrect ? INCORRECT_CREDENTIALS_MESSAGE : mapLoginErrorMessage(error);
    setAuthNotice(message, "error");
    return false;
  } finally {
    credentialVerifyInFlight = false;
    updateLoginFieldState();
  }
}

async function requestLoginOtp(options = {}) {
  const payload = collectLoginCredentialPayload();
  if (!credentialsVerifiedForOtp && !options.force) {
    const verified = await verifyCredentials({ auto: false, autoGenerateOtp: false });
    if (!verified) return;
  }
  if (!credentialsFormComplete(payload)) {
    setAuthNotice("Institution code, username, and password are required.", "error");
    return;
  }
  const generateBtn = document.getElementById("generateOtpButton");
  const resendBtn = document.getElementById("resendOtpButton");
  if (generateBtn) generateBtn.disabled = true;
  if (resendBtn) resendBtn.disabled = true;
  if (!options.silent) setAuthNotice("Sending OTP…", "info");
  try {
    const data = await postAuthRequest(
      "/api/auth/request-login-otp",
      {
        ...payload,
        otpChannel: getSelectedOtpChannel()
      },
      {
        timeoutMs: 45000,
        maxAttempts: 2
      }
    );
    if (data?.token) {
      finalizeLoginFromAuthResponse(data, payload.password);
      return;
    }
    localStorage.setItem("pendingUsername", payload.username);
    sessionStorage.setItem("imis_login_otp_step", "1");
    activateOtpUiAfterCredentialVerify(data);
    applyOtpDeliveryResponse(data);
    if (data?.face_login_ready) {
      await verifyFaceLogin();
    }
  } catch (error) {
    setAuthNotice(mapLoginErrorMessage(error), "error");
  } finally {
    updateLoginFieldState();
  }
}

function scheduleAutoCredentialVerify() {
  if (autoVerifyDebounceTimer) clearTimeout(autoVerifyDebounceTimer);
  if (credentialsVerifiedForOtp || credentialVerifyInFlight) return;
  if (!credentialsFormComplete()) return;
  autoVerifyDebounceTimer = setTimeout(() => {
    autoVerifyDebounceTimer = null;
    void verifyCredentials({ auto: true, autoGenerateOtp: true });
  }, 700);
}

function updateLoginFieldState() {
  const institutionCodeInput = document.getElementById("institutionCode");
  const usernameEl = document.getElementById("username");
  const passwordEl = document.getElementById("password");
  const passwordToggle = document.getElementById("passwordToggle");
  const loginButton = document.getElementById("loginButton");
  const verifyBtn = document.getElementById("verifyCredentialButton");
  const generateBtn = document.getElementById("generateOtpButton");
  const resendBtn = document.getElementById("resendOtpButton");
  const otpSection = document.getElementById("otpSection");
  const otpEl = document.getElementById("otp");
  const usesOtp = loginOtpRequired;
  const payload = collectLoginCredentialPayload();
  const formReady = credentialsFormComplete(payload);
  const otpValue = String(otpEl?.value || "").trim();

  if (institutionCodeInput) {
    institutionCodeInput.disabled = false;
    institutionCodeInput.placeholder = "INSTITUTION CODE";
  }
  if (usernameEl) {
    usernameEl.disabled = false;
    usernameEl.placeholder = "USERNAME";
  }
  if (passwordEl) passwordEl.disabled = false;
  if (passwordToggle) passwordToggle.disabled = false;
  if (verifyBtn) verifyBtn.disabled = !formReady || credentialVerifyInFlight;
  if (otpSection) {
    otpSection.hidden = !usesOtp;
    otpSection.classList.toggle("section-muted", !usesOtp || !credentialsVerifiedForOtp);
  }
  if (generateBtn) generateBtn.disabled = !credentialsVerifiedForOtp || credentialVerifyInFlight;
  if (resendBtn) resendBtn.disabled = !credentialsVerifiedForOtp;
  if (loginButton) loginButton.disabled = !credentialsVerifiedForOtp || !otpValue;
  if (otpEl && !credentialsVerifiedForOtp) otpEl.disabled = true;
  document.querySelectorAll("#otpMethodButtons .otp-btn[data-otp-channel]").forEach((btn) => {
    if (btn.hidden || btn.style.display === "none") return;
    btn.disabled = !credentialsVerifiedForOtp;
  });
  configureOtpMethodButtons("teaching-staff", "");
  updateMfaMethodLabel(getSelectedOtpChannel());
}

async function submitLogin() {
  const otpValue = String(document.getElementById("otp")?.value || "").trim();
  if (!credentialsVerifiedForOtp) {
    await verifyCredentials({ auto: false, autoGenerateOtp: false });
    return;
  }
  if (!otpValue) {
    setAuthNotice("Enter the OTP code, then tap Start Session.", "error");
    return;
  }
  await verifyOtp();
}

function showSessionMessageFromQuery() {
  try {
    const params = new URLSearchParams(window.location.search || "");
    const code = String(params.get("session") || "").toLowerCase();
    if (code === "expired") {
      setAuthNotice("Session expired. Please login again.", "error");
    }
  } catch (_) {}
}

function mapLoginErrorMessage(error) {
  const code = String(error?.error_code || "").toUpperCase();
  const remaining = Number(error?.remaining_attempts);
  const attemptsHint =
    Number.isFinite(remaining) && remaining >= 0
      ? ` You have ${remaining} attempt(s) remaining before the account is blocked.`
      : "";
  const map = {
    INCORRECT_CREDENTIALS: INCORRECT_CREDENTIALS_MESSAGE,
    WRONG_PORTAL_ROLE: "Wrong portal role for this account. Choose the correct portal tab and portal role.",
    WRONG_USERNAME:
      `Wrong username. Contact your institution ICT Manager or class teacher for registration and username reset.${attemptsHint}`,
    WRONG_PASSWORD: `Wrong password.${attemptsHint}`,
    WRONG_OTP: `Wrong OTP.${attemptsHint}`,
    WRONG_INSTITUTION_ID:
      "Institution code is incorrect. Enter the exact uppercase code issued at registration (e.g. 044/CS/001).",
    WRONG_INSTITUTION_CODE:
      "Institution code is incorrect. Enter the exact uppercase code issued at registration (e.g. 044/CS/001).",
    FACE_VERIFY_FAILED: `Face verification failed.${attemptsHint}`,
    FACE_LOGIN_SESSION_EXPIRED: "Login session expired. Enter your password and tap Generate OTP again.",
    FACE_LOGIN_UNAVAILABLE: "Face biometric login is not available. Use Email, SMS, or Both.",
    ACCOUNT_LOCKED: error?.message || "Account blocked. Contact Principal/HOI or Super System Developer."
  };
  return map[code] || error?.message || "Login failed. Please confirm your details and try again.";
}

let passwordPolicyConfig = {
  min_length: 6,
  requires_uppercase: true,
  requires_lowercase: true,
  requires_number: true,
  requires_special: true
};

async function loadPasswordPolicyConfig() {
  try {
    let response = await fetch("/api/build-info");
    if (!response.ok) response = await fetch("/api/building-info");
    if (!response.ok) return;
    const data = await response.json();
    if (data?.password_policy && typeof data.password_policy === "object") {
      passwordPolicyConfig = { ...passwordPolicyConfig, ...data.password_policy };
    }
  } catch (_) {
    /* keep defaults */
  }
}

function evaluateRequiredPasswordStrength(password) {
  const value = String(password || "").trim();
  const errors = [];
  const minLength = Number(passwordPolicyConfig.min_length) || 6;
  if (value.length < minLength) {
    errors.push(`must be at least ${minLength} characters`);
  }
  if (passwordPolicyConfig.requires_uppercase !== false && !/[A-Z]/.test(value)) {
    errors.push("must contain at least one uppercase letter");
  }
  if (passwordPolicyConfig.requires_lowercase !== false && !/[a-z]/.test(value)) {
    errors.push("must contain at least one lowercase letter");
  }
  if (passwordPolicyConfig.requires_number !== false && !/\d/.test(value)) {
    errors.push("must contain at least one number");
  }
  if (passwordPolicyConfig.requires_special !== false && !/[^A-Za-z0-9]/.test(value)) {
    errors.push("must contain at least one special character");
  }
  return errors;
}

function formatRequiredPasswordHint() {
  const minLength = Number(passwordPolicyConfig.min_length) || 6;
  return `At least ${minLength} characters with uppercase, lowercase, a number, and a symbol.`;
}

function buildRequiredPasswordChecklist(newPassword, confirmPassword) {
  const value = String(newPassword || "").trim();
  const confirm = String(confirmPassword || "").trim();
  const minLength = Number(passwordPolicyConfig.min_length) || 6;
  const items = [
    {
      ok: value.length >= minLength,
      label: `At least ${minLength} characters`
    },
    {
      ok: !passwordPolicyConfig.requires_uppercase || /[A-Z]/.test(value),
      label: "One uppercase letter (A–Z)"
    },
    {
      ok: !passwordPolicyConfig.requires_lowercase || /[a-z]/.test(value),
      label: "One lowercase letter (a–z)"
    },
    {
      ok: !passwordPolicyConfig.requires_number || /\d/.test(value),
      label: "One number (0–9)"
    },
    {
      ok: !passwordPolicyConfig.requires_special || /[^A-Za-z0-9]/.test(value),
      label: "One special character (!@#$…)"
    },
    {
      ok: Boolean(value && confirm && value === confirm),
      label: "New password and confirmation match"
    }
  ];
  return items;
}

function updateRequiredPasswordChecklist() {
  const newPassword = document.getElementById("requiredPwdNew")?.value || "";
  const confirmPassword = document.getElementById("requiredPwdConfirm")?.value || "";
  const listEl = document.getElementById("requiredPwdChecklist");
  if (!listEl) return;
  const items = buildRequiredPasswordChecklist(newPassword, confirmPassword);
  listEl.innerHTML = items
    .map(
      (item) =>
        `<li class="required-password-gate__check-item${item.ok ? " is-ok" : " is-bad"}">${item.ok ? "✓" : "•"} ${item.label}</li>`
    )
    .join("");
}

function formatRequiredPasswordValidationMessage(newPassword, confirmPassword) {
  const items = buildRequiredPasswordChecklist(newPassword, confirmPassword).filter((item) => !item.ok);
  if (!items.length) return "";
  return `Please fix: ${items.map((item) => item.label).join("; ")}.`;
}

function showRequiredPasswordGateError(message) {
  const errorEl = document.getElementById("requiredPwdError");
  if (errorEl) {
    errorEl.textContent = message;
    errorEl.hidden = false;
    errorEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  setAuthNotice(message, "error");
}

function setRequiredPasswordSubmitBusy(busy) {
  const btn = document.getElementById("requiredPwdSubmit");
  if (!btn) return;
  btn.disabled = Boolean(busy);
  btn.setAttribute("aria-busy", busy ? "true" : "false");
  if (busy) {
    btn.dataset.defaultLabel = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Saving…';
  } else if (btn.dataset.defaultLabel) {
    btn.innerHTML = btn.dataset.defaultLabel;
    delete btn.dataset.defaultLabel;
  }
}

function ensureRequiredPasswordChangeGate() {
  let gate = document.getElementById("requiredPasswordGate");
  if (gate) return gate;
  gate = document.createElement("div");
  gate.id = "requiredPasswordGate";
  gate.className = "required-password-gate";
  gate.innerHTML = `
    <div class="required-password-gate__panel required-password-gate__panel--horizontal" role="dialog" aria-labelledby="requiredPwdTitle" aria-modal="true">
      <header class="required-password-gate__header">
        <span class="required-password-gate__badge">Security</span>
        <h2 id="requiredPwdTitle">Set your permanent password</h2>
        <p class="required-password-gate__lead">You must choose a new password before using IMIS.</p>
      </header>
      <div class="required-password-gate__row">
        <label class="required-password-gate__field required-password-gate__field--readonly" for="requiredPwdUsername">
          <span>Username</span>
          <input id="requiredPwdUsername" type="text" readonly autocomplete="username" />
        </label>
        <label class="required-password-gate__field required-password-gate__field--readonly" for="requiredPwdCurrent">
          <span>Auto system password</span>
          <input id="requiredPwdCurrent" type="password" autocomplete="current-password" readonly />
        </label>
        <label class="required-password-gate__field" for="requiredPwdNew">
          <span>New password</span>
          <input id="requiredPwdNew" type="password" autocomplete="new-password" />
        </label>
        <label class="required-password-gate__field" for="requiredPwdConfirm">
          <span>Confirm new password</span>
          <input id="requiredPwdConfirm" type="password" autocomplete="new-password" />
        </label>
        <button type="button" class="required-password-gate__toggle" id="requiredPwdToggle" aria-pressed="false">Show</button>
      </div>
      <p id="requiredPwdHint" class="required-password-gate__hint">Minimum: 6 characters with uppercase, lowercase, a number, and a symbol (e.g. Demo@2026).</p>
      <ul id="requiredPwdChecklist" class="required-password-gate__checklist" aria-live="polite"></ul>
      <p id="requiredPwdError" class="required-password-gate__error" hidden></p>
      <div class="required-password-gate__actions">
        <button id="requiredPwdSubmit" type="button" class="required-password-gate__submit" title="Save new password">
          <i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Save
        </button>
      </div>
    </div>`;
  document.body.appendChild(gate);
  document.getElementById("requiredPwdSubmit")?.addEventListener("click", submitRequiredPasswordChange);
  ["requiredPwdNew", "requiredPwdConfirm"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", updateRequiredPasswordChecklist);
    document.getElementById(id)?.addEventListener("blur", updateRequiredPasswordChecklist);
  });
  document.getElementById("requiredPwdToggle")?.addEventListener("click", () => {
    const pressed = document.getElementById("requiredPwdToggle")?.getAttribute("aria-pressed") === "true";
    ["requiredPwdCurrent", "requiredPwdNew", "requiredPwdConfirm"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.type = pressed ? "password" : "text";
    });
    const btn = document.getElementById("requiredPwdToggle");
    if (btn) {
      btn.setAttribute("aria-pressed", pressed ? "false" : "true");
      btn.textContent = pressed ? "Show" : "Hide";
    }
  });
  return gate;
}

function showRequiredPasswordChangeGate() {
  const gate = ensureRequiredPasswordChangeGate();
  gate.hidden = false;
  gate.style.display = "flex";
  document.body.style.overflow = "hidden";
  const hintEl = document.getElementById("requiredPwdHint");
  if (hintEl) hintEl.textContent = formatRequiredPasswordHint();
  const usernameField = document.getElementById("requiredPwdUsername");
  const currentField = document.getElementById("requiredPwdCurrent");
  const pendingUser =
    localStorage.getItem("pendingUsername") || document.getElementById("username")?.value?.trim() || "";
  const pendingPwd = sessionStorage.getItem("imis-first-login-password") || document.getElementById("password")?.value || "";
  if (usernameField) usernameField.value = pendingUser;
  if (currentField) {
    if (pendingPwd) {
      currentField.value = pendingPwd;
      currentField.readOnly = true;
      currentField.classList.add("is-autofilled");
    } else {
      currentField.readOnly = false;
      currentField.classList.remove("is-autofilled");
      currentField.placeholder = "Enter your system-generated password";
    }
  }
  const errorEl = document.getElementById("requiredPwdError");
  if (errorEl) {
    errorEl.hidden = true;
    errorEl.textContent = "";
  }
  updateRequiredPasswordChecklist();
  if (!getAuthToken()) {
    showRequiredPasswordGateError("Your login session expired. Sign in again, then set your new password.");
  }
  document.getElementById("requiredPwdNew")?.focus();
}

async function submitRequiredPasswordChange() {
  const currentPassword = String(document.getElementById("requiredPwdCurrent")?.value || "");
  const newPassword = String(document.getElementById("requiredPwdNew")?.value || "").trim();
  const confirmPassword = String(document.getElementById("requiredPwdConfirm")?.value || "").trim();
  const errorEl = document.getElementById("requiredPwdError");
  if (errorEl) {
    errorEl.hidden = true;
    errorEl.textContent = "";
  }
  setAuthNotice("", "info");

  const effectiveCurrent = currentPassword.trim();
  if (!effectiveCurrent || !newPassword || !confirmPassword) {
    showRequiredPasswordGateError("Current password, new password, and confirmation are required.");
    return;
  }
  if (!getAuthToken()) {
    showRequiredPasswordGateError("Your login session expired. Sign in again, then set your new password.");
    return;
  }
  if (newPassword !== confirmPassword) {
    showRequiredPasswordGateError("New password and confirmation do not match.");
    updateRequiredPasswordChecklist();
    return;
  }
  const validationMessage = formatRequiredPasswordValidationMessage(newPassword, confirmPassword);
  if (validationMessage) {
    showRequiredPasswordGateError(validationMessage);
    updateRequiredPasswordChecklist();
    return;
  }
  const strengthErrors = evaluateRequiredPasswordStrength(newPassword);
  if (strengthErrors.length) {
    showRequiredPasswordGateError(`New password ${strengthErrors.join(", ")}.`);
    updateRequiredPasswordChecklist();
    return;
  }
  if (newPassword === effectiveCurrent) {
    showRequiredPasswordGateError("Choose a different password from your current system-generated password.");
    return;
  }

  setRequiredPasswordSubmitBusy(true);
  try {
    const result = await request("/api/auth/change-required-password", {
      method: "POST",
      body: JSON.stringify({
        current_password: effectiveCurrent,
        new_password: newPassword,
        confirm_password: confirmPassword
      })
    });
    if (result?.token) {
      promoteAuthToken(result.token);
    } else {
      promoteAuthToken(getAuthToken());
    }
    sessionStorage.removeItem("imis-first-login-password");
    setAuthNotice(result?.message || "Password updated successfully. Opening your dashboard…", "success");
    document.getElementById("requiredPasswordGate")?.remove();
    document.body.style.overflow = "";
    window.setTimeout(() => {
      window.location.href = "/dashboard.html";
    }, 600);
  } catch (error) {
    let message = error.message || "Password change failed.";
    if (/429|cooldown|retry/i.test(message)) {
      message = "Please wait a few seconds before trying again.";
    } else if (/uppercase|lowercase|special|characters|match/i.test(message)) {
      message = message.replace(/^new_password\s+/i, "New password ");
    }
    showRequiredPasswordGateError(message);
    updateRequiredPasswordChecklist();
  } finally {
    setRequiredPasswordSubmitBusy(false);
  }
}

async function login() {
  const institutionCode = String(document.getElementById("institutionCode")?.value || "").trim().toUpperCase();
  const username = String(document.getElementById("username")?.value || "").trim().toUpperCase();
  const password = String(document.getElementById("password")?.value || "").trim();
  if (password) sessionStorage.setItem("imis-first-login-password", password);
  const otpChannel = getSelectedOtpChannel();

  if (!institutionCode || !username || !password) {
    setAuthNotice("Institution code, username, and password are required.", "error");
    return;
  }
  const usernameValidationError = validateUsernameValue(username, "Username", "");
  if (usernameValidationError) {
    setAuthNotice(usernameValidationError, "error");
    return;
  }

  try {
    resetOtpGateState();
    setAuthNotice("Verifying credentials…", "info");
    const data = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        username,
        password,
        otpChannel,
        institution_code: institutionCode
      }),
      timeoutMs: 90000,
      maxAttempts: 3
    });
    if (data?.token) {
      const requiresPasswordChange = Boolean(
        data.requires_password_change || data.user?.must_change_password
      );
      storeLoginToken(data.token, requiresPasswordChange);
      localStorage.setItem("portal", data.portal_label || data.portal || "");
      if (data.portal_type) localStorage.setItem("portal_type", data.portal_type);
      localStorage.removeItem("pendingUsername");
      if (requiresPasswordChange) {
        setAuthNotice(data.message || "Set a new permanent password to continue.", "info");
        sessionStorage.setItem("imis-first-login-password", password);
        showRequiredPasswordChangeGate();
        return;
      }
      finalizeLoginFromAuthResponse(data, password);
      return;
    }
    if (data?.credentials_verified && (data?.otp_sent || data?.otp_channel_used || data?.otp_expires_in_seconds)) {
      localStorage.setItem("pendingUsername", username);
      sessionStorage.setItem("imis_login_otp_step", "1");
      applyFaceLoginFlags(data);
      const otpSection = document.getElementById("otpSection");
      const otpEl = document.getElementById("otp");
      const verifyBtn = document.getElementById("verifyButton");
      const resendBtn = document.getElementById("resendOtpButton");
      const loginOtp = resolveOtpAutofillCode(data);
      if (otpSection) otpSection.hidden = false;
      otpSection?.classList.remove("section-muted");
      if (otpEl) {
        otpEl.disabled = false;
        const didAutofill = Boolean(loginOtp) && applyOtpAutofill(loginOtp);
        if (!didAutofill) {
          resetOtpFieldMask();
          otpEl.value = "";
        }
        if (!data?.face_login_ready) otpEl.focus();
      }
      if (verifyBtn) verifyBtn.disabled = false;
      if (resendBtn) resendBtn.disabled = false;
      const generateBtn = document.getElementById("generateOtpButton");
      if (generateBtn) generateBtn.disabled = true;
      setAuthNotice(formatOtpGeneratedNotice(data, { autofilled: Boolean(loginOtp) }), "success");
      updateLoginFieldState();
      if (data?.face_login_ready) {
        await verifyFaceLogin();
      }
      return;
    }
    setAuthNotice(data?.message || "Login failed. Please confirm your details and try again.", "error");
  } catch (error) {
    resetOtpGateState();
    updateLoginFieldState();
    setAuthNotice(mapLoginErrorMessage(error), "error");
  }
}

function finalizeLoginFromAuthResponse(data, password = "") {
  const requiresPasswordChange = Boolean(
    data.requires_password_change || data.user?.must_change_password
  );
  if (data?.token) {
    storeLoginToken(data.token, requiresPasswordChange);
  }
  localStorage.setItem("portal", data.portal_label || data.portal || "");
  if (data.portal_type) localStorage.setItem("portal_type", data.portal_type);
  localStorage.removeItem("pendingUsername");
  resetFaceLoginState();
  if (requiresPasswordChange) {
    setAuthNotice(data.message || "Set a new permanent password to continue.", "info");
    if (password) sessionStorage.setItem("imis-first-login-password", password);
    showRequiredPasswordChangeGate();
    return;
  }
  const goDashboard = () => {
    if (window.IMIS_INSTALL_APP?.showLoginInstallPrompt && sessionStorage.getItem("imisInstallPromptDismissed") !== "1") {
      sessionStorage.setItem("imisShowInstallAfterLogin", "1");
    }
    window.location.href = "/dashboard.html";
  };
  goDashboard();
}

async function verifyFaceLogin() {
  const username = normalizeLoginUsername(
    localStorage.getItem("pendingUsername") || document.getElementById("username")?.value || ""
  );
  if (!username) {
    setAuthNotice("Enter username and password, then tap Generate OTP first.", "error");
    return;
  }
  if (!passwordValidatedForMfa || !faceLoginAvailable) {
    setAuthNotice("Face biometric is not available for this account. Use Email, SMS, or Both.", "error");
    return;
  }
  const camera = global.IMIS_BIOMETRIC_CAMERA;
  if (!camera?.openCaptureSession) {
    setAuthNotice("Face login requires camera support. Use OTP instead.", "error");
    return;
  }
  setAuthNotice("Opening camera for face verification…", "info");
  try {
    await new Promise((resolve, reject) => {
      camera.openCaptureSession({
        title: "Face Login Verification",
        onCapture: async (analysis) => {
          try {
            const data = await request("/api/auth/verify-face-login", {
              method: "POST",
              body: JSON.stringify({
                username,
                embedding: analysis.embedding,
                liveness_score: analysis.liveness_score,
                quality_score: analysis.quality_score,
                institution_code: normalizeInstitutionCodeForCompare(getInstitutionCodeValue())
              }),
              timeoutMs: 45000
            });
            const password = document.getElementById("password")?.value || "";
            finalizeLoginFromAuthResponse(data, password);
            resolve();
          } catch (err) {
            reject(err);
          }
        }
      });
    });
  } catch (error) {
    setAuthNotice(mapLoginErrorMessage(error), "error");
  }
}

async function verifyOtp() {
  const otp = document.getElementById("otp").value.trim();
  const username = normalizeLoginUsername(
    localStorage.getItem("pendingUsername") || document.getElementById("username")?.value || ""
  );

  if (!username || !otp) {
    alert("Username and OTP are required.");
    return;
  }

  try {
    const data = await request("/api/auth/verify-otp", {
      method: "POST",
      body: JSON.stringify({ username, otp }),
      timeoutMs: 90000,
      maxAttempts: 3
    });
    finalizeLoginFromAuthResponse(data, document.getElementById("password")?.value || "");
    const resendCtrl = document.getElementById("resendOtpButton");
    if (resendCtrl) resendCtrl.disabled = true;
  } catch (error) {
    setAuthNotice(mapLoginErrorMessage(error), "error");
  }
}

function collectForgotPasswordInputs() {
  const institution_code = normalizeInstitutionCodeForCompare(
    document.getElementById("forgotPasswordInstitutionCode")?.value || ""
  );
  const username = normalizeLoginUsername(document.getElementById("forgotPasswordUsername")?.value || "");
  const email = document.getElementById("forgotPasswordEmail")?.value.trim();
  const phone = document.getElementById("forgotPasswordPhone")?.value.trim();
  const otp = document.getElementById("forgotPasswordOtp")?.value.trim();
  const new_password = document.getElementById("forgotPasswordNewPassword")?.value;
  const confirm_new_password = document.getElementById("forgotPasswordConfirmNewPassword")?.value;
  const otp_channel = getForgotPasswordOtpChannel();
  const contact_method =
    otp_channel === "sms" ? "phone" : otp_channel === "sms_email" ? "email" : "email";
  return {
    institution_code,
    username,
    email,
    phone,
    otp,
    new_password,
    confirm_new_password,
    otp_channel,
    contact_method
  };
}

function getForgotPasswordOtpChannel() {
  const active = document.querySelector("#forgotPasswordMethodButtons .otp-btn.is-active");
  const channel = active?.getAttribute("data-fp-channel") || "email";
  if (channel === "biometric") return "email";
  return channel;
}

function syncForgotPasswordContactFields() {
  const emailWrap = document.getElementById("forgotPasswordEmailWrap");
  const phoneWrap = document.getElementById("forgotPasswordPhoneWrap");
  if (emailWrap) emailWrap.hidden = false;
  if (phoneWrap) phoneWrap.hidden = false;
}

function setForgotPasswordFieldError(message) {
  const el = document.getElementById("forgotPasswordFieldError");
  if (!el) return;
  const text = String(message || "").trim();
  el.textContent = text;
  el.hidden = !text;
  el.className = text ? "forgot-password-field-error is-visible" : "forgot-password-field-error";
}

function forgotPasswordDeliveryLabel(channel) {
  if (channel === "sms") return "mobile number";
  if (channel === "sms_email") return "email and mobile";
  return "email";
}

function bindForgotPasswordPasswordToggles() {
  document.querySelectorAll(".auth-password-toggle[data-toggle-for]").forEach((btn) => {
    if (btn.dataset.boundToggle) return;
    btn.dataset.boundToggle = "1";
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.getAttribute("data-toggle-for") || "");
      if (!input) return;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.textContent = show ? "Hide" : "Show";
      btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
    });
  });
}
bindForgotPasswordPasswordToggles();

function resetAuthRecoveryState() {
  setAuthNotice("", "info");
  setForgotPasswordFieldError("");
  [
    "forgotPasswordInstitutionCode",
    "forgotPasswordUsername",
    "forgotPasswordEmail",
    "forgotPasswordPhone",
    "forgotPasswordOtp",
    "forgotPasswordNewPassword",
    "forgotPasswordConfirmNewPassword",
    "hoiUnblockInstitutionCode",
    "hoiUnblockPhone",
    "hoiUnblockEmail",
    "hoiUnblockOtp",
    "hoiUnblockNewPassword",
    "hoiUnblockConfirmPassword"
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.hasAttribute("readonly")) return;
    el.value = "";
  });
  document.querySelectorAll("#forgotPasswordMethodButtons .otp-btn").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-fp-channel") === "email");
  });
  syncForgotPasswordContactFields();
}

async function requestForgotPasswordOtp() {
  const { institution_code, username, email, phone, otp_channel, contact_method } = collectForgotPasswordInputs();
  setForgotPasswordFieldError("");
  if (!institution_code) {
    setForgotPasswordFieldError("Institution code is required.");
    setAuthNotice("Institution code is required.", "error");
    return;
  }
  if (!username) {
    setForgotPasswordFieldError("Username is required.");
    setAuthNotice("Username is required.", "error");
    return;
  }
  if (!email) {
    setForgotPasswordFieldError("Enter your registered email address.");
    setAuthNotice("Enter your registered email address.", "error");
    return;
  }
  if (!phone) {
    setForgotPasswordFieldError("Enter your registered mobile number.");
    setAuthNotice("Enter your registered mobile number.", "error");
    return;
  }

  try {
    const data = await request("/api/public/forgot-password", {
      method: "POST",
      body: JSON.stringify({
        institution_code,
        username,
        email,
        phone,
        contact_method,
        otp_channel
      })
    });
    setAuthNotice(data.message || "OTP successfully generated.", "success");
  } catch (error) {
    setForgotPasswordFieldError(error.message || "Could not generate OTP.");
    setAuthNotice(error.message, "error");
    const fieldIdMap = {
      institution_code: "forgotPasswordInstitutionCode",
      username: "forgotPasswordUsername",
      email: "forgotPasswordEmail",
      phone: "forgotPasswordPhone"
    };
    const fieldId = fieldIdMap[error.field];
    if (fieldId) document.getElementById(fieldId)?.focus();
  }
}

async function resetPassword() {
  const {
    institution_code,
    username,
    email,
    phone,
    otp,
    new_password,
    confirm_new_password,
    otp_channel,
    contact_method
  } = collectForgotPasswordInputs();
  setForgotPasswordFieldError("");
  if (!institution_code || !username) {
    setForgotPasswordFieldError("Institution code and username are required.");
    setAuthNotice("Institution code and username are required.", "error");
    return;
  }
  if (!otp || !new_password) {
    setForgotPasswordFieldError("Enter the OTP code and your new password.");
    setAuthNotice("Enter OTP code and new password to complete reset.", "error");
    return;
  }
  if (String(otp).replace(/\D/g, "").length < 6) {
    setForgotPasswordFieldError("OTP must be at least 6 digits.");
    setAuthNotice("OTP must be at least 6 digits.", "error");
    return;
  }
  if (!confirm_new_password) {
    setForgotPasswordFieldError("Confirm your new password in the field provided.");
    setAuthNotice("Confirm your new password to continue.", "error");
    return;
  }
  if (new_password !== confirm_new_password) {
    setForgotPasswordFieldError("New password and confirm new password do not match. Check both fields.");
    setAuthNotice("New password and confirm new password must match.", "error");
    return;
  }
  try {
    const data = await request("/api/public/forgot-password", {
      method: "POST",
      body: JSON.stringify({
        institution_code,
        username,
        email: email || undefined,
        phone: phone || undefined,
        contact_method,
        otp_channel,
        otp,
        new_password
      })
    });
    setAuthNotice(data.message || "Password reset successful. Returning to login…", "success");
    setTimeout(() => {
      resetAuthRecoveryState();
      document.querySelector('[data-auth-panel="loginFormSection"]')?.click();
    }, 1400);
  } catch (error) {
    setForgotPasswordFieldError(error.message || "Password reset failed.");
    setAuthNotice(error.message, "error");
  }
}

const FEATURE_DETAILS = {
  secure: {
    title: "Secure & Compliant",
    html: `
      <p>Built in compliance with Kenya Basic Education Regulations, MoE directives, and CBC/CBE frameworks — THE-IMIS helps your institution meet national governance expectations.</p>
      <p>Role-based access, audit trails, and OTP-backed authentication support accountability during BOM reviews, TSC inspections, and county quality assurance visits.</p>
      <p>Every privileged action is logged so Principals and ICT Managers can trace who changed what, when, and from which portal role.</p>
    `
  },
  analytics: {
    title: "Performance Analytics",
    html: `
      <p>Track CBC/CBE performance across grades, strands, and learning areas with dashboards built for Kenyan basic learning institutions.</p>
      <p>Principals and HoDs can monitor learner progression, staff workload, fee collection, and examination outcomes from one consolidated view.</p>
    `
  },
  reporting: {
    title: "Real-time Reporting",
    html: `
      <p>Live operational visibility shows system health, active sessions, and security events so ICT Managers can respond before users are affected.</p>
      <p>Monitor OTP delivery, login attempts, and module usage across your institution without waiting for end-of-day reports.</p>
    `
  },
  management: {
    title: "Institution Management",
    html: `
      <p>Manage the complete school lifecycle — admissions, learner registers, examinations, HR, finance, procurement, and welfare — within a single tenant.</p>
      <p>Each institution operates in strict isolation while sharing a common platform architecture aligned to Kenyan basic education workflows.</p>
    `
  },
  mfa: {
    title: "Multi-Mode 2FA Authentication",
    html: `
      <p>OTP via email, SMS, or both — with optional biometric verification configured per institution by the ICT Manager.</p>
      <p>Every privileged action is logged so Principals and ICT Managers can trace who changed what, when, and from which portal role.</p>
    `
  },
  support: {
    title: "24/7 System Support",
    html: `
      <p>Round-the-clock platform support for institutions nationwide via email, phone, and WhatsApp.</p>
      <p>Contact support@theimis.co.ke or +254 726 757 787 for onboarding, training, and incident escalation.</p>
    `
  }
};

let activeFeatureKey = null;

function openFeatureDetailModal(featureKey) {
  const modal = document.getElementById("featureDetailModal");
  const titleEl = document.getElementById("featureDetailModalTitle");
  const bodyEl = document.getElementById("featureDetailModalBody");
  const config = FEATURE_DETAILS[featureKey];
  if (!modal || !titleEl || !bodyEl || !config) return;

  if (activeFeatureKey === featureKey && !modal.hidden) {
    closeFeatureDetailModal();
    return;
  }

  activeFeatureKey = featureKey;
  document.querySelectorAll(".feature-card[data-feature-key]").forEach((card) => {
    card.classList.toggle("is-active", card.getAttribute("data-feature-key") === featureKey);
  });

  titleEl.textContent = config.title;
  bodyEl.innerHTML = config.html;
  modal.hidden = false;
  document.body.style.overflow = "hidden";

  const onKeyDown = (ev) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      closeFeatureDetailModal();
    }
  };
  if (modal._featureModalCleanup) modal._featureModalCleanup();
  modal.addEventListener("keydown", onKeyDown);
  modal._featureModalCleanup = () => modal.removeEventListener("keydown", onKeyDown);
  modal.querySelector(".feature-modal__close")?.focus({ preventScroll: true });
}

function closeFeatureDetailModal() {
  const modal = document.getElementById("featureDetailModal");
  if (!modal || modal.hidden) return;
  if (modal._featureModalCleanup) {
    modal._featureModalCleanup();
    modal._featureModalCleanup = null;
  }
  modal.hidden = true;
  document.body.style.overflow = "";
  activeFeatureKey = null;
  document.querySelectorAll(".feature-card.is-active").forEach((card) => card.classList.remove("is-active"));
}

function bindFeatureCards() {
  document.querySelectorAll(".feature-card[data-feature-key]").forEach((card) => {
    card.addEventListener("click", () => {
      openFeatureDetailModal(card.getAttribute("data-feature-key"));
    });
  });
  document.getElementById("featureDetailModal")?.addEventListener("click", (ev) => {
    if (ev.target?.closest("[data-feature-modal-close]")) closeFeatureDetailModal();
  });
}

function bindAuthSectionLinks() {
  const loginFormSection = document.getElementById("loginFormSection");
  const loginCard = document.querySelector(".auth-card--compact");
  document.querySelectorAll("[data-auth-panel], .auth-link-btn[data-target]").forEach((button) => {
    const handler = () => {
      const targetId = button.getAttribute("data-auth-panel") || button.getAttribute("data-target");
      if (!targetId) return;
      const isRecovery =
        targetId === "forgotPasswordPanel" ||
        targetId === "forgotUsernamePanel" ||
        targetId === "hoiUnblockPanel";
      const isLogin = targetId === "loginFormSection";
      if (isRecovery) {
        setAuthNotice("", "info");
      }
      document.querySelectorAll("[data-auth-panel], .auth-link-btn[data-target]").forEach((btn) => {
        btn.classList.toggle(
          "active",
          (btn.getAttribute("data-auth-panel") || btn.getAttribute("data-target")) === targetId
        );
      });
      const recoveryLinks = document.getElementById("loginRecoveryLinks");
      if (loginFormSection) {
        loginFormSection.hidden = isRecovery;
      }
      if (recoveryLinks) recoveryLinks.hidden = isRecovery;
      loginCard?.classList.toggle("auth-card--recovery-mode", isRecovery);
      document.querySelectorAll(".auth-panel, .auth-section").forEach((section) => {
        if (section.id === targetId) {
          section.hidden = false;
        } else if (section.id !== "loginFormSection") {
          section.hidden = true;
        }
      });
      if (isLogin && loginFormSection) {
        loginFormSection.hidden = false;
        if (recoveryLinks) recoveryLinks.hidden = false;
        document.querySelectorAll(".auth-panel").forEach((section) => {
          section.hidden = true;
        });
        resetAuthRecoveryState();
      }
      if (targetId === "forgotPasswordPanel") {
        syncForgotPasswordContactFields();
        document.getElementById("forgotPasswordPanel")?.scrollIntoView({ block: "start", behavior: "smooth" });
      }
    };
    bindImisTap(button, handler);
  });
}

function initializeAuthPanels() {
  document.querySelectorAll(".auth-panel").forEach((section) => {
    section.hidden = true;
  });
  document.querySelectorAll("[data-auth-panel], .auth-link-btn[data-target]").forEach((button) => {
    button.classList.remove("active");
  });
}

const INDEX_PAGE_DETAILS = {
  about: {
    title: "About IMIS",
    path: "/about.html",
    html: `
      <p>The <strong>Integrated Management Information System (IMIS)</strong> for basic learning institutions combines governance,
      learner registers, examinations, staffing, finance, procurement, welfare, messaging, security logging, and policy libraries
      behind one authenticated, multi-tenant surface.</p>
      <h3>What IMIS delivers</h3>
      <ul>
        <li>Dedicated portals (System Developer, Ministry/TSC oversight, institution heads, teachers, support teams, BOM, service providers, parents/guardians, and learners).</li>
        <li>Strict tenancy — institutions stay isolated unless a role explicitly has cross-cutting authority.</li>
        <li>CBC/CBE-aligned records, OTP-backed sign-in paths, hashed credentials, recycle-bin oversight, and auditable privileged actions.</li>
        <li>Configurable branding (hero imagery, stamps) suited to rollout on Hostinger VPS with SSL and managed OTP providers.</li>
      </ul>
      <h3>Developed by</h3>
      <p><strong>Barrister Digital Solutions Limited</strong> — contact: +254725757767 · support@theimis.com</p>
    `
  },
  contact: {
    title: "Contact",
    path: "/contact.html",
    html: `
      <p>For implementation, training, or hosting support, use the channels below. Include your institution name and code where applicable.</p>
      <h3>Primary contact</h3>
      <ul>
        <li>Phone: <strong>+254725757767</strong></li>
        <li>Email: <strong>mwendeguenterpriseltd@gmail.com</strong></li>
      </ul>
      <h3>Response expectations</h3>
      <p>For production incidents, escalate through your Head of Institution first; the System Developer retains platform-wide oversight for security and tenancy issues.</p>
    `
  },
  privacy: {
    title: "Privacy Policy",
    path: "/privacy.html",
    html: `
      <p>IMIS processes institutional and personal data strictly for education administration, compliance, and agreed service delivery.</p>
      <h3>Key practices</h3>
      <ul>
        <li>Authentication events and OTP flows are logged for security; access is limited by role.</li>
        <li>Personal data is segmented by institution tenant so each school only sees its authorised scope.</li>
        <li>Retention for deleted records follows the platform recycle-bin policy (extended supervisory retention for authorised roles).</li>
      </ul>
      <p>For the full legal text, open the complete policy in a new tab.</p>
    `
  },
  terms: {
    title: "Terms of Service",
    path: "/terms.html",
    html: `
      <p>Use of IMIS is governed by your institution&apos;s licence or agreement with the platform operator.</p>
      <h3>Acceptable use</h3>
      <ul>
        <li>Use accounts only for authorised education and administration purposes.</li>
        <li>Do not share OTPs or credentials; report suspected compromise immediately.</li>
        <li>Respect Kenyan education regulations and institutional policies when entering data.</li>
      </ul>
    `
  },
  compliance: {
    title: "Compliance",
    path: "/compliance.html",
    html: `
      <p>IMIS is engineered to align with <strong>Kenya Basic Education Regulations, 2015</strong> and related ICT guidance for learner registers and oversight.</p>
      <h3>Operational readiness</h3>
      <ul>
        <li>Configurable registers for learners, staff, BOM, and service providers.</li>
        <li>Audit logs for authentication and privileged actions visible to authorised roles.</li>
        <li>Document workflows for procurement, policies, and institution-specific agreements.</li>
      </ul>
    `
  },
  support: {
    title: "Support",
    path: "/support.html",
    html: `
      <p>Operational support covers account access, onboarding, integrations, and best practices for CBC/CBE data capture.</p>
      <h3>Before opening a ticket</h3>
      <ul>
        <li>Confirm browser cache is refreshed and you are using a supported Chromium or Firefox-class browser.</li>
        <li>Verify OTP email/SMS settings with your administrator if codes do not arrive.</li>
      </ul>
    `
  },
  "support-compliance": {
    title: "Support &amp; Compliance",
    path: "/support-compliance.html",
    html: `
      <p>Combined reference for statutory alignment and escalation paths within IMIS deployments.</p>
      <ul>
        <li>Institution Heads coordinate day-to-day user access; System Developer retains tenancy and security sovereignty.</li>
        <li>Accessibility and security disclosures are maintained as separate public artefacts for transparency.</li>
      </ul>
    `
  },
  cookies: {
    title: "Cookie Notice",
    path: "/cookies.html",
    html: `
      <p>IMIS may use strictly necessary cookies and local storage tokens (for example session and build stamps) needed for secure login and UI stability.</p>
      <p>Analytics cookies, if introduced, would be disclosed in your deployment&apos;s configuration and institutional agreement.</p>
    `
  },
  security: {
    title: "Security",
    path: "/security.html",
    html: `
      <p>Layers include bcrypt password hashing, JWT sessions after OTP verification (where enabled), brute-force cooldowns,
      institution suspension hooks, CSP-friendly static delivery, HTTPS termination guidance, structured audit sinks, and granular roles.</p>
      <p>Deployments should advertise <strong>/.well-known/security.txt</strong> for coordinated disclosures and operational contacts.</p>
      <ul>
        <li>Rotate SMTP/SMS/API secrets via your VPS .env — never bake them into the UI bundle.</li>
        <li>Review <code>/api/health/messaging</code> when OTP feels slow — it summarizes provider readiness flags.</li>
      </ul>
    `
  },
  humans: {
    title: "Humans.txt",
    path: "/humans.txt",
    html: `
      <p>A plain-text index of the team and technology stack powering IMIS.</p>
      <pre style="white-space:pre-wrap;font-size:12px;background:#fff;border-radius:8px;padding:12px;border:1px solid #dce6ef;">/* TEAM */
Organization: Barrister Digital Solutions Limited
Product: INTEGRATED MANAGEMENT INFORMATION SYSTEM (IMIS)
Contact: mwendeguenterpriseltd@gmail.com
Phone: +254725757767

/* SITE */
Standards: HTML5, CSS3, JavaScript, Node.js, Express, MySQL
Security: /security.txt and /.well-known/security.txt</pre>
      <p><a href="/humans.txt" target="_blank" rel="noopener">View raw humans.txt</a></p>
    `
  },
  llms: {
    title: "LLMs.txt",
    path: "/llms.txt",
    html: `
      <p>Machine-oriented summary of public documentation URLs for assistants and tooling.</p>
      <pre style="white-space:pre-wrap;font-size:11px;background:#fff;border-radius:8px;padding:12px;border:1px solid #dce6ef;">Primary public URLs include /about.html, /contact.html, policies, accessibility, cookies, security, status, sitemap.xml, robots.txt, and site.webmanifest.</pre>
      <p><a href="/llms.txt" target="_blank" rel="noopener">View raw llms.txt</a></p>
    `
  },
  status: {
    title: "Service Status",
    path: "/status.html",
    html: `
      <p>Operational status for hosted IMIS deployments. Use this page during maintenance windows or incident communication.</p>
      <ul>
        <li>Healthy: API heartbeat at <code>/api/health</code> responds with service acknowledgement.</li>
        <li>Degraded: database or SMTP/SMS relays may delay OTP—check delivery logs.</li>
      </ul>
    `
  },
  accessibility: {
    title: "Accessibility Statement",
    path: "/accessibility.html",
    html: `
      <p>IMIS aims for perceptible contrast, scalable typography, meaningful focus order on forms (including OTP steps), and coherent labels on interactive controls.</p>
      <h3>Continuing improvement</h3>
      <ul>
        <li>Report accessibility barriers to your administrator with screenshots and browser version.</li>
        <li>Keyboard users: use Tab/Shift+Tab through role selection, credential fields, and recovery panels.</li>
      </ul>
    `
  }
};

function attachModalEscapeHandler(container, handler) {
  container.addEventListener("keydown", handler);
  const focusables = container.querySelectorAll(
    'a[href]:not([hidden]), button:not([disabled]):not([hidden]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
  );
  const list = [...focusables].filter((el) => el.offsetParent !== null);
  if (list.length) list[0].focus({ preventScroll: true });
  return () => container.removeEventListener("keydown", handler);
}

function openIndexLegalModal(pageKey) {
  const modal = document.getElementById("indexPageModal");
  const titleEl = document.getElementById("indexPageModalTitle");
  const bodyEl = document.getElementById("indexPageModalBody");
  const linkEl = document.getElementById("indexPageModalOpenNew");
  const config = INDEX_PAGE_DETAILS[pageKey];
  if (!modal || !titleEl || !bodyEl || !linkEl || !config) return;

  titleEl.textContent = config.title;
  bodyEl.innerHTML = config.html;
  linkEl.href = config.path;
  modal.hidden = false;
  document.body.style.overflow = "hidden";

  const modalPanel = modal.querySelector(".index-modal__panel");

  const onKeyDown = (ev) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      closeIndexLegalModal();
      return;
    }
    if (ev.key !== "Tab" || !modalPanel) return;
    const seq = [...modalPanel.querySelectorAll(
      'a[href]:not([hidden]), button:not([disabled]):not([hidden]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
    )].filter((el) => el.offsetParent !== null);
    if (seq.length <= 1) return;
    const first = seq[0];
    const last = seq[seq.length - 1];
    if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    } else if (ev.shiftKey && document.activeElement === first) {
      ev.preventDefault();
      last.focus();
    }
  };

  if (modal._indexModalCleanup) modal._indexModalCleanup();
  modal._indexModalCleanup = attachModalEscapeHandler(modal, onKeyDown);
}

function closeIndexLegalModal() {
  const modal = document.getElementById("indexPageModal");
  if (!modal || modal.hidden) return;
  if (modal._indexModalCleanup) {
    modal._indexModalCleanup();
    modal._indexModalCleanup = null;
  }
  modal.hidden = true;
  document.body.style.overflow = "";
}

function bindIndexLegalFooters() {
  document.querySelectorAll(".legal-link-btn[data-index-page]").forEach((btn) =>
    btn.addEventListener("click", () => {
      openIndexLegalModal(btn.getAttribute("data-index-page"));
    })
  );

  document.getElementById("indexPageModal")?.addEventListener("click", (ev) => {
    if (ev.target?.closest("[data-index-modal-close]")) closeIndexLegalModal();
  });
}

function handleCredentialFieldChange() {
  if (credentialsVerifiedForOtp || localStorage.getItem("pendingUsername")) {
    resetOtpGateState();
  }
  void fetchInstitutionRegistry();
  scheduleAutoCredentialVerify();
  updateLoginFieldState();
}

document.getElementById("loginPortalRole")?.addEventListener("change", handleCredentialFieldChange);
document.getElementById("institutionCode")?.addEventListener("change", handleCredentialFieldChange);
document.getElementById("institutionCode")?.addEventListener("input", handleCredentialFieldChange);
document.getElementById("username")?.addEventListener("input", handleCredentialFieldChange);
document.getElementById("password")?.addEventListener("input", handleCredentialFieldChange);
document.getElementById("otp")?.addEventListener("input", () => {
  updateLoginFieldState();
});
document.getElementById("password")?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    void verifyCredentials({ auto: false, autoGenerateOtp: true });
  }
});
bindPortalTabs();
bindPortalsDropdown();
document.getElementById("portalEmbedBackBtn")?.addEventListener("click", () => {
  setAuthNotice("", "info");
  switchPortalTab("teaching-staff");
});
window.addEventListener("message", (event) => {
  if (event?.data?.type === "imis-portal-home") {
    setAuthNotice("", "info");
    switchPortalTab("teaching-staff");
  }
  if (event?.data?.type === "imis-portal-ready") {
    hidePortalEmbedFallback();
  }
});
bindPersonaTiles();
switchPortalTab(getActivePortalTab());
initializeAuthPanels();
bindAuthSectionLinks();
bindOtpChannelButtons();
["username", "password", "institutionCode"].forEach((fieldId) => {
  document.getElementById(fieldId)?.addEventListener("input", () => {
    if (localStorage.getItem("pendingUsername")) return;
    resetFaceLoginState();
    updateLoginFieldState();
  });
});
bindPasswordToggle();
clearLoginCredentialFieldsOnPageLoad();
bindLoginAntiAutofill();
bindCredentialUppercaseFields();
updateLoginFieldState();
bindFeatureCards();
bindIndexLegalFooters();
loadPublicHeroImage();
loadBuildStampLogin();
void probeLoginGeoHint();
void ensureCsrfTokenPublic().catch(() => {});
loadPasswordPolicyConfig();
void loadLoginAuthConfig().then(() => updateLoginFieldState());
enforceInstitutionCodeUppercaseInput();
void fetchInstitutionRegistry(true);
if (window.IMIS_POLL) {
  window.IMIS_POLL.setInterval("login-institution-registry", () => {
    void fetchInstitutionRegistry(true);
  }, 60000, { serverPoll: true });
} else {
  window.setInterval(() => {
    if (document.hidden) return;
    void fetchInstitutionRegistry(true);
  }, 60000);
}
updateLoginFieldState();
showSessionMessageFromQuery();

(async () => {
  await loadPasswordPolicyConfig();
  const params = new URLSearchParams(window.location.search);
  const legacyToken = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  if (params.get("password_change") === "required" && legacyToken && !sessionStorage.getItem(AUTH_TOKEN_PENDING_KEY)) {
    setPendingAuthToken(legacyToken);
  }
  if (!getAuthToken()) return;
  if (!params.get("password_change")) return;
  try {
    const me = await request("/api/auth/me");
    if (me?.must_change_password || me?.requires_password_change) {
      showRequiredPasswordChangeGate();
    } else if (params.get("password_change") === "required") {
      promoteAuthToken(getAuthToken());
      window.location.replace("/dashboard.html");
    }
  } catch (_) {
    /* ignore */
  }
})();

document.getElementById("generateOtpButton")?.addEventListener("click", () => requestLoginOtp());
document.getElementById("verifyButton")?.addEventListener("click", verifyOtp);
document.getElementById("resendOtpButton")?.addEventListener("click", () => requestLoginOtp());
document.getElementById("verifyCredentialButton")?.addEventListener("click", () =>
  verifyCredentials({ auto: false, autoGenerateOtp: true })
);

(function bindLoginTouchTargets() {
  bindImisTap(document.getElementById("loginButton"), submitLogin);
  bindImisTap(document.getElementById("generateOtpButton"), () => requestLoginOtp());
  bindImisTap(document.getElementById("resendOtpButton"), () => requestLoginOtp());
  bindImisTap(document.getElementById("verifyCredentialButton"), () =>
    verifyCredentials({ auto: false, autoGenerateOtp: true })
  );
})();
document.getElementById("forgotPasswordSendOtpButton")?.addEventListener("click", requestForgotPasswordOtp);
document.getElementById("forgotPasswordButton")?.addEventListener("click", resetPassword);
document.querySelectorAll("#forgotPasswordMethodButtons .otp-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.disabled) return;
    document.querySelectorAll("#forgotPasswordMethodButtons .otp-btn").forEach((peer) => {
      peer.classList.toggle("is-active", peer === btn);
    });
    syncForgotPasswordContactFields();
  });
});
syncForgotPasswordContactFields();

function collectHoiUnblockPayload() {
  return {
    institution_code: document.getElementById("hoiUnblockInstitutionCode")?.value.trim(),
    phone: document.getElementById("hoiUnblockPhone")?.value.trim(),
    email: document.getElementById("hoiUnblockEmail")?.value.trim(),
    otp: document.getElementById("hoiUnblockOtp")?.value.trim(),
    new_password: document.getElementById("hoiUnblockNewPassword")?.value,
    confirm_password: document.getElementById("hoiUnblockConfirmPassword")?.value
  };
}

async function sendHoiUnblockOtp() {
  const { institution_code, phone, email } = collectHoiUnblockPayload();
  if (!institution_code) {
    setAuthNotice("Institution code is required.", "error");
    return;
  }
  if (!phone && !email) {
    setAuthNotice("Enter the registered phone or email for the Principal/HOI.", "error");
    return;
  }
  try {
    const result = await request("/api/public/hoi-unblock/send-otp", {
      method: "POST",
      body: JSON.stringify({ institution_code, phone, email })
    });
    setAuthNotice(result.message || "OTP sent successfully.", "success");
  } catch (error) {
    setAuthNotice(error.message || "Could not send OTP.", "error");
  }
}

async function submitHoiUnblock() {
  const payload = collectHoiUnblockPayload();
  if (!payload.institution_code || !payload.otp || !payload.new_password || !payload.confirm_password) {
    setAuthNotice("Complete all fields before unblocking.", "error");
    return;
  }
  try {
    const result = await request("/api/public/hoi-unblock", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    setAuthNotice(result.message || "Account unblocked successfully.", "success");
    document.querySelector('[data-auth-panel="loginFormSection"]')?.click();
  } catch (error) {
    setAuthNotice(error.message || "Unblock failed.", "error");
  }
}

document.getElementById("hoiUnblockSendOtp")?.addEventListener("click", sendHoiUnblockOtp);
document.getElementById("hoiUnblockResendOtp")?.addEventListener("click", sendHoiUnblockOtp);
document.getElementById("hoiUnblockSubmit")?.addEventListener("click", submitHoiUnblock);

/** Pre-warm CSRF cookie before the first POST. */
(async () => { try { await ensureCsrfTokenPublic(); } catch (_) {} })();
