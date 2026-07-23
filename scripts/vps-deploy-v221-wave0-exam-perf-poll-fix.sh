#!/usr/bin/env bash
# v221 — Wave 0: isJoel fix, endpoint polling circuit breaker, fixed REV reload
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
cd "$IMIS_ROOT"

echo "[IMIS] v221 wave0 exam-perf-poll-fix deploy"

node -e "require('./routes/dashboard-api.js'); console.log('dashboard-api OK');" 2>/dev/null || true

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

if command -v pm2 >/dev/null 2>&1; then
  pm2 restart imis --update-env || true
  pm2 save || true
  sleep 6
  pm2 status imis 2>/dev/null | head -8 || true
fi

curl -fsS -m 12 http://127.0.0.1:5002/api/health && echo " health OK"
curl -sS -m 12 -k "https://www.theimis.com/dashboard.html" 2>/dev/null | grep -o '221-wave0-exam-perf-poll-fix' | head -1 || echo "WARN: dashboard cache bust missing"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=221-wave0-exam-perf-poll-fix" 2>/dev/null | grep -o 'rev741-wave0-exam-perf-poll-fix-v221' | head -1 || echo "WARN: REV missing"

if [ -f scripts/vps-verify-exam-perf-v220.js ]; then
  echo "[IMIS] Running exam performance verify..."
  node scripts/vps-verify-exam-perf-v220.js || echo "WARN: verify script returned non-zero"
fi

echo "[IMIS] v221 complete"
