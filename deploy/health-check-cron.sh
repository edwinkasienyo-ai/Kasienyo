#!/usr/bin/env bash
# IMIS health check — cron every 5 min; only restarts after consecutive failures.
# Crontab: */5 * * * * /var/www/imis/deploy/health-check-cron.sh >> /var/www/imis/logs/health-cron.log 2>&1
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
LOG_DIR="${APP_DIR}/logs"
STAMP="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
ALERT_LOG="/var/log/imis_health.log"
FAIL_STREAK_FILE="/var/run/imis_health_fail_streak"

mkdir -p "${LOG_DIR}"
cd "${APP_DIR}"

HEALTH_URL="https://www.theimis.com/api/health"
FALLBACK_URL="http://127.0.0.1:5002/api/health"

recover() {
  echo "[${STAMP}] RECOVER restarting imis" | tee -a "${ALERT_LOG}"
  pm2 reload imis --update-env 2>/dev/null || pm2 restart imis --update-env
  pm2 save 2>/dev/null || true
}

check_health() {
  local response=""
  response="$(curl -sfL --max-time 20 -H "X-Forwarded-Proto: https" "${FALLBACK_URL}" 2>/dev/null || echo "")"
  if [[ -z "${response}" ]]; then
    response="$(curl -sfL --max-time 20 "${HEALTH_URL}" 2>/dev/null || echo "")"
  fi
  if [[ -n "${response}" ]] && echo "${response}" | grep -q '"status"'; then
    echo "${response}"
    return 0
  fi
  return 1
}

if check_health >/dev/null; then
  echo "0" > "${FAIL_STREAK_FILE}" 2>/dev/null || true
  echo "[${STAMP}] OK" >> "${ALERT_LOG}"
  exit 0
fi

STREAK=0
if [[ -f "${FAIL_STREAK_FILE}" ]]; then
  STREAK="$(cat "${FAIL_STREAK_FILE}" 2>/dev/null || echo 0)"
fi
STREAK=$((STREAK + 1))
echo "${STREAK}" > "${FAIL_STREAK_FILE}" 2>/dev/null || true
echo "[${STAMP}] FAIL streak=${STREAK}" | tee -a "${ALERT_LOG}"

if [[ "${STREAK}" -lt 2 ]]; then
  exit 0
fi

recover
sleep 20
if check_health >/dev/null; then
  echo "0" > "${FAIL_STREAK_FILE}" 2>/dev/null || true
  echo "[${STAMP}] OK after recovery" >> "${ALERT_LOG}"
  exit 0
fi

echo "[${STAMP}] FAIL still down after recovery" | tee -a "${ALERT_LOG}"
exit 1
