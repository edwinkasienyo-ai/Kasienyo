process.env.TZ = process.env.TZ || "Africa/Nairobi";

const express = require("express");
const { registerMiddleware } = require("./bootstrap/middleware");
const { registerLegacyRoutesPreCsrf } = require("./bootstrap/legacy-routes-pre-csrf");
const { registerCsrf } = require("./bootstrap/csrf");
const { registerLegacyRoutesPostCsrf } = require("./bootstrap/legacy-routes-post-csrf");
const { registerModularRoutes } = require("./bootstrap/modular-routes");
const { registerErrorHandlers } = require("./bootstrap/error-handlers");

const app = express();

registerMiddleware(app);
registerLegacyRoutesPreCsrf(app);
registerCsrf(app);
registerLegacyRoutesPostCsrf(app);
registerModularRoutes(app);
registerErrorHandlers(app);

module.exports = app;
