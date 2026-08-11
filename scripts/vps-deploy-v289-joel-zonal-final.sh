#!/usr/bin/env bash
# v289 — Joel G9 zonal final: English totals, dedupe 267, layout, signatures, pages
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
WEB="${IMIS_ROOT}/public"
cd "$IMIS_ROOT"
echo "[v289] Joel G9 zonal final deploy"
mkdir -p "$WEB/js" "$WEB/data"
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
if command -v pm2 >/dev/null 2>&1; then
  pm2 reload imis --update-env 2>/dev/null || true
fi
grep -o 'rev724-joel-zonal-final-v289' "$WEB/js/imis-merit-list-report.js" | head -1 || echo "WARN: REV missing"
grep -o '289-joel-zonal-final' "$WEB/dashboard.html" | head -1 || echo "WARN: cache missing"
echo "[v289] complete"
