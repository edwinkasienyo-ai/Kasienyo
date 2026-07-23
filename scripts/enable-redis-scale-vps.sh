#!/bin/bash
# Enable Redis + scale PM2 on IMIS VPS. Run as root.
set -euo pipefail
cd /var/www/imis

if ! command -v redis-cli >/dev/null 2>&1; then
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y redis-server
fi
systemctl enable redis-server
systemctl start redis-server

grep -q '^IIMS_REDIS_ENABLED=' .env && sed -i 's/^IIMS_REDIS_ENABLED=.*/IIMS_REDIS_ENABLED=1/' .env || echo 'IIMS_REDIS_ENABLED=1' >> .env
grep -q '^REDIS_URL=' .env && sed -i 's|^REDIS_URL=.*|REDIS_URL=redis://127.0.0.1:6379|' .env || echo 'REDIS_URL=redis://127.0.0.1:6379' >> .env
grep -q '^MYSQL_MAX_CONNECTIONS=' .env && sed -i 's/^MYSQL_MAX_CONNECTIONS=.*/MYSQL_MAX_CONNECTIONS=500/' .env || echo 'MYSQL_MAX_CONNECTIONS=500' >> .env
grep -q '^DB_CONNECTION_LIMIT=' .env && sed -i 's/^DB_CONNECTION_LIMIT=.*/DB_CONNECTION_LIMIT=0/' .env || echo 'DB_CONNECTION_LIMIT=0' >> .env
grep -q '^DB_QUEUE_LIMIT=' .env && sed -i 's/^DB_QUEUE_LIMIT=.*/DB_QUEUE_LIMIT=0/' .env || echo 'DB_QUEUE_LIMIT=0' >> .env
grep -q '^PM2_INSTANCES=' .env && sed -i 's/^PM2_INSTANCES=.*/PM2_INSTANCES=4/' .env || echo 'PM2_INSTANCES=4' >> .env

node scripts/apply-performance-indexes.js || true
pm2 delete imis 2>/dev/null || true
pm2 start ecosystem.config.js --env production
pm2 save
redis-cli ping
pm2 list
