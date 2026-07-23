"use strict";

const logger = require("../../services/logging/loggerService");

function apiSecurityHeaders() {
  return (_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  };
}

function apiAccessLog() {
  return (req, res, next) => {
    const started = Date.now();
    res.on("finish", () => {
      if (!String(req.originalUrl || "").startsWith("/api")) return;
      logger.append("api", {
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        ms: Date.now() - started,
        institution_id: req.user?.institution_id || null,
        role: req.user?.role || null
      });
    });
    next();
  };
}

module.exports = { apiSecurityHeaders, apiAccessLog };
