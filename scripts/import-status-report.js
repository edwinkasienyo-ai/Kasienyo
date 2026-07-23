#!/usr/bin/env node
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const { query } = require("../src/config/db");
const fs = require("fs");
(async () => {
  const r = await query(
    `SELECT full_name FROM learners WHERE institution_id=3 AND status='Active' AND full_name LIKE '%ONSAR%'`
  );
  console.log("ONSAR names:", r.map((x) => x.full_name).join(", ") || "(none)");
  const report = JSON.parse(
    fs.readFileSync(require("path").join(__dirname, "data/joel-handwritten-import-report.json"), "utf8")
  );
  const unmatched = (report.sections || []).flatMap((s) => s.unmatched || []);
  console.log("Unmatched count:", unmatched.length);
  unmatched.slice(0, 20).forEach((u) => console.log(" -", u.name || u, "@", u.section || ""));
  process.exit(0);
})();
