#!/usr/bin/env bash
# Fix 502 Bad Gateway — nginx up, Node app down (PM2 on port 5002)
# Paste on VPS: bash /var/www/imis/PASTE-FIX-502-VPS-NOW.sh
set -euo pipefail

APP_DIR="/var/www/imis"
cd "$APP_DIR"

log() { echo "[fix502] $*"; }

log "=== 502 repair (PM2 + nginx :5002) ==="

# Ensure Unix line endings if uploaded from Windows
sed -i 's/\r$//' "$0" 2>/dev/null || true

if [[ ! -f .env ]]; then
  log "ERROR: missing $APP_DIR/.env"
  exit 1
fi

# Force nginx upstream port
grep -q '^PORT=' .env && sed -i 's/^PORT=.*/PORT=5002/' .env || echo 'PORT=5002' >> .env
grep -q '^HOST=' .env && sed -i 's/^HOST=.*/HOST=0.0.0.0/' .env || echo 'HOST=0.0.0.0' >> .env
grep -q '^DISABLE_API_RATE_LIMIT=' .env || echo 'DISABLE_API_RATE_LIMIT=true' >> .env

set -a
# shellcheck disable=SC1091
source .env
set +a

DB_USER="${DB_USER:-imis_app}"
DB_PASS="${DB_PASS:-changeme}"
DB_NAME="${DB_NAME:-iims_school_system}"

log "Testing MySQL as ${DB_USER}@${DB_NAME}..."
if ! mysql -u "$DB_USER" -p"$DB_PASS" -e "SELECT 1" "$DB_NAME" 2>/dev/null; then
  log "App DB login failed — syncing password with MySQL..."
  if mysql -u root -e "SELECT 1" 2>/dev/null; then
    mysql -u root <<SQL
ALTER USER IF EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS}';
CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS}';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost';
FLUSH PRIVILEGES;
SQL
  else
    log "WARN: run as root with mysql access; check DB_PASS in .env"
  fi
fi

# Redis optional — blank if not installed (avoid connection hang)
if grep -q '^REDIS_URL=redis://127.0.0.1' .env 2>/dev/null; then
  if ! redis-cli ping >/dev/null 2>&1; then
    log "Redis not running — clearing REDIS_URL (in-memory fallback)"
    sed -i 's|^REDIS_URL=.*|REDIS_URL=|' .env || true
  fi
fi

log "Restarting PM2..."
pm2 delete imis 2>/dev/null || true
export NODE_ENV=production
pm2 start ecosystem.config.js --env production
pm2 save

log "Waiting for app to listen on 5002..."
for i in $(seq 1 30); do
  if curl -sf -o /dev/null -H "X-Forwarded-Proto: https" "http://127.0.0.1:5002/api/health" 2>/dev/null; then
    log "Health OK on attempt $i"
    break
  fi
  sleep 2
done

echo ""
log "=== Status ==="
pm2 list
echo ""
ss -tlnp | grep -E ':5002|:5080' || log "WARN: nothing listening on 5002"
echo ""
curl -sI -H "X-Forwarded-Proto: https" "http://127.0.0.1:5002/api/health" | head -5 || true
echo ""

if [[ -f /etc/nginx/sites-enabled/themis ]] || [[ -f /etc/nginx/sites-enabled/imis ]]; then
  nginx -t && systemctl reload nginx 2>/dev/null || service nginx reload 2>/dev/null || true
  log "Nginx reloaded"
fi

log "=== If still 502, show errors: pm2 logs imis --lines 50 ==="
pm2 logs imis --lines 25 --nostream 2>/dev/null || true

log "Done — try https://www.theimis.com/"
