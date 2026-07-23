#!/usr/bin/env bash
# Install IMIS auto-repair + stability crons on VPS.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
chmod +x "$APP_DIR/scripts/auto-repair-vps.sh" \
  "$APP_DIR/scripts/vps-stability-check.sh" \
  "$APP_DIR/deploy/health-check-cron.sh" 2>/dev/null || true

MARK="# IMIS auto-repair"
CRON_FILE="/etc/cron.d/imis-auto-repair"

cat > "$CRON_FILE" <<EOF
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin

# Health check + PM2 recover (every 5 min)
*/5 * * * * root ${APP_DIR}/deploy/health-check-cron.sh >> ${APP_DIR}/logs/health-cron.log 2>&1

# Auto-repair MySQL, Redis, disk, PM2, nginx, Kuma (every 10 min)
*/10 * * * * root ${APP_DIR}/scripts/auto-repair-vps.sh >> /var/log/imis_auto_repair.log 2>&1

# 7-day stability gate tracker (daily 06:00 EAT)
0 6 * * * root ${APP_DIR}/scripts/vps-stability-check.sh >> /var/log/imis_stability_gate.log 2>&1

# Merit report Redis pre-warm — Joel Omino (every 15 min)
*/15 * * * * root cd ${APP_DIR} && /usr/bin/node scripts/prewarm-merit-cache.js >> ${APP_DIR}/logs/merit-prewarm.log 2>&1
EOF

chmod 644 "$CRON_FILE"
echo "Installed $CRON_FILE"
cat "$CRON_FILE"
