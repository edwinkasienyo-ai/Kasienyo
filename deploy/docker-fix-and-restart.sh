#!/usr/bin/env bash
# IMIS Docker production fix — delegates to VPS-FIX-NOW.sh when present.
# Run on VPS as root:  bash /var/www/imis/deploy/docker-fix-and-restart.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"

log() { echo "[docker-fix] $(date -u +%H:%M:%S) $*"; }

if [[ "${EUID:-0}" -ne 0 ]]; then
  log "Run as root: sudo bash $0"
  exit 1
fi

cd "${APP_DIR}" || { log "ERROR: ${APP_DIR} not found"; exit 1; }

if [[ -x "${APP_DIR}/VPS-FIX-NOW.sh" ]]; then
  log "Running VPS-FIX-NOW.sh (full down/up --build, preserve volumes)..."
  exec bash "${APP_DIR}/VPS-FIX-NOW.sh"
fi

log "VPS-FIX-NOW.sh not found — running inline fix..."
COMPOSE_FILE="${COMPOSE_FILE}" APP_DIR="${APP_DIR}" exec bash -c '
  set -euo pipefail
  systemctl stop nginx 2>/dev/null || true
  systemctl disable nginx 2>/dev/null || true
  ufw allow 80/tcp 2>/dev/null || true
  docker compose -f docker-compose.prod.yml down
  docker compose -f docker-compose.prod.yml up -d --build
  sleep 15
  docker compose -f docker-compose.prod.yml logs app --tail 50
  docker compose -f docker-compose.prod.yml logs nginx --tail 30
  curl -sf http://127.0.0.1/api/health || true
'
