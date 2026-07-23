"use strict";

/** Enterprise auth service facade — implementation remains in backend/src during migration. */
module.exports = {
  otpAuth: require("../../src/services/otpAuthService"),
  middleware: require("../../src/middleware/auth"),
  rbac: require("../../src/middleware/rbac"),
  effectiveContext: require("../../src/auth/effectiveAuthContext")
};
