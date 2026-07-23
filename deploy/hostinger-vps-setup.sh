#!/usr/bin/env bash
# IMIS Hostinger VPS first-time setup — Ubuntu 24.04, 8GB RAM, 2 vCPU
# Usage: sudo bash deploy/hostinger-vps-setup.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
APP_USER="${APP_USER:-www-data}"
NODE_MAJOR="${NODE_MAJOR:-20}"
PORT="${PORT:-5002}"

log() { echo "[hostinger-vps-setup] $*"; }

if [[ "${EUID:-0}" -ne 0 ]]; then
  log "Run as root: sudo bash $0"
  exit 1
fi

log "Installing Node ${NODE_MAJOR}, Nginx, MySQL client, Redis tools, PM2..."
curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
apt-get update
apt-get install -y nodejs nginx mysql-client redis-tools git ufw certbot python3-certbot-nginx
npm install -g pm2

log "Creating app directories..."
mkdir -p "${APP_DIR}/logs" "${APP_DIR}/uploads" "${APP_DIR}/backups" "${APP_DIR}/uploads/templates" "${APP_DIR}/uploads/tmp"
chown -R "${APP_USER}:${APP_USER}" "${APP_DIR}" 2>/dev/null || true

if [[ -f "${APP_DIR}/.env.production" && ! -f "${APP_DIR}/.env" ]]; then
  cp "${APP_DIR}/.env.production" "${APP_DIR}/.env"
  log "Created .env from .env.production"
fi

if [[ -f "${APP_DIR}/package.json" ]]; then
  cd "${APP_DIR}"
  sudo -u "${APP_USER}" npm ci --omit=dev || npm ci --omit=dev
  pm2 start ecosystem.config.js --env production || pm2 restart imis
  pm2 save
  pm2 startup systemd -u root --hp /root || true
fi

log "Nginx: copy deploy/nginx-themis-production.conf → /etc/nginx/sites-available/themis.com"
log "SSL: certbot --nginx -d www.theimis.com -d themis.com"
log "UFW: ufw allow OpenSSH && ufw allow 'Nginx Full' && ufw enable"
log "Health: curl -sf http://127.0.0.1:${PORT}/api/health"
log "Done."
