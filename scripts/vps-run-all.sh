#!/usr/bin/env bash
# =============================================================================
# RUN THIS ON THE VPS (Ubuntu) — NOT on Windows.
# SSH in, then paste ONE line:
#   cd /var/www/imis && bash scripts/vps-run-all.sh
# =============================================================================
set -euo pipefail

APP_DIR="/var/www/imis"
cd "$APP_DIR"

echo "=============================================="
echo " THE-IMIS VPS setup — $(date)"
echo " Working directory: $(pwd)"
echo "=============================================="

if [[ ! -f "src/server.js" ]]; then
  echo "ERROR: Not in app directory. Run: cd /var/www/imis"
  exit 1
fi

# Fix Windows line endings on scripts
for f in scripts/*.sh deploy/*.sh; do
  [[ -f "$f" ]] && sed -i 's/\r$//' "$f" 2>/dev/null || true
done

echo ""
echo ">>> Step 1/5: Phase 0 (Redis, logrotate, PM2, Uptime Kuma)"
bash scripts/phase0-complete-vps.sh

echo ""
echo ">>> Step 2/5: Phase 1 schema (institution_id columns)"
node scripts/apply-tenant-isolation-schema.js

echo ""
echo ">>> Step 3/5: Tenant isolation audit"
node scripts/audit-tenant-isolation.js

echo ""
echo ">>> Step 4/5: Stability check"
bash scripts/vps-stability-check.sh

echo ""
echo ">>> Step 5/5: Exam API smoke test"
INST_ID="${IMIS_SMOKE_INSTITUTION_ID:-3}"
BATCH="${IMIS_SMOKE_BATCH:-26-27-02-MT-ALL-001}"
curl -sfL --max-time 20 -H "X-Forwarded-Proto: https" "http://127.0.0.1:5002/api/health" && echo ""
curl -sfL --max-time 20 -H "X-Forwarded-Proto: https" "http://127.0.0.1:5002/api/exam-workflow/batches?institution_id=${INST_ID}" | head -c 200 && echo "..."

echo ""
echo "=============================================="
echo " DONE. Next: open http://$(hostname -I | awk '{print $1}'):3001 for Uptime Kuma"
echo " Audit report: scripts/reports/tenant-isolation-audit.json"
echo "=============================================="
