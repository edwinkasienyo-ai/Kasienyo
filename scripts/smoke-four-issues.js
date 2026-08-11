#!/usr/bin/env node
"use strict";
/** Quick endpoint + merit timing smoke tests (local). */
require("dotenv").config();
const jwt = require("jsonwebtoken");
const { query } = require("../src/config/db");
const examSvc = require("../src/services/examWorkflowPipelineService");

const BASE = "http://127.0.0.1:5080";
const INSTITUTION_ID = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);

function resolveJwtSecret() {
  const explicit = String(process.env.JWT_SECRET || "").trim();
  if (explicit) return explicit;
  if (process.env.NODE_ENV !== "production") return "iims-dev-insecure-secret-change-in-production";
  return "";
}

async function mintToken() {
  const rows = await query(
    `SELECT id, username, role, institution_id, full_name FROM users
     WHERE institution_id=? AND is_active=1 LIMIT 1`,
    [INSTITUTION_ID]
  );
  const u = rows[0];
  return jwt.sign(
    {
      id: u.id,
      username: u.username,
      role: u.role,
      institution_id: u.institution_id,
      full_name: u.full_name || u.username,
      login_session_started_at: new Date().toISOString().slice(0, 19).replace("T", " ")
    },
    resolveJwtSecret(),
    { expiresIn: "4h" }
  );
}

async function fetchJson(path, token) {
  const t0 = Date.now();
  const res = await fetch(`${BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  const ms = Date.now() - t0;
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text.slice(0, 300); }
  return { status: res.status, ms, body };
}

async function main() {
  const token = await mintToken();

  console.log("=== Issue 2d: endpoint checks ===");
  const portal = await fetchJson("/api/portal/current", token);
  console.log(`GET /api/portal/current → ${portal.status} in ${portal.ms}ms`);
  if (portal.status !== 200) console.log("  body:", portal.body);

  const learners = await fetchJson("/api/admission/learners?limit=5", token);
  console.log(`GET /api/admission/learners → ${learners.status} in ${learners.ms}ms`);
  if (learners.status !== 200) console.log("  body:", portal.body);

  console.log("\n=== Issue 4: filters API ===");
  const filters = await fetchJson("/api/public/resource-library/filters");
  console.log(`GET /api/public/resource-library/filters → ${filters.status} in ${filters.ms}ms`);
  if (filters.body?.filters) {
    console.log(`  grades: ${(filters.body.filters.grade || []).length}, types: ${(filters.body.resource_type_groups || []).length}`);
  }

  console.log("\n=== Issue 3: merit list build timing ===");
  const batches = await query(
    `SELECT id, batch_number, grade FROM exam_batch_numbers
     WHERE institution_id=? AND status='active'
     ORDER BY id DESC LIMIT 5`,
    [INSTITUTION_ID]
  );
  const batch = batches[0];
  if (!batch) {
    console.log("No active batch found for institution", INSTITUTION_ID);
    process.exit(0);
  }
  console.log(`Using batch ${batch.batch_number} (id=${batch.id}, grade=${batch.grade})`);

  const users = await query(`SELECT id FROM users WHERE institution_id=? LIMIT 1`, [INSTITUTION_ID]);
  const userId = users[0]?.id;

  const t0 = Date.now();
  const result = await examSvc.generateMeritList(query, INSTITUTION_ID, batch.id, userId);
  const ms = Date.now() - t0;
  console.log(`generateMeritList completed in ${ms}ms`);
  if (result.error) {
    console.log("  error:", result.error, "status:", result.status);
  } else {
    console.log(`  entries: ${result.list_json?.entries?.length || 0}`);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
