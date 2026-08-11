#!/usr/bin/env bash
set -euo pipefail
CONTAINER=imis_app
check() { docker exec $CONTAINER test -f "$1" && echo "OK $1" || echo "MISSING $1"; }
echo "=== BUILD ==="
curl -sk https://www.theimis.com/api/build-info
echo ""
echo "=== DASHBOARDS ==="
for f in dashboard-institution dashboard-moe dashboard-teacher dashboard-tsc dashboard-finance dashboard-hr dashboard-bom dashboard-parent dashboard-learner dashboard-enterprise dashboard-service-provider dashboard-support-staff; do
  check "/app/public/js/${f}.js"
done
echo "=== CORE SHELL ==="
for f in imis-phase1-shell imis-phase2-shell imis-sidebar-rev521 imis-enterprise-modules-restore imis-security-module imis-dashboard-asset-rev; do
  check "/app/public/js/${f}.js"
done
check /app/public/dashboard.js
check /app/public/dashboard.html
echo "=== EXAM / ASSESSMENT ==="
for f in imis-exam-engine imis-exam-workflow-pipeline imis-merit-list-report imis-marks-entry-wizard imis-assessment-intelligence-centre imis-exam-workspace-hub; do
  check "/app/public/js/${f}.js"
done
echo "=== GOVERNANCE / COMMS / API ==="
check /app/public/js/imis-enterprise-communication.js
check /app/public/js/imis-module-suspension.js
check /app/routes/assessment-intelligence.js
check /app/routes/enterprise-communication.js
check /app/routes/dashboard-api.js
check /app/routes/exam-workflow-pipeline.js
check /app/src/bootstrap/legacy/misc-routes.js
echo "=== REV631 MARKERS ==="
docker exec $CONTAINER grep -m1 CLIENT_UI_BUNDLE_ID /app/public/dashboard.js
docker exec $CONTAINER grep -m1 'dashboard.js?v=' /app/public/dashboard.html
docker exec $CONTAINER grep -c '631-unified-user-reg' /app/public/dashboard.html
docker exec $CONTAINER grep -c 'Users Database' /app/public/dashboard.js
docker exec $CONTAINER grep -c 'Risk Management' /app/public/js/dashboard-institution.js || true
echo "=== HEALTH ==="
docker exec $CONTAINER wget -qO- http://127.0.0.1:5002/api/health/live
