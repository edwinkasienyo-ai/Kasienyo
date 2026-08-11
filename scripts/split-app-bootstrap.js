#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const appPath = path.join(root, "src/app.js");
const sourcePath = fs.existsSync(path.join(root, "src/app.js.pre-bootstrap-split"))
  ? path.join(root, "src/app.js.pre-bootstrap-split")
  : appPath;
const backupPath = path.join(root, "src/app.js.pre-bootstrap-split");

if (!fs.existsSync(backupPath) && sourcePath === appPath) {
  fs.copyFileSync(appPath, backupPath);
  console.log("Backup:", backupPath);
}

const src = fs.readFileSync(sourcePath, "utf8");
const lines = src.split(/\r?\n/);

const importLines = lines.slice(0, 164).filter((line) => !/^const app = express\(\);/.test(line));
const middlewareBody = lines.slice(174, 346);
const coreBody = lines.slice(347);

const bootstrapDir = path.join(root, "src/bootstrap");
fs.mkdirSync(bootstrapDir, { recursive: true });

const middlewareHeader = `process.env.TZ = process.env.TZ || "Africa/Nairobi";

const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const compression = require("compression");
const rateLimit = require("express-rate-limit");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const { cacheMiddleware } = require("../middleware/cache");
const { institutionUploadsGate } = require("../middleware/institutionUploadsGate");

`;

const middlewareInner = middlewareBody
  .filter((line) => !/^const frontendOrigin = /.test(line))
  .join("\n");

const middlewareFile = `${middlewareHeader}function registerMiddleware(app) {
  const frontendOrigin = process.env.FRONTEND_ORIGIN || "http://localhost:5000";
${middlewareInner.split("\n").map((l) => (l ? `  ${l}` : l)).join("\n")}
}

module.exports = { registerMiddleware };
`;

const coreFile = `"use strict";

${importLines.join("\n")}

module.exports = function registerAppCore(app) {
${coreBody.join("\n")}
};
`;

const newApp = `process.env.TZ = process.env.TZ || "Africa/Nairobi";

const express = require("express");
const { registerMiddleware } = require("./bootstrap/middleware");
const registerAppCore = require("./bootstrap/app-core");

const app = express();
registerMiddleware(app);
registerAppCore(app);

module.exports = app;
`;

fs.writeFileSync(path.join(bootstrapDir, "middleware.js"), middlewareFile);
fs.writeFileSync(path.join(bootstrapDir, "app-core.js"), coreFile);
fs.writeFileSync(appPath, newApp);

console.log("Split OK:", {
  appJsLines: newApp.split("\n").length,
  middlewareLines: middlewareFile.split("\n").length,
  coreLines: coreFile.split("\n").length
});
