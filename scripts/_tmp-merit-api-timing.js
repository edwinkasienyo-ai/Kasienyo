require("dotenv").config();
const jwt = require("jsonwebtoken");
const { query } = require("../src/config/db");

function secret() {
  return process.env.JWT_SECRET || "iims-dev-insecure-secret-change-in-production";
}

(async () => {
  const u = (await query(`SELECT id, username, role, institution_id, full_name FROM users WHERE institution_id=3 LIMIT 1`))[0];
  const token = jwt.sign({ id: u.id, username: u.username, role: u.role, institution_id: u.institution_id, full_name: u.full_name, login_session_started_at: "2026-08-04 13:30:00" }, secret(), { expiresIn: "4h" });
  const base = "http://127.0.0.1:5080/api/exam-engine/workflow";
  const h = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  for (const [label, url, init] of [
    ["GET merit-list", `${base}/merit-list/56`, { method: "GET", headers: h }],
    ["POST generate", `${base}/merit-list/56/generate`, { method: "POST", headers: h, body: "{}" }]
  ]) {
    const t0 = Date.now();
    const res = await fetch(url, init);
    const ms = Date.now() - t0;
    const j = await res.json().catch(() => ({}));
    console.log(`${label}: ${res.status} in ${ms}ms entries=${j.list_json?.entries?.length ?? j.entries?.length ?? "?"}`);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
