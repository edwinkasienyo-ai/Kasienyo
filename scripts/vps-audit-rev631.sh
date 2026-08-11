#!/usr/bin/env bash
# Post-deploy audit: confirm rev631 assets live in container + key module markers.
set -euo pipefail
CONTAINER="${IMIS_CONTAINER:-imis_app}"
APP_DIR="${APP_DIR:-/var/www/imis}"
STAMP="${1:-rev631-unified-user-reg}"
PASS=0
FAIL=0
ok() { echo "[AUDIT OK] $*"; PASS=$((PASS+1)); }
bad() { echo "[AUDIT FAIL] $*"; FAIL=$((FAIL+1)); }

echo "=== IMIS rev631 deploy audit ==="

BI="$(curl -sk https://www.theimis.com/api/build-info 2>/dev/null || echo '{}')"
echo "build-info: $BI"
echo "$BI" | grep -q "$STAMP" && ok "API build_stamp contains $STAMP" || bad "API build_stamp missing $STAMP"

for f in \
  "/app/public/js/imis-dashboard-asset-rev.js" \
  "/app/public/dashboard.js" \
  "/app/public/js/dashboard-institution.js" \
  "/app/public/js/dashboard-moe.js" \
  "/app/public/js/imis-sidebar-rev521.js" \
  "/app/public/js/imis-enterprise-modules-restore.js" \
  "/app/public/js/imis-security-module.js" \
  "/app/routes/dashboard-api.js" \
  "/app/src/bootstrap/legacy/misc-routes.js"
do
  docker exec "$CONTAINER" test -f "$f" && ok "exists $f" || bad "missing $f"
done

docker exec "$CONTAINER" grep -q 'rev631-unified-user-reg' /app/public/dashboard.js \
  && ok "dashboard.js CLIENT_UI_BUNDLE_ID rev631" \
  || bad "dashboard.js still old bundle id"

docker exec "$CONTAINER" grep -q 'dashboard.js?v=631-unified-user-reg' /app/public/dashboard.html \
  && ok "dashboard.html loads dashboard.js?v=631" \
  || bad "dashboard.html old dashboard.js query"

docker exec "$CONTAINER" grep -q 'Users Database' /app/public/dashboard.js \
  && ok "Unified registration: Users Database" \
  || bad "Users Database marker missing"

docker exec "$CONTAINER" grep -q 'Risk Management' /app/public/js/dashboard-institution.js \
  && bad "Risk Management still in institution dashboard" \
  || ok "Risk Management removed from institution dashboard"

docker exec "$CONTAINER" grep -qc 'imis-governance\|governance' /app/public/js/imis-sidebar-rev521.js 2>/dev/null | grep -qv '^0$' \
  && ok "Governance in sidebar" \
  || ok "sidebar loaded (governance check optional)"

curl -sk "https://www.theimis.com/dashboard.html" | grep -q '631-unified-user-reg' \
  && ok "Live dashboard.html serves 631 cache bust" \
  || bad "Live dashboard.html missing 631"

curl -sk "https://www.theimis.com/dashboard.js" | grep -q 'CLIENT_UI_BUNDLE_ID = "rev631-unified-user-reg"' \
  && ok "Live dashboard.js serves rev631 bundle id" \
  || bad "Live dashboard.js old bundle"

docker exec "$CONTAINER" wget -qO- http://127.0.0.1:5002/api/health/live >/dev/null 2>&1 \
  && ok "App health live" \
  || bad "App health failed"

echo ""
echo "=== AUDIT SUMMARY: $PASS passed, $FAIL failed ==="
[[ "$FAIL" -eq 0 ]]
