#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const MODULE_KEYS = [
  "institutions",
  "students",
  "staff",
  "parents",
  "finance",
  "exams",
  "questionbanks",
  "notes",
  "attendance",
  "reports",
  "analytics",
  "uploads",
  "notifications",
  "sms",
  "otp",
  "authentication",
  "settings",
  "audit",
  "templates",
  "cms"
];

const SUB = ["controllers", "services", "repositories", "routes", "validations", "policies", "views", "tests"];

MODULE_KEYS.forEach((key) => {
  const base = path.join(ROOT, "modules", key);
  SUB.forEach((sub) => {
    const dir = path.join(base, sub);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const keep = path.join(dir, ".gitkeep");
    if (!fs.existsSync(keep)) fs.writeFileSync(keep, "", "utf8");
  });
  const readme = path.join(base, "README.md");
  if (!fs.existsSync(readme)) {
    fs.writeFileSync(
      readme,
      `# ${key} module (scaffold)\n\nRuntime logic remains in \`src/app.js\` and \`public/dashboard.js\` until extracted.\n\nPlanned layout:\n- controllers/\n- services/\n- repositories/\n- routes/\n- validations/\n`,
      "utf8"
    );
  }
});

console.log("[enterprise-scaffold] Module folders ready under modules/");
