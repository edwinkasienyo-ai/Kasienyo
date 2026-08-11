#!/bin/bash
# THE-IMIS disk audit — run on VPS before DB growth / cleanup (Step 1).
# Usage: bash scripts/vps-disk-audit.sh [/tmp/report.txt]
set -euo pipefail
REPORT="${1:-/tmp/imis-disk-audit-$(date +%Y%m%d-%H%M%S).txt}"
exec > >(tee "$REPORT") 2>&1

echo "=== DISK AUDIT $(date -Iseconds) ==="
df -h /
echo ""
echo "=== Top-level usage (/) ==="
du -sh /* 2>/dev/null | sort -rh | head -20 || true
echo ""
echo "=== /var/www/imis (app root) ==="
APP_ROOT="${IMIS_APP_ROOT:-/var/www/imis}"
if [ -d "$APP_ROOT" ]; then
  du -sh "$APP_ROOT"/* 2>/dev/null | sort -rh | head -25 || true
  if [ -d "$APP_ROOT/.git" ]; then
    echo ""
    echo "=== .git size ==="
    du -sh "$APP_ROOT/.git" 2>/dev/null || true
  fi
fi
echo ""
echo "=== docker system df -v ==="
docker system df -v 2>/dev/null || true
echo ""
echo "=== /var/lib/docker top ==="
du -sh /var/lib/docker/* 2>/dev/null | sort -rh | head -20 || true
echo ""
echo "=== backups (move old .sql to object storage) ==="
du -sh "$APP_ROOT/backups" 2>/dev/null || true
find "$APP_ROOT/backups" -type f \( -name "*.sql" -o -name "*.sql.gz" -o -name "*.tar.gz" \) -mtime +14 2>/dev/null | head -20 || true
echo ""
echo "=== deploy archives (*.tar.gz in app root) ==="
find "$APP_ROOT" -maxdepth 2 -type f -name "*.tar.gz" -size +10M 2>/dev/null -exec du -sh {} \; | head -15 || true
echo ""
echo "=== uploads ==="
du -sh "$APP_ROOT/uploads" 2>/dev/null || true
echo ""
echo "=== container /tmp ==="
docker exec imis_app du -sh /tmp/* 2>/dev/null | sort -rh | head -15 || true
echo ""
echo "=== container logs ==="
docker exec imis_app du -sh /app/logs/* 2>/dev/null || true
echo ""
echo "=== host large docker json logs ==="
find /var/lib/docker/containers -name "*-json.log" -size +10M 2>/dev/null -exec du -sh {} \; | head -10 || true
echo ""
echo "=== RECOMMENDED CLEANUP ==="
echo "1. Move backups older than 14d to Hostinger Object Storage / S3 — keep 2-3 recent on disk"
echo "2. Delete stale deploy *.tar.gz after successful deploy"
echo "3. docker system prune -f (only if no needed dangling images)"
echo "4. Truncate oversized *-json.log or configure log rotation"
echo ""
echo "Report saved: $REPORT"
