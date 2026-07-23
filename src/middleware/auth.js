const jwt = require("jsonwebtoken");
const dayjs = require("dayjs");
const { query } = require("../config/db");
const { ROLES } = require("../config/constants");
const tokenBlacklistService = require("../services/tokenBlacklistService");
const securitySessionService = require("../services/securitySessionService");
const { applyEffectiveAuthClaims } = require("../auth/effectiveAuthContext");

const SESSION_MAX_HOURS = Math.max(Number(process.env.SESSION_MAX_HOURS || 12), 1);
const SESSION_MAX_MS = SESSION_MAX_HOURS * 60 * 60 * 1000;

function normalizeAuthPath(req) {
  return String(req.originalUrl || req.url || req.path || "").split("?")[0];
}

function isRotateTokenPath(req) {
  const path = normalizeAuthPath(req);
  return path === "/api/auth/rotate-token" || path.endsWith("/rotate-token");
}

function isPasswordChangeExemptPath(req) {
  const path = normalizeAuthPath(req);
  return PASSWORD_CHANGE_EXEMPT_PATHS.has(path) || path.endsWith("/rotate-token");
}

function resolveSessionStartedAt(payload = {}) {
  const explicit = String(payload.login_session_started_at || "").trim();
  if (explicit) {
    const parsed = dayjs(explicit);
    if (parsed.isValid()) return parsed;
  }
  if (payload.iat) {
    const fromIat = dayjs.unix(Number(payload.iat));
    if (fromIat.isValid()) return fromIat;
  }
  return null;
}

function isSessionExpired(payload = {}) {
  const startedAt = resolveSessionStartedAt(payload);
  if (!startedAt) return false;
  return dayjs().diff(startedAt) >= SESSION_MAX_MS;
}

function resolveJwtSecret() {
  const explicitSecret = String(process.env.JWT_SECRET || "").trim();
  if (explicitSecret) {
    return explicitSecret;
  }
  if (process.env.NODE_ENV !== "production") {
    return "iims-dev-insecure-secret-change-in-production";
  }
  return "";
}

const PASSWORD_CHANGE_EXEMPT_PATHS = new Set([
  "/api/auth/change-required-password",
  "/api/auth/me",
  "/api/auth/logout",
  "/api/auth/rotate-token",
  "/api/csrf-token",
  "/api/profile/request-update-otp",
  "/api/profile/update"
]);

function verifyAuthJwt(token, jwtSecret, allowExpired = false) {
  try {
    return jwt.verify(token, jwtSecret);
  } catch (err) {
    if (allowExpired && err?.name === "TokenExpiredError") {
      return jwt.verify(token, jwtSecret, { ignoreExpiration: true });
    }
    throw err;
  }
}

function finalizeAuth(req, res, next) {
  const sessionId = Number(req.user?.login_session_id || 0);
  if (!sessionId) return next();
  if (isRotateTokenPath(req)) {
    securitySessionService.touchSession(sessionId).catch(() => {});
    return next();
  }
  return securitySessionService
    .isSessionActive(sessionId)
    .then((active) => {
      if (!active) {
        return res.status(403).json({ error: "Session ended. Please sign in again.", session_expired: true });
      }
      securitySessionService.touchSession(sessionId).catch(() => {});
      return next();
    })
    .catch(() => next());
}

function auth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const queryToken = String(req.query?.token || "").trim();
  const headerToken = authHeader.startsWith("Bearer ")
    ? authHeader.substring("Bearer ".length)
    : authHeader;
  const cookieToken = String(req.cookies?.token || req.cookies?.imis_token || "").trim();
  const token = headerToken || queryToken || cookieToken;

  if (!token) {
    return res.status(401).json({ error: "Authentication token is required." });
  }

  return tokenBlacklistService
    .isTokenBlacklisted(token)
    .then((blacklisted) => {
      if (blacklisted) {
        return res.status(403).json({ error: "Session ended. Please sign in again." });
      }

      try {
        const jwtSecret = resolveJwtSecret();
        if (!jwtSecret) {
          return res.status(500).json({
            error: "Server authentication secret is missing. Set JWT_SECRET in environment configuration."
          });
        }
        const rotateToken = isRotateTokenPath(req);
        const payload = verifyAuthJwt(token, jwtSecret, rotateToken);
        if (isSessionExpired(payload) && !rotateToken) {
          return res.status(401).json({
            error: "Session expired. Please sign in again.",
            session_expired: true
          });
        }
        req.user = applyEffectiveAuthClaims(payload);
        req.authToken = token;

        if (
          req.user?.role === ROLES.SYSTEM_DEVELOPER ||
          req.user?.role === ROLES.SUPER_SYSTEM_DEVELOPER ||
          req.user?.is_super_system_developer
        ) {
          if (!payload?.id) {
            return finalizeAuth(req, res, next);
          }
          return query(
            `SELECT is_active, is_suspended, suspended_reason
         FROM users
         WHERE id = ?
         LIMIT 1`,
            [payload.id]
          )
            .then((rows) => {
              if (!rows.length) {
                return res.status(403).json({ error: "Developer account is not active." });
              }
              const row = rows[0];
              if (Number(row.is_active || 0) !== 1) {
                return res.status(403).json({ error: "Developer account is deactivated." });
              }
              if (Number(row.is_suspended || 0) === 1) {
                return res.status(403).json({
                  error: "Developer account is suspended.",
                  suspension_reason: row.suspended_reason || null
                });
              }
              return finalizeAuth(req, res, next);
            })
            .catch((error) => {
              const details = String(error?.message || "");
              const dbHint = /ECONNREFUSED|connect ETIMEDOUT|Unable to connect to MySQL/i.test(details)
                ? " Start MySQL first (Docker: docker compose up -d mysql, then use DB_PORT=3307 in .env)."
                : "";
              return res.status(500).json({
                error: `Authentication policy check failed.${dbHint}`,
                details
              });
            });
        }

        if (!payload?.id) {
          return finalizeAuth(req, res, next);
        }

        return query(
          `SELECT password_last_changed_at, password_expires_at, must_change_password, is_suspended, suspended_reason,
              DATEDIFF(password_expires_at, NOW()) AS days_remaining
       FROM users
       WHERE id = ? AND institution_id = ?
       LIMIT 1`,
          [payload.id, payload.institution_id]
        )
          .then((rows) => {
            if (!rows.length) {
              return res.status(403).json({ error: "Account is not active. Kindly contact the System Developer." });
            }
            const row = rows[0];
            if (Number(row.is_suspended || 0) === 1) {
              return res.status(403).json({
                error: "You are suspended. Kindly contact the System Developer.",
                suspension_reason: row.suspended_reason || null,
                support: {
                  email: process.env.SYSTEM_DEVELOPER_EMAIL || null,
                  phone: process.env.SYSTEM_DEVELOPER_PHONE || null
                }
              });
            }
            const expiry = row.password_expires_at ? dayjs(row.password_expires_at) : null;
            const daysRemaining = Number(row.days_remaining ?? NaN);
            if (expiry && expiry.isValid() && expiry.isBefore(dayjs())) {
              return res.status(403).json({
                error: "Password expired. Contact your administrator or system developer for reset.",
                password_policy: {
                  expired: true,
                  days_remaining: 0
                }
              });
            }
            req.passwordPolicy = {
              last_changed_at: row.password_last_changed_at || null,
              expires_at: row.password_expires_at || null,
              days_remaining: Number.isFinite(daysRemaining) ? daysRemaining : null,
              must_change_password: Number(row.must_change_password || 0) === 1,
              expired: false
            };
            req.user.password_last_changed_at = row.password_last_changed_at || null;
            req.user.password_expires_at = row.password_expires_at || null;
            req.user.must_change_password = Number(row.must_change_password || 0) === 1;
            if (
              req.user.must_change_password &&
              !isPasswordChangeExemptPath(req)
            ) {
              return res.status(403).json({
                error: "You must set a new permanent password before using the system.",
                requires_password_change: true
              });
            }
            return finalizeAuth(req, res, next);
          })
          .catch((error) => {
            const details = String(error?.message || "");
            const dbHint = /ECONNREFUSED|connect ETIMEDOUT|Unable to connect to MySQL/i.test(details)
              ? " Start MySQL first (Docker: docker compose up -d mysql, then use DB_PORT=3307 in .env)."
              : "";
            return res.status(500).json({
              error: `Authentication policy check failed.${dbHint}`,
              details
            });
          });
      } catch (error) {
        return res.status(403).json({ error: "Invalid or expired token." });
      }
    })
    .catch(() => res.status(500).json({ error: "Authentication policy check failed." }));
}

function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const queryToken = String(req.query?.token || "").trim();
  const headerToken = authHeader.startsWith("Bearer ")
    ? authHeader.substring("Bearer ".length)
    : authHeader;
  const token = headerToken || queryToken;
  if (!token) {
    req.user = null;
    req.authToken = null;
    return next();
  }
  return tokenBlacklistService
    .isTokenBlacklisted(token)
    .then((blacklisted) => {
      if (blacklisted) {
        req.user = null;
        req.authToken = null;
        return next();
      }
      try {
        const jwtSecret = resolveJwtSecret();
        if (!jwtSecret) {
          req.user = null;
          req.authToken = null;
          return next();
        }
        const payload = jwt.verify(token, jwtSecret);
        req.user = applyEffectiveAuthClaims(payload);
        req.authToken = token;
        return next();
      } catch (_) {
        req.user = null;
        req.authToken = null;
        return next();
      }
    })
    .catch(() => {
      req.user = null;
      req.authToken = null;
      return next();
    });
}

module.exports = { auth, optionalAuth, isSessionExpired, resolveSessionStartedAt, SESSION_MAX_HOURS };
