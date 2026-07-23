#!/usr/bin/env bash
# v190 — All marks visible + entry auth simplify + teacher access
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v190 all-marks-visible deploy"

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  sed -i 's/\r$//' scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

if command -v pm2 >/dev/null 2>&1; then
  pm2 restart imis --update-env || pm2 restart all --update-env || true
  pm2 save || true
fi

if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  docker restart "$CONTAINER" || true
  sleep 10
fi

if [ -f scripts/audit-new-batch-marks-md.js ]; then
  node scripts/audit-new-batch-marks-md.js --batch=26-27-02-ET-SEL-001 > /tmp/marks-audit-v190.log 2>&1 || true
  if [ -f reports/new-batch-marks-audit.md ]; then
    echo "[IMIS] Marks audit written to reports/new-batch-marks-audit.md"
    head -n 40 reports/new-batch-marks-audit.md || true
  fi
fi

curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 health OK]" || echo "[WARN] PM2 health failed"
echo "[IMIS] v190 deploy complete."
