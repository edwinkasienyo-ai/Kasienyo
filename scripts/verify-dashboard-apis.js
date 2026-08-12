#!/usr/bin/env node
"use strict";
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });

async function get(base, token, path) {
  const res = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) { /* */ }
  return { status: res.status, json, text: text.slice(0, 300) };
}

async function issueHoiToken(institutionId = 3) {
  const { query } = require("../src/config/db");
  const { issueToken } = require("../src/bootstrap/shared");
  const rows = await query(
    `SELECT id, username, role, full_name, institution_id
     FROM users
     WHERE institution_id = ? AND is_active = 1
       AND role IN ('HEAD_OF_INSTITUTION','HEAD_OF_INSTITUTION_2','SUPER_SYSTEM_DEVELOPER','ADMIN')
     ORDER BY FIELD(role,'SUPER_SYSTEM_DEVELOPER','HEAD_OF_INSTITUTION','HEAD_OF_INSTITUTION_2','ADMIN')
     LIMIT 1`,
    [institutionId]
  );
  const u = rows[0];
  if (!u) throw new Error(`No HOI/admin user for institution ${institutionId}`);
  return issueToken({
    id: u.id,
    role: u.role,
    institution_id: u.institution_id,
    full_name: u.full_name,
    username: u.username,
    login_session_started_at: new Date().toISOString().slice(0, 19).replace("T", " ")
  });
}

async function main() {
  const base = process.env.IMIS_VERIFY_BASE || "http://127.0.0.1:5080";
  const token = await issueHoiToken(3);
  console.log("Using signed JWT for institution 3 HOI/admin");

  const tests = [
    ["/api/moe/dashboard/enrollment?institution_id=3", (j) => Array.isArray(j.gradeStreamGrid) && j.gradeStreamGrid.length > 0],
    ["/api/tsc/dashboard/la-ratio?institution_id=3", (j) => Array.isArray(j.coverageSections) && j.coverageSections.length > 0],
    ["/api/tsc/dashboard/establishment?institution_id=3", (j) => Array.isArray(j.rows) && j.rows.some((r) => r.total > 0)],
    ["/api/tsc/dashboard/teachers?institution_id=3", (j) => Array.isArray(j.teachers) && j.teachers.length > 0],
    ["/api/dashboard/exam/performance?institution_id=3", (j) => (j.currentExam?.byGrade?.length || j.byGrade?.length || 0) > 0]
  ];
  const results = [];
  for (const [p, okFn] of tests) {
    const r = await get(base, token, p);
    results.push({
      path: p,
      status: r.status,
      pass: r.status === 200 && okFn(r.json || {}),
      sample: JSON.stringify(r.json).slice(0, 160)
    });
  }
  console.log(JSON.stringify(results, null, 2));
  process.exit(results.every((r) => r.pass) ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
