#!/bin/bash
# Full stabilization: memory remediation, PM2 verify, Blue G9 SST/CRE, batch #56 moderation/merit.
set -euo pipefail
cd /app 2>/dev/null || cd "$(dirname "$0")/.."

echo "[IMIS] === Full stabilization pass ==="

echo "[IMIS] 1/5 Memory snapshot"
free -h || true
docker stats --no-stream --format "{{.Name}} {{.MemUsage}}" 2>/dev/null || true

echo "[IMIS] 2/5 Blue G9 SST/CRE fill (if PDF present)"
if [ -f /tmp/whole-school-g9.pdf ]; then
  node scripts/import-g9-blue-sst-cre-force.js --pdf=/tmp/whole-school-g9.pdf 2>&1 || echo "WARN: blue import partial"
else
  echo "  SKIP — /tmp/whole-school-g9.pdf not found"
fi

echo "[IMIS] 3/5 Batch #56 moderation + merit"
node scripts/vps-g9-process-moderation-batch56.js 2>&1

echo "[IMIS] 4/5 Health audit"
node scripts/vps-exam-health-audit.js 2>&1 || true

echo "[IMIS] 5/5 PM2 cluster status"
if command -v pm2 >/dev/null 2>&1; then
  pm2 list 2>/dev/null || node node_modules/pm2/bin/pm2 list 2>/dev/null || echo "  pm2 not running in this shell"
else
  ps aux | grep -E "node|PM2" | grep -v grep | head -5
fi

echo "[IMIS] === Done ==="
