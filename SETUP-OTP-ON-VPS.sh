#!/usr/bin/env bash
# IMIS — OTP/SMS readiness check on VPS (no secrets prompted or printed).
# Run on Hostinger web terminal as root:
#   cd /var/www/imis && bash SETUP-OTP-ON-VPS.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
ENV_FILE="${ENV_FILE:-${APP_DIR}/.env}"
DOMAIN="${DOMAIN:-www.theimis.com}"

log() { echo "[SETUP-OTP] $(date -u +%H:%M:%S) $*"; }

if [[ "$(pwd)" != "${APP_DIR}" ]]; then
  if [[ -d "${APP_DIR}" ]]; then
    cd "${APP_DIR}"
  else
    log "ERROR: ${APP_DIR} not found"
    exit 1
  fi
fi

curl_json() {
  local url="$1"
  curl -sf --connect-timeout 10 "${url}" 2>/dev/null || return 1
}

check_env_presence() {
  local key="$1"
  if [[ ! -f "${ENV_FILE}" ]]; then
    log "WARN: ${ENV_FILE} missing"
    return 1
  fi
  local val
  val="$(grep -E "^${key}=" "${ENV_FILE}" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '\r' || true)"
  if [[ -n "${val}" && "${val}" != "CHANGE_ME"* && "${val}" != "replace-with"* ]]; then
    return 0
  fi
  return 1
}

log "=== OTP / messaging readiness (read-only) ==="
log "App dir: ${APP_DIR}"

# --- .env presence (never print secret values) ---
log ""
log "--- .env variables (set / missing) ---"
for pair in \
  "OTP_CHANNEL:OTP_CHANNEL" \
  "SMTP_HOST:SMTP_HOST" \
  "SMTP_USER:SMTP_USER" \
  "SMTP_PASS:SMTP_PASS" \
  "AT_USERNAME:AT_USERNAME" \
  "AT_API_KEY:AT_API_KEY" \
  "AT_FROM:AT_FROM" \
  "SENDGRID_API_KEY:SENDGRID_API_KEY"; do
  key="${pair%%:*}"
  if check_env_presence "${key}"; then
    log "  ${key}: set"
  else
    log "  ${key}: MISSING or placeholder"
  fi
done

if check_env_presence "AT_USERNAME"; then
  at_user="$(grep -E '^AT_USERNAME=' "${ENV_FILE}" | tail -1 | cut -d= -f2- | tr -d '\r')"
  if [[ "${at_user}" == "sandbox" ]]; then
    log "  AT mode: SANDBOX (SMS only to whitelisted numbers)"
  else
    log "  AT mode: live username present"
  fi
fi

# --- Health endpoints ---
log ""
log "--- /api/health/messaging ---"

HEALTH_URL=""
for candidate in \
  "http://127.0.0.1:8080/api/health/messaging" \
  "http://127.0.0.1/api/health/messaging" \
  "https://${DOMAIN}/api/health/messaging"; do
  if body="$(curl_json "${candidate}")"; then
    HEALTH_URL="${candidate}"
    log "OK ${candidate}"
    echo "${body}" | head -c 1200
    echo ""
    break
  else
    log "skip ${candidate} (unreachable)"
  fi
done

if [[ -z "${HEALTH_URL}" ]]; then
  log "ERROR: Could not reach messaging health on :8080, :80, or https://${DOMAIN}"
  log "Fix app/nginx first: bash VPS-FIX-NOW.sh or FIX-502-NOW.sh"
  exit 1
fi

# --- Parse key flags if jq available ---
if command -v jq >/dev/null 2>&1; then
  log ""
  log "--- summary ---"
  curl_json "${HEALTH_URL}" | jq '{
    sms_channel_ready,
    smtp_configured,
    at_sms_configured,
    at_sms_sandbox,
    otp_default_channel,
    warnings
  }' 2>/dev/null || true
fi

ready="$(curl_json "${HEALTH_URL}" | grep -o '"sms_channel_ready":[^,}]*' | head -1 || true)"
if echo "${ready}" | grep -q 'true'; then
  log "RESULT: SMS channel ready"
  exit 0
fi

log "RESULT: SMS channel NOT ready — configure AT_* and/or SMTP_* in ${ENV_FILE}"
log "See FIX-OTP-SMS.md and WHAT-TO-SHARE-FOR-OTP.md"
exit 1
