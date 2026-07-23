"use strict";

module.exports = {
  jwtSecret: process.env.JWT_SECRET || "",
  sessionSecret: process.env.SESSION_SECRET || process.env.JWT_SECRET || "",
  cspEnabled: String(process.env.CSP_ENABLED || "1") !== "0",
  forceHttps: String(process.env.FORCE_HTTPS || "0") === "1",
  rateLimitApiMax: Number(process.env.RATE_LIMIT_API_MAX || 600),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000),
  generalUploadMaxBytes: Number(process.env.GENERAL_UPLOAD_MAX_BYTES || 12 * 1024 * 1024)
};
