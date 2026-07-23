#!/usr/bin/env bash
# IMIS — Docker ONLY one-shot VPS repair. Run on Hostinger web terminal as root.
#   cd /var/www/imis && bash VPS-FIX-NOW.sh
#
# For 502 only (faster):  bash FIX-502-NOW.sh
#
# Do NOT run from /root. Do NOT use DEPLOY-RUN-NOW.sh (that installs host nginx+PM2).
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
VPS_IP="${VPS_IP:-46.202.135.220}"

if [[ "${EUID:-0}" -ne 0 ]]; then
  echo "[VPS-FIX-NOW] ERROR: Run as root: sudo bash $0"
  exit 1
fi

if [[ "$(pwd)" != "${APP_DIR}" ]]; then
  if [[ -d "${APP_DIR}" && -f "${APP_DIR}/${COMPOSE_FILE}" ]]; then
    cd "${APP_DIR}"
  else
    echo "[VPS-FIX-NOW] ERROR: Must run from ${APP_DIR}"
    echo "[VPS-FIX-NOW]   cd ${APP_DIR} && bash VPS-FIX-NOW.sh"
    exit 1
  fi
fi

[[ -f "${COMPOSE_FILE}" ]] || { echo "[VPS-FIX-NOW] ERROR: ${COMPOSE_FILE} missing"; exit 1; }
[[ -f deploy/nginx-docker.conf ]] || { echo "[VPS-FIX-NOW] ERROR: deploy/nginx-docker.conf missing"; exit 1; }

LIB="${APP_DIR}/deploy/502-fix-lib.sh"
if [[ ! -f "${LIB}" ]]; then
  echo "[VPS-FIX-NOW] ERROR: ${LIB} missing — upload latest project files first"
  exit 1
fi
# shellcheck source=deploy/502-fix-lib.sh
source "${LIB}"

log_fix() { echo "[VPS-FIX-NOW] $(date -u +%H:%M:%S) $*"; }

log_fix "=== Stop PM2 (Docker owns the app) ==="
command -v pm2 >/dev/null 2>&1 && pm2 delete all 2>/dev/null || true

# Host nginx is re-enabled by FIX-STATIC-ASSETS.sh (SSL proxy → Docker :8080).
# Do not disable host nginx here — port 80/443 need SSL termination.

diagnose_502
patch_env_safe
sync_db_app_password
fix_mysql_access_denied_if_needed || true

log_fix "=== Validate nginx config ==="
docker run --rm \
  -v "${APP_DIR}/deploy/nginx-docker.conf:/etc/nginx/conf.d/default.conf:ro" \
  nginx:1.27-alpine nginx -t

log_fix "=== Docker down (NO -v — keep DB data) ==="
docker compose -f "${COMPOSE_FILE}" down

log_fix "=== Docker up --build ==="
docker compose -f "${COMPOSE_FILE}" up -d --build

log_fix "=== Container status ==="
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'

log_fix "=== App logs (last 30) ==="
docker compose -f "${COMPOSE_FILE}" logs app --tail 30

log_fix "=== nginx logs (last 20) ==="
docker compose -f "${COMPOSE_FILE}" logs nginx --tail 20

ufw allow 80/tcp 2>/dev/null || true

if wait_for_app_health 150; then
  ensure_app_healthy || true
  log_fix "=== Static assets + SSL proxy (CSS fix) ==="
  if [[ -f "${APP_DIR}/FIX-STATIC-ASSETS.sh" ]]; then
    bash "${APP_DIR}/FIX-STATIC-ASSETS.sh" || log_fix "WARN: FIX-STATIC-ASSETS.sh failed — run manually"
  else
    log_fix "WARN: FIX-STATIC-ASSETS.sh missing — upload latest files and run: bash FIX-STATIC-ASSETS.sh"
  fi
  log_fix "=== Verify FORCE_HTTPS + CSP (CSS over HTTP) ==="
  grep -E '^FORCE_HTTPS=' .env 2>/dev/null || log_fix "WARN: FORCE_HTTPS missing from .env"
  container_force_https="$(docker exec imis_app printenv FORCE_HTTPS 2>/dev/null || true)"
  log_fix "Container FORCE_HTTPS=${container_force_https:-<unset>}"
  csp_header="$(curl -sI "http://127.0.0.1:8080/" | grep -i content-security-policy || true)"
  hsts_header="$(curl -sI "http://127.0.0.1:8080/" | grep -i strict-transport-security || true)"
  if echo "${csp_header}" | grep -qi 'upgrade-insecure-requests'; then
    log_fix "WARN: CSP still has upgrade-insecure-requests — rebuild app: docker compose -f ${COMPOSE_FILE} up -d --build app"
  else
    log_fix "OK: CSP does not force HTTPS upgrade"
  fi
  if [[ -n "${hsts_header}" && "${container_force_https}" != "false" ]]; then
    log_fix "WARN: HSTS header present while FORCE_HTTPS is not false"
  elif [[ -n "${hsts_header}" ]]; then
    log_fix "WARN: HSTS still present on HTTP — rebuild app container with latest app.js"
  else
    log_fix "OK: no HSTS on HTTP responses"
  fi
  log_fix "SUCCESS — site is up"
  log_fix "Open: http://${VPS_IP}/  or  https://www.theimis.com/"
  log_fix "Health: http://${VPS_IP}/api/health"
  log_fix "Verify: curl -I http://www.theimis.com/ | grep -i content-security"
  exit 0
fi

log_fix "WARN: health check failed — try: bash FIX-502-NOW.sh"
diagnose_502
exit 1
