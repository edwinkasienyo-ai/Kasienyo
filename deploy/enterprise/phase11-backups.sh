#!/usr/bin/env bash
# Phase 11 — Configure automated backups + restore drill reminder
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
CRON_FILE="/etc/cron.d/imis-backups"

cat > "${CRON_FILE}" <<EOF
# IMIS automated backups — deploy/enterprise/phase11-backups.sh
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin
0 2 * * * root cd ${APP_DIR} && bash deploy/backup-cron.sh >> ${APP_DIR}/logs/backup-cron.log 2>&1
0 3 * * 0 root cd ${APP_DIR} && bash deploy/enterprise-full-backup.sh >> ${APP_DIR}/logs/backup-weekly.log 2>&1
0 4 * * 1 root cd ${APP_DIR} && bash deploy/enterprise/phase10-db-health-cron.sh
EOF

chmod 644 "${CRON_FILE}"
mkdir -p "${APP_DIR}/backups" "${APP_DIR}/logs"

echo "[phase11] Cron installed: ${CRON_FILE}"
echo "[phase11] Running immediate backup test..."
cd "${APP_DIR}" && bash deploy/backup-cron.sh

echo "[phase11] Quarterly restore drill: run bash deploy/enterprise/backup-restore-drill.sh manually"
