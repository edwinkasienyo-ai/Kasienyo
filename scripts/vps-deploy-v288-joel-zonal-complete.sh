#!/usr/bin/env bash
# v288 — G9 zonal complete: 267 register learners, gender fix, PP authority, host public deploy
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
WEB="${IMIS_ROOT}/public"
cd "$IMIS_ROOT"

echo "[v288] Joel G9 zonal complete — register 267, gender, PP gaps"

mkdir -p "$WEB/js" "$WEB/data"
# Host nginx serves $WEB directly; SCP uploads land here already.

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

if command -v pm2 >/dev/null 2>&1; then
  pm2 reload imis --update-env 2>/dev/null || pm2 restart imis --update-env || true
fi

echo "[v288] DB fixes..."
node scripts/apply-g9-gender-fix-batch56.js 2>/dev/null || echo "WARN: gender fix skipped"
node scripts/fix-g9-composite-from-photo-batch56.js --rebuild-moderation 2>/dev/null || echo "WARN: PP composite fix skipped"
node scripts/audit-g9-register-vs-merit-batch56.js 2>/dev/null || true
node scripts/audit-g9-zonal-pp-gaps-batch56.js 2>/dev/null | tail -20 || true

if command -v nginx >/dev/null 2>&1; then
  nginx -t 2>/dev/null && systemctl reload nginx 2>/dev/null || service nginx reload 2>/dev/null || true
fi

echo "[v288] verify host public:"
grep -o 'rev723-joel-zonal-complete-v288' "$WEB/js/imis-merit-list-report.js" | head -1 || echo "WARN: REV missing on host"
grep -o '288-joel-zonal-complete' "$WEB/dashboard.html" | head -1 || echo "WARN: dashboard cache missing"
curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " health OK" || echo "WARN: health check"

echo "[v288] deploy complete"
