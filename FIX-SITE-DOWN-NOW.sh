#!/usr/bin/env bash
# IMIS — Restore external HTTP access when www.theimis.com times out (ERR_CONNECTION_TIMED_OUT).
# Root cause: Docker nginx bound to 127.0.0.1:8080 with no host nginx on 0.0.0.0:80/443.
#
# Run on VPS:  cd /var/www/imis && bash FIX-SITE-DOWN-NOW.sh
#
# Option A (default): Docker nginx on 0.0.0.0:80 — immediate fix, no SSL on host.
# Option B: set USE_HOST_SSL=1 to keep 127.0.0.1:8080 and enable host nginx SSL proxy.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
VPS_IP="${VPS_IP:-46.202.135.220}"
DOMAIN="${DOMAIN:-www.theimis.com}"
USE_HOST_SSL="${USE_HOST_SSL:-0}"

if [[ "${EUID:-0}" -ne 0 ]]; then
  echo "[FIX-SITE-DOWN] ERROR: Run as root: sudo bash $0"
  exit 1
fi

if [[ "$(pwd)" != "${APP_DIR}" ]]; then
  [[ -d "${APP_DIR}" ]] && cd "${APP_DIR}" || { echo "[FIX-SITE-DOWN] ERROR: ${APP_DIR} not found"; exit 1; }
fi

[[ -f "${COMPOSE_FILE}" ]] || { echo "[FIX-SITE-DOWN] ERROR: ${COMPOSE_FILE} missing"; exit 1; }

LIB="${APP_DIR}/deploy/502-fix-lib.sh"
if [[ -f "${LIB}" ]]; then
  # shellcheck source=deploy/502-fix-lib.sh
  source "${LIB}"
  log_fix() { echo "[FIX-SITE-DOWN] $(date -u +%H:%M:%S) $*"; }
else
  log_fix() { echo "[FIX-SITE-DOWN] $(date -u +%H:%M:%S) $*"; }
  wait_for_app_health() {
    local i max="${1:-120}"
    for ((i = 1; i <= max; i++)); do
      if curl -sf --connect-timeout 3 "http://127.0.0.1/api/health" >/dev/null 2>&1; then
        return 0
      fi
      sleep 1
    done
    return 1
  }
fi

log_fix "=== Diagnosis: ports 80, 443, 8080 ==="
for port in 80 443 8080; do
  log_fix "Port ${port}:"
  ss -tlnp 2>/dev/null | grep -E ":${port}\b" || log_fix "  (nothing listening)"
done

log_fix "=== Docker containers ==="
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' 2>/dev/null || true

log_fix "=== Current nginx port binding in ${COMPOSE_FILE} ==="
grep -A2 'ports:' "${COMPOSE_FILE}" | grep -E '8080|:80' || true

if [[ "${USE_HOST_SSL}" == "1" ]]; then
  log_fix "=== Option B: host nginx SSL proxy → Docker 127.0.0.1:8080 ==="
  if grep -q '127.0.0.1:8080:80' "${COMPOSE_FILE}"; then
    log_fix "Compose already uses 127.0.0.1:8080:80"
  else
    sed -i 's|"80:80"|"127.0.0.1:8080:80"|g; s|0.0.0.0:8080:80|127.0.0.1:8080:80|g' "${COMPOSE_FILE}"
    log_fix "Patched compose → 127.0.0.1:8080:80"
  fi
  if [[ -f "${APP_DIR}/FIX-STATIC-ASSETS.sh" ]]; then
    bash "${APP_DIR}/FIX-STATIC-ASSETS.sh"
  else
    log_fix "ERROR: FIX-STATIC-ASSETS.sh missing for host SSL setup"
    exit 1
  fi
else
  log_fix "=== Option A: Docker nginx on 0.0.0.0:80 (immediate external access) ==="

  if grep -q '127.0.0.1:8080:80' "${COMPOSE_FILE}"; then
    sed -i 's|"127.0.0.1:8080:80"|"80:80"|g' "${COMPOSE_FILE}"
    log_fix "Patched compose: 127.0.0.1:8080:80 → 80:80"
  elif grep -q '"80:80"' "${COMPOSE_FILE}"; then
    log_fix "Compose already uses 80:80"
  else
    log_fix "WARN: unexpected nginx ports block — edit ${COMPOSE_FILE} manually"
  fi

  log_fix "=== Stop host nginx (would conflict on :80) ==="
  if systemctl is-active nginx >/dev/null 2>&1; then
    systemctl stop nginx
    systemctl disable nginx 2>/dev/null || true
    log_fix "Host nginx stopped and disabled"
  else
    log_fix "Host nginx not running"
  fi

  command -v pm2 >/dev/null 2>&1 && pm2 delete all 2>/dev/null || true

  if [[ -f "${LIB}" ]]; then
    patch_env_safe || true
  fi

  log_fix "=== Restart Docker stack ==="
  docker compose -f "${COMPOSE_FILE}" down
  docker compose -f "${COMPOSE_FILE}" up -d --build

  log_fix "=== Container status ==="
  docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'

  ufw allow 80/tcp 2>/dev/null || true
  ufw allow 443/tcp 2>/dev/null || true

  log_fix "=== Wait for health ==="
  if ! wait_for_app_health 150; then
    log_fix "WARN: health check slow — checking logs"
    docker compose -f "${COMPOSE_FILE}" logs app --tail 30
    docker compose -f "${COMPOSE_FILE}" logs nginx --tail 20
  fi
fi

log_fix "=== Verify listeners after fix ==="
ss -tlnp 2>/dev/null | grep -E ':(80|443|8080)\b' || log_fix "WARN: no listeners on 80/443/8080"

log_fix "=== Local health checks ==="
for url in \
  "http://127.0.0.1/api/health" \
  "http://${VPS_IP}/api/health"; do
  code="$(curl -s -o /dev/null -w '%{http_code}' --connect-timeout 10 "${url}" 2>/dev/null || echo 000)"
  log_fix "  ${url} → HTTP ${code}"
done

log_fix "=== External domain checks ==="
for url in \
  "http://${DOMAIN}/api/health" \
  "http://${DOMAIN}/" \
  "https://${DOMAIN}/api/health"; do
  code="$(curl -s -o /dev/null -w '%{http_code}' --connect-timeout 15 "${url}" 2>/dev/null || echo 000)"
  log_fix "  ${url} → HTTP ${code}"
done

if curl -sf --connect-timeout 10 "http://${VPS_IP}/api/health" >/dev/null 2>&1; then
  log_fix ""
  log_fix "SUCCESS — site should be reachable at http://${VPS_IP}/ and http://${DOMAIN}/"
  log_fix "Note: HTTPS requires USE_HOST_SSL=1 + FIX-STATIC-ASSETS.sh (host nginx + certbot)"
  exit 0
fi

log_fix "ERROR: site still not responding on http://${VPS_IP}/ — check firewall (ufw status) and docker logs"
exit 1
