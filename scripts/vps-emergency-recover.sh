#!/bin/bash
# EMERGENCY — restore IMIS after accidental `pm2 delete` from wrong directory.
# Run: cd /var/www/imis && bash scripts/vps-emergency-recover.sh
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/imis}"
PORT="${PORT:-5002}"
cd "$APP_DIR"

echo "=== IMIS emergency recover ==="
echo "App dir: $(pwd)"

if docker ps --format '{{.Names}}' 2>/dev/null | grep -q '^imis_app$'; then
  echo "Docker detected — starting stack..."
  export MYSQL_INNODB_BUFFER_POOL="${MYSQL_INNODB_BUFFER_POOL:-768M}"
  docker compose -f docker-compose.prod.yml up -d
  sleep 12
  curl -sf "http://127.0.0.1:5002/api/build-info" && echo "" && exit 0
fi

echo "Starting host PM2..."
command -v pm2 >/dev/null || npm install -g pm2
pm2 start ecosystem.config.js --env production
pm2 save
sleep 8
pm2 list
curl -sf "http://127.0.0.1:${PORT}/api/build-info" | head -c 500 || echo "Still failing — check logs/imis.err.log"
echo ""
