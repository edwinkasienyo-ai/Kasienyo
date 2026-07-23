"use strict";
const fs = require("fs");
const path = require("path");
const appPath = path.join(__dirname, "..", "src", "app.js");
let src = fs.readFileSync(appPath, "utf8");

const patches = [
  {
    old: `  mountAssignmentsHub(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });`,
    new: `  mountAssignmentsHub(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforceRole,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    ROLES,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });`
  },
  {
    old: `  mountSecurityEmergency(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });`,
    new: `  mountSecurityEmergency(app, {
    auth,
    asyncHandler,
    enforceRole,
    ROLES,
    query,
    auditLog
  });`
  },
  {
    old: `  mountSeoDiscoverability(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });`,
    new: `  mountSeoDiscoverability(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforceRole,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    ROLES,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });`
  },
  {
    old: `  mountSelfHealing(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });`,
    new: `  mountSelfHealing(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforceRole,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    ROLES,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });`
  }
];

let applied = 0;
for (const { old, new: rep } of patches) {
  if (src.includes(old)) {
    src = src.replace(old, rep);
    applied += 1;
  }
}
fs.writeFileSync(appPath, src);
console.log("Applied", applied, "mount dep patches");
