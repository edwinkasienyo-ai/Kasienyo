#!/usr/bin/env bash
# v203 — Nominal roll re-register fix + English PP alias phantom purge (Joel Omino G9)
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v203 nominal-roll-english-fix deploy"

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

if command -v pm2 >/dev/null 2>&1; then
  pm2 restart imis --update-env || pm2 restart all --update-env || true
  pm2 save || true
  pm2 status imis 2>/dev/null | head -8 || pm2 list | head -12
fi

if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  docker restart "$CONTAINER" || true
  sleep 8
fi

echo "[IMIS] Fix stuck removed nominal-roll rows (re-activate on current batch)…"
node -e "
require('dotenv').config();
const {query}=require('./src/config/db');
(async()=>{
  const r=await query(\`
    UPDATE exam_candidate_registrations c
    INNER JOIN exam_batch_numbers b ON b.institution_id=c.institution_id AND b.id=c.batch_id
    SET c.status='registered', c.updated_at=NOW()
    WHERE c.institution_id=3 AND LOWER(TRIM(COALESCE(c.status,'')))='removed' AND c.batch_id IS NOT NULL
  \`).catch(()=>({affectedRows:0}));
  console.log('[IMIS] Reactivated removed registrations:', r?.affectedRows ?? r?.changedRows ?? 0);
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
" || echo "WARN: reactivate script failed"

echo "[IMIS] Purge English composite phantoms — Joel Omino all batches…"
node scripts/purge-phantom-composite-marks-joel.js --institution 3 --grades "Grade 7,Grade 8,Grade 9" || echo "WARN: Joel purge failed"

for BATCH in "26-27-02-ET-SEL-001" "26-27-02-E1-SEL-001" "24-27-02-E1-SEL-001"; do
  echo "[IMIS] Purge batch ${BATCH}…"
  node scripts/purge-phantom-composite-marks-joel.js --institution 3 --batch "${BATCH}" --grades "Grade 9" || true
done

echo "[IMIS] Live verify:"
curl -sS -m 12 -k "https://www.theimis.com/dashboard.html" 2>/dev/null | grep -o '203-nominal-roll-english-fix' | head -1 || echo "WARN: v203 cache bust missing"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=203-nominal-roll-english-fix" 2>/dev/null | grep -o 'rev724-nominal-roll-english-v203' | head -1 || echo "WARN: REV missing"
curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 OK]"
echo "[IMIS] v203 complete — hard refresh (Ctrl+Shift+R)"
