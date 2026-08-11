"use strict";

const crypto = require("crypto");
const { asyncHandler } = require("./shared");

function registerCsrf(app) {
  // === rev47 (item 43): CSRF ΓÇö double-submit cookie ===
  function generateCsrfToken() {
    return crypto.randomBytes(24).toString("hex");
  }

  app.get(
    "/api/csrf-token",
    asyncHandler(async (req, res) => {
      let token = req.cookies?.imis_csrf;
      if (!token || token.length < 16) {
        token = generateCsrfToken();
        const isHttps = String(req.headers["x-forwarded-proto"] || req.protocol) === "https";
        res.cookie("imis_csrf", token, {
          httpOnly: false,
          sameSite: "lax",
          secure: isHttps,
          path: "/"
        });
      }
      res.json({ csrf_token: token });
    })
  );

  function csrfProtection(req, res, next) {
    // Skip safe methods and the public/applicant flows that have their own throttling.
    const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
    if (safeMethods.has(req.method)) return next();
    if (req.path.startsWith("/api/public/")) return next();
    if (req.path === "/api/auth/rotate-token") return next();
    // Skip if not enabled (default off until you turn it on with env var).
    if (String(process.env.IIMS_CSRF_ENABLED || "false").toLowerCase() !== "true") return next();
    const cookieToken = String(req.cookies?.imis_csrf || "");
    const headerToken = String(req.get("x-csrf-token") || "");
    if (!cookieToken || !headerToken || cookieToken !== headerToken) {
      return res.status(419).json({ error: "CSRF token mismatch ΓÇö refresh the page and retry." });
    }
    return next();
  }
  app.use(csrfProtection);
}

module.exports = { registerCsrf };
