require("dotenv").config();
const jwt = require("jsonwebtoken");
const { query } = require("../src/config/db");
const examSvc = require("../src/services/examWorkflowPipelineService");

const INSTITUTION_ID = 3;
const BATCH_ID = Number(process.argv[2] || 56);

function resolveJwtSecret() {
  const explicit = String(process.env.JWT_SECRET || "").trim();
  if (explicit) return explicit;
  return "iims-dev-insecure-secret-change-in-production";
}

(async () => {
  const users = await query(`SELECT id FROM users WHERE institution_id=? LIMIT 1`, [INSTITUTION_ID]);
  const t0 = Date.now();
  const result = await examSvc.generateMeritList(query, INSTITUTION_ID, BATCH_ID, users[0]?.id);
  const ms = Date.now() - t0;
  console.log(`generateMeritList batch ${BATCH_ID}: ${ms}ms`);
  if (result.error) console.log("error:", result.error);
  else console.log("entries:", result.list_json?.entries?.length);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
