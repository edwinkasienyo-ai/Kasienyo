#!/usr/bin/env bash
# IMIS — Production speed optimization (Redis + nginx cache + static headers)
# Run on VPS after HTTPS is live:
#   cd /var/www/imis && bash OPTIMIZE-SPEED-NOW.sh
#
# Safe to re-run. Does not wipe DB volumes.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
DOMAIN="${DOMAIN:-www.theimis.com}"
RESTART_STACK="${RESTART_STACK:-1}"

if [[ "${EUID:-0}" -ne 0 ]]; then
  echo "[OPTIMIZE] ERROR: Run as root: sudo bash $0"
  exit 1
fi

if [[ "$(pwd)" != "${APP_DIR}" ]]; then
  [[ -d "${APP_DIR}" ]] && cd "${APP_DIR}" || { echo "[OPTIMIZE] ERROR: ${APP_DIR} not found"; exit 1; }
fi

[[ -f "${COMPOSE_FILE}" ]] || { echo "[OPTIMIZE] ERROR: ${COMPOSE_FILE} missing"; exit 1; }
[[ -f deploy/nginx-docker.conf ]] || { echo "[OPTIMIZE] ERROR: deploy/nginx-docker.conf missing — upload latest repo first"; exit 1; }

LIB="${APP_DIR}/deploy/502-fix-lib.sh"
if [[ -f "${LIB}" ]]; then
  # shellcheck source=deploy/502-fix-lib.sh
  source "${LIB}"
fi

log_opt() { echo "[OPTIMIZE] $(date -u +%H:%M:%S) $*"; }

curl_timing() {
  local url="$1"
  curl -s -o /dev/null -w "time_total=%{time_total}s size=%{size_download}B code=%{http_code}\n" \
    --connect-timeout 15 "${url}" 2>/dev/null || echo "time_total=FAILED"
}

curl_header() {
  local url="$1" header="$2"
  curl -sI --connect-timeout 15 "${url}" 2>/dev/null | grep -i "^${header}:" | head -1 || true
}

measure_baseline() {
  log_opt "=== Baseline timings (before) ==="
  if [[ -f /etc/nginx/sites-enabled/imis ]] && ss -tlnp 2>/dev/null | grep -q ':443\b'; then
    BASE_URL="https://${DOMAIN}"
  else
    BASE_URL="http://127.0.0.1:8080"
    [[ "${BASE_URL}" == "http://127.0.0.1:8080" ]] && ! curl -sf --connect-timeout 3 "${BASE_URL}/api/health" >/dev/null 2>&1 && \
      BASE_URL="http://127.0.0.1"
  fi
  log_opt "Homepage ${BASE_URL}/"
  BEFORE_HOME="$(curl_timing "${BASE_URL}/")"
  log_opt "  ${BEFORE_HOME}"
  log_opt "CSS ${BASE_URL}/styles/theimis-login.css"
  BEFORE_CSS="$(curl_timing "${BASE_URL}/styles/theimis-login.css")"
  log_opt "  ${BEFORE_CSS}"
  BEFORE_CSS_CACHE="$(curl_header "${BASE_URL}/styles/theimis-login.css" "cache-control")"
  log_opt "  ${BEFORE_CSS_CACHE:-Cache-Control: (none)}"
}

patch_env_redis() {
  log_opt "=== Patch .env for Docker Redis ==="
  [[ -f .env ]] || { log_opt "ERROR: .env missing — run VPS-FIX-NOW.sh first"; exit 1; }

  sed -i 's|^REDIS_URL=.*|REDIS_URL=redis://redis:6379|' .env
  grep -q '^REDIS_URL=' .env || echo 'REDIS_URL=redis://redis:6379' >> .env

  if grep -q '^REDIS_OP_TIMEOUT_MS=' .env; then
    sed -i 's|^REDIS_OP_TIMEOUT_MS=.*|REDIS_OP_TIMEOUT_MS=2000|' .env
  else
    echo 'REDIS_OP_TIMEOUT_MS=2000' >> .env
  fi

  grep -q '^IIMS_AI_QUEUE_BACKEND=' .env || echo 'IIMS_AI_QUEUE_BACKEND=redis' >> .env
  sed -i 's|^IIMS_AI_QUEUE_BACKEND=.*|IIMS_AI_QUEUE_BACKEND=redis|' .env
  chmod 600 .env
  log_opt "REDIS_URL=redis://redis:6379 REDIS_OP_TIMEOUT_MS=2000"
}

verify_redis_container() {
  log_opt "=== Verify Redis container ==="
  if ! docker ps --format '{{.Names}}' 2>/dev/null | grep -qx 'imis_redis'; then
    log_opt "WARN: imis_redis not running — will start with stack"
    return 0
  fi
  if docker exec imis_redis redis-cli ping 2>/dev/null | grep -qx PONG; then
    log_opt "OK: redis-cli PONG inside imis_redis"
  else
    log_opt "WARN: redis-cli ping failed — restarting redis"
    docker restart imis_redis
    sleep 3
    docker exec imis_redis redis-cli ping 2>/dev/null | grep -qx PONG || {
      log_opt "ERROR: Redis still not responding"
      docker logs imis_redis --tail 30 2>&1 || true
      exit 1
    }
  fi
}

verify_app_redis() {
  log_opt "=== Verify app connects to Redis ==="
  local health
  health="$(curl -sf --connect-timeout 10 "http://127.0.0.1:8080/api/health" 2>/dev/null || \
    curl -sf --connect-timeout 10 "http://127.0.0.1/api/health" 2>/dev/null || echo '{}')"
  if echo "${health}" | grep -q '"backend":"redis"' && echo "${health}" | grep -q '"ok":true'; then
    log_opt "OK: /api/health redis backend=redis ok=true"
    return 0
  fi
  if echo "${health}" | grep -q '"backend":"memory"'; then
    log_opt "WARN: App using in-memory Redis fallback"
    log_opt "  Check app logs for 'redis incr timeout' or wrong REDIS_URL"
    docker logs imis_app --tail 40 2>&1 | grep -i redis || true
  fi
  log_opt "Health snippet: $(echo "${health}" | head -c 300)"
}

reload_nginx_configs() {
  log_opt "=== Reload nginx cache + gzip configs ==="

  if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx 'imis_nginx'; then
    docker exec imis_nginx nginx -t 2>/dev/null && docker exec imis_nginx nginx -s reload 2>/dev/null && \
      log_opt "OK: Docker nginx reloaded" || log_opt "WARN: Docker nginx reload skipped (will recreate on restart)"
  fi

  if [[ -f deploy/nginx-host-ssl-proxy.conf ]] && [[ -f /etc/letsencrypt/live/${DOMAIN}/fullchain.pem ]]; then
    cp deploy/nginx-host-ssl-proxy.conf /etc/nginx/sites-available/imis
    ln -sf /etc/nginx/sites-available/imis /etc/nginx/sites-enabled/imis
    nginx -t
    systemctl reload nginx
    log_opt "OK: Host nginx SSL proxy reloaded (gzip + 7d static cache)"
  elif command -v nginx >/dev/null 2>&1 && [[ -f /etc/nginx/sites-enabled/imis ]]; then
    nginx -t && systemctl reload nginx && log_opt "OK: Host nginx reloaded"
  else
    log_opt "NOTE: Host SSL nginx not configured — skip (run ENABLE-HTTPS-NOW.sh first)"
  fi
}

restart_stack_if_needed() {
  if [[ "${RESTART_STACK}" != "1" ]]; then
    log_opt "RESTART_STACK=0 — skipping docker compose restart"
    return 0
  fi
  log_opt "=== Rebuild app + restart stack (Redis health + cache headers) ==="
  docker compose -f "${COMPOSE_FILE}" up -d --build
  local elapsed=0 max=120
  while [[ "${elapsed}" -lt "${max}" ]]; do
    if curl -sf --connect-timeout 5 "http://127.0.0.1:8080/api/health" >/dev/null 2>&1 || \
       curl -sf --connect-timeout 5 "http://127.0.0.1/api/health" >/dev/null 2>&1; then
      log_opt "Health OK after ${elapsed}s"
      return 0
    fi
    sleep 5
    elapsed=$((elapsed + 5))
  done
  log_opt "WARN: Health check slow — check: docker compose -f ${COMPOSE_FILE} logs app --tail 50"
}

measure_after() {
  log_opt "=== Timings (after) ==="
  if [[ -f /etc/nginx/sites-enabled/imis ]] && ss -tlnp 2>/dev/null | grep -q ':443\b'; then
    BASE_URL="https://${DOMAIN}"
  else
    BASE_URL="http://127.0.0.1:8080"
    curl -sf --connect-timeout 3 "${BASE_URL}/api/health" >/dev/null 2>&1 || BASE_URL="http://127.0.0.1"
  fi
  AFTER_HOME="$(curl_timing "${BASE_URL}/")"
  AFTER_CSS="$(curl_timing "${BASE_URL}/styles/theimis-login.css")"
  AFTER_CSS_CACHE="$(curl_header "${BASE_URL}/styles/theimis-login.css" "cache-control")"
  log_opt "Homepage: ${AFTER_HOME}  (was: ${BEFORE_HOME:-n/a})"
  log_opt "CSS:      ${AFTER_CSS}  (was: ${BEFORE_CSS:-n/a})"
  log_opt "${AFTER_CSS_CACHE:-Cache-Control: (none)}"
  log_opt ""
  log_opt "SUCCESS — speed optimizations applied."
  log_opt "Repeat visits should load CSS/JS from browser cache (7 days)."
  log_opt "Redis should show backend=redis in /api/health (not memory)."
  log_opt "Open: https://${DOMAIN}/"
}

# --- main ---
log_opt "=== IMIS speed optimization ==="
measure_baseline
patch_env_redis
verify_redis_container
reload_nginx_configs
restart_stack_if_needed
verify_redis_container
verify_app_redis
measure_after
