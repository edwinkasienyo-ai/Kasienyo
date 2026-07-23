"use strict";
const fs = require("fs");
const path = require("path");
const appPath = path.join(__dirname, "..", "src", "app.js");
let src = fs.readFileSync(appPath, "utf8");
const needle = "// === Modular route registrations (restored after disk cleanup) ===\ntry {";
const insert = `// === Modular route registrations (restored after disk cleanup) ===
function resolvePlatformServiceInstitutionScope(user, requestedInstitutionId) {
  const requested = Number(requestedInstitutionId || 0);
  if (canManageAcrossInstitutions(user) && requested) return requested;
  return Number(user?.institution_id || 0) || null;
}

try {`;
if (!src.includes(needle)) {
  console.error("Mount block needle not found");
  process.exit(1);
}
src = src.replace(needle, insert);
fs.writeFileSync(appPath, src);
console.log("Added resolvePlatformServiceInstitutionScope");
