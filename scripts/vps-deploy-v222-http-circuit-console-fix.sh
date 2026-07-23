#!/usr/bin/env bash
# v222 — Central HTTP circuit breaker + marks-entry auth poll throttle
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
cd "$IMIS_ROOT"

echo "[IMIS] v222 http-circuit console-fix deploy"

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

if command -v pm2 >/dev/null 2>&1; then
  pm2 restart imis --update-env || true
  pm2 save || true
  sleep 6
fi

curl -fsS -m 12 http://127.0.0.1:5002/api/health && echo " health OK"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-http-circuit.js?v=222-http-circuit-console-fix" 2>/dev/null | grep -o 'IMIS_HTTP' | head -1 || echo "WARN: IMIS_HTTP missing"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=222-http-circuit-console-fix" 2>/dev/null | grep -o 'rev742-http-circuit-v222' | head -1 || echo "WARN: REV missing"

if [ -f scripts/vps-verify-exam-perf-v220.js ]; then
  node scripts/vps-verify-exam-perf-v220.js || true
fi

echo "[IMIS] v222 complete — hard refresh browser (Ctrl+Shift+R)"
