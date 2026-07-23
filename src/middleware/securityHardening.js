"use strict";

const crypto = require("crypto");

const IS_PRODUCTION = String(process.env.NODE_ENV || "").toLowerCase() === "production";
const BEHIND_NGINX = String(process.env.BEHIND_NGINX || "true").toLowerCase() !== "false";
const FORCE_HTTPS = String(process.env.FORCE_HTTPS || "").toLowerCase() === "true";
const CSP_ENABLED =
  String(process.env.ENABLE_CSP || (IS_PRODUCTION ? "true" : "false")).toLowerCase() === "true";
const CSRF_ENABLED = String(process.env.IIMS_CSRF_ENABLED || "false").toLowerCase() === "true";
const WAF_ENABLED = String(process.env.WAF_ENABLED || "false").toLowerCase() === "true";

const WAF_BLOCKED_PATTERNS = [
  /(\%27)|(\')|(\-\-)|(\%23)|(#)/i,
  /((\%3D)|(=))[^\n]*((\%27)|(\')|(\-\-)|(\%3C)|(\%3E)|(<|>))/i,
  /\bunion\b.+\bselect\b/i,
  /\bexec(\s|\+)+(s|x)p\w+/i,
  /<script[^>]*>[\s\S]*?<\/script>/i,
  /\.\.\/|\.\.\\/
];

const wafBlockLog = [];
const WAF_LOG_MAX = 200;

function pushWafLog(entry) {
  wafBlockLog.unshift({ ...entry, at: new Date().toISOString() });
  if (wafBlockLog.length > WAF_LOG_MAX) wafBlockLog.length = WAF_LOG_MAX;
}

function getWafBlockLog(limit = 50) {
  return wafBlockLog.slice(0, Math.min(limit, WAF_LOG_MAX));
}

function scanForWafThreats(value = "") {
  const text = String(value || "");
  if (!text) return null;
  for (const pattern of WAF_BLOCKED_PATTERNS) {
    if (pattern.test(text)) return pattern.toString();
  }
  return null;
}

function collectRequestProbe(req) {
  const parts = [
    req.originalUrl || req.url || "",
    req.get("user-agent") || "",
    JSON.stringify(req.query || {}),
    typeof req.body === "string" ? req.body : JSON.stringify(req.body || {})
  ];
  return parts.join("\n");
}

function applyForceHttpsRedirect(app) {
  if (!IS_PRODUCTION || !FORCE_HTTPS) return;
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    const xfProto = req.get("x-forwarded-proto") || req.protocol;
    if (xfProto !== "https") {
      return res.redirect(301, `https://${req.get("host")}${req.originalUrl}`);
    }
    if (!BEHIND_NGINX) {
      res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
    }
    next();
  });
}

function applySupplementalSecurityHeaders(app) {
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-XSS-Protection", "0");
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=(self)");
    if (String(req.path || "").startsWith("/api/")) {
      res.setHeader("Cache-Control", "no-store");
    }
    next();
  });
}

function wafStubMiddleware(req, res, next) {
  if (!WAF_ENABLED) return next();
  const probe = collectRequestProbe(req);
  const matched = scanForWafThreats(probe);
  if (!matched) return next();
  pushWafLog({
    ip: String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").slice(0, 64),
    path: req.originalUrl || req.url,
    method: req.method,
    pattern: matched
  });
  return res.status(403).json({ error: "Request blocked by WAF policy.", code: "WAF_BLOCKED" });
}

function secureCookieOptions(req, overrides = {}) {
  const isHttps =
    FORCE_HTTPS ||
    String(req?.headers?.["x-forwarded-proto"] || req?.protocol || "").toLowerCase() === "https";
  return {
    httpOnly: overrides.httpOnly !== false,
    secure: isHttps,
    sameSite: overrides.sameSite || "lax",
    path: overrides.path || "/",
    ...overrides
  };
}

function controlStatus(ok, warn = false) {
  if (ok) return "green";
  if (warn) return "yellow";
  return "red";
}

function getSecurityConfigurationStatus(req = null) {
  const isHttpsRequest =
    req &&
    (String(req.headers["x-forwarded-proto"] || req.protocol || "").toLowerCase() === "https" ||
      FORCE_HTTPS);
  const jwtConfigured = Boolean(String(process.env.JWT_SECRET || "").trim());
  const rateLimitMax = Number(process.env.RATE_LIMIT_API_MAX || 600);

  return {
    generated_at: new Date().toISOString(),
    environment: IS_PRODUCTION ? "production" : "development",
    controls: [
      {
        id: "https_redirect",
        label: "HTTPS Redirect",
        status: controlStatus(IS_PRODUCTION ? FORCE_HTTPS || isHttpsRequest : true, !FORCE_HTTPS && IS_PRODUCTION),
        detail: FORCE_HTTPS
          ? "FORCE_HTTPS=true — Node redirects HTTP to HTTPS in production."
          : "Relaxed — terminate TLS at nginx/CDN; set FORCE_HTTPS=true if Node serves HTTPS directly."
      },
      {
        id: "tls_version",
        label: "TLS 1.3 (host)",
        status: controlStatus(true, true),
        detail:
          "Enforce TLS 1.2+ / prefer TLS 1.3 at nginx or CDN. See SECURITY-HARDENING-FINAL-REPORT.md nginx snippet."
      },
      {
        id: "secure_cookies",
        label: "Secure Cookies",
        status: controlStatus(!IS_PRODUCTION || FORCE_HTTPS || isHttpsRequest, IS_PRODUCTION && !FORCE_HTTPS),
        detail: "Session/CSRF cookies use secure flag when HTTPS or FORCE_HTTPS is active."
      },
      {
        id: "csrf",
        label: "CSRF Protection",
        status: controlStatus(CSRF_ENABLED, !CSRF_ENABLED),
        detail: CSRF_ENABLED
          ? "Double-submit cookie (imis_csrf + X-CSRF-Token) active on mutating routes."
          : "Set IIMS_CSRF_ENABLED=true to enforce CSRF on POST/PATCH/DELETE."
      },
      {
        id: "csp",
        label: "Content Security Policy",
        status: controlStatus(CSP_ENABLED, !CSP_ENABLED),
        detail: CSP_ENABLED ? "Helmet CSP with nonce + strict-dynamic." : "ENABLE_CSP=false — enable in production."
      },
      {
        id: "xss_headers",
        label: "XSS / Clickjacking Headers",
        status: "green",
        detail: "X-Content-Type-Options, X-Frame-Options, Referrer-Policy applied."
      },
      {
        id: "rate_limit",
        label: "API Rate Limiting",
        status: controlStatus(rateLimitMax >= 100 && rateLimitMax <= 2000, rateLimitMax > 2000),
        detail: `General API limiter: ${rateLimitMax} requests / ${Number(process.env.REQUEST_RATE_WINDOW_MS || 900000) / 60000} min window.`
      },
      {
        id: "waf",
        label: "WAF Integration",
        status: controlStatus(WAF_ENABLED, !WAF_ENABLED),
        detail: WAF_ENABLED
          ? `Application WAF stub active — ${wafBlockLog.length} recent blocks logged.`
          : "Set WAF_ENABLED=true for header/body pattern checks (CDN WAF recommended at edge)."
      },
      {
        id: "jwt",
        label: "JWT Secret",
        status: controlStatus(jwtConfigured || !IS_PRODUCTION, !jwtConfigured && IS_PRODUCTION),
        detail: jwtConfigured ? "JWT_SECRET configured." : "JWT_SECRET missing — required in production."
      },
      {
        id: "sql_injection",
        label: "SQL Injection Defense",
        status: "green",
        detail:
          "Parameterized queries via db.query placeholders (?). Audit: avoid string-concatenated SQL in new routes."
      }
    ],
    waf: { enabled: WAF_ENABLED, recent_blocks: getWafBlockLog(20) },
    nginx_tls_snippet:
      "ssl_protocols TLSv1.2 TLSv1.3;\nssl_prefer_server_ciphers on;\nssl_session_cache shared:SSL:10m;"
  };
}

function applyEarlySecurityHardening(app) {
  if (!app) return;
  applyForceHttpsRedirect(app);
  applySupplementalSecurityHeaders(app);
  app.use(wafStubMiddleware);
}

module.exports = {
  applyEarlySecurityHardening,
  applyForceHttpsRedirect,
  applySupplementalSecurityHeaders,
  wafStubMiddleware,
  secureCookieOptions,
  getSecurityConfigurationStatus,
  getWafBlockLog,
  scanForWafThreats,
  IS_PRODUCTION,
  FORCE_HTTPS,
  CSP_ENABLED,
  CSRF_ENABLED,
  WAF_ENABLED
};
