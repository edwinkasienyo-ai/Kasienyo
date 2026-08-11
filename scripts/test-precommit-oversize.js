"use strict";
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const dir = path.join(__dirname, "../public/js/modules/governance-test");
const file = path.join(dir, "oversize-test.js");
fs.mkdirSync(dir, { recursive: true });
let body = "/* oversize pre-commit test */\n";
for (let i = 0; i < 850; i++) body += `// line ${i}\n`;
fs.writeFileSync(file, body);
try {
  execSync("node scripts/check-module-size.js", { stdio: "inherit" });
  console.error("ERROR: check should have failed");
  process.exit(1);
} catch (_) {
  console.log("OK: check-module-size rejected oversize file");
}
fs.rmSync(dir, { recursive: true, force: true });
console.log("Cleaned up test module");
