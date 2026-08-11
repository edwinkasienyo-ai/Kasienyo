#!/bin/bash
set -euo pipefail
cd /var/www/imis

echo "=== V281 comprehensive fix ==="
bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true

echo "--- Sync scripts into Docker ---"
for f in fix-g9-composite-from-photo-batch56.js dedupe-g9-batch56-complete.js merge-g9-name-variants-batch56.js infer-joel-g9-gender-from-names.js fix-wanyama-staff-login.js fix-wanyama-user-link.js report-g9-top10-batch56.js vps-g9-process-moderation-batch56.js; do
  [ -f "scripts/$f" ] && docker cp "scripts/$f" "imis_app:/app/scripts/$f" && echo "  synced $f"
done
[ -f scripts/data/wanyama-staff.json ] && docker exec imis_app mkdir -p /app/scripts/data && docker cp scripts/data/wanyama-staff.json imis_app:/app/scripts/data/wanyama-staff.json
# Photo JSON data (if present)
[ -d scripts/data ] && docker cp scripts/data/. imis_app:/app/scripts/data/ 2>/dev/null || true

echo "--- G9 composite fix from photo (batch 56) ---"
docker exec imis_app node /app/scripts/fix-g9-composite-from-photo-batch56.js 2>&1 || echo "WARN: composite fix failed"

echo "--- Rebuild moderation ---"
docker exec imis_app node /app/scripts/vps-g9-process-moderation-batch56.js 2>&1 || echo "WARN: moderation rebuild failed"

echo "--- G9 dedupe Orange stream ---"
docker exec imis_app node /app/scripts/dedupe-g9-batch56-complete.js 2>&1 || echo "WARN: dedupe failed"

echo "--- G9 name variants merge ---"
docker exec imis_app node /app/scripts/merge-g9-name-variants-batch56.js 2>&1 || echo "WARN: name merge failed"

echo "--- G9 gender inference ---"
docker exec imis_app node /app/scripts/infer-joel-g9-gender-from-names.js 2>&1 || echo "WARN: gender failed"

echo "--- Wanyama staff login fix ---"
docker exec imis_app node /app/scripts/fix-wanyama-staff-login.js 2>&1 || echo "WARN: wanyama staff failed"

echo "--- Wanyama user link ---"
docker exec imis_app node /app/scripts/fix-wanyama-user-link.js 2>&1 || echo "WARN: wanyama link failed"

echo "--- Top 10 G9 report ---"
docker exec imis_app node /app/scripts/report-g9-top10-batch56.js 2>&1 || echo "WARN: top10 failed"

echo "--- Marks >100 audit ---"
docker exec imis_app node -e "
require('dotenv').config();
const {query}=require('./src/config/db');
(async()=>{
  const r=await query(\`SELECT l.full_name,l.stream,m.learning_area,m.marks FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9' AND m.marks>100\`);
  console.log('marks_over_100:', r.length);
  r.slice(0,20).forEach(x=>console.log(' ',x.stream,x.full_name,x.learning_area,x.marks));
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
" 2>&1 || true

pm2 reload imis --update-env 2>/dev/null || true
echo "=== V281 done ==="
