#!/bin/bash
# THE-IMIS VPS residue cleanup — safe to run after deploy (preserves .env, uploads, recent backups).
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/imis}"
cd "$APP_DIR"

log() { echo "[cleanup] $(date -Iseconds) $*"; }

log "=== disk before ==="
df -h / | tail -1

log "remove stale deploy archives (>7d, >10MB)"
find "$APP_DIR" -maxdepth 2 -type f -name "*.tar.gz" -size +10M -mtime +7 -print -delete 2>/dev/null || true

log "trim old SQL backups (>14d, keep recent)"
find "$APP_DIR/backups" -type f \( -name "*.sql" -o -name "*.sql.gz" \) -mtime +14 -print -delete 2>/dev/null || true

log "docker prune dangling images/containers"
docker image prune -f >/dev/null 2>&1 || true
docker container prune -f >/dev/null 2>&1 || true

log "truncate oversized container json logs (>50MB)"
find /var/lib/docker/containers -name "*-json.log" -size +50M 2>/dev/null | while read -r f; do
  log "truncate $f"
  truncate -s 0 "$f" 2>/dev/null || true
done

log "container /tmp older than 3d"
docker exec imis_app find /tmp -type f -mtime +3 -delete 2>/dev/null || true

log "=== disk after ==="
df -h / | tail -1
log "=== CLEANUP COMPLETE ==="
