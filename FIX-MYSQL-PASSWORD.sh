#!/usr/bin/env bash
# IMIS - sync MySQL imis_app password to match .env (preserves DB volume data).
# Run on Hostinger web terminal as root:
#   cd /var/www/imis && bash FIX-MYSQL-PASSWORD.sh
#
# Safe: never runs docker compose down -v (does not destroy imis_db_data volume).
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
VPS_IP="${VPS_IP:-46.202.135.220}"
DB_CONTAINER="${DB_CONTAINER:-imis_db}"
APP_CONTAINER="${APP_CONTAINER:-imis_app}"
DB_VOLUME_PATTERN="${DB_VOLUME_PATTERN:-imis_db_data}"

log() { echo "[FIX-MYSQL-PASSWORD] $(date -u +%H:%M:%S) $*"; }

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
[[ -f .env ]] || { log "ERROR: .env missing - copy .env.docker.example and set passwords"; exit 1; }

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

db_volume_exists() {
  docker volume ls -q 2>/dev/null | grep -q "${DB_VOLUME_PATTERN}$"
}

mysql_container_running() {
  docker ps --format '{{.Names}}' 2>/dev/null | grep -qx "${DB_CONTAINER}"
}

ensure_mysql_running() {
  if mysql_container_running; then
    return 0
  fi
  log "MySQL container not running - starting db service..."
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

collect_root_password_candidates() {
  local -a candidates=()
  local val

  val="$(read_env_var MYSQL_ROOT_PASSWORD)"
  [[ -n "${val}" ]] && candidates+=("${val}")

  val="$(docker exec "${DB_CONTAINER}" printenv MYSQL_ROOT_PASSWORD 2>/dev/null | tr -d '\r' || true)"
  [[ -n "${val}" ]] && candidates+=("${val}")

  val="$(grep -E 'MYSQL_ROOT_PASSWORD:' "${COMPOSE_FILE}" 2>/dev/null | sed -n 's/.*:-\([^}]*\)}.*/\1/p' | head -1 || true)"
  [[ -n "${val}" ]] && candidates+=("${val}")

  val="$(read_env_var IMIS_DB_PASS)"
  [[ -n "${val}" ]] && candidates+=("${val}")

  val="$(read_env_var DB_PASS)"
  [[ -n "${val}" ]] && candidates+=("${val}")

  if [[ -f .env.docker.example ]]; then
    val="$(grep -E '^MYSQL_ROOT_PASSWORD=' .env.docker.example 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
    [[ -n "${val}" && "${val}" != CHANGE_ME* ]] && candidates+=("${val}")
    val="$(grep -E '^IMIS_DB_PASS=' .env.docker.example 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
    [[ -n "${val}" ]] && candidates+=("${val}")
  fi

  # Legacy / common defaults from earlier deploys
  candidates+=("change-me" "CHANGE_ME_ROOT_PASSWORD" "CHANGE_ME_SAME_AS_DB_PASS" "")

  printf '%s\n' "${candidates[@]}" | awk '!seen[$0]++'
}

invoke_root_recovery() {
  local recovery_script="${APP_DIR}/FIX-MYSQL-ROOT-RECOVERY.sh"
  if [[ -f "${recovery_script}" ]]; then
    log "Invoking skip-grant-tables recovery: bash ${recovery_script}"
    bash "${recovery_script}"
    return $?
  fi
  if [[ -f "./FIX-MYSQL-ROOT-RECOVERY.sh" ]]; then
    log "Invoking skip-grant-tables recovery: bash ./FIX-MYSQL-ROOT-RECOVERY.sh"
    bash "./FIX-MYSQL-ROOT-RECOVERY.sh"
    return $?
  fi
  log "ERROR: FIX-MYSQL-ROOT-RECOVERY.sh not found - upload it to ${APP_DIR}"
  return 1
}

resolve_app_password() {
  local dbpass
  dbpass="$(read_env_var DB_PASS)"
  [[ -z "${dbpass}" ]] && dbpass="$(read_env_var IMIS_DB_PASS)"
  if [[ -z "${dbpass}" || "${dbpass}" == change-me* || "${dbpass}" == CHANGE_ME* ]]; then
    log "ERROR: DB_PASS / IMIS_DB_PASS missing or still a placeholder in .env"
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

sync_imis_app_password() {
  local dbpass="$1"
  local dbuser="$2"
  local rootpass="$3"

  log "ALTER USER '${dbuser}'@'%' to match .env password..."
  if docker exec "${DB_CONTAINER}" mysql -uroot -p"${rootpass}" -e \
    "ALTER USER '${dbuser}'@'%' IDENTIFIED BY '${dbpass}'; FLUSH PRIVILEGES;" 2>/dev/null; then
    return 0
  fi

  # MySQL 8 may have host-specific user rows from init
  docker exec "${DB_CONTAINER}" mysql -uroot -p"${rootpass}" -e \
    "ALTER USER IF EXISTS '${dbuser}'@'localhost' IDENTIFIED BY '${dbpass}'; \
     CREATE USER IF NOT EXISTS '${dbuser}'@'%' IDENTIFIED BY '${dbpass}'; \
     GRANT ALL PRIVILEGES ON \`iims_school_system\`.* TO '${dbuser}'@'%'; \
     FLUSH PRIVILEGES;" 2>/dev/null
}

test_app_db_login() {
  local dbpass="$1"
  local dbuser="$2"
  docker exec "${DB_CONTAINER}" mysql -u"${dbuser}" -p"${dbpass}" -e "SELECT 1;" >/dev/null 2>&1
}

wait_for_app_health() {
  local max_wait="${1:-120}" elapsed=0 interval=5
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

log "=== MySQL password sync (volume-safe) ==="
log "Working directory: $(pwd)"

if db_volume_exists; then
  log "MySQL volume detected (data persists across redeploys)"
else
  log "WARN: no imis_db_data volume yet - first boot will init from .env passwords"
fi

DB_USER="$(resolve_db_user)"
DB_PASS="$(resolve_app_password)" || exit 1
MYSQL_ROOT_PASSWORD="$(read_env_var MYSQL_ROOT_PASSWORD)"

log "DB_USER=${DB_USER}"
log "DB_PASS=$(mask_secret "${DB_PASS}")"
log "IMIS_DB_PASS=$(mask_secret "$(read_env_var IMIS_DB_PASS)")"
log "MYSQL_ROOT_PASSWORD=$(mask_secret "${MYSQL_ROOT_PASSWORD}")"

# Keep DB_PASS and IMIS_DB_PASS aligned for compose + app
if ! grep -q '^DB_PASS=' .env; then
  echo "DB_PASS=${DB_PASS}" >> .env
elif [[ "$(read_env_var DB_PASS)" != "${DB_PASS}" ]]; then
  sed -i "s|^DB_PASS=.*|DB_PASS=${DB_PASS}|" .env
fi
if ! grep -q '^IMIS_DB_PASS=' .env; then
  echo "IMIS_DB_PASS=${DB_PASS}" >> .env
elif [[ "$(read_env_var IMIS_DB_PASS)" != "${DB_PASS}" ]]; then
  sed -i "s|^IMIS_DB_PASS=.*|IMIS_DB_PASS=${DB_PASS}|" .env
fi
chmod 600 .env

ensure_mysql_running

if test_app_db_login "${DB_PASS}" "${DB_USER}"; then
  log "imis_app already authenticates with .env password - no ALTER needed"
else
  log "imis_app password mismatch detected - attempting root login..."
  WORKING_ROOT=""
  while IFS= read -r candidate; do
    [[ -z "${candidate}" ]] && continue
    if try_root_login "${candidate}"; then
      WORKING_ROOT="${candidate}"
      log "Root login OK (password: $(mask_secret "${candidate}"))"
      break
    fi
  done < <(collect_root_password_candidates)

  if [[ -z "${WORKING_ROOT}" ]]; then
    log "No root candidate worked - escalating to volume-safe root recovery..."
    log "       (Does NOT run docker compose down -v - your DB data is preserved.)"
    invoke_root_recovery
    exit $?
  fi

  if ! sync_imis_app_password "${DB_PASS}" "${DB_USER}" "${WORKING_ROOT}"; then
    log "ERROR: root login worked but ALTER USER failed for ${DB_USER}"
    exit 1
  fi

  if ! test_app_db_login "${DB_PASS}" "${DB_USER}"; then
    log "ERROR: ALTER USER ran but imis_app still cannot login"
    exit 1
  fi
  log "MySQL ${DB_USER} password synced to .env"
fi

log "=== Restart app container ==="
docker compose -f "${COMPOSE_FILE}" up -d --no-deps --force-recreate app
sleep 5
docker compose -f "${COMPOSE_FILE}" up -d nginx 2>/dev/null || true

log "App logs (last 20):"
docker logs "${APP_CONTAINER}" --tail 20 2>&1 || true

if wait_for_app_health 120; then
  log "SUCCESS - MySQL password synced and app is healthy"
  log "Site:  http://${VPS_IP}/"
  log "Health: http://${VPS_IP}/api/health"
  exit 0
fi

log "FAILED - app still unhealthy after password sync"
log "Inspect: docker logs ${APP_CONTAINER} --tail 80"
log "Try full recovery: bash FIX-MYSQL-ROOT-RECOVERY.sh"
exit 1
