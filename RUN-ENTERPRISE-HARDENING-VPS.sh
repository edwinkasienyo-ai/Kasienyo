#!/usr/bin/env bash
# Upload helper — run enterprise hardening on VPS (after files are deployed)
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/imis}"
cd "${APP_DIR}"
chmod +x deploy/enterprise/*.sh deploy/enterprise-full-backup.sh deploy/backup-cron.sh 2>/dev/null || true
exec bash deploy/enterprise/run-all-phases.sh
