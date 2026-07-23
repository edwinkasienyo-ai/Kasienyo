#!/usr/bin/env bash
# IMIS - MySQL root password recovery when .env passwords do not match the volume.
# Preserves imis_db_data - never runs docker compose down -v.
#
# Run on Hostinger VPS as root:
#   cd /var/www/imis && bash FIX-MYSQL-ROOT-RECOVERY.sh
#
# Phase 1: try known password candidates (fast, no downtime).
# Phase 2: skip-grant-tables recovery on the existing volume (safe, brief DB downtime).
#
# CRITICAL (MySQL 8 skip-grant-tables): FLUSH PRIVILEGES re-enables authentication.
# Each `docker exec ... mysql` is a NEW client session. After FLUSH, root without password
# gets ERROR 1045 — post-skip-grant SQL (FLUSH through final FLUSH) MUST be one -e string.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
VPS_IP="${VPS_IP:-46.202.135.220}"
DB_CONTAINER="${DB_CONTAINER:-imis_db}"
APP_CONTAINER="${APP_CONTAINER:-imis_app}"
RECOVERY_CONTAINER="${RECOVERY_CONTAINER:-imis_mysql_recovery}"
MYSQL_IMAGE="${MYSQL_IMAGE:-mysql:8.4}"
DB_NAME="${DB_NAME:-iims_school_system}"

log() { echo "[FIX-MYSQL-ROOT-RECOVERY] $(date -u +%H:%M:%S) $*"; }

if [[ "${EUID:-0}" -ne 0 ]]; then
  log "ERROR: Run as root: sudo bash $0"
  exit 1
fi

if [[ "$(pwd)" != "${APP_DIR}" ]]; then
  if [[ -d "${APP_DIR}" && -f "${APP_DIR}/${COMPOSE_FILE}" ]]; then
    cd "${APP_DIR}"
  else
    log "ERROR: cd ${APP_DIR} first"
    exit 1
  fi
fi

[[ -f "${COMPOSE_FILE}" ]] || { log "ERROR: ${COMPOSE_FILE} missing"; exit 1; }
[[ -f .env ]] || { log "ERROR: .env missing"; exit 1; }

read_env_var() {
  local key="$1"
  grep -E "^${key}=" .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true
}

mask_secret() {
  local val="$1"
  if [[ -z "${val}" ]]; then
    echo "(empty)"
  elif [[ ${#val} -le 4 ]]; then
    echo "****"
  else
    echo "${val:0:2}***${val: -2} (${#val} chars)"
  fi
}

resolve_db_volume() {
  local vol
  for vol in imis_imis_db_data imis_db_data; do
    if docker volume inspect "${vol}" >/dev/null 2>&1; then
      echo "${vol}"
      return 0
    fi
  done
  vol="$(docker volume ls -q 2>/dev/null | grep 'imis_db_data$' | head -1 || true)"
  if [[ -n "${vol}" ]]; then
    echo "${vol}"
    return 0
  fi
  return 1
}

mysql_container_running() {
  docker ps --format '{{.Names}}' 2>/dev/null | grep -qx "${DB_CONTAINER}"
}

ensure_mysql_running() {
  if mysql_container_running; then
    return 0
  fi
  log "Starting db service..."
  docker compose -f "${COMPOSE_FILE}" up -d db
  local elapsed=0
  while [[ "${elapsed}" -lt 60 ]]; do
    if mysql_container_running; then
      sleep 3
      return 0
    fi
    sleep 2
    elapsed=$((elapsed + 2))
  done
  log "ERROR: ${DB_CONTAINER} did not start within 60s"
  return 1
}

try_root_login() {
  local rootpass="$1"
  [[ -z "${rootpass}" ]] && return 1
  docker exec "${DB_CONTAINER}" mysql -uroot -p"${rootpass}" -e "SELECT 1;" >/dev/null 2>&1
}

try_app_login() {
  local dbpass="$1"
  local dbuser="$2"
  docker exec "${DB_CONTAINER}" mysql -u"${dbuser}" -p"${dbpass}" -e "SELECT 1;" >/dev/null 2>&1
}

collect_root_password_candidates() {
  local -a candidates=()
  local val

  val="$(read_env_var MYSQL_ROOT_PASSWORD)"
  [[ -n "${val}" ]] && candidates+=("${val}")

  if mysql_container_running; then
    val="$(docker exec "${DB_CONTAINER}" printenv MYSQL_ROOT_PASSWORD 2>/dev/null | tr -d '\r' || true)"
    [[ -n "${val}" ]] && candidates+=("${val}")
  fi

  val="$(grep -E 'MYSQL_ROOT_PASSWORD:' "${COMPOSE_FILE}" 2>/dev/null | sed -n 's/.*:-\([^}]*\)}.*/\1/p' | head -1 || true)"
  [[ -n "${val}" ]] && candidates+=("${val}")

  val="$(read_env_var IMIS_DB_PASS)"
  [[ -n "${val}" ]] && candidates+=("${val}")

  val="$(read_env_var DB_PASS)"
  [[ -n "${val}" ]] && candidates+=("${val}")

  if [[ -f .env.docker.example ]]; then
    val="$(grep -E '^MYSQL_ROOT_PASSWORD=' .env.docker.example 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
    [[ -n "${val}" ]] && candidates+=("${val}")
    val="$(grep -E '^IMIS_DB_PASS=' .env.docker.example 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
    [[ -n "${val}" ]] && candidates+=("${val}")
  fi

  candidates+=("change-me" "CHANGE_ME_ROOT_PASSWORD" "CHANGE_ME_SAME_AS_DB_PASS" "")

  printf '%s\n' "${candidates[@]}" | awk '!seen[$0]++'
}

resolve_app_password() {
  local dbpass
  dbpass="$(read_env_var DB_PASS)"
  [[ -z "${dbpass}" ]] && dbpass="$(read_env_var IMIS_DB_PASS)"
  if [[ -z "${dbpass}" || "${dbpass}" == change-me* || "${dbpass}" == CHANGE_ME* ]]; then
    log "ERROR: DB_PASS / IMIS_DB_PASS missing or placeholder in .env"
    return 1
  fi
  echo "${dbpass}"
}

resolve_db_user() {
  local user
  user="$(read_env_var DB_USER)"
  [[ -z "${user}" ]] && user="imis_app"
  echo "${user}"
}

resolve_target_root_password() {
  local rootpass
  rootpass="$(read_env_var MYSQL_ROOT_PASSWORD)"
  if [[ -z "${rootpass}" || "${rootpass}" == change-me* || "${rootpass}" == CHANGE_ME* ]]; then
    rootpass="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 24)"
    log "Generated new MYSQL_ROOT_PASSWORD for .env"
    if grep -q '^MYSQL_ROOT_PASSWORD=' .env; then
      sed -i "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=${rootpass}|" .env
    else
      echo "MYSQL_ROOT_PASSWORD=${rootpass}" >> .env
    fi
  fi
  echo "${rootpass}"
}

align_env_passwords() {
  local dbpass="$1"
  local rootpass="$2"

  sed -i "s|^DB_PASS=.*|DB_PASS=${dbpass}|" .env
  sed -i "s|^IMIS_DB_PASS=.*|IMIS_DB_PASS=${dbpass}|" .env
  grep -q '^IMIS_DB_PASS=' .env || echo "IMIS_DB_PASS=${dbpass}" >> .env
  sed -i "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=${rootpass}|" .env
  grep -q '^MYSQL_ROOT_PASSWORD=' .env || echo "MYSQL_ROOT_PASSWORD=${rootpass}" >> .env
  chmod 600 .env
}

sync_imis_app_password() {
  local dbpass="$1"
  local dbuser="$2"
  local rootpass="$3"

  log "Syncing ${dbuser} password via root..."
  docker exec "${DB_CONTAINER}" mysql -uroot -p"${rootpass}" -e \
    "ALTER USER IF EXISTS '${dbuser}'@'%' IDENTIFIED BY '${dbpass}'; \
     ALTER USER IF EXISTS '${dbuser}'@'localhost' IDENTIFIED BY '${dbpass}'; \
     CREATE USER IF NOT EXISTS '${dbuser}'@'%' IDENTIFIED BY '${dbpass}'; \
     GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${dbuser}'@'%'; \
     FLUSH PRIVILEGES;" 2>/dev/null
}

cleanup_recovery_container() {
  docker rm -f "${RECOVERY_CONTAINER}" >/dev/null 2>&1 || true
}

wait_for_recovery_mysql() {
  local elapsed=0
  while [[ "${elapsed}" -lt 90 ]]; do
    if docker exec "${RECOVERY_CONTAINER}" mysql -uroot -e "SELECT 1;" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
    elapsed=$((elapsed + 2))
  done
  log "ERROR: recovery MySQL did not become ready"
  docker logs "${RECOVERY_CONTAINER}" --tail 40 2>&1 || true
  return 1
}

sql_escape() {
  printf '%s' "$1" | sed "s/'/''/g"
}

run_recovery_auth_reset() {
  local dbuser="$1" dbpass="$2" rootpass="$3"
  local dbpass_esc rootpass_esc
  dbpass_esc="$(sql_escape "${dbpass}")"
  rootpass_esc="$(sql_escape "${rootpass}")"
  # Single mysql session: FLUSH re-enables auth mid-session; split execs fail with 1045.
  docker exec "${RECOVERY_CONTAINER}" mysql -uroot -e "
FLUSH PRIVILEGES;
DROP USER IF EXISTS '${dbuser}'@'%';
DROP USER IF EXISTS '${dbuser}'@'localhost';
DROP USER IF EXISTS 'root'@'%';
ALTER USER IF EXISTS 'root'@'localhost' IDENTIFIED BY '${rootpass_esc}';
CREATE USER IF NOT EXISTS 'root'@'localhost' IDENTIFIED BY '${rootpass_esc}';
CREATE USER 'root'@'%' IDENTIFIED BY '${rootpass_esc}';
CREATE USER '${dbuser}'@'%' IDENTIFIED BY '${dbpass_esc}';
CREATE USER '${dbuser}'@'localhost' IDENTIFIED BY '${dbpass_esc}';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${dbuser}'@'%';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${dbuser}'@'localhost';
FLUSH PRIVILEGES;
"
}

skip_grant_tables_recovery() {
  local db_volume="$1"
  local dbpass="$2"
  local dbuser="$3"
  local rootpass="$4"

  log "=== Phase 2: skip-grant-tables recovery (volume preserved) ==="
  log "Volume: ${db_volume}"
  log "Will set root -> $(mask_secret "${rootpass}")"
  log "Will set ${dbuser} -> $(mask_secret "${dbpass}")"

  cleanup_recovery_container

  log "Stopping app + db (NOT removing volumes)..."
  docker compose -f "${COMPOSE_FILE}" stop app db nginx 2>/dev/null || true
  docker stop "${DB_CONTAINER}" 2>/dev/null || true

  log "Starting temporary recovery MySQL on ${db_volume}..."
  docker run -d --name "${RECOVERY_CONTAINER}" \
    -v "${db_volume}:/var/lib/mysql" \
    "${MYSQL_IMAGE}" \
    --skip-grant-tables \
    --skip-networking \
    --character-set-server=utf8mb4 \
    --collation-server=utf8mb4_unicode_ci

  if ! wait_for_recovery_mysql; then
    cleanup_recovery_container
    return 1
  fi

  log "Resetting MySQL passwords inside recovery container (single mysql session)..."
  run_recovery_auth_reset "${dbuser}" "${dbpass}" "${rootpass}"
  if ! docker exec "${RECOVERY_CONTAINER}" mysql -u"${dbuser}" -p"${dbpass}" -e "SELECT 1 AS imis_app_ok;" >/dev/null 2>&1; then
    log "ERROR: ${dbuser} auth failed inside recovery container"
    cleanup_recovery_container
    return 1
  fi
  log "${dbuser} auth verified inside recovery container"

  log "Stopping recovery container..."
  cleanup_recovery_container

  log "Starting full stack..."
  docker compose -f "${COMPOSE_FILE}" up -d db
  sleep 8

  if ! try_root_login "${rootpass}"; then
    log "ERROR: root still cannot login after skip-grant-tables recovery"
    return 1
  fi
  log "Root login verified after recovery"

  if ! try_app_login "${dbpass}" "${dbuser}"; then
    log "WARN: imis_app login failed after recovery - retrying ALTER via root..."
    sync_imis_app_password "${dbpass}" "${dbuser}" "${rootpass}"
    try_app_login "${dbpass}" "${dbuser}" || {
      log "ERROR: imis_app still cannot login after recovery"
      return 1
    }
  fi
  log "${dbuser} login verified after recovery"
  return 0
}

wait_for_app_health() {
  local max_wait="${1:-150}" elapsed=0 interval=5
  log "Waiting up to ${max_wait}s for http://127.0.0.1/api/health ..."
  while [[ "${elapsed}" -lt "${max_wait}" ]]; do
    if curl -sf --connect-timeout 5 http://127.0.0.1/api/health >/dev/null 2>&1; then
      log "Health OK after ${elapsed}s"
      curl -sf --connect-timeout 10 http://127.0.0.1/api/health | head -c 400 || true
      echo ""
      return 0
    fi
    sleep "${interval}"
    elapsed=$((elapsed + interval))
  done
  log "ERROR: health check still failing after ${max_wait}s"
  return 1
}

restart_app_stack() {
  log "Recreating app + nginx with updated .env passwords..."
  docker compose -f "${COMPOSE_FILE}" up -d --no-deps --force-recreate app
  sleep 5
  docker compose -f "${COMPOSE_FILE}" up -d nginx 2>/dev/null || true
}

log "=== MySQL root recovery (volume-safe) ==="
log "Working directory: $(pwd)"

DB_USER="$(resolve_db_user)"
DB_PASS="$(resolve_app_password)" || exit 1
TARGET_ROOT="$(resolve_target_root_password)"
align_env_passwords "${DB_PASS}" "${TARGET_ROOT}"

DB_VOLUME="$(resolve_db_volume)" || {
  log "ERROR: could not find imis_db_data Docker volume"
  exit 1
}
log "MySQL data volume: ${DB_VOLUME}"

ensure_mysql_running

# --- Phase 1: password candidates ---
log "=== Phase 1: trying known root password candidates ==="
WORKING_ROOT=""
while IFS= read -r candidate; do
  if try_root_login "${candidate}"; then
    WORKING_ROOT="${candidate}"
    log "Root login OK with candidate: $(mask_secret "${candidate}")"
    break
  fi
done < <(collect_root_password_candidates)

if [[ -n "${WORKING_ROOT}" ]]; then
  if try_app_login "${DB_PASS}" "${DB_USER}"; then
    log "imis_app already matches .env - only root was unknown; passwords now aligned in .env"
  else
    sync_imis_app_password "${DB_PASS}" "${DB_USER}" "${WORKING_ROOT}" || {
      log "ERROR: root login worked but could not sync ${DB_USER}"
      exit 1
    }
    try_app_login "${DB_PASS}" "${DB_USER}" || {
      log "ERROR: ${DB_USER} still cannot login after sync"
      exit 1
    }
    log "${DB_USER} password synced to .env"
  fi
else
  log "Phase 1 failed - no candidate root password worked"
  if ! skip_grant_tables_recovery "${DB_VOLUME}" "${DB_PASS}" "${DB_USER}" "${TARGET_ROOT}"; then
    log "ERROR: skip-grant-tables recovery failed"
    log "Do NOT run 'docker compose down -v' unless you accept permanent data loss"
    exit 1
  fi
  WORKING_ROOT="${TARGET_ROOT}"
fi

restart_app_stack

log "App logs (last 20):"
docker logs "${APP_CONTAINER}" --tail 20 2>&1 || true

if wait_for_app_health 150; then
  log "SUCCESS - MySQL passwords recovered and app is healthy"
  log "Site:  http://${VPS_IP}/"
  log "Health: http://${VPS_IP}/api/health"
  exit 0
fi

log "FAILED - passwords recovered but app health check failed"
log "Inspect: docker logs ${APP_CONTAINER} --tail 80"
exit 1
