"use strict";

const fs = require("fs");
const path = require("path");

const THRESHOLD_MS = Math.max(100, Number(process.env.IMIS_SLOW_QUERY_MS || 500));
const LOG_PATH = process.env.IMIS_SLOW_QUERY_LOG || path.join(process.cwd(), "logs", "slow-queries-by-institution.log");

function resolveInstitutionId(req) {
  const fromUser = Number(req.user?.institution_id || 0);
  if (fromUser > 0) return fromUser;
  const fromQuery = Number(req.query?.institution_id || 0);
  if (fromQuery > 0) return fromQuery;
  const fromBody = Number(req.body?.institution_id || 0);
  if (fromBody > 0) return fromBody;
  return 0;
}

function appendSlowLog(entry) {
  try {
    fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
    fs.appendFileSync(LOG_PATH, `${JSON.stringify(entry)}\n`, "utf8");
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[slow-query-log] write failed:", err?.message || err);
  }
}

/**
 * Log API requests slower than IMIS_SLOW_QUERY_MS (default 500) with institution_id when known.
 */
function institutionSlowQueryLogMiddleware() {
  return (req, res, next) => {
    if (!String(req.path || "").startsWith("/api/")) return next();
    const start = process.hrtime.bigint();
    res.on("finish", () => {
      const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
      if (elapsedMs < THRESHOLD_MS) return;
      appendSlowLog({
        ts: new Date().toISOString(),
        ms: Math.round(elapsedMs),
        institution_id: resolveInstitutionId(req),
        method: req.method,
        path: req.originalUrl || req.url,
        status: res.statusCode,
        user_id: req.user?.id || null,
        role: req.user?.role || null
      });
    });
    next();
  };
}

module.exports = { institutionSlowQueryLogMiddleware, LOG_PATH, THRESHOLD_MS };
