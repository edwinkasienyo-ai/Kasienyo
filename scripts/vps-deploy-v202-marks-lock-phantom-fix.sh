#!/usr/bin/env bash
# v202 — Marks entry lock respects open window + PP duplication save fix + system audit
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v202 marks-lock-phantom-fix deploy"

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

echo "[IMIS] System-wide phantom composite audit (dry-run detect)…"
node scripts/audit-correct-phantom-composite-marks.js --dry-run || echo "WARN: dry-run audit failed"

echo "[IMIS] Applying phantom composite correction (all institutions)…"
node scripts/audit-correct-phantom-composite-marks.js --apply || echo "WARN: correction script failed"

echo "[IMIS] Joel Omino (inst 3) targeted purge…"
node scripts/purge-phantom-composite-marks-joel.js --institution 3 --grades "Grade 7,Grade 8,Grade 9" || echo "WARN: Joel purge failed"

echo "[IMIS] Wanyama (inst 4) targeted purge…"
node scripts/purge-phantom-composite-marks-joel.js --institution 4 --grades "Grade 7,Grade 8,Grade 9" || echo "WARN: Wanyama purge failed"

echo "[IMIS] Live verify:"
curl -sS -m 12 -k "https://www.theimis.com/dashboard.html" 2>/dev/null | grep -o '202-marks-lock-phantom-fix' | head -1 || echo "WARN: v202 cache bust missing"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=202-marks-lock-phantom-fix" 2>/dev/null | grep -o 'rev723-marks-lock-phantom-v202' | head -1 || echo "WARN: REV missing"
curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 OK]"
echo "[IMIS] v202 complete — hard refresh Marks Entry (Ctrl+Shift+R)"
