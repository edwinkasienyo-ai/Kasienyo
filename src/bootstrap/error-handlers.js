"use strict";

const {
  asyncHandler,
  attachDashboardLiveRoutes,
  auth,
  path,
  query
} = require("./shared");

function registerErrorHandlers(app) {
  // API 404 — must stay after every /api/* route registration.
  app.use((req, res, next) => {
    if (String(req.path || "").startsWith("/api/")) {
      return res.status(404).json({ error: "API endpoint not found." });
    }
    return next();
  });

  app.use((req, res, next) => {
    if (req.method !== "GET") {
      return next();
    }
    return res.status(404).sendFile(path.join(process.cwd(), "public", "404.html"));
  });

  attachDashboardLiveRoutes(app, { auth, asyncHandler, query });

  app.use((err, req, res, next) => {
    if (res.headersSent) {
      return next(err);
    }
    // eslint-disable-next-line no-console
    console.error("Unhandled API error:", err);
    return res.status(500).json({ error: "Internal server error.", details: err.message });
  });

  module.exports = app;
}

module.exports = { registerErrorHandlers };
