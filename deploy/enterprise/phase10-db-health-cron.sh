#!/usr/bin/env bash
# Phase 10 — Weekly DB health report (cron: 0 4 * * 1)
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
cd "${APP_DIR}"

docker exec imis_app node scripts/enterprise/db-health-weekly.js 2>&1 | tee -a logs/db-health-weekly.log
