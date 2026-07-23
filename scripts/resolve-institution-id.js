#!/usr/bin/env node
"use strict";
console.log = (...args) => console.error(...args);
require("dotenv").config();
const { query } = require("../src/config/db");

function arg(name, fallback = "") {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : fallback;
}

(async () => {
  const code = arg("code");
  const id = Number(arg("id", "0"));
  if (id) {
    process.stdout.write(String(id));
    process.exit(0);
  }
  if (!code) {
    console.error("Usage: --code=043/CS/001 OR --id=4");
    process.exit(1);
  }
  const rows = await query(
    `SELECT id FROM institutions WHERE institution_code = ? LIMIT 1`,
    [code]
  );
  process.stdout.write(String(rows[0]?.id || 0));
  process.exit(rows[0]?.id ? 0 : 1);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
