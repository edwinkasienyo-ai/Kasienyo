"use strict";

const tenancy = require("../../config/tenancy");

const NATIONAL_OVERSIGHT_ROLES = new Set(["MOD", "MINISTRY_OF_EDUCATION", "MOE", "TSC"]);

function normalizeRole(role = "") {
  return String(role || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
}

/**
 * Resolve institution id for SQL filters from auth user + optional SSD override query.
 */
function resolveTenantInstitutionId(req = {}) {
  const role = normalizeRole(req.user?.role);
  const queryPick = Number(req.query?.institution_id || req.body?.institution_id || 0);
  if (tenancy.superRoles.includes(role)) {
    return queryPick || Number(req.user?.institution_id || 0) || 0;
  }
  if (NATIONAL_OVERSIGHT_ROLES.has(role)) {
    return queryPick || 0;
  }
  return Number(req.user?.institution_id || 0);
}

function isGlobalTenantActor(req = {}) {
  const role = normalizeRole(req.user?.role);
  if (tenancy.superRoles.includes(role) && !resolveTenantInstitutionId(req)) {
    return true;
  }
  if (NATIONAL_OVERSIGHT_ROLES.has(role) && !resolveTenantInstitutionId(req)) {
    return true;
  }
  return false;
}

/** Parse MoE/TSC oversight scope from user record or request body. */
function resolveOversightScope(req = {}) {
  const raw = req.user?.oversight_scope || req.user?.jurisdiction || req.body?.oversight_scope || {};
  if (typeof raw === "string") {
    try { return JSON.parse(raw); } catch (_) { return { level: "national" }; }
  }
  return raw && typeof raw === "object" ? raw : { level: "national" };
}

/**
 * Build institution filter for MOD/TSC jurisdiction (code prefix / county / sub_county).
 * @returns {{ clause: string, params: Array<string|number>, scope: object }}
 */
function jurisdictionInstitutionSql(req = {}, tableAlias = "i") {
  const role = normalizeRole(req.user?.role);
  if (!NATIONAL_OVERSIGHT_ROLES.has(role)) {
    return { clause: "", params: [], scope: null };
  }
  const institutionId = resolveTenantInstitutionId(req);
  if (institutionId) {
    return {
      clause: ` AND ${tableAlias}.id = ?`,
      params: [institutionId],
      scope: { level: "institution", institution_id: institutionId }
    };
  }
  const scope = resolveOversightScope(req);
  const level = String(scope.level || scope.jurisdiction_level || "national").toLowerCase();
  if (level === "national" || level === "all") {
    return { clause: "", params: [], scope: { level: "national" } };
  }
  const prefix = String(scope.code_prefix || scope.institution_code_prefix || "").trim();
  if (prefix) {
    return {
      clause: ` AND ${tableAlias}.institution_code LIKE ?`,
      params: [`${prefix}%`],
      scope: { level, code_prefix: prefix }
    };
  }
  if (level === "subcounty" || level === "sub_county") {
    const sub = String(scope.sub_county || scope.subcounty || "").trim();
    if (sub) {
      return {
        clause: ` AND UPPER(TRIM(${tableAlias}.sub_county)) = ?`,
        params: [sub.toUpperCase()],
        scope: { level: "sub_county", sub_county: sub }
      };
    }
  }
  if (level === "county") {
    const county = String(scope.county || "").trim();
    if (county) {
      return {
        clause: ` AND UPPER(TRIM(${tableAlias}.county)) = ?`,
        params: [county.toUpperCase()],
        scope: { level: "county", county }
      };
    }
  }
  if (level === "region") {
    const regionPrefix = String(scope.region_code || scope.code_prefix || "").trim();
    if (regionPrefix) {
      return {
        clause: ` AND ${tableAlias}.institution_code LIKE ?`,
        params: [`${regionPrefix}%`],
        scope: { level: "region", region_code: regionPrefix }
      };
    }
  }
  return { clause: "", params: [], scope: { level: "national" } };
}

/**
 * Append institution_id filter for tenant-scoped tables.
 * @returns {{ clause: string, params: number[] }}
 */
function institutionScopeSql(req = {}, column = "institution_id") {
  const role = normalizeRole(req.user?.role);
  const institutionId = resolveTenantInstitutionId(req);
  if (isGlobalTenantActor(req) && !institutionId) {
    return { clause: "", params: [] };
  }
  if (NATIONAL_OVERSIGHT_ROLES.has(role) && institutionId) {
    return { clause: ` AND ${column} = ?`, params: [institutionId] };
  }
  if (!institutionId) {
    return { clause: " AND 1=0", params: [] };
  }
  return { clause: ` AND ${column} = ?`, params: [institutionId] };
}

module.exports = {
  resolveTenantInstitutionId,
  isGlobalTenantActor,
  institutionScopeSql,
  jurisdictionInstitutionSql,
  resolveOversightScope,
  NATIONAL_OVERSIGHT_ROLES
};
