"use strict";

/**
 * Platform-wide multi-tenant gate.
 * institution_id is taken from JWT; client-supplied institution_id is rejected for normal users.
 */

const OVERSIGHT_ROLES = new Set([
  "SUPER_SYSTEM_DEVELOPER",
  "SYSTEM_DEVELOPER",
  "MOD",
  "TSC"
]);

/** API prefixes that handle institution-scoped data and require tenant gate + auth. */
const TENANT_SCOPED_API_PREFIXES = [
  "/api/dashboard",
  "/api/finance",
  "/api/hr",
  "/api/staff",
  "/api/staff-workforce",
  "/api/learners",
  "/api/learner-attendance",
  "/api/attendance",
  "/api/comms",
  "/api/communication",
  "/api/security",
  "/api/biometric",
  "/api/exam-engine",
  "/api/governance",
  "/api/enterprise",
  "/api/assignments",
  "/api/lesson",
  "/api/admission",
  "/api/curriculum",
  "/api/cbc",
  "/api/academic",
  "/api/laboratory",
  "/api/ict-duty",
  "/api/leave",
  "/api/content",
  "/api/professional-documents",
  "/api/institution-templates",
  "/api/institution-documents",
  "/api/institution-command",
  "/api/deployment",
  "/api/portal-access",
  "/api/user-profile",
  "/api/users",
  "/api/merit-verify"
];

/** Additional tenant-scoped prefixes (Step 4 expansion). */
const TENANT_SCOPED_API_PREFIXES_EXTRA = [
  "/api/moe/dashboard",
  "/api/templates",
  "/api/resource-library",
  "/api/content-management",
  "/api/tsc/dashboard"
];

const ALL_TENANT_SCOPED_PREFIXES = [...TENANT_SCOPED_API_PREFIXES, ...TENANT_SCOPED_API_PREFIXES_EXTRA];

/** Paths exempt from tenant gate (public, auth bootstrap, national public). */
const TENANT_GATE_EXEMPT_PREFIXES = [
  "/api/auth",
  "/api/public",
  "/api/csrf-token",
  "/api/health",
  "/api/build-info",
  "/api/building-info",
  "/api/system/module-access",
  "/api/users/module-access",
  "/api/institution-applications",
  "/api/national-communication"
];

function normalizeRole(role) {
  return String(role || "").toUpperCase().replace(/[\s-]+/g, "_");
}

function canCrossInstitution(user) {
  const role = normalizeRole(user?.role);
  return OVERSIGHT_ROLES.has(role);
}

function requestedInstitutionId(req) {
  return Number(
    req.query?.institution_id ||
    req.body?.institution_id ||
    req.headers["x-institution-id"] ||
    0
  );
}

function resolveTenantInstitutionId(user, requested) {
  const ownId = Number(user?.institution_id || 0);
  const reqId = Number(requested || 0);
  if (canCrossInstitution(user)) {
    return reqId > 0 ? reqId : ownId;
  }
  return ownId > 0 ? ownId : 0;
}

function isTenantGateExemptPath(path) {
  const p = String(path || "").split("?")[0];
  return TENANT_GATE_EXEMPT_PREFIXES.some((prefix) => p === prefix || p.startsWith(`${prefix}/`));
}

function isTenantScopedPath(path) {
  const p = String(path || "").split("?")[0];
  if (isTenantGateExemptPath(p)) return false;
  return ALL_TENANT_SCOPED_PREFIXES.some((prefix) => p === prefix || p.startsWith(`${prefix}/`));
}

function createTenantGate(options = {}) {
  const onViolation = options.onViolation;
  return async function tenantGate(req, res, next) {
    try {
      const user = req.user;
      if (!user) return next();

      const ownId = Number(user.institution_id || 0);
      const requested = requestedInstitutionId(req);
      if (requested > 0 && ownId > 0 && requested !== ownId && !canCrossInstitution(user)) {
        if (typeof onViolation === "function") {
          await onViolation(req, { requested, ownId });
        }
        return res.status(403).json({
          error: "You cannot access another institution's records.",
          code: "TENANT_SCOPE_VIOLATION"
        });
      }
      req.tenantInstitutionId = resolveTenantInstitutionId(user, requested);
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

/** Back-compat alias used by exam workflow routes. */
const createExamTenantGate = createTenantGate;

function registerPlatformTenantGate(app, auth, options = {}) {
  if (!app || typeof auth !== "function") return null;
  const gate = createTenantGate(options);
  ALL_TENANT_SCOPED_PREFIXES.forEach((prefix) => {
    app.use(prefix, auth, gate);
  });
  return gate;
}

module.exports = {
  TENANT_SCOPED_API_PREFIXES,
  ALL_TENANT_SCOPED_PREFIXES,
  TENANT_GATE_EXEMPT_PREFIXES,
  createTenantGate,
  createExamTenantGate,
  registerPlatformTenantGate,
  canCrossInstitution,
  requestedInstitutionId,
  resolveTenantInstitutionId,
  isTenantScopedPath,
  isTenantGateExemptPath,
  normalizeRole
};
