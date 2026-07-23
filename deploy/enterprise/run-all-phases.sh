#!/usr/bin/env bash
# Run all enterprise hardening phases safely (non-destructive)
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
cd "${APP_DIR}"

chmod +x deploy/enterprise/*.sh 2>/dev/null || true

echo "=== THE-IMIS Enterprise Hardening — all phases ==="

bash deploy/enterprise/phase1-audit.sh
bash deploy/enterprise/phase2-performance.sh
bash deploy/enterprise/phase3-redis-fallback-test.sh

echo "[phase4] Starting AI Ops monitor container..."
docker compose -f deploy/docker-compose.monitoring.yml up -d ai-ops 2>/dev/null || node ai-ops/monitor.js &

bash deploy/enterprise/phase5-monitoring.sh
bash deploy/enterprise/phase9-security.sh
bash deploy/enterprise/phase11-backups.sh

echo
echo "=== Manual / gated phases ==="
echo "Phase 6  (PWA offline sync): enabled in public/sw.js + public/js/imis-offline-sync.js — test in browser DevTools offline mode"
echo "Phase 7  (storage): STORAGE_DRIVER=local (default) — adapter at src/storage/adapter.js"
echo "Phase 8  (multi-server): see docs/MULTI_SERVER_READINESS.md — config only, disabled"
echo "Phase 12 (deploy safety): run node scripts/deployment-impact-report.js before each deploy"
echo "Phase 13 (health score): GET /api/enterprise/health-score (admin auth)"
echo "Phase 14 (offline biometric): BLOCKED — see docs/PHASE14_BIOMETRIC_DATA_PROTECTION_GATE.md"
echo
echo "=== Hardening run complete ==="
