#!/usr/bin/env bash
# IMIS rev135-production-live — FULL ENTERPRISE DEPLOY (HOST nginx + PM2 + MySQL)
# Domain: https://www.theimis.com | VPS: 46.202.135.220 | App: /var/www/imis
#
# ┌─────────────────────────────────────────────────────────────────────────────┐
# │  DOCKER DEPLOY?  Do NOT run this script.                                    │
# │  Use:  cd /var/www/imis && bash VPS-FIX-NOW.sh                              │
# │  Or set USE_DOCKER=1 to exit immediately (see below).                       │
# └─────────────────────────────────────────────────────────────────────────────┘
#
# === FROM WINDOWS (upload code first) ===
# cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
# scp -r deploy public src sql scripts package.json package-lock.json ecosystem.config.js \
#   root@46.202.135.220:/var/www/imis/
# OR upload zip:
# scp imis-rev134-deploy.zip root@46.202.135.220:/tmp/
# ssh root@46.202.135.220 "cd /var/www/imis && unzip -o /tmp/imis-rev134-deploy.zip"
#
# === ON VPS (run as root) ===
#   bash /var/www/imis/DEPLOY-RUN-NOW.sh
#
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
DOMAIN="${DOMAIN:-www.theimis.com}"
ALT_DOMAIN="${ALT_DOMAIN:-themis.com}"
DB_NAME="${DB_NAME:-imis_production}"
DB_USER="${DB_USER:-imis_app}"
BUILD_STAMP="rev135-production-live"
PORT="${PORT:-5002}"

log() { echo "[deploy-rev135] $(date -u +%H:%M:%S) $*"; }

if [[ "${EUID:-0}" -ne 0 ]]; then
  log "Run as root: sudo bash $0"
  exit 1
fi

if [[ "${USE_DOCKER:-0}" == "1" ]]; then
  log "USE_DOCKER=1 — skipping host nginx/PM2 deploy."
  log "Run Docker fix instead:  cd ${APP_DIR} && bash VPS-FIX-NOW.sh"
  exit 0
fi

log "=== S1 Pre-deployment validation ==="
cd "${APP_DIR}"
if [[ ! -f package.json ]]; then
  log "ERROR: ${APP_DIR}/package.json missing — upload code first."
  exit 1
fi
npm run check
node --check public/dashboard.js 2>/dev/null || true

log "=== S2 Production env ==="
mkdir -p "${APP_DIR}/logs" "${APP_DIR}/uploads" "${APP_DIR}/backups" "${APP_DIR}/uploads/templates" "${APP_DIR}/uploads/tmp" "${APP_DIR}/temp"
chmod +x deploy/*.sh 2>/dev/null || true

if [[ ! -f .env.production ]]; then
  cp .env.production.example .env.production
  JWT_SECRET="$(openssl rand -base64 48 | tr -d '\n/+=' | head -c 64)"
  DB_PASS="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 24)"
  SSD_USER="ssd_$(openssl rand -hex 4)"
  SSD_PASS="$(openssl rand -base64 18 | tr -dc 'A-Za-z0-9!@#' | head -c 20)"
  sed -i "s|JWT_SECRET=.*|JWT_SECRET=${JWT_SECRET}|" .env.production
  sed -i "s|DB_PASS=.*|DB_PASS=${DB_PASS}|" .env.production
  sed -i "s|DB_NAME=.*|DB_NAME=${DB_NAME}|" .env.production
  sed -i "s|IIMS_BUILD_STAMP=.*|IIMS_BUILD_STAMP=${BUILD_STAMP}|" .env.production
  sed -i "s|SUPER_SYSTEM_DEVELOPER_USERNAME=.*|SUPER_SYSTEM_DEVELOPER_USERNAME=${SSD_USER}|" .env.production
  sed -i "s|SUPER_SYSTEM_DEVELOPER_PASSWORD=.*|SUPER_SYSTEM_DEVELOPER_PASSWORD=${SSD_PASS}|" .env.production
  sed -i "s|EMAIL_FROM=.*|EMAIL_FROM=no-reply@theimis.com|" .env.production
  sed -i "s|SENDGRID_FROM=.*|SENDGRID_FROM=no-reply@theimis.com|" .env.production
  sed -i "s|REDIS_URL=.*|REDIS_URL=redis://127.0.0.1:6379|" .env.production
  sed -i "s|NODE_ENV=.*|NODE_ENV=production|" .env.production
  chmod 600 .env.production
  log "Created .env.production with generated secrets."
  log "SAVE SSD credentials: ${SSD_USER} / ${SSD_PASS}"
  log "SAVE DB_PASS=${DB_PASS}"
else
  sed -i "s|IIMS_BUILD_STAMP=.*|IIMS_BUILD_STAMP=${BUILD_STAMP}|" .env.production
  log ".env.production exists — bumped IIMS_BUILD_STAMP to ${BUILD_STAMP}"
fi
cp .env.production .env
chmod 600 .env

log "=== S3 VPS structure ==="
# Already created above; run first-boot helpers if present
[[ -x deploy/backup.sh ]] && log "backup.sh ready"
[[ -x deploy/rollback.sh ]] && log "rollback.sh ready"
[[ -x deploy/health-check-cron.sh ]] && log "health-check-cron.sh ready"

log "=== S3b First-boot bootstrap (fresh VPS) ==="
if ! command -v node >/dev/null 2>&1 || ! command -v nginx >/dev/null 2>&1 || ! command -v mysql >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update
  apt-get install -y curl git nginx mysql-server redis-server ufw certbot python3-certbot-nginx
  if ! command -v node >/dev/null 2>&1 || [[ "$(node -v 2>/dev/null | cut -d. -f1 | tr -d v)" -lt 20 ]]; then
    curl -fsSL "https://deb.nodesource.com/setup_20.x" | bash -
    apt-get install -y nodejs
  fi
  log "Installed Node $(node -v), Nginx, MySQL, Redis, Certbot"
fi

log "=== S4 Services ==="
systemctl enable mysql redis-server nginx 2>/dev/null || true
systemctl start mysql redis-server nginx
command -v pm2 >/dev/null || npm install -g pm2
ufw allow OpenSSH 2>/dev/null || ufw allow 22/tcp
ufw allow 'Nginx Full' 2>/dev/null || { ufw allow 80/tcp; ufw allow 443/tcp; }
ufw --force enable 2>/dev/null || true
log "Services: $(systemctl is-active mysql) $(systemctl is-active redis-server) $(systemctl is-active nginx)"

log "=== S5 Database ==="
source .env
if ! mysql -e "SELECT 1 FROM mysql.user WHERE user='${DB_USER}' AND host='localhost';" 2>/dev/null | grep -q 1; then
  mysql -e "CREATE DATABASE IF NOT EXISTS ${DB_NAME} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
  mysql -e "CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS}';"
  mysql -e "GRANT ALL PRIVILEGES ON ${DB_NAME}.* TO '${DB_USER}'@'localhost';"
  mysql -e "FLUSH PRIVILEGES;"
  log "Created MySQL user ${DB_USER} and database ${DB_NAME}"
fi
if [[ -f sql/schema.sql ]] && ! mysql -N -e "SHOW TABLES FROM ${DB_NAME};" 2>/dev/null | grep -q institutions; then
  sed "s/iims_school_system/${DB_NAME}/g" sql/schema.sql | mysql
  log "Imported sql/schema.sql into ${DB_NAME}"
fi

log "=== S6-S7 Nginx + security ==="
if [[ ! -f /etc/letsencrypt/live/${DOMAIN}/fullchain.pem ]]; then
  cat > /etc/nginx/sites-available/themis-bootstrap <<'NGINX'
server {
    listen 80;
    listen [::]:80;
    server_name themis.com www.theimis.com;
    location / {
        proxy_pass http://127.0.0.1:5002;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
NGINX
  ln -sf /etc/nginx/sites-available/themis-bootstrap /etc/nginx/sites-enabled/themis
  rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true
  nginx -t && systemctl reload nginx
else
  cp deploy/nginx-themis-production.conf /etc/nginx/sites-available/themis
  ln -sf /etc/nginx/sites-available/themis /etc/nginx/sites-enabled/themis
  rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true
  nginx -t && systemctl reload nginx
fi

log "=== S8 npm install + PM2 (S9) ==="
export NODE_ENV=production
npm ci --omit=dev || npm install --omit=dev
npm run check

pm2 delete imis 2>/dev/null || true
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup systemd -u root --hp /root 2>/dev/null | tail -1 | bash || true

log "Waiting for server migrations (ensure* on startup)..."
sleep 8

log "=== S8 SSL (certbot) ==="
if [[ ! -f /etc/letsencrypt/live/${DOMAIN}/fullchain.pem ]]; then
  certbot --nginx -d "${DOMAIN}" -d "${ALT_DOMAIN}" \
    --non-interactive --agree-tos -m "admin@${ALT_DOMAIN}" --redirect || \
  certbot --nginx -d "${DOMAIN}" -d "${ALT_DOMAIN}" || log "WARN: certbot failed — check DNS"
  cp deploy/nginx-themis-production.conf /etc/nginx/sites-available/themis
  ln -sf /etc/nginx/sites-available/themis /etc/nginx/sites-enabled/themis
  nginx -t && systemctl reload nginx
fi

log "=== S10-S12 Health + smoke tests ==="
echo "--- PM2 ---"
pm2 list
echo "--- Local health ---"
curl -sf "http://127.0.0.1:${PORT}/api/health" | head -c 500 || log "WARN: local health failed"
echo ""
curl -sf "http://127.0.0.1:${PORT}/api/build-info" | head -c 500 || true
echo ""
echo "--- HTTPS health ---"
curl -sf "https://${DOMAIN}/api/health" | head -c 500 || log "WARN: HTTPS health failed (DNS/SSL?)"
echo ""

log "=== S16 LIVE DEPLOY verify ==="
curl -sf -o /dev/null -w "health:%{http_code}\n" "https://${DOMAIN}/api/health" || true
curl -sf -o /dev/null -w "dashboard:%{http_code}\n" "https://${DOMAIN}/dashboard.html" || true
curl -sf -o /dev/null -w "index:%{http_code}\n" "https://${DOMAIN}/" || true

log "=== Cron (optional) ==="
CRON_LINE="*/5 * * * * ${APP_DIR}/deploy/health-check-cron.sh >> ${APP_DIR}/logs/health-cron.log 2>&1"
(crontab -l 2>/dev/null | grep -F health-check-cron || echo "${CRON_LINE}") | crontab - 2>/dev/null || true

log "=== DONE rev135-production-live ==="
log "Open: https://${DOMAIN}/dashboard.html?v=135"
log "Build: https://${DOMAIN}/api/build-info"
log "PM2: pm2 logs imis --lines 50"
