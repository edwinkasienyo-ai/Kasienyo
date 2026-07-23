"use strict";

const tenancy = require("../../config/tenancy");
const {
  resolveTenantInstitutionId,
  isGlobalTenantActor,
  jurisdictionInstitutionSql,
  resolveOversightScope,
  NATIONAL_OVERSIGHT_ROLES
} = require("../helpers/tenantQuery");

function normalizeRole(role = "") {
  return String(role || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
}

/**
 * Ensures authenticated requests carry institution scope for tenant-aware APIs.
 * Does not replace existing auth — attach after auth middleware when needed.
 */
function tenantScope(required = true) {
  return (req, res, next) => {
    const role = normalizeRole(req.user?.role);
    const institutionId = resolveTenantInstitutionId(req);
    const jurisdiction = NATIONAL_OVERSIGHT_ROLES.has(role)
      ? jurisdictionInstitutionSql(req)
      : { clause: "", params: [], scope: null };

    if (tenancy.superRoles.includes(role)) {
      req.tenantScope = {
        mode: institutionId ? "institution" : "global",
        institutionId,
        global: isGlobalTenantActor(req),
        jurisdiction: jurisdiction.scope
      };
      return next();
    }

    if (NATIONAL_OVERSIGHT_ROLES.has(role)) {
      req.tenantScope = {
        mode: institutionId ? "institution" : "jurisdiction",
        institutionId,
        global: isGlobalTenantActor(req),
        jurisdiction: jurisdiction.scope || resolveOversightScope(req),
        jurisdictionSql: jurisdiction
      };
      return next();
    }

    if (!institutionId && required) {
      return res.status(403).json({ error: "Institution context required." });
    }
    req.tenantScope = { mode: "institution", institutionId, global: false, jurisdiction: null };
    return next();
  };
}

module.exports = { tenantScope, resolveTenantInstitutionId };
