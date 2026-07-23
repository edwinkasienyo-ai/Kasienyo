#!/usr/bin/env node
"use strict";
const svc = require("/var/www/imis/src/services/institutionMeritReportService");
const { getPool } = require("/var/www/imis/src/db/pool");

async function q(sql, p) {
  const [rows] = await getPool().query(sql, p);
  return rows;
}

async function bench(label, opts) {
  const t = Date.now();
  const r = await svc.buildInstitutionMeritReport(q, 3, opts);
  const ms = Date.now() - t;
  const rows = r.report?.rows?.length || r.report?.grade_sections?.length || 0;
  console.log(`${label}: ${ms}ms rows=${rows} err=${r.error || r.user_message || "none"}`);
  return r;
}

(async () => {
  await bench("MT fresh", { batch_number: "26-27-02-MT-ALL", fresh: true });
  await bench("MT cached", { batch_number: "26-27-02-MT-ALL", fresh: false });
  await bench("ET cached", { batch_number: "26-27-01-ET-ALL-001", fresh: false });
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
