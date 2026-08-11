const fs = require("fs");
const file = "/var/www/imis/src/app.js";
let src = fs.readFileSync(file, "utf8");
const marker = "// API 404 — must stay after every /api/* route registration.";
const block = `try {
  app.use(require("../routes/public-resource-library"));
  console.log("[IIMS] Public resource library API mounted at /api/public/resource-library");
} catch (prlErr) {
  console.warn("Public resource library routes not mounted:", prlErr.message);
}

`;
if (src.includes("public-resource-library")) {
  console.log("ALREADY_PATCHED");
  process.exit(0);
}
if (!src.includes(marker)) {
  console.error("MARKER_NOT_FOUND");
  process.exit(1);
}
src = src.replace(marker, block + marker);
fs.writeFileSync(file, src);
console.log("PATCH_OK");