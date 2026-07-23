"use strict";

const { ROLES } = require("../config/constants");

function normalizeRole(role) {
  return String(role || "").toUpperCase().replace(/[\s-]+/g, "_");
}

/** Only platform developers may create/restore/deactivate global (institution_id IS NULL) templates. */
function canWriteGlobalTemplates(user) {
  const role = normalizeRole(user?.role);
  return role === ROLES.SUPER_SYSTEM_DEVELOPER || role === "SYSTEM_DEVELOPER";
}

function requestedGlobalScope(body) {
  return cleanValue(body?.scope || "").toUpperCase() === "GLOBAL";
}

function cleanValue(v) {
  return v == null ? "" : String(v).trim();
}

function isGlobalTemplateRow(row) {
  return row && (row.institution_id === null || row.institution_id === undefined);
}

function rejectGlobalTemplateWrite(req, res) {
  if (!canWriteGlobalTemplates(req.user)) {
    res.status(403).json({
      error: "Global templates are read-only. Only the System Developer can modify shared platform templates.",
      code: "GLOBAL_TEMPLATE_WRITE_FORBIDDEN"
    });
    return true;
  }
  return false;
}

function rejectGlobalScopeBody(req, res) {
  if (requestedGlobalScope(req.body) && !canWriteGlobalTemplates(req.user)) {
    res.status(403).json({
      error: "You cannot upload or modify global templates for this institution.",
      code: "GLOBAL_TEMPLATE_SCOPE_FORBIDDEN"
    });
    return true;
  }
  return false;
}

function rejectGlobalTemplateRowAccess(req, res, templateRow) {
  if (isGlobalTemplateRow(templateRow) && !canWriteGlobalTemplates(req.user)) {
    res.status(403).json({
      error: "Global template versions are read-only for institution accounts.",
      code: "GLOBAL_TEMPLATE_ROW_FORBIDDEN"
    });
    return true;
  }
  return false;
}

module.exports = {
  canWriteGlobalTemplates,
  isGlobalTemplateRow,
  rejectGlobalTemplateWrite,
  rejectGlobalScopeBody,
  rejectGlobalTemplateRowAccess,
  requestedGlobalScope
};
