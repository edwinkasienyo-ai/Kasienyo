#!/usr/bin/env bash
# Deploy v280 comprehensive fixes + G9 audit + Wanyama fix + OpenAI OCR
set -euo pipefail
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
cd "$IMIS_ROOT"

echo "=== Sync public assets ==="
bash scripts/sync-public-into-docker-on-vps.sh

echo "=== Verify v280 cache bust ==="
grep -o 'v=280-comprehensive-fix' public/dashboard.html | head -3
docker exec imis_app grep -o 'v=280-comprehensive-fix' /app/public/dashboard.html | head -3

echo "=== OpenAI OCR provider ==="
docker exec imis_app node -e "
const p=require('./src/services/ocr/cloudOcrProvider');
console.log(JSON.stringify(p.getOcrProviderInfo(), null, 2));
" 2>/dev/null || echo "WARN: could not read OCR provider info"

echo "=== G9 composite totals fix ==="
docker exec imis_app node scripts/fix-g9-composite-totals-batch56.js 2>&1 | tail -20

echo "=== G9 audit ==="
docker exec imis_app node scripts/audit-g9-batch56-complete.js 2>&1 | tail -40

echo "=== Rebuild moderation batch 56 ==="
docker exec imis_app node scripts/vps-g9-process-moderation-batch56.js 2>&1 | tail -15

echo "=== Wanyama institution fix ==="
docker exec imis_app node scripts/fix-wanyama-user-link.js 2>&1 | tail -25

echo "=== Health ==="
curl -sS http://127.0.0.1:8080/api/health/live
echo
echo "=== Done v280 ==="
