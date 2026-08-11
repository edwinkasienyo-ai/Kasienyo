#!/usr/bin/env node
"use strict";
/**
 * Mechanical split of src/app.js.pre-split-attempt-2 into bootstrap modules.
 * Run: node scripts/split-app-full.js
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "src/app.js.pre-split-attempt-2");
const BOOT = path.join(ROOT, "src/bootstrap");

function readLines() {
  return fs.readFileSync(SRC, "utf8").split(/\r?\n/);
}

function sliceLines(lines, start, end) {
  return lines.slice(start - 1, end).join("\n");
}

function extractModuleLevelNames(text) {
  const names = new Set();
  const lines = text.split("\n");
  let depth = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("*")) continue;
    const indent = line.match(/^\s*/)[0].length;
    if (depth === 0 && indent === 0) {
      let m =
        line.match(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/) ||
        line.match(/^const\s+([A-Za-z_$][\w$]*)\s*=/) ||
        line.match(/^let\s+([A-Za-z_$][\w$]*)\s*=/);
      if (m) names.add(m[1]);
    }
    for (const ch of line) {
      if (ch === "{") depth++;
      else if (ch === "}") depth = Math.max(0, depth - 1);
    }
  }
  return [...names].sort();
}

function extractModuleLevelImportNames(text) {
  const names = new Set();
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const indent = line.match(/^\s*/)[0].length;
    if (indent !== 0) continue;
    if (/const\s*\{/.test(line)) {
      let block = line;
      const singleLineImport = /^\s*const\s*\{[\s\S]*\}\s*=\s*require\s*\(/.test(block);
      if (!singleLineImport) {
        while (!/^\s*\}\s*=\s*require\s*\(/.test(lines[i]) && i + 1 < lines.length) {
          i++;
          block += `\n${lines[i]}`;
        }
      }
      const inner = block.replace(/^const\s*\{/, "").replace(/\}\s*=\s*require[\s\S]*$/, "");
      inner.split(",").forEach((part) => {
        const bit = part.trim();
        if (!bit) return;
        const alias = bit.includes(":") ? bit.split(":").pop().trim() : bit;
        if (/^[A-Za-z_$][\w$]*$/.test(alias)) names.add(alias);
      });
      continue;
    }
    const sm = line.match(/^const\s+([A-Za-z_$][\w$]*)\s*=\s*require/);
    if (sm) names.add(sm[1]);
  }
  return [...names];
}

function isExportable(body, name) {
  const patterns = [
    new RegExp(`^function\\s+${name}\\s*\\(`, "m"),
    new RegExp(`^async function\\s+${name}\\s*\\(`, "m"),
    new RegExp(`^const\\s+${name}\\s*=`, "m"),
    new RegExp(`^let\\s+${name}\\s*=`, "m"),
    new RegExp(`const\\s*\\{[^}]*\\b${name}\\b`, "m")
  ];
  return patterns.some((p) => p.test(body));
}

function extractAllBindings(text) {
  const names = new Set([
    ...extractModuleLevelNames(text),
    ...extractModuleLevelImportNames(text)
  ]);
  return [...names].filter((n) => isExportable(text, n)).sort();
}

function collectRequires(lines, start, end) {
  const block = lines.slice(start - 1, end).join("\n");
  const reqs = new Set();
  const re = /require\s*\(\s*["']([^"']+)["']\s*\)/g;
  let m;
  while ((m = re.exec(block))) reqs.add(m[1]);
  return [...reqs];
}

function fixBootstrapPaths(text) {
  return text
    .replace(/require\((['"])\.\/(?!shared)/g, "require($1../")
    .replace(/require\((['"])\.\.\/src\//g, "require($1../");
}

function buildImportSection(lines) {
  return lines
    .slice(0, 164)
    .filter((l) => !/^const app = express\(\)/.test(l))
    .join("\n");
}

function main() {
  const lines = readLines();
  fs.mkdirSync(BOOT, { recursive: true });

  const crossBoundary = `
// Cross-boundary helpers (originally in middleware block, used by shared + routes)
function skipRateLimit(_req, _res, next) {
  return next();
}

const uploadsPath = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath, { recursive: true });
}
`;

  const jwtBlock = sliceLines(lines, 167, 174);

  const helpersBody = sliceLines(lines, 348, 3384);
  const safeParseJsonBlock = sliceLines(lines, 21694, 21698);

  const importSection = buildImportSection(lines);

  const sharedBody = `${importSection}

${jwtBlock}

${crossBoundary}

${helpersBody}

${safeParseJsonBlock}
`;

  const exportNames = extractModuleLevelNames(
    `${crossBoundary}\n${helpersBody}\n${safeParseJsonBlock}`
  );
  exportNames.push("skipRateLimit", "uploadsPath");
  if (!exportNames.includes("JWT_SECRET")) {
    // JWT_SECRET is const - extractModuleLevelNames should get it from jwtBlock
  }
  const jwtNames = extractModuleLevelNames(jwtBlock);
  jwtNames.forEach((n) => {
    if (!exportNames.includes(n)) exportNames.push(n);
  });
  exportNames.sort();

  const uniqueExports = [...new Set(exportNames)];
  const exportBlock = uniqueExports.map((n) => `  ${n},`).join("\n");

  const sharedFile = `"use strict";

${sharedBody}

module.exports = {
${exportBlock}
  PUBLIC_INDEX_FINGERPRINT,
  PUBLIC_DASHBOARD_FINGERPRINT,
  IIMS_BUILD_STAMP
};
`;

  fs.writeFileSync(path.join(BOOT, "shared.js"), sharedFile);

  // middleware 175-346 but tenant gate uses auditLog - keep tenant gate in middleware with inline query
  let middlewareBody = sliceLines(lines, 175, 346);
  middlewareBody = middlewareBody.replace(
    /registerPlatformTenantGate\(app, auth, \{[\s\S]*?\}\);/,
    `registerPlatformTenantGate(app, auth, {
  onViolation: async (req, detail) => {
    try {
      const user = req.user;
      const institutionId = Number(detail?.ownId || 0) || Number(user?.institution_id || 0) || null;
      await query(
        \`INSERT INTO activity_logs
          (institution_id, actor_user_id, actor_role, action, entity_name, entity_id, details_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)\`,
        [
          institutionId,
          user?.id || null,
          user?.role || null,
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
});`
  );

  const middlewareFile = `"use strict";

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
const { registerSecurityStateGate } = require("../middleware/securityStateGate");
const { registerPlatformTenantGate } = require("../middleware/tenantGate");
const { auth } = require("../middleware/auth");
const { query } = require("../config/db");

function registerMiddleware(app) {
${middlewareBody.split("\n").map((l) => (l ? `  ${l}` : l)).join("\n")}
}

module.exports = { registerMiddleware };
`;
  fs.writeFileSync(path.join(BOOT, "middleware.js"), middlewareFile);

  const preCsrfBodyRaw = sliceLines(lines, 3385, 21652);
  const preCsrfBody = preCsrfBodyRaw.replace(
    /function pickFields[\s\S]*?^}\n\nfunction parseStoredJson[\s\S]*?^}\n\n/m,
    ""
  );
  const csrfBody = sliceLines(lines, 21654, 21692);
  const postCsrfBody = sliceLines(lines, 21700, 22577);
  const modularBody = sliceLines(lines, 22580, 23566);
  const errorBody = sliceLines(lines, 23568, 23594);

  const sharedImportNames = collectSharedImports(preCsrfBody, postCsrfBody, modularBody, errorBody);

  fs.writeFileSync(
    path.join(BOOT, "legacy-routes-pre-csrf.js"),
    buildRouteModule("registerLegacyRoutesPreCsrf", preCsrfBody, sharedImportNames.pre)
  );
  fs.writeFileSync(
    path.join(BOOT, "csrf.js"),
    buildCsrfModule(csrfBody)
  );
  fs.writeFileSync(
    path.join(BOOT, "legacy-routes-post-csrf.js"),
    buildRouteModule("registerLegacyRoutesPostCsrf", postCsrfBody, sharedImportNames.post)
  );
  fs.writeFileSync(
    path.join(BOOT, "modular-routes.js"),
    buildRouteModule("registerModularRoutes", modularBody, sharedImportNames.modular, true)
  );
  fs.writeFileSync(
    path.join(BOOT, "error-handlers.js"),
    buildRouteModule("registerErrorHandlers", errorBody, sharedImportNames.error, true)
  );

  const thinApp = `process.env.TZ = process.env.TZ || "Africa/Nairobi";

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
`;

  fs.writeFileSync(path.join(ROOT, "src/app.js"), thinApp);

  console.log("Split complete.");
  console.log("Shared exports:", uniqueExports.length + 3);
  console.log(JSON.stringify({ exportNames: uniqueExports.length, pre: sharedImportNames.pre.length, post: sharedImportNames.post.length }, null, 2));
}

function collectSharedImports(...blocks) {
  const allText = blocks.join("\n");
  const sharedKeys = Object.keys(require(path.join(BOOT, "shared.js")));
  const used = sharedKeys.filter((name) => {
    const re = new RegExp(`\\b${name}\\b`);
    return re.test(allText);
  });
  return {
    pre: filterUsed(sliceLines(readLines(), 3385, 21652), sharedKeys),
    post: filterUsed(sliceLines(readLines(), 21700, 22577), sharedKeys),
    modular: filterUsed(sliceLines(readLines(), 22580, 23566), sharedKeys),
    error: filterUsed(sliceLines(readLines(), 23568, 23594), sharedKeys)
  };
}

function filterUsed(text, sharedKeys) {
  return sharedKeys.filter((name) => new RegExp(`\\b${name}\\b`).test(text));
}

function buildRouteModule(fnName, body, sharedNames, fixRoutesPath = false) {
  let fixed = fixBootstrapPaths(body);
  if (fixRoutesPath) {
    fixed = fixed.replace(/require\("\.\.\/routes\//g, 'require("../../routes/');
  }
  const destruct = sharedNames.length
    ? `const {\n  ${sharedNames.join(",\n  ")}\n} = require("./shared");\n\n`
    : `const shared = require("./shared");\n\n`;
  return `"use strict";

${destruct}function ${fnName}(app) {
${fixed.split("\n").map((l) => (l ? `  ${l}` : l)).join("\n")}
}

module.exports = { ${fnName} };
`;
}

function buildCsrfModule(body) {
  return `"use strict";

const crypto = require("crypto");
const { asyncHandler } = require("./shared");

function registerCsrf(app) {
${fixBootstrapPaths(body).split("\n").map((l) => (l ? `  ${l}` : l)).join("\n")}
}

module.exports = { registerCsrf };
`;
}

// Defer collectSharedImports until after shared.js exists - fix order in main()
const origMain = main;
module.exports = { main };

if (require.main === module) {
  // Two-pass: write shared first, then route modules with imports
  const lines = readLines();
  fs.mkdirSync(BOOT, { recursive: true });

  const crossBoundary = `
function skipRateLimit(_req, _res, next) {
  return next();
}

const uploadsPath = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath, { recursive: true });
}
`;

  const jwtBlock = sliceLines(lines, 167, 174);
  const helpersBody = sliceLines(lines, 348, 3384);
  const safeParseJsonBlock = sliceLines(lines, 21694, 21698);
  const routeScopeHelpers = [sliceLines(lines, 3458, 3488), sliceLines(lines, 4232, 4503)].join("\n\n");
  const importSection = buildImportSection(lines);
  const sharedBodyRaw = `${importSection}\n\n${jwtBlock}\n\n${crossBoundary}\n\n${helpersBody}\n\n${routeScopeHelpers}\n\n${safeParseJsonBlock}\n`;
  const sharedBody = fixBootstrapPaths(sharedBodyRaw);
  const importAndJwt = `${importSection}\n\n${jwtBlock}\n`;
  const helpersPart = `${crossBoundary}\n\n${helpersBody}\n\n${routeScopeHelpers}\n\n${safeParseJsonBlock}\n`;

  const uniqueExports = [
    ...new Set([
      ...extractModuleLevelImportNames(importAndJwt),
      ...extractModuleLevelNames(importAndJwt),
      ...extractModuleLevelNames(helpersPart)
    ])
  ]
  const requiredExports = [
    "parseStoredJson",
    "pickFields",
    "ensureInstitutionUserSerialAssignments",
    "ensureJoelOminoLearnerLinAssignments",
    "formatInstitutionUserSerial",
    "shouldAssignInstitutionUserSerial",
    "nextInstitutionUserSerial",
    "normalizeRegistryPersonName",
    "registryNameTokenMatches",
    "registryPersonNameMatches",
    "INSTITUTION_USER_SERIAL_EXEMPT_ROLES",
    "JOEL_OMINO_TEACHER_REGISTRY_ORDER"
  ];
  for (const name of requiredExports) {
    if (isExportable(sharedBody, name) && !uniqueExports.includes(name)) {
      uniqueExports.push(name);
    }
  }
  uniqueExports.sort();

  fs.writeFileSync(
    path.join(BOOT, "shared.js"),
    `"use strict";\n\n${sharedBody}\n\nmodule.exports = {\n${uniqueExports.map((n) => `  ${n},`).join("\n")}\n};\n`
  );

  // middleware
  let middlewareBody = sliceLines(lines, 175, 346);
  middlewareBody = middlewareBody.replace(
    /const \{ institutionUploadsGate \} = require\([^)]+\);\n/,
    ""
  );
  middlewareBody = middlewareBody.replace(
    /await auditLog\(req\.user, "TENANT_SCOPE_VIOLATION"[\s\S]*?\}\);/,
    `await query(
        \`INSERT INTO activity_logs
          (institution_id, actor_user_id, actor_role, action, entity_name, entity_id, details_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)\`,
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
      );`
  );

  fs.writeFileSync(
    path.join(BOOT, "middleware.js"),
    `"use strict";\n\nconst path = require("path");\nconst fs = require("fs");\nconst express = require("express");\nconst cors = require("cors");\nconst compression = require("compression");\nconst rateLimit = require("express-rate-limit");\nconst helmet = require("helmet");\nconst cookieParser = require("cookie-parser");\nconst { cacheMiddleware } = require("../middleware/cache");\nconst { institutionUploadsGate } = require("../middleware/institutionUploadsGate");\nconst { registerSecurityStateGate } = require("../middleware/securityStateGate");\nconst { registerPlatformTenantGate } = require("../middleware/tenantGate");\nconst { auth } = require("../middleware/auth");\nconst { query } = require("../config/db");\nconst { frontendOrigin } = require("./shared");\n\nfunction registerMiddleware(app) {\n${middlewareBody.split("\n").map((l) => (l ? `  ${l}` : l)).join("\n")}\n}\n\nmodule.exports = { registerMiddleware };\n`
  );

  const sharedKeys = Object.keys(require(path.join(BOOT, "shared.js")));

  const ranges = [
    ["legacy-routes-pre-csrf.js", "registerLegacyRoutesPreCsrf", 3385, 21652, false],
    ["legacy-routes-post-csrf.js", "registerLegacyRoutesPostCsrf", 21700, 22577, false],
    ["modular-routes.js", "registerModularRoutes", 22580, 23566, true],
    ["error-handlers.js", "registerErrorHandlers", 23568, 23594, true]
  ];

  for (const [file, fn, start, end, fixRoutes] of ranges) {
    let body = sliceLines(lines, start, end);
    if (file === "legacy-routes-pre-csrf.js") {
      body = body
        .replace(
          /function pickFields[\s\S]*?^}\r?\n\r?\nfunction parseStoredJson[\s\S]*?^}\r?\n\r?\n/m,
          ""
        )
        .replace(
          /^const INSTITUTION_USER_SERIAL_EXEMPT_ROLES[\s\S]*?^async function ensureJoelOminoLearnerLinAssignments[\s\S]*?^}\r?\n\r?\n/m,
          ""
        );
    }
    const used = sharedKeys.filter((n) => new RegExp(`\\b${n}\\b`).test(body));
    fs.writeFileSync(path.join(BOOT, file), buildRouteModule(fn, body, used, fixRoutes));
  }

  const csrfBody = sliceLines(lines, 21654, 21692);
  fs.writeFileSync(path.join(BOOT, "csrf.js"), buildCsrfModule(csrfBody));

  fs.writeFileSync(
    path.join(ROOT, "src/app.js"),
    `process.env.TZ = process.env.TZ || "Africa/Nairobi";\n\nconst express = require("express");\nconst { registerMiddleware } = require("./bootstrap/middleware");\nconst { registerLegacyRoutesPreCsrf } = require("./bootstrap/legacy-routes-pre-csrf");\nconst { registerCsrf } = require("./bootstrap/csrf");\nconst { registerLegacyRoutesPostCsrf } = require("./bootstrap/legacy-routes-post-csrf");\nconst { registerModularRoutes } = require("./bootstrap/modular-routes");\nconst { registerErrorHandlers } = require("./bootstrap/error-handlers");\n\nconst app = express();\n\nregisterMiddleware(app);\nregisterLegacyRoutesPreCsrf(app);\nregisterCsrf(app);\nregisterLegacyRoutesPostCsrf(app);\nregisterModularRoutes(app);\nregisterErrorHandlers(app);\n\nmodule.exports = app;\n`
  );

  console.log("Stage 2-6 split written. Shared exports:", sharedKeys.length);
}
