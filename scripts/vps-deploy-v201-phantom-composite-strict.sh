#!/usr/bin/env bash
# v201 — Strict phantom PP1/GRM cleanup + per-LA load fix (Joel Omino G7–9)
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v201 phantom-composite-strict deploy"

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

echo "[IMIS] Purging phantom mirrored PP1/GRM rows (Joel Omino)…"
node scripts/purge-phantom-composite-marks-joel.js --institution 3 --grades "Grade 7,Grade 8,Grade 9" || echo "WARN: purge script failed"

echo "[IMIS] Live verify:"
curl -sS -m 12 -k "https://www.theimis.com/dashboard.html" 2>/dev/null | grep -o '201-phantom-composite-strict' | head -1 || echo "WARN: v201 cache bust missing"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=201-phantom-composite-strict" 2>/dev/null | grep -o 'rev722-phantom-composite-v201' | head -1 || echo "WARN: REV missing"
curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 OK]"
echo "[IMIS] v201 complete — hard refresh Marks Entry (Ctrl+Shift+R)"
