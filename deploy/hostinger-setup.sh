#!/usr/bin/env bash
# IMIS Hostinger VPS setup / update script — www.theimis.com
# Usage:
#   bash deploy/hostinger-setup.sh install   # first-time setup (requires root)
#   bash deploy/hostinger-setup.sh update    # pull + npm ci + pm2 restart
#   bash deploy/hostinger-setup.sh health    # curl local health endpoints
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
NODE_MAJOR="${NODE_MAJOR:-20}"
PORT="${PORT:-5002}"

log() { echo "[hostinger-setup] $*"; }

require_root() {
  if [[ "${EUID:-0}" -ne 0 ]]; then
    log "ERROR: install mode requires root (sudo)."
    exit 1
  fi
}

install_deps() {
  require_root
  log "Installing Node ${NODE_MAJOR}, Nginx, MySQL client, PM2..."
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get update
  apt-get install -y nodejs nginx mysql-client git
  npm install -g pm2
}

prepare_app() {
  log "Preparing app in ${APP_DIR}..."
  mkdir -p "${APP_DIR}/logs" "${APP_DIR}/uploads" "${APP_DIR}/backups" "${APP_DIR}/uploads/templates" "${APP_DIR}/uploads/tmp"
  cd "${APP_DIR}"
  if [[ ! -f .env && -f .env.production ]]; then
    cp .env.production .env
    log "Created .env from .env.production"
  fi
  if [[ ! -f .env ]]; then
    log "WARN: .env missing — copy .env.production.example and fill secrets first."
  fi
  npm ci --omit=dev
}

start_pm2() {
  cd "${APP_DIR}"
  pm2 start ecosystem.config.js --env production || pm2 restart imis
  pm2 save
  log "PM2 status:"
  pm2 status imis || true
}

nginx_hint() {
  log "Nginx: copy deploy/nginx-themis.conf.sample → /etc/nginx/sites-available/themis.com"
  log "SSL: certbot --nginx -d www.theimis.com -d themis.com"
}

health_check() {
  log "Health checks on 127.0.0.1:${PORT}..."
  curl -sf "http://127.0.0.1:${PORT}/api/health" | head -c 500 || log "WARN: /api/health failed"
  echo ""
  curl -sf "http://127.0.0.1:${PORT}/api/health/db" | head -c 300 || log "WARN: /api/health/db failed"
  echo ""
  curl -sf "http://127.0.0.1:${PORT}/api/build-info" | head -c 300 || log "WARN: /api/build-info failed"
  echo ""
}

case "${1:-help}" in
  install)
    install_deps
    prepare_app
    start_pm2
    nginx_hint
    health_check
    ;;
  update)
    cd "${APP_DIR}"
    if [[ -d .git ]]; then git pull --ff-only || log "git pull skipped"; fi
    prepare_app
    npm run restart || pm2 restart imis
    pm2 save
    health_check
    ;;
  health)
    health_check
    ;;
  *)
    echo "Usage: $0 {install|update|health}"
    exit 1
    ;;
esac

log "Done."
