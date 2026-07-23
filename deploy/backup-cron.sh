#!/usr/bin/env bash
# IMIS scheduled backup — run daily from cron on VPS
# Example crontab: 0 2 * * * /var/www/imis/deploy/backup-cron.sh >> /var/www/imis/logs/backup-cron.log 2>&1
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
STAMP="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

cd "${APP_DIR}"
chmod +x deploy/backup.sh 2>/dev/null || true
echo "[${STAMP}] Starting scheduled backup"
./deploy/backup.sh
echo "[${STAMP}] Backup complete"
