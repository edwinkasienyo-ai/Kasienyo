"use strict";

const { evaluateApiRequest } = require("../services/systemSecurityStateService");

function createSecurityStateGate() {
  return function securityStateGate(req, res, next) {
    try {
      const blocked = evaluateApiRequest(req);
      if (blocked) {
        return res.status(blocked.status).json(blocked.body);
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

function registerSecurityStateGate(app) {
  if (!app) return null;
  const gate = createSecurityStateGate();
  app.use("/api", gate);
  app.set("securityStateGateActive", true);
  return gate;
}

module.exports = {
  createSecurityStateGate,
  registerSecurityStateGate
};
