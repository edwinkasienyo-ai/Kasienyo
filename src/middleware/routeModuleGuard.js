"use strict";

const routeModuleMap = require("../../config/routeModuleMap");

/**
 * Registers prefix → enforceModuleAccess(moduleKey) on all mapped API paths.
 * Safety net for routes that use spread guards (...writeGuard) the audit script tracks separately.
 */
function registerRouteModuleGuards(app, auth, enforceModuleAccess) {
  if (!app || typeof auth !== "function" || typeof enforceModuleAccess !== "function") {
    return;
  }
  const prefixes = Object.keys(routeModuleMap).sort((a, b) => b.length - a.length);
  prefixes.forEach((prefix) => {
    const moduleKey = routeModuleMap[prefix];
    if (!moduleKey) return;
    app.use(prefix, auth, enforceModuleAccess(moduleKey));
  });
}

module.exports = { registerRouteModuleGuards, routeModuleMap };
