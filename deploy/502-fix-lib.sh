#!/usr/bin/env bash
# Shared helpers for FIX-502-NOW.sh and VPS-FIX-NOW.sh (source, do not execute directly).
set -euo pipefail

: "${APP_DIR:=/var/www/imis}"
: "${COMPOSE_FILE:=docker-compose.prod.yml}"
: "${VPS_IP:=46.202.135.220}"
: "${DB_VOLUME_NAME:=imis_imis_db_data}"

log_fix() { echo "[502-fix] $(date -u +%H:%M:%S) $*"; }

db_volume_exists() {
  if docker volume inspect "${DB_VOLUME_NAME}" >/dev/null 2>&1; then
    return 0
  fi
  docker volume ls -q 2>/dev/null | grep -q 'imis_db_data$'
}

diagnose_502() {
  log_fix "=== 502 diagnosis ==="
  log_fix "Working directory: $(pwd)"
  docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' 2>/dev/null || true
  echo ""
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx 'imis_app'; then
    log_fix "App container running - probing app:5002 from nginx network..."
    docker exec imis_nginx wget -q -O- --timeout=5 http://app:5002/api/health 2>/dev/null | head -c 200 || \
      log_fix "WARN: nginx container cannot reach app:5002/api/health"
    docker exec imis_app wget -q -O- --timeout=5 http://127.0.0.1:5002/api/health 2>/dev/null | head -c 200 || \
      log_fix "WARN: app container cannot reach 127.0.0.1:5002/api/health"
  else
    log_fix "WARN: imis_app container is NOT running"
  fi
  echo ""
  log_fix "App logs (last 80):"
  docker logs imis_app --tail 80 2>&1 || true
  echo ""
  log_fix "nginx error log hints (last 15):"
  docker logs imis_nginx --tail 15 2>&1 | grep -E '502|upstream|connect|refused|app:5002' || docker logs imis_nginx --tail 15 2>&1 || true
  echo ""
  log_fix "Key .env values (secrets redacted):"
  grep -E '^(NODE_ENV|HOST|PORT|DB_HOST|DATABASE_HOST|DB_USER|DB_NAME|FORCE_HTTPS|REDIS_URL|JWT_SECRET|IMIS_DB_PASS|DB_PASS)=' .env 2>/dev/null | \
    sed -E 's/(JWT_SECRET=).*/\1***REDACTED***/; s/(DB_PASS=).*/\1***REDACTED***/; s/(IMIS_DB_PASS=).*/\1***REDACTED***/' || \
    log_fix "WARN: .env missing or unreadable"
}

patch_env_safe() {
  local jwt dbpass rootpass preserve_db_pw=false

  if [[ ! -f .env ]]; then
    if [[ -f .env.docker.example ]]; then
      cp .env.docker.example .env
      chmod 600 .env
      log_fix "Created .env from .env.docker.example"
    else
      log_fix "ERROR: .env and .env.docker.example missing"
      return 1
    fi
  fi

  if db_volume_exists; then
    preserve_db_pw=true
    log_fix "Existing MySQL volume detected - preserving DB/MYSQL passwords (no regeneration)"
  fi

  jwt="$(grep -E '^JWT_SECRET=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
  if [[ -z "${jwt}" || "${jwt}" == CHANGE_ME* || ${#jwt} -lt 16 ]]; then
    jwt="$(openssl rand -base64 48 | tr -d '\n/+=' | head -c 64)"
    if grep -q '^JWT_SECRET=' .env; then
      sed -i "s|^JWT_SECRET=.*|JWT_SECRET=${jwt}|" .env
    else
      echo "JWT_SECRET=${jwt}" >> .env
    fi
    log_fix "Generated JWT_SECRET"
  fi

  if [[ "${preserve_db_pw}" == "true" ]]; then
    dbpass="$(grep -E '^IMIS_DB_PASS=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
    [[ -z "${dbpass}" ]] && dbpass="$(grep -E '^DB_PASS=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
    if [[ -z "${dbpass}" || "${dbpass}" == change-me* || "${dbpass}" == CHANGE_ME* ]]; then
      log_fix "WARN: DB volume exists but DB_PASS/IMIS_DB_PASS still placeholders - app will fail DB auth"
      log_fix "      Set IMIS_DB_PASS in .env to the password used when MySQL was first initialized"
    fi
  else
    dbpass="$(grep -E '^IMIS_DB_PASS=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
    if [[ -z "${dbpass}" || "${dbpass}" == change-me* || "${dbpass}" == CHANGE_ME* ]]; then
      dbpass="$(grep -E '^DB_PASS=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
    fi
    if [[ -z "${dbpass}" || "${dbpass}" == change-me* || "${dbpass}" == CHANGE_ME* ]]; then
      dbpass="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 24)"
      log_fix "Generated IMIS_DB_PASS / DB_PASS (fresh DB volume)"
    fi
    rootpass="$(grep -E '^MYSQL_ROOT_PASSWORD=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
    if [[ -z "${rootpass}" || "${rootpass}" == change-me* || "${rootpass}" == CHANGE_ME* ]]; then
      rootpass="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 24)"
      log_fix "Generated MYSQL_ROOT_PASSWORD (fresh DB volume)"
    fi
    sed -i "s|^DB_PASS=.*|DB_PASS=${dbpass}|" .env
    sed -i "s|^IMIS_DB_PASS=.*|IMIS_DB_PASS=${dbpass}|" .env
    grep -q '^IMIS_DB_PASS=' .env || echo "IMIS_DB_PASS=${dbpass}" >> .env
    sed -i "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=${rootpass}|" .env
    grep -q '^MYSQL_ROOT_PASSWORD=' .env || echo "MYSQL_ROOT_PASSWORD=${rootpass}" >> .env
  fi

  sed -i 's|^DB_HOST=.*|DB_HOST=db|' .env
  sed -i 's|^DATABASE_HOST=.*|DATABASE_HOST=db|' .env
  grep -q '^DATABASE_HOST=' .env || echo 'DATABASE_HOST=db' >> .env
  sed -i 's|^DB_PORT=.*|DB_PORT=3306|' .env
  sed -i 's|^DB_USER=.*|DB_USER=imis_app|' .env
  sed -i 's|^DB_NAME=.*|DB_NAME=iims_school_system|' .env
  sed -i 's|^REDIS_URL=.*|REDIS_URL=redis://redis:6379|' .env
  grep -q '^REDIS_URL=' .env || echo 'REDIS_URL=redis://redis:6379' >> .env
  if grep -q '^REDIS_OP_TIMEOUT_MS=' .env; then
    sed -i 's|^REDIS_OP_TIMEOUT_MS=.*|REDIS_OP_TIMEOUT_MS=2000|' .env
  else
    echo 'REDIS_OP_TIMEOUT_MS=2000' >> .env
  fi
  sed -i 's|^IIMS_AI_QUEUE_BACKEND=.*|IIMS_AI_QUEUE_BACKEND=redis|' .env
  grep -q '^IIMS_AI_QUEUE_BACKEND=' .env || echo 'IIMS_AI_QUEUE_BACKEND=redis' >> .env
  sed -i 's|^FORCE_HTTPS=.*|FORCE_HTTPS=false|' .env
  grep -q '^FORCE_HTTPS=' .env || echo 'FORCE_HTTPS=false' >> .env
  if command -v nginx >/dev/null 2>&1 && [[ -d /etc/nginx/sites-enabled ]]; then
    grep -q '^NGINX_PORT_BIND=' .env && sed -i 's|^NGINX_PORT_BIND=.*|NGINX_PORT_BIND=127.0.0.1:8080:80|' .env || echo 'NGINX_PORT_BIND=127.0.0.1:8080:80' >> .env
    grep -q '^USE_HOST_SSL=' .env && sed -i 's|^USE_HOST_SSL=.*|USE_HOST_SSL=1|' .env || echo 'USE_HOST_SSL=1' >> .env
    log_fix "Host nginx detected - Docker nginx will bind 127.0.0.1:8080"
  fi
  sed -i 's|^NODE_ENV=.*|NODE_ENV=production|' .env
  sed -i 's|^HOST=.*|HOST=0.0.0.0|' .env
  sed -i 's|^PORT=.*|PORT=5002|' .env
  sed -i "s|^FRONTEND_ORIGIN=.*|FRONTEND_ORIGIN=http://${VPS_IP}|" .env
  grep -q '^FRONTEND_ORIGIN=' .env || echo "FRONTEND_ORIGIN=http://${VPS_IP}" >> .env
  chmod 600 .env
  log_fix ".env patched for Docker (DB_HOST=db, HOST=0.0.0.0, FORCE_HTTPS=false)"
}

detect_mysql_access_denied() {
  docker logs imis_app --tail 120 2>&1 | grep -qiE 'Access denied for user|Unable to connect to MySQL on db'
}

try_mysql_root_login() {
  local rootpass="$1"
  [[ -z "${rootpass}" ]] && return 1
  docker exec imis_db mysql -uroot -p"${rootpass}" -e "SELECT 1;" >/dev/null 2>&1
}

collect_mysql_root_password_candidates() {
  local val
  val="$(grep -E '^MYSQL_ROOT_PASSWORD=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
  [[ -n "${val}" ]] && echo "${val}"
  val="$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD 2>/dev/null | tr -d '\r' || true)"
  [[ -n "${val}" ]] && echo "${val}"
  val="$(grep -E 'MYSQL_ROOT_PASSWORD:' "${COMPOSE_FILE}" 2>/dev/null | sed -n 's/.*:-\([^}]*\)}.*/\1/p' | head -1 || true)"
  [[ -n "${val}" ]] && echo "${val}"
  if [[ -f .env.docker.example ]]; then
    val="$(grep -E '^MYSQL_ROOT_PASSWORD=' .env.docker.example 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
    [[ -n "${val}" && "${val}" != CHANGE_ME* ]] && echo "${val}"
  fi
  echo "change-me"
  echo "CHANGE_ME_ROOT_PASSWORD"
}

sync_db_app_password() {
  local dbpass dbuser rootpass working_root synced=false

  dbpass="$(grep -E '^DB_PASS=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
  [[ -z "${dbpass}" ]] && dbpass="$(grep -E '^IMIS_DB_PASS=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
  [[ -z "${dbpass}" || "${dbpass}" == change-me* || "${dbpass}" == CHANGE_ME* ]] && return 0

  dbuser="$(grep -E '^DB_USER=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
  [[ -z "${dbuser}" ]] && dbuser="imis_app"

  if ! docker ps --format '{{.Names}}' 2>/dev/null | grep -qx 'imis_db'; then
    return 0
  fi

  if docker exec imis_db mysql -u"${dbuser}" -p"${dbpass}" -e "SELECT 1;" >/dev/null 2>&1; then
    log_fix "MySQL ${dbuser} already matches .env password"
    return 0
  fi

  while IFS= read -r rootpass; do
    [[ -z "${rootpass}" ]] && continue
    if try_mysql_root_login "${rootpass}"; then
      working_root="${rootpass}"
      break
    fi
  done < <(collect_mysql_root_password_candidates | awk '!seen[$0]++')

  [[ -z "${working_root}" ]] && {
    log_fix "WARN: cannot authenticate as MySQL root - run: bash FIX-MYSQL-ROOT-RECOVERY.sh"
    return 1
  }

  log_fix "Syncing ${dbuser} MySQL password to match .env DB_PASS..."
  if docker exec imis_db mysql -uroot -p"${working_root}" -e \
    "ALTER USER '${dbuser}'@'%' IDENTIFIED BY '${dbpass}'; \
     ALTER USER IF EXISTS '${dbuser}'@'localhost' IDENTIFIED BY '${dbpass}'; \
     CREATE USER IF NOT EXISTS '${dbuser}'@'%' IDENTIFIED BY '${dbpass}'; \
     GRANT ALL PRIVILEGES ON \`iims_school_system\`.* TO '${dbuser}'@'%'; \
     FLUSH PRIVILEGES;" 2>/dev/null; then
    synced=true
  fi

  if [[ "${synced}" == "true" ]] && docker exec imis_db mysql -u"${dbuser}" -p"${dbpass}" -e "SELECT 1;" >/dev/null 2>&1; then
    log_fix "MySQL ${dbuser} password synced"
    return 0
  fi

  log_fix "WARN: could not sync MySQL password - run: bash FIX-MYSQL-PASSWORD.sh"
  return 1
}

fix_mysql_access_denied_if_needed() {
  if detect_mysql_access_denied; then
    log_fix "Detected MySQL Access denied in app logs - syncing DB password..."
    sync_db_app_password || true
    return 0
  fi
  return 1
}

wait_for_app_health() {
  local max_wait="${1:-120}" elapsed=0 interval=5
  log_fix "Waiting up to ${max_wait}s for http://127.0.0.1/api/health ..."
  while [[ "${elapsed}" -lt "${max_wait}" ]]; do
    if curl -sf --connect-timeout 5 http://127.0.0.1/api/health >/dev/null 2>&1; then
      log_fix "Health OK after ${elapsed}s"
      curl -sf --connect-timeout 10 http://127.0.0.1/api/health | head -c 400 || true
      echo ""
      return 0
    fi
    if docker ps --format '{{.Names}} {{.Status}}' 2>/dev/null | grep -q 'imis_app.*Restarting'; then
      log_fix "App container restart loop detected (${elapsed}s) - check: docker logs imis_app --tail 40"
    fi
    sleep "${interval}"
    elapsed=$((elapsed + interval))
  done
  log_fix "ERROR: health check still failing after ${max_wait}s"
  return 1
}

ensure_app_healthy() {
  local cid health_status
  cid="$(docker inspect -f '{{.State.Health.Status}}' imis_app 2>/dev/null || echo "unknown")"
  health_status="${cid}"
  if [[ "${health_status}" == "healthy" ]]; then
    log_fix "imis_app Docker health: healthy"
    return 0
  fi
  log_fix "imis_app Docker health: ${health_status:-unknown}"
  return 1
}
