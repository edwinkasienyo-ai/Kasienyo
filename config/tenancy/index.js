"use strict";

module.exports = {
  isolationMode: process.env.TENANT_ISOLATION_MODE || "institution_id",
  enforceUploadPrefix: String(process.env.TENANT_ENFORCE_UPLOAD_PREFIX || "1") !== "0",
  superRoles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"],
  crossTenantAudit: String(process.env.TENANT_CROSS_TENANT_AUDIT || "1") !== "0"
};
