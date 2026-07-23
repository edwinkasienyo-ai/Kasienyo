#!/usr/bin/env bash
# IMIS — bulletproof MySQL auth reset (volume-safe, no docker compose down -v).
# Hostinger-safe: post-skip-grant SQL runs in ONE docker exec mysql session (no heredocs).
#
# CRITICAL (MySQL 8 skip-grant-tables): FLUSH PRIVILEGES re-enables authentication.
# Each `docker exec ... mysql` is a NEW client session. After FLUSH, root without a
# password is denied — so FLUSH + ALTER/CREATE/GRANT + final FLUSH MUST be one -e string.
# Verification (mysql -uimis_app -p...) uses a separate exec AFTER passwords are set.
#
# Passwords: ALWAYS loaded via grep+cut from .env — NEVER `source .env` or bare
# ${MYSQL_ROOT_PASSWORD} / ${DB_PASS} (Hostinger Web Terminal does not export them).
#
# Run on VPS as root:
#   cd /var/www/imis && bash RESET-DB-AUTH-NOW.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
VPS_IP="${VPS_IP:-46.202.135.220}"
DB_CONTAINER="${DB_CONTAINER:-imis_db}"
APP_CONTAINER="${APP_CONTAINER:-imis_app}"
RECOVERY_CONTAINER="${RECOVERY_CONTAINER:-imis_mysql_recovery}"
MYSQL_IMAGE="${MYSQL_IMAGE:-mysql:8.4}"
DB_NAME="${DB_NAME:-iims_school_system}"
DB_USER="${DB_USER:-imis_app}"

log() { echo "[RESET-DB-AUTH] $(date -u +%H:%M:%S) $*"; }

mask_secret() {
  local val="$1"
  [[ -z "${val}" ]] && { echo "(empty)"; return; }
  [[ ${#val} -le 4 ]] && { echo "****"; return; }
  echo "${val:0:2}***${val: -2} (${#val} chars)"
}

# grep+cut only — do NOT use `source .env` (shell vars stay empty in Web Terminal).
read_env_var() {
  grep -E "^${1}=" .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true
}

log_password_lengths() {
  log "Password lengths (from grep+cut, not shell env):"
  log "  DB_PASS=${#DB_PASS} chars -> $(mask_secret "${DB_PASS}")"
  log "  IMIS_DB_PASS=${#IMIS_DB_PASS_RAW} chars -> $(mask_secret "${IMIS_DB_PASS_RAW}")"
  log "  MYSQL_ROOT_PASSWORD=${#ROOT_PASS} chars -> $(mask_secret "${ROOT_PASS}")"
  if [[ "${#DB_PASS}" -eq 0 || "${#ROOT_PASS}" -eq 0 ]]; then
    log "ERROR: empty password after grep+cut — check .env and re-run"
    exit 1
  fi
}

sql_escape() {
  printf '%s' "$1" | sed "s/'/''/g"
}

resolve_db_volume() {
  local vol
  for vol in imis_imis_db_data imis_db_data; do
    docker volume inspect "${vol}" >/dev/null 2>&1 && { echo "${vol}"; return 0; }
  done
  vol="$(docker volume ls -q 2>/dev/null | grep 'imis_db_data$' | head -1 || true)"
  [[ -n "${vol}" ]] && { echo "${vol}"; return 0; }
  return 1
}

try_mysql_auth() {
  local container="$1" user="$2" pass="$3"
  docker exec "${container}" mysql -u"${user}" -p"${pass}" -e "SELECT 1;" >/dev/null 2>&1
}

run_recovery_auth_reset() {
  # Single mysql session: FLUSH re-enables auth mid-session; split execs fail with 1045.
  docker exec "${RECOVERY_CONTAINER}" mysql -uroot -e "
FLUSH PRIVILEGES;
DROP USER IF EXISTS '${DB_USER}'@'%';
DROP USER IF EXISTS '${DB_USER}'@'localhost';
DROP USER IF EXISTS 'root'@'%';
ALTER USER IF EXISTS 'root'@'localhost' IDENTIFIED BY '${ROOT_PASS_ESC}';
CREATE USER IF NOT EXISTS 'root'@'localhost' IDENTIFIED BY '${ROOT_PASS_ESC}';
CREATE USER 'root'@'%' IDENTIFIED BY '${ROOT_PASS_ESC}';
CREATE USER '${DB_USER}'@'%' IDENTIFIED BY '${DB_PASS_ESC}';
CREATE USER '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS_ESC}';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'%';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost';
FLUSH PRIVILEGES;
"
}

align_env_passwords() {
  local dbpass="$1" rootpass="$2"
  sed -i "s|^DB_PASS=.*|DB_PASS=${dbpass}|" .env
  sed -i "s|^IMIS_DB_PASS=.*|IMIS_DB_PASS=${dbpass}|" .env
  grep -q '^IMIS_DB_PASS=' .env || echo "IMIS_DB_PASS=${dbpass}" >> .env
  sed -i "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=${rootpass}|" .env
  grep -q '^MYSQL_ROOT_PASSWORD=' .env || echo "MYSQL_ROOT_PASSWORD=${rootpass}" >> .env
  grep -q '^DB_USER=' .env || echo "DB_USER=${DB_USER}" >> .env
  chmod 600 .env
}

cleanup_recovery() {
  docker rm -f "${RECOVERY_CONTAINER}" >/dev/null 2>&1 || true
}

wait_for_recovery_mysql() {
  local elapsed=0
  log "Waiting for skip-grant recovery MySQL (mysql -uroot -e SELECT 1)..."
  while [[ "${elapsed}" -lt 90 ]]; do
    if docker exec "${RECOVERY_CONTAINER}" mysql -uroot -e "SELECT 1;" >/dev/null 2>&1; then
      log "Recovery MySQL ready after ${elapsed}s"
      return 0
    fi
    sleep 2
    elapsed=$((elapsed + 2))
  done
  log "ERROR: recovery MySQL not ready after 90s — container left running for debug"
  docker logs "${RECOVERY_CONTAINER}" --tail 40 2>&1 || true
  return 1
}

wait_for_db_healthy() {
  local elapsed=0
  while [[ "${elapsed}" -lt 90 ]]; do
    if try_mysql_auth "${DB_CONTAINER}" "root" "${ROOT_PASS}"; then
      return 0
    fi
    sleep 3
    elapsed=$((elapsed + 3))
  done
  return 1
}

verify_app_env() {
  log "App container env (DB_PASS masked):"
  docker exec "${APP_CONTAINER}" sh -c '
    for k in DB_HOST DB_USER DB_NAME DB_PORT; do printf "%s=%s\n" "$k" "$(printenv "$k")"; done
    p="$(printenv DB_PASS)"; [ -n "$p" ] && printf "DB_PASS=%s***%s (%s chars)\n" "${p:0:2}" "${p: -2}" "${#p}" || echo "DB_PASS=(empty)"
  ' 2>/dev/null || log "WARN: app container not running yet"
}

test_app_db_from_container() {
  log "Testing DB auth from app container (mysql2)..."
  docker exec "${APP_CONTAINER}" node -e "
const mysql=require('mysql2/promise');
(async()=>{
  const c=await mysql.createConnection({
    host:process.env.DB_HOST||'db',
    user:process.env.DB_USER||'imis_app',
    password:process.env.DB_PASS||'',
    database:process.env.DB_NAME||'iims_school_system',
    port:Number(process.env.DB_PORT||3306)
  });
  const [r]=await c.query('SELECT 1 AS ok');
  console.log('app->db OK', r[0]);
  await c.end();
  process.exit(0);
})().catch(e=>{console.error('app->db FAIL:',e.message);process.exit(1);});
"
}

curl_health() {
  curl -sf --connect-timeout 10 "http://127.0.0.1/api/health" | head -c 500 || true
  echo ""
}

# --- main ---
[[ "${EUID:-0}" -ne 0 ]] && { log "ERROR: run as root"; exit 1; }
[[ -d "${APP_DIR}" ]] && cd "${APP_DIR}"
[[ -f "${COMPOSE_FILE}" && -f .env ]] || { log "ERROR: need ${COMPOSE_FILE} and .env in $(pwd)"; exit 1; }

IMIS_DB_PASS_RAW="$(read_env_var IMIS_DB_PASS)"
DB_PASS="$(read_env_var DB_PASS)"
[[ -z "${DB_PASS}" ]] && DB_PASS="${IMIS_DB_PASS_RAW}"
[[ -z "${DB_PASS}" || "${DB_PASS}" == change-me* || "${DB_PASS}" == CHANGE_ME* ]] && {
  log "ERROR: set DB_PASS / IMIS_DB_PASS in .env first (grep+cut found nothing usable)"; exit 1;
}

ROOT_PASS="$(read_env_var MYSQL_ROOT_PASSWORD)"
[[ -z "${ROOT_PASS}" || "${ROOT_PASS}" == change-me* || "${ROOT_PASS}" == CHANGE_ME* ]] && {
  log "ERROR: set MYSQL_ROOT_PASSWORD in .env first (grep+cut found nothing usable)"; exit 1;
}

DB_USER="$(read_env_var DB_USER)"
[[ -z "${DB_USER}" ]] && DB_USER="imis_app"

DB_PASS_ESC="$(sql_escape "${DB_PASS}")"
ROOT_PASS_ESC="$(sql_escape "${ROOT_PASS}")"

align_env_passwords "${DB_PASS}" "${ROOT_PASS}"

DB_VOLUME="$(resolve_db_volume)" || { log "ERROR: imis_db_data volume not found"; exit 1; }

log "=== RESET DB AUTH (volume preserved) ==="
log "Volume: ${DB_VOLUME}"
log "User: ${DB_USER}"
log_password_lengths

log "Stopping app + db (NOT removing volumes)..."
docker compose -f "${COMPOSE_FILE}" stop app nginx 2>/dev/null || true
docker compose -f "${COMPOSE_FILE}" stop db 2>/dev/null || true
docker stop "${DB_CONTAINER}" 2>/dev/null || true
cleanup_recovery

log "Starting skip-grant-tables recovery container..."
docker run -d --name "${RECOVERY_CONTAINER}" \
  -v "${DB_VOLUME}:/var/lib/mysql" \
  "${MYSQL_IMAGE}" \
  --skip-grant-tables \
  --skip-networking \
  --character-set-server=utf8mb4 \
  --collation-server=utf8mb4_unicode_ci

wait_for_recovery_mysql

log "Resetting MySQL users (single mysql session — FLUSH must not split across execs)..."
run_recovery_auth_reset

log "Verifying imis_app auth inside recovery container (must pass before cleanup/restart)..."
if try_mysql_auth "${RECOVERY_CONTAINER}" "${DB_USER}" "${DB_PASS}"; then
  docker exec "${RECOVERY_CONTAINER}" mysql -u"${DB_USER}" -p"${DB_PASS}" -e "SELECT 1 AS imis_app_ok;"
  log "imis_app auth OK inside recovery"
else
  log "ERROR: imis_app auth failed inside recovery — ABORTING"
  log "Recovery container ${RECOVERY_CONTAINER} left running for debug (NOT removed, stack NOT started)"
  log "Inspect: docker logs ${RECOVERY_CONTAINER} --tail 50"
  log "Re-check .env DB_PASS/IMIS_DB_PASS length=${#DB_PASS} then re-run this script"
  exit 1
fi

log "Removing recovery container..."
cleanup_recovery

log "Starting full stack..."
docker compose -f "${COMPOSE_FILE}" up -d --force-recreate db
sleep 5
wait_for_db_healthy || { log "ERROR: root cannot login after restart"; exit 1; }
log "Root login OK on ${DB_CONTAINER}"

try_mysql_auth "${DB_CONTAINER}" "${DB_USER}" "${DB_PASS}" || {
  log "ERROR: ${DB_USER} cannot login on ${DB_CONTAINER} after recovery"; exit 1;
}
log "${DB_USER} login OK on ${DB_CONTAINER}"

docker compose -f "${COMPOSE_FILE}" up -d --force-recreate app
sleep 8
docker compose -f "${COMPOSE_FILE}" up -d nginx redis 2>/dev/null || true

verify_app_env
test_app_db_from_container

log "Waiting for /api/health ..."
elapsed=0
while [[ "${elapsed}" -lt 120 ]]; do
  if curl -sf --connect-timeout 5 "http://127.0.0.1/api/health" >/dev/null 2>&1; then
    log "SUCCESS — health OK after ${elapsed}s"
    curl_health
    log "Site: http://${VPS_IP}/"
    exit 0
  fi
  sleep 5
  elapsed=$((elapsed + 5))
done

log "FAILED — DB auth fixed but health check timed out"
log "Inspect: docker logs ${APP_CONTAINER} --tail 80"
exit 1
