#!/usr/bin/env bash
# v218 — PM2 crash-loop recovery: fix duplicate learner serials + stable restart
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
cd "$IMIS_ROOT"

echo "[IMIS] v218 server-recovery deploy"

echo "[IMIS] Fixing duplicate learner serials..."
node scripts/hotfix-learner-serial-dupes.js || echo "WARN: serial hotfix non-zero"

if command -v pm2 >/dev/null 2>&1; then
  pm2 restart imis --update-env || pm2 restart all --update-env || true
  pm2 save || true
  sleep 6
  pm2 status imis 2>/dev/null | head -8 || pm2 list | head -12
fi

curl -fsS -m 12 http://127.0.0.1:5002/api/health && echo " health OK"
curl -sS -m 12 -k -o /dev/null -w "styles:%{http_code}\n" https://www.theimis.com/styles.css || true
curl -sS -m 12 -k -o /dev/null -w "health:%{http_code}\n" https://www.theimis.com/api/health || true
echo "[IMIS] v218 complete"
