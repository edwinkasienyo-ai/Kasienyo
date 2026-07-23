"use strict";

const SUPPORTED = new Set(["v1", "1", ""]);

function apiVersion(defaultVersion = "v1") {
  return (req, res, next) => {
    const fromHeader = String(req.headers["x-api-version"] || "").trim().toLowerCase();
    const fromQuery = String(req.query?.api_version || req.query?.v || "").trim().toLowerCase();
    const chosen = fromHeader || fromQuery || defaultVersion;
    if (!SUPPORTED.has(chosen) && chosen !== defaultVersion) {
      return res.status(400).json({
        error: "Unsupported API version.",
        supported: Array.from(SUPPORTED).filter(Boolean)
      });
    }
    req.apiVersion = chosen || defaultVersion;
    res.setHeader("X-API-Version", req.apiVersion);
    next();
  };
}

module.exports = { apiVersion };
