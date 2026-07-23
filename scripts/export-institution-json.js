#!/usr/bin/env node
"use strict";
/**
 * Export one institution (+ learners) as JSON. Run on production inside Docker.
 * Example: node scripts/export-institution-json.js --code=043/CS/001
 *          node scripts/export-institution-json.js --code=043/CS/001 --out=backups/wanyama.json
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");

function arg(name, fallback = "") {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : fallback;
}

(async () => {
  const code = arg("code");
  const id = Number(arg("id", "0"));
  if (!code && !id) {
    console.error("Usage: --code=043/CS/001 OR --id=4");
    process.exit(1);
  }
  const instRows = await query(
    id
      ? `SELECT * FROM institutions WHERE id = ? LIMIT 1`
      : `SELECT * FROM institutions WHERE institution_code = ? LIMIT 1`,
    [id || code]
  );
  if (!instRows.length) {
    console.error("Institution not found.");
    process.exit(1);
  }
  const institution = instRows[0];
  const institutionId = Number(institution.id);
  const learners = await query(
    `SELECT * FROM learners WHERE institution_id = ? ORDER BY id`,
    [institutionId]
  );
  const payload = {
    exported_at: new Date().toISOString(),
    institution,
    learners: learners || []
  };
  const out = arg("out");
  const json = JSON.stringify(payload);
  if (out) {
    const file = path.resolve(out);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, json, "utf8");
    console.error(`Exported to ${file}`);
  } else {
    process.stdout.write(json);
  }
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
