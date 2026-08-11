#!/usr/bin/env node
"use strict";
require("dotenv").config();
const mysql = require("mysql2/promise");

const CATALOG_TABLES = [
  "exam_assessment_mappings",
  "exam_config_sessions",
  "acad_calendar_terms",
  "exam_workflow_gates",
  "exam_module_registry",
  "exam_module_items",
  "acad_curric_master",
  "public_resource_library",
  "public_resource_store_config",
  "institution_lesson_reminder_settings",
  "formative_assessments",
];

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system",
  });
  const out = {};
  for (const t of CATALOG_TABLES) {
    try {
      const [r] = await conn.query(`SELECT COUNT(*) AS c FROM \`${t}\``);
      out[t] = r[0].c;
    } catch (e) {
      out[t] = { error: e.message };
    }
  }
  console.log(JSON.stringify(out, null, 2));
  await conn.end();
}
main();
