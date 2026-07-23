#!/usr/bin/env bash
# IMIS — android-sms-gateway private relay on VPS (HTTPS via host nginx /sms-relay/)
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
RELAY_DIR="${RELAY_DIR:-/opt/sms-relay}"
ENV_FILE="${ENV_FILE:-${APP_DIR}/.env}"
NGINX_SITE="${NGINX_SITE:-/etc/nginx/sites-enabled/themis}"
DOMAIN="${DOMAIN:-www.theimis.com}"
CONTAINER="${CONTAINER:-sms-gateway}"
IMAGE="${IMAGE:-ghcr.io/android-sms-gateway/server:latest}"
NETWORK="${NETWORK:-imis_imis_network}"
DB_CONTAINER="${DB_CONTAINER:-imis_db}"

log() { echo "[SMS-RELAY] $(date -u +%H:%M:%S) $*"; }

require_root() {
  if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    log "ERROR: run as root on the VPS"
    exit 1
  fi
}

read_env() {
  local key="$1"
  grep -E "^${key}=" "${ENV_FILE}" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '\r' || true
}

gen_secret() {
  openssl rand -hex 24 2>/dev/null || head -c 24 /dev/urandom | xxd -p -c 48
}

require_root
mkdir -p "${RELAY_DIR}"

MYSQL_ROOT="$(read_env MYSQL_ROOT_PASSWORD)"
if [[ -z "${MYSQL_ROOT}" ]]; then
  log "ERROR: MYSQL_ROOT_PASSWORD missing in ${ENV_FILE}"
  exit 1
fi

# Reuse existing secrets when re-running
TOKEN_FILE="${RELAY_DIR}/private_token"
DBPASS_FILE="${RELAY_DIR}/db_password"
if [[ -f "${TOKEN_FILE}" ]]; then
  PRIVATE_TOKEN="$(cat "${TOKEN_FILE}")"
else
  PRIVATE_TOKEN="imis-$(gen_secret)"
  echo -n "${PRIVATE_TOKEN}" > "${TOKEN_FILE}"
  chmod 600 "${TOKEN_FILE}"
fi
if [[ -f "${DBPASS_FILE}" ]]; then
  DB_PASS="$(cat "${DBPASS_FILE}")"
else
  DB_PASS="$(gen_secret)"
  echo -n "${DB_PASS}" > "${DBPASS_FILE}"
  chmod 600 "${DBPASS_FILE}"
fi

log "Creating sms_gateway database (grant imis_app)..."
IMIS_PASS="$(read_env IMIS_DB_PASS)"
if [[ -z "${IMIS_PASS}" ]]; then
  IMIS_PASS="$(read_env DB_PASS)"
fi
docker exec "${DB_CONTAINER}" mysql -uroot -p"${MYSQL_ROOT}" -e "CREATE DATABASE IF NOT EXISTS sms_gateway CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL PRIVILEGES ON sms_gateway.* TO 'imis_app'@'%'; FLUSH PRIVILEGES;"

log "Writing ${RELAY_DIR}/config.yml ..."
cat > "${RELAY_DIR}/config.yml" <<EOF
gateway:
  mode: private
  private_token: "${PRIVATE_TOKEN}"
  upstream_url: https://api.sms-gate.app/upstream/v1
database:
  host: imis_db
  port: 3306
  user: imis_app
  password: "${IMIS_PASS}"
  database: sms_gateway
  timezone: UTC
http:
  listen: 0.0.0.0:3000
  proxies:
    - "127.0.0.1"
    - "172.16.0.0/12"
  api:
    host: ${DOMAIN}
    path: /api
cache:
  url: memory://
pubsub:
  url: memory://
EOF
chmod 644 "${RELAY_DIR}/config.yml"

log "Recreating ${CONTAINER} on ${NETWORK} ..."
docker rm -f "${CONTAINER}" 2>/dev/null || true
docker run -d \
  --name "${CONTAINER}" \
  --restart unless-stopped \
  --network "${NETWORK}" \
  -p 127.0.0.1:8081:3000 \
  -v "${RELAY_DIR}/config.yml:/app/config.yml:ro" \
  "${IMAGE}"

log "Waiting for relay health (up to 90s) ..."
ok=0
for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:8081/health >/dev/null 2>&1; then
    ok=1
    break
  fi
  sleep 3
done
if [[ "${ok}" -ne 1 ]]; then
  log "WARN: relay /health not ready yet — check: docker logs ${CONTAINER}"
else
  log "Relay health OK on http://127.0.0.1:8081/health"
fi

SNIPPET="${APP_DIR}/deploy/nginx-sms-relay-location.conf"
if [[ -f "${SNIPPET}" ]]; then
  MARK="# IMIS SMS relay proxy"
  if ! grep -qF "${MARK}" "${NGINX_SITE}" 2>/dev/null; then
    log "Adding nginx /sms-relay/ block to ${NGINX_SITE} ..."
    awk -v mark="${MARK}" -v file="${SNIPPET}" '
      /server_name www\.theimis\.com;/ { inserver=1 }
      inserver && /location \/ \{/ && !done {
        print "    " mark
        while ((getline line < file) > 0) print line
        close(file)
        done=1
      }
      { print }
    ' "${NGINX_SITE}" > "${NGINX_SITE}.sms.bak"
    mv "${NGINX_SITE}.sms.bak" "${NGINX_SITE}"
    nginx -t
    systemctl reload nginx
    log "Nginx reloaded — HTTPS relay at https://${DOMAIN}/sms-relay/"
  else
    log "Nginx /sms-relay/ block already present"
    nginx -t && systemctl reload nginx
  fi
else
  log "WARN: ${SNIPPET} missing — add nginx proxy manually"
fi

# Append COMMS env block (idempotent markers)
MARK_BEGIN="# --- COMMS SMS RELAY (auto) ---"
if ! grep -qF "${MARK_BEGIN}" "${ENV_FILE}" 2>/dev/null; then
  log "Appending COMMS_SMS_* to ${ENV_FILE} ..."
  cat >> "${ENV_FILE}" <<EOF

${MARK_BEGIN}
COMMS_SMS_RELAY_URL=http://127.0.0.1:8081
COMMS_SMS_SEND_PATH=/api/3rdparty/v1/messages
COMMS_SMS_HEALTH_PATH=/api/3rdparty/v1/devices
COMMS_SMS_PHONE=+254725757767
COMMS_SMS_SIM_SLOT=0
COMMS_SMS_DAILY_LIMIT=500
COMMS_SMS_RATE_PER_MINUTE=6
COMMS_SMS_PRIVATE_TOKEN=${PRIVATE_TOKEN}
COMMS_SMS_RELAY_PUBLIC_URL=https://${DOMAIN}/sms-relay
# After phone registers in app, paste credentials:
# COMMS_SMS_DEVICE_ID=
# COMMS_SMS_API_USER=
# COMMS_SMS_API_PASSWORD=
# --- end COMMS SMS RELAY ---
EOF
fi

log ""
log "========== PHONE SETUP (do on Android with SIM +254725757767) =========="
log "1. Install APK (NOT on Play Store):"
log "   https://github.com/capcom6/android-sms-gateway/releases/latest"
log "   File: app-release.apk (or universal APK from Assets)"
log "2. Open app → Settings → Cloud Server"
log "   API URL:  https://${DOMAIN}/sms-relay/api/mobile/v1"
log "   Private Token: ${PRIVATE_TOKEN}"
log "3. Home → turn ON Cloud Server → tap Offline → wait for Online"
log "4. Copy Username + Password + Device ID from Cloud Server section"
log "5. Edit ${ENV_FILE}: set COMMS_SMS_API_USER, COMMS_SMS_API_PASSWORD, COMMS_SMS_DEVICE_ID"
log "6. Run: pm2 restart imis"
log "========================================================================="
log ""
log "Test relay HTTPS:"
log "  curl -sfk https://${DOMAIN}/sms-relay/health | head -c 200"
log "Private token saved: ${TOKEN_FILE}"
