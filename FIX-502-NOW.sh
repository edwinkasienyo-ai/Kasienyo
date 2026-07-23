#!/usr/bin/env bash
# IMIS — focused 502 Bad Gateway repair (nginx up, app down).
# Run on Hostinger web terminal as root:
#   cd /var/www/imis && bash FIX-502-NOW.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
VPS_IP="${VPS_IP:-46.202.135.220}"

if [[ "${EUID:-0}" -ne 0 ]]; then
  echo "[FIX-502-NOW] ERROR: Run as root: sudo bash $0"
  exit 1
fi

if [[ "$(pwd)" != "${APP_DIR}" ]]; then
  if [[ -d "${APP_DIR}" && -f "${APP_DIR}/${COMPOSE_FILE}" ]]; then
    cd "${APP_DIR}"
  else
    echo "[FIX-502-NOW] ERROR: cd ${APP_DIR} first"
    exit 1
  fi
fi

[[ -f "${COMPOSE_FILE}" ]] || { echo "[FIX-502-NOW] ERROR: ${COMPOSE_FILE} missing"; exit 1; }
[[ -f deploy/nginx-docker.conf ]] || { echo "[FIX-502-NOW] ERROR: deploy/nginx-docker.conf missing"; exit 1; }

LIB="${APP_DIR}/deploy/502-fix-lib.sh"
if [[ ! -f "${LIB}" ]]; then
  echo "[FIX-502-NOW] ERROR: ${LIB} missing — upload latest project files first"
  exit 1
fi
# shellcheck source=deploy/502-fix-lib.sh
source "${LIB}"

log_fix "=== FIX-502-NOW: nginx 502 → app upstream repair ==="

systemctl stop nginx 2>/dev/null || true
systemctl disable nginx 2>/dev/null || true
command -v pm2 >/dev/null 2>&1 && pm2 delete all 2>/dev/null || true

diagnose_502
patch_env_safe
sync_db_app_password
fix_mysql_access_denied_if_needed || true

log_fix "=== Recreate app (and nginx) with patched .env ==="
docker compose -f "${COMPOSE_FILE}" up -d --no-deps --force-recreate app
sleep 5
docker compose -f "${COMPOSE_FILE}" up -d nginx

ufw allow 80/tcp 2>/dev/null || true

if wait_for_app_health 120; then
  ensure_app_healthy || true
  log_fix "SUCCESS — 502 resolved"
  log_fix "Site:  http://${VPS_IP}/"
  log_fix "Health: http://${VPS_IP}/api/health"
  exit 0
fi

if detect_mysql_access_denied; then
  log_fix "=== MySQL Access denied after recreate — dedicated password sync ==="
  if [[ -f "${APP_DIR}/FIX-MYSQL-PASSWORD.sh" ]]; then
    bash "${APP_DIR}/FIX-MYSQL-PASSWORD.sh" && exit 0
  fi
  sync_db_app_password || true
  docker compose -f "${COMPOSE_FILE}" up -d --no-deps --force-recreate app
  sleep 5
  if wait_for_app_health 90; then
    log_fix "SUCCESS — MySQL password synced"
    exit 0
  fi
fi

log_fix "=== Still failing — full stack restart (preserve DB volume) ==="
docker compose -f "${COMPOSE_FILE}" down
docker compose -f "${COMPOSE_FILE}" up -d --build

if wait_for_app_health 150; then
  log_fix "SUCCESS after full restart"
  log_fix "Site:  http://${VPS_IP}/"
  exit 0
fi

diagnose_502
log_fix "FAILED — inspect: docker logs imis_app --tail 80"
log_fix "Common causes: JWT_SECRET missing, DB_HOST=127.0.0.1, DB password mismatch with existing volume"
exit 1
