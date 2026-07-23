#!/usr/bin/env bash
# IMIS first-time VPS bootstrap — Ubuntu 24.04 / Hostinger KVM 2 (8GB, 2 vCPU)
# Run ON THE VPS as root after uploading/cloning the project to /var/www/imis
#
# Usage:
#   sudo bash deploy/vps-first-boot.sh
#
# Before running: create /var/www/imis/.env.production from .env.production.example
# (fill JWT_SECRET, DB_PASS, SUPER_SYSTEM_DEVELOPER_* — never commit secrets to git)
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
DOMAIN="${DOMAIN:-www.theimis.com}"
ALT_DOMAIN="${ALT_DOMAIN:-themis.com}"
NODE_MAJOR="${NODE_MAJOR:-20}"
DB_NAME="${DB_NAME:-imis_production}"
DB_USER="${DB_USER:-imis_app}"

log() { echo "[vps-first-boot] $*"; }

if [[ "${EUID:-0}" -ne 0 ]]; then
  log "Run as root: sudo bash $0"
  exit 1
fi

log "==> System packages (Node ${NODE_MAJOR}, Nginx, MySQL, Redis, Certbot, UFW)"
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get upgrade -y
apt-get install -y curl git nginx mysql-server redis-server ufw certbot python3-certbot-nginx

if ! command -v node >/dev/null 2>&1 || [[ "$(node -v 2>/dev/null | cut -d. -f1 | tr -d v)" -lt "${NODE_MAJOR}" ]]; then
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get install -y nodejs
fi
npm install -g pm2

log "==> UFW firewall (22, 80, 443)"
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

log "==> MySQL database (skip if already created)"
if ! mysql -e "SELECT 1 FROM mysql.user WHERE user='${DB_USER}' AND host='localhost';" 2>/dev/null | grep -q 1; then
  DB_PASS="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 24)"
  mysql -e "CREATE DATABASE IF NOT EXISTS ${DB_NAME} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
  mysql -e "CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS}';"
  mysql -e "GRANT ALL PRIVILEGES ON ${DB_NAME}.* TO '${DB_USER}'@'localhost';"
  mysql -e "FLUSH PRIVILEGES;"
  log "Created MySQL user ${DB_USER}. SAVE THIS PASSWORD (also set DB_PASS in .env.production):"
  echo "    DB_PASS=${DB_PASS}"
else
  log "MySQL user ${DB_USER} already exists — ensure DB_PASS in .env.production matches."
fi

systemctl enable --now mysql redis-server nginx

log "==> App directory ${APP_DIR}"
mkdir -p "${APP_DIR}/logs" "${APP_DIR}/uploads" "${APP_DIR}/backups" "${APP_DIR}/uploads/templates" "${APP_DIR}/uploads/tmp"

if [[ ! -f "${APP_DIR}/package.json" ]]; then
  log "ERROR: ${APP_DIR}/package.json not found. Clone or upload the project first."
  exit 1
fi

cd "${APP_DIR}"

if [[ ! -f .env.production ]]; then
  if [[ -f .env.production.example ]]; then
    cp .env.production.example .env.production
    log "Created .env.production from example — EDIT IT before continuing:"
    log "  nano ${APP_DIR}/.env.production"
    log "Set JWT_SECRET, DB_PASS, SUPER_SYSTEM_DEVELOPER_USERNAME/PASSWORD, SMTP/SMS if needed."
    exit 1
  else
    log "ERROR: .env.production missing. Copy .env.production.example and fill secrets."
    exit 1
  fi
fi

cp .env.production .env
chmod 600 .env .env.production

log "==> npm install (production)"
npm ci --omit=dev
npm run check

log "==> PM2 cluster (2 instances)"
pm2 delete imis 2>/dev/null || true
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup systemd -u root --hp /root | tail -1 | bash || true

log "==> Nginx site config"
cp deploy/nginx-themis-production.conf /etc/nginx/sites-available/themis
ln -sf /etc/nginx/sites-available/themis /etc/nginx/sites-enabled/themis
rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true

# Temporary HTTP-only config until certbot runs (SSL paths may not exist yet)
if [[ ! -f /etc/letsencrypt/live/${DOMAIN}/fullchain.pem ]]; then
  log "SSL cert not found — enabling HTTP-only nginx for certbot"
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
fi

nginx -t
systemctl reload nginx

log "==> Local health check"
sleep 4
curl -sf "http://127.0.0.1:5002/api/health" | head -c 500 || log "WARN: health check failed — check pm2 logs imis"
echo ""

log "==> SSL (DNS must point to this server first)"
log "Run: certbot --nginx -d ${DOMAIN} -d ${ALT_DOMAIN} --non-interactive --agree-tos -m admin@${ALT_DOMAIN} || certbot --nginx -d ${DOMAIN} -d ${ALT_DOMAIN}"
log "After certbot, restore production nginx:"
log "  cp ${APP_DIR}/deploy/nginx-themis-production.conf /etc/nginx/sites-available/themis"
log "  nginx -t && systemctl reload nginx"

log "==> Done. Verify:"
log "  curl http://127.0.0.1:5002/api/build-info"
log "  https://${DOMAIN}/dashboard.html?v=135"
