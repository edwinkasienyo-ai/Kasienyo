#!/usr/bin/env bash
# IMIS — Fix 502 Bad Gateway when host nginx (SSL on :443) proxies to Docker on 127.0.0.1:8080.
# Symptom: nginx/1.24.0 (Ubuntu) 502 — host nginx up, upstream :8080 down or app crash.
#
# Run on VPS:  cd /var/www/imis && bash FIX-502-HOST-NGINX.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
VPS_IP="${VPS_IP:-46.202.135.220}"
DOMAIN="${DOMAIN:-www.theimis.com}"
UPSTREAM_URL="${UPSTREAM_URL:-http://127.0.0.1:8080}"
UPSTREAM_HEALTH="${UPSTREAM_URL}/api/health"
HOST_NGINX_SITE="${HOST_NGINX_SITE:-/etc/nginx/sites-enabled/imis}"

if [[ "${EUID:-0}" -ne 0 ]]; then
  echo "[FIX-502-HOST] ERROR: Run as root: sudo bash $0"
  exit 1
fi

if [[ "$(pwd)" != "${APP_DIR}" ]]; then
  if [[ -d "${APP_DIR}" && -f "${APP_DIR}/${COMPOSE_FILE}" ]]; then
    cd "${APP_DIR}"
  else
    echo "[FIX-502-HOST] ERROR: cd ${APP_DIR} first"
    exit 1
  fi
fi

[[ -f "${COMPOSE_FILE}" ]] || { echo "[FIX-502-HOST] ERROR: ${COMPOSE_FILE} missing"; exit 1; }
[[ -f deploy/nginx-docker.conf ]] || { echo "[FIX-502-HOST] ERROR: deploy/nginx-docker.conf missing"; exit 1; }

LIB="${APP_DIR}/deploy/502-fix-lib.sh"
if [[ -f "${LIB}" ]]; then
  # shellcheck source=deploy/502-fix-lib.sh
  source "${LIB}"
  log_host() { log_fix "$*"; }
else
  log_host() { echo "[FIX-502-HOST] $(date -u +%H:%M:%S) $*"; }
fi

log_host "=== FIX-502-HOST-NGINX: host SSL → Docker :8080 upstream repair ==="

curl_upstream_health() {
  curl -sf --connect-timeout 5 "${UPSTREAM_HEALTH}" 2>/dev/null
}

http_code_upstream() {
  curl -s -o /dev/null -w '%{http_code}' --connect-timeout 8 "${UPSTREAM_HEALTH}" 2>/dev/null || echo "000"
}

wait_for_upstream_health() {
  local max_wait="${1:-120}" elapsed=0 interval=5
  log_host "Waiting up to ${max_wait}s for ${UPSTREAM_HEALTH} ..."
  while [[ "${elapsed}" -lt "${max_wait}" ]]; do
    if curl_upstream_health >/dev/null; then
      log_host "Upstream health OK after ${elapsed}s"
      curl_upstream_health | head -c 400 || true
      echo ""
      return 0
    fi
    if docker ps --format '{{.Names}} {{.Status}}' 2>/dev/null | grep -q 'imis_app.*Restarting'; then
      log_host "App container restart loop (${elapsed}s) — check: docker logs imis_app --tail 40"
    fi
    sleep "${interval}"
    elapsed=$((elapsed + interval))
  done
  log_host "ERROR: upstream health still failing after ${max_wait}s"
  return 1
}

ensure_docker_8080_bind() {
  if [[ -f .env ]]; then
    if grep -q '^NGINX_PORT_BIND=' .env; then
      if ! grep -q '^NGINX_PORT_BIND=127.0.0.1:8080:80' .env; then
        sed -i 's|^NGINX_PORT_BIND=.*|NGINX_PORT_BIND=127.0.0.1:8080:80|' .env
        log_host "Patched .env NGINX_PORT_BIND=127.0.0.1:8080:80"
      fi
    else
      echo 'NGINX_PORT_BIND=127.0.0.1:8080:80' >> .env
      log_host "Added .env NGINX_PORT_BIND=127.0.0.1:8080:80"
    fi
  fi
  export NGINX_PORT_BIND="127.0.0.1:8080:80"
}

verify_host_nginx_proxy() {
  log_host "=== Host nginx config (must proxy to 127.0.0.1:8080) ==="
  if [[ ! -f "${HOST_NGINX_SITE}" ]]; then
    log_host "WARN: ${HOST_NGINX_SITE} missing — installing from deploy/nginx-host-ssl-proxy.conf"
    if [[ -f deploy/nginx-host-ssl-proxy.conf ]]; then
      cp deploy/nginx-host-ssl-proxy.conf /etc/nginx/sites-available/imis
      ln -sf /etc/nginx/sites-available/imis /etc/nginx/sites-enabled/imis
      rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true
    else
      log_host "ERROR: deploy/nginx-host-ssl-proxy.conf missing — run ENABLE-HTTPS-NOW.sh or FIX-STATIC-ASSETS.sh"
      return 1
    fi
  fi

  if grep -qE '127\.0\.0\.1:8080|imis_docker' "${HOST_NGINX_SITE}" 2>/dev/null; then
    log_host "OK: host nginx references 127.0.0.1:8080 upstream"
  else
    log_host "WARN: ${HOST_NGINX_SITE} does not reference 127.0.0.1:8080 — patching from deploy/nginx-host-ssl-proxy.conf"
    if [[ -f deploy/nginx-host-ssl-proxy.conf ]]; then
      cp deploy/nginx-host-ssl-proxy.conf /etc/nginx/sites-available/imis
      ln -sf /etc/nginx/sites-available/imis /etc/nginx/sites-enabled/imis
    else
      log_host "ERROR: cannot patch host nginx without deploy/nginx-host-ssl-proxy.conf"
      return 1
    fi
  fi

  nginx -t
  systemctl enable nginx 2>/dev/null || true
  systemctl restart nginx
  systemctl is-active nginx && log_host "Host nginx active" || {
    log_host "ERROR: host nginx failed to start"
    systemctl status nginx --no-pager -l || true
    return 1
  }
}

log_host "=== Step 1: Docker containers ==="
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' 2>/dev/null || true

log_host "=== Step 2: Listeners on 80, 443, 8080 ==="
for port in 80 443 8080; do
  log_host "Port ${port}:"
  ss -tlnp 2>/dev/null | grep -E ":${port}\b" || log_host "  (nothing listening)"
done

log_host "=== Step 3: Upstream health curl ${UPSTREAM_HEALTH} ==="
upstream_code="$(http_code_upstream)"
log_host "  ${UPSTREAM_HEALTH} → HTTP ${upstream_code}"

if [[ "${upstream_code}" == "200" ]] && curl_upstream_health >/dev/null; then
  log_host "Upstream already healthy — verifying host nginx only"
  verify_host_nginx_proxy || true
  ext_code="$(curl -s -o /dev/null -w '%{http_code}' --connect-timeout 15 "https://${DOMAIN}/api/health" 2>/dev/null || echo 000)"
  log_host "  https://${DOMAIN}/api/health → HTTP ${ext_code}"
  if [[ "${ext_code}" == "200" ]]; then
    log_host "SUCCESS — 502 resolved (upstream was already up)"
    exit 0
  fi
  log_host "Upstream OK but HTTPS still failing — host nginx reload attempted above"
fi

log_host "=== Step 4: Repair Docker stack (preserve DB passwords) ==="
ensure_docker_8080_bind

if [[ -f "${LIB}" ]]; then
  patch_env_safe
  sync_db_app_password || true
  fix_mysql_access_denied_if_needed || true
else
  log_host "WARN: ${LIB} missing — skipping .env/MySQL helpers"
fi

log_host "=== Step 5: docker compose up -d ==="
docker compose -f "${COMPOSE_FILE}" up -d

if ! wait_for_upstream_health 90; then
  log_host "=== Upstream still down — recreate app + nginx ==="
  if [[ -f "${LIB}" ]]; then
    diagnose_502
  else
    docker logs imis_app --tail 80 2>&1 || true
    docker logs imis_nginx --tail 20 2>&1 || true
  fi
  docker compose -f "${COMPOSE_FILE}" up -d --no-deps --force-recreate app
  sleep 5
  docker compose -f "${COMPOSE_FILE}" up -d nginx
  if ! wait_for_upstream_health 120; then
    if [[ -f "${LIB}" ]] && detect_mysql_access_denied; then
      log_host "=== MySQL Access denied — sync password (no regeneration) ==="
      sync_db_app_password || true
      if [[ -f "${APP_DIR}/FIX-MYSQL-PASSWORD.sh" ]]; then
        bash "${APP_DIR}/FIX-MYSQL-PASSWORD.sh" || true
      fi
      docker compose -f "${COMPOSE_FILE}" up -d --no-deps --force-recreate app
      sleep 5
      docker compose -f "${COMPOSE_FILE}" up -d nginx
      wait_for_upstream_health 90 || true
    fi
  fi
fi

if ! curl_upstream_health >/dev/null; then
  log_host "=== Full stack restart (preserve DB volume) ==="
  docker compose -f "${COMPOSE_FILE}" down
  docker compose -f "${COMPOSE_FILE}" up -d --build
  wait_for_upstream_health 150 || true
fi

log_host "=== Step 6: Host nginx -t + status ==="
if ! verify_host_nginx_proxy; then
  log_host "WARN: host nginx verification failed — site may still 502 on HTTPS"
fi

log_host "=== Step 7: Final verification ==="
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' 2>/dev/null || true

for url in \
  "${UPSTREAM_HEALTH}" \
  "http://${VPS_IP}:8080/api/health" \
  "https://${DOMAIN}/api/health"; do
  code="$(curl -s -o /dev/null -w '%{http_code}' --connect-timeout 15 "${url}" 2>/dev/null || echo 000)"
  log_host "  ${url} → HTTP ${code}"
done

if curl -sf --connect-timeout 10 "https://${DOMAIN}/api/health" >/dev/null 2>&1; then
  log_host "SUCCESS — https://${DOMAIN}/api/health OK (502 resolved)"
  exit 0
fi

if curl_upstream_health >/dev/null; then
  log_host "PARTIAL — upstream :8080 OK but https://${DOMAIN} still failing"
  log_host "Check: certbot certs, DNS, ufw allow 443, nginx error.log"
  exit 1
fi

if [[ -f "${LIB}" ]]; then
  diagnose_502
fi
log_host "FAILED — inspect: docker logs imis_app --tail 80"
log_host "Common causes: imis_nginx not on :8080, app crash, MySQL auth mismatch"
exit 1
