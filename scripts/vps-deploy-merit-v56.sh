#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
sed -i 's/\r$//' scripts/flush-moderation-cache.js 2>/dev/null || true
NODE_NO_WARNINGS=1 node <<'NODE'
require("dotenv").config();
const { query } = require("./src/config/db");
const wf = require("./src/services/examWorkflowPipelineService");
(async () => {
  const inst = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
  const rows = await query(
    "SELECT id FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1",
    [inst, "26-27-02-MT-ALL-001"]
  );
  const batchId = rows[0]?.id;
  if (!batchId) throw new Error("Batch not found");
  console.log("[v56] Reprocessing moderation for batch", batchId);
  const r = await wf.processModeration(query, inst, batchId, {}, 1);
  console.log("[v56] Moderation learners:", r?.marks_json?.learners?.length || 0);
  console.log("[v56] Moderation reprocess done");
})().catch((e) => { console.error(e); process.exit(1); });
NODE
echo "[v56] Flushing moderation cache..."
timeout 120 node scripts/flush-moderation-cache.js 2>/dev/null || true
echo "[v56] Restarting PM2..."
timeout 90 pm2 restart imis 2>&1 | tail -5 || pm2 restart imis --force 2>&1 | tail -3
sleep 5
echo "[v56] Version tag:"
grep -o 'v56-merit-total-only-fix' public/js/imis-merit-list-report.js | head -1
echo "[v56] Health:"
curl -sf -m 10 http://127.0.0.1:5002/api/health && echo " health_ok" || echo " health_pending"
echo "[v56] DEPLOY COMPLETE"
