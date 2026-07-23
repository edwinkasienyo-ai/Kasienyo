#!/usr/bin/env bash
# Phase 0 complete — Redis, persistence, PM2 logrotate, Uptime Kuma, health stability.
# Run on VPS as root: bash /var/www/imis/scripts/phase0-complete-vps.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
cd "$APP_DIR"

echo "=== Phase 0: Redis ==="
if ! command -v redis-cli >/dev/null 2>&1; then
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y redis-server
fi

# Persistence — sessions/cache survive Redis restart
if grep -q '^# appendonly no' /etc/redis/redis.conf 2>/dev/null; then
  sed -i 's/^# appendonly no/appendonly yes/' /etc/redis/redis.conf
elif grep -q '^appendonly no' /etc/redis/redis.conf 2>/dev/null; then
  sed -i 's/^appendonly no/appendonly yes/' /etc/redis/redis.conf
else
  echo "appendonly yes" >> /etc/redis/redis.conf
fi
systemctl enable redis-server
systemctl restart redis-server
redis-cli ping

echo "=== Phase 0: App env Redis ==="
grep -q '^IIMS_REDIS_ENABLED=' .env 2>/dev/null && sed -i 's/^IIMS_REDIS_ENABLED=.*/IIMS_REDIS_ENABLED=1/' .env || echo 'IIMS_REDIS_ENABLED=1' >> .env
grep -q '^REDIS_URL=' .env 2>/dev/null && sed -i 's|^REDIS_URL=.*|REDIS_URL=redis://127.0.0.1:6379|' .env || echo 'REDIS_URL=redis://127.0.0.1:6379' >> .env
grep -q '^REDIS_OP_TIMEOUT_MS=' .env 2>/dev/null || echo 'REDIS_OP_TIMEOUT_MS=3000' >> .env

# 2 instances on 2 vCPU / 8GB VPS (not 4 — avoids OOM with MySQL)
grep -q '^PM2_INSTANCES=' .env 2>/dev/null && sed -i 's/^PM2_INSTANCES=.*/PM2_INSTANCES=2/' .env || echo 'PM2_INSTANCES=2' >> .env

echo "=== Phase 0: PM2 logrotate ==="
if ! pm2 describe pm2-logrotate >/dev/null 2>&1; then
  pm2 install pm2-logrotate
fi
pm2 set pm2-logrotate:max_size 50M
pm2 set pm2-logrotate:retain 14
pm2 set pm2-logrotate:compress true
pm2 set pm2-logrotate:workerInterval 3600

echo "=== Phase 0: Uptime Kuma ==="
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow 3001/tcp comment "Uptime Kuma" 2>/dev/null || true
  echo "UFW: port 3001 opened for Uptime Kuma"
fi
if ! docker ps --format '{{.Names}}' 2>/dev/null | grep -q '^uptime-kuma$'; then
  if command -v docker >/dev/null 2>&1; then
    docker run -d --restart=always --network host \
      -v uptime-kuma:/app/data --name uptime-kuma louislam/uptime-kuma:1
    echo "Uptime Kuma started (host network) — monitors can use 127.0.0.1 for Redis/MySQL"
  else
    echo "Docker not installed — skip Uptime Kuma or install Docker first."
  fi
else
  echo "Uptime Kuma already running."
fi

echo "=== Phase 0: Performance indexes ==="
node scripts/apply-performance-indexes.js 2>/dev/null || true

echo "=== Phase 0: PM2 reload with Redis ==="
export IIMS_REDIS_ENABLED=1
export REDIS_URL=redis://127.0.0.1:6379
export PM2_INSTANCES=2
# reload does not change instance count — recreate cluster when scaling
pm2 delete imis 2>/dev/null || true
pm2 start ecosystem.config.js --env production --update-env
pm2 save

sleep 8
echo "=== Health check ==="
curl -sfL --max-time 15 -H "X-Forwarded-Proto: https" http://127.0.0.1:5002/api/health || curl -sfL --max-time 15 https://www.theimis.com/api/health
echo ""
pm2 logs imis --lines 8 --nostream 2>&1 | grep -i redis || true
pm2 list
echo "Phase 0 complete."
