"use strict";

const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const compression = require("compression");
const rateLimit = require("express-rate-limit");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const { cacheMiddleware } = require("../middleware/cache");
const { institutionSlowQueryLogMiddleware } = require("../middleware/institutionSlowQueryLog");
const { institutionUploadsGate } = require("../middleware/institutionUploadsGate");
const { registerSecurityStateGate } = require("../middleware/securityStateGate");
const { registerPlatformTenantGate } = require("../middleware/tenantGate");
const { auth } = require("../middleware/auth");
const { query } = require("../config/db");
const { frontendOrigin } = require("./shared");

function registerMiddleware(app) {
  app.use(
    cors({
      origin: frontendOrigin,
      credentials: true
    })
  );
  // rev45: production hardening middleware
  if (String(process.env.NODE_ENV || "").toLowerCase() === "production" && String(process.env.FORCE_HTTPS || "true").toLowerCase() !== "false") {
    app.set("trust proxy", 1);
    app.use((req, res, next) => {
      const xfProto = req.get("x-forwarded-proto") || req.protocol;
      const host = String(req.get("host") || "");
      const isLocalHealth =
        /^\/api\/health\b/.test(String(req.path || ""))
        && /^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(host);
      if (xfProto !== "https" && !isLocalHealth) {
        return res.redirect(301, `https://${host}${req.originalUrl}`);
      }
      const behindNginx = String(process.env.BEHIND_NGINX || "true").toLowerCase() !== "false";
      if (!behindNginx) {
        res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
      }
      next();
    });
  }
  app.use(helmet({
    contentSecurityPolicy: String(process.env.ENABLE_CSP || "false").toLowerCase() === "true"
      ? {
          useDefaults: true,
          directives: {
            "default-src": ["'self'"],
            "img-src": ["'self'", "data:", "blob:"],
            "script-src": [
              "'self'",
              "'sha256-BKfJDydF2dEeOE+xRwldI7Lwu0lAR+z2Ozr49IodzwY='"
            ],
            "style-src": ["'self'", "'unsafe-inline'", "https://cdnjs.cloudflare.com", "https://fonts.googleapis.com"],
            "font-src": ["'self'", "data:", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com"],
            "connect-src": ["'self'"],
            "worker-src": ["'self'", "blob:"],
            "child-src": ["'self'", "blob:"],
            "frame-src": ["'self'", "blob:"],
            "frame-ancestors": ["'self'"],
            "object-src": ["'none'"],
            "base-uri": ["'self'"]
          }
        }
      : false,
    crossOriginEmbedderPolicy: false
  }));
  app.use(compression({ level: 3 }));
  app.use(institutionSlowQueryLogMiddleware());
  app.use(cacheMiddleware);

  function isApiRateLimitDisabled() {
    const raw = String(process.env.DISABLE_API_RATE_LIMIT || "").trim().toLowerCase();
    return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
  }

  /** Paths that must never receive HTTP 429 from the global /api/ limiter (login, OTP, session bootstrap). */
  const RATE_LIMIT_RELAXED_PATHS = [
    /^\/api\/auth\b/,
    /^\/api\/login\b/,
    /^\/api\/csrf-token\b/,
    /^\/api\/portal\/current\b/,
    /^\/api\/build-info\b/,
    /^\/api\/building-info\b/,
    /^\/api\/health\b/,
    /^\/api\/system\/module-access\b/,
    /^\/api\/users\/module-access\b/,
    /^\/api\/dashboard\b/,
    /^\/api\/exam-engine\b/,
    /^\/api\/learners\b/,
    /^\/api\/academic\b/,
    /^\/api\/cbc\b/,
    /^\/api\/admission\b/,
    /^\/api\/attendance\b/,
    /^\/api\/finance\b/,
    /^\/api\/staff\b/,
    /^\/api\/security\b/,
    /^\/api\/uploads\b/
  ];

  function isAuthenticatedApiRequest(req) {
    const authHeader = String(req.headers?.authorization || "");
    if (/^Bearer\s+\S+/i.test(authHeader)) return true;
    const tokenCookie = req.cookies?.token || req.cookies?.auth_token || req.cookies?.imis_token;
    return Boolean(tokenCookie);
  }

  function isRateLimitRelaxedPath(req) {
    const path = String(req.originalUrl || req.url || "").split("?")[0];
    return RATE_LIMIT_RELAXED_PATHS.some((pattern) => pattern.test(path));
  }

  function skipRateLimit(_req, _res, next) {
    return next();
  }

  const API_RATE_LIMIT_DISABLED = isApiRateLimitDisabled();
  const isProductionNode = String(process.env.NODE_ENV || "").toLowerCase() === "production";
  const apiRateLimiter = rateLimit({
    windowMs: Number(process.env.REQUEST_RATE_WINDOW_MS || 15 * 60 * 1000),
    max: Number(process.env.RATE_LIMIT_API_MAX || (isProductionNode ? 100000 : 8000)),
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many API requests. Please retry shortly." },
    skip: (req) => {
      if (isAuthenticatedApiRequest(req)) return true;
      if (isRateLimitRelaxedPath(req)) return true;
      return false;
    }
  });
  if (!API_RATE_LIMIT_DISABLED) {
    app.use("/api/", apiRateLimiter);
  }

  app.use(express.json({ limit: "20mb" }));
  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
      return res.status(400).json({
        error: "Invalid JSON in request body. Send valid application/json (avoid PowerShell curl escaping issues).",
        error_code: "INVALID_JSON"
      });
    }
    return next(err);
  });
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  registerSecurityStateGate(app);

  registerPlatformTenantGate(app, auth, {
    onViolation: async (req, detail) => {
      try {
        await query(
          `INSERT INTO activity_logs
            (institution_id, actor_user_id, actor_role, action, entity_name, entity_id, details_json)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            Number(detail?.ownId || 0) || Number(req.user?.institution_id || 0) || null,
            req.user?.id || null,
            req.user?.role || null,
            "TENANT_SCOPE_VIOLATION",
            "tenant_gate",
            null,
            JSON.stringify({
              requested_institution_id: detail.requested,
              own_institution_id: detail.ownId,
              path: req.originalUrl || req.url
            })
          ]
        );
      } catch (_) { /* non-blocking */ }
    }
  });

  const uploadsPath = path.join(process.cwd(), "uploads");
  if (!fs.existsSync(uploadsPath)) {
    fs.mkdirSync(uploadsPath, { recursive: true });
  }

  app.use("/uploads", (req, _res, next) => {
    req.uploadsRoot = uploadsPath;
    next();
  }, institutionUploadsGate, express.static(uploadsPath));

  const faceApiPkgRoot = path.join(process.cwd(), "node_modules/@vladmandic/face-api");
  const faceApiDist = path.join(faceApiPkgRoot, "dist");
  const faceApiModel = path.join(faceApiPkgRoot, "model");
  if (fs.existsSync(faceApiDist)) {
    app.use("/vendor/face-api/dist", express.static(faceApiDist));
  }
  if (fs.existsSync(faceApiModel)) {
    app.use("/vendor/face-api/model", express.static(faceApiModel));
  }

  const publicRoot = path.join(process.cwd(), "public");
  const noStoreStaticExtensions = new Set([".html", ".htm"]);
  const noStoreStatic =
    process.env.NODE_ENV !== "production"
    || process.env.IIMS_STATIC_NO_CACHE === "1"
    || String(process.env.IIMS_STATIC_NO_CACHE || "").toLowerCase() === "true";
  if (noStoreStatic) {
    noStoreStaticExtensions.add(".js");
    noStoreStaticExtensions.add(".css");
  }
  const staticMaxAgeMs = 7 * 24 * 60 * 60 * 1000;
  app.use(
    express.static(publicRoot, {
      etag: true,
      lastModified: true,
      maxAge: staticMaxAgeMs,
      setHeaders(res, filePath) {
        const ext = path.extname(filePath).toLowerCase();
        if (noStoreStaticExtensions.has(ext)) {
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
          res.setHeader("Pragma", "no-cache");
          res.setHeader("Expires", "0");
        } else {
          res.setHeader("Cache-Control", `public, max-age=${Math.floor(staticMaxAgeMs / 1000)}, immutable`);
        }
      }
    })
  );
}

module.exports = { registerMiddleware };
