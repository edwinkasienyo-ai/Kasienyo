#!/usr/bin/env bash
# IMIS — Verify or patch Helmet CSP/HSTS fix in src/app.js, then rebuild app container.
# Run on VPS:  cd /var/www/imis && bash PATCH-CSP-ON-VPS.sh
#
# Fix markers (must exist in src/app.js):
#   FORCE_HTTPS = String(process.env.FORCE_HTTPS || "").toLowerCase() === "true";
#   strictTransportSecurity: FORCE_HTTPS ? { maxAge: 31536000, includeSubDomains: true } : false,
#   ...(FORCE_HTTPS ? {} : { upgradeInsecureRequests: null })
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
APP_JS="${APP_DIR}/src/app.js"
CONTAINER="${CONTAINER:-imis_app}"

log() { echo "[PATCH-CSP] $(date -u +%H:%M:%S) $*"; }

if [[ "${EUID:-0}" -ne 0 ]]; then
  log "ERROR: Run as root: sudo bash $0"
  exit 1
fi

if [[ "$(pwd)" != "${APP_DIR}" ]]; then
  [[ -d "${APP_DIR}" ]] && cd "${APP_DIR}" || { log "ERROR: ${APP_DIR} not found"; exit 1; }
fi

[[ -f "${APP_JS}" ]] || { log "ERROR: ${APP_JS} missing — upload project from Windows first"; exit 1; }
[[ -f "${COMPOSE_FILE}" ]] || { log "ERROR: ${COMPOSE_FILE} missing"; exit 1; }

has_fix_on_disk() {
  grep -q 'FORCE_HTTPS.*=== "true"' "${APP_JS}" \
    && grep -q 'strictTransportSecurity: FORCE_HTTPS' "${APP_JS}" \
    && grep -q ': false,' "${APP_JS}" \
    && grep -q 'upgradeInsecureRequests: null' "${APP_JS}"
}

has_fix_in_container() {
  docker exec "${CONTAINER}" grep -q 'FORCE_HTTPS.*=== "true"' /app/src/app.js 2>/dev/null \
    && docker exec "${CONTAINER}" grep -q 'upgradeInsecureRequests: null' /app/src/app.js 2>/dev/null \
    && docker exec "${CONTAINER}" grep -q 'strictTransportSecurity: FORCE_HTTPS' /app/src/app.js 2>/dev/null
}

show_context() {
  local label="$1"
  local file="$2"
  log "--- ${label} ---"
  grep -A8 'FORCE_HTTPS\|upgradeInsecureRequests\|strictTransportSecurity' "${file}" 2>/dev/null \
    | head -40 || log "(markers not found in ${file})"
}

patch_app_js() {
  log "Patching ${APP_JS} ..."

  # 1) FORCE_HTTPS: opt-in true (default false for Docker HTTP behind SSL proxy)
  if grep -qE 'FORCE_HTTPS.*!== "false"' "${APP_JS}" || grep -qE 'IS_PRODUCTION \? "true"' "${APP_JS}"; then
    sed -i '/^const FORCE_HTTPS =/,/;$/c\
// Default false — Docker/nginx terminates TLS; set FORCE_HTTPS=true only when Node serves HTTPS directly.\
const FORCE_HTTPS = String(process.env.FORCE_HTTPS || "").toLowerCase() === "true";' "${APP_JS}" 2>/dev/null \
      || sed -i 's/.*FORCE_HTTPS.*!== "false".*/const FORCE_HTTPS = String(process.env.FORCE_HTTPS || "").toLowerCase() === "true";/' "${APP_JS}"
    log "Patched FORCE_HTTPS to opt-in === \"true\" (default false)"
  fi

  # 2) strictTransportSecurity: explicit false when not forcing HTTPS
  if grep -qE 'strictTransportSecurity: FORCE_HTTPS,' "${APP_JS}"; then
    sed -i 's/^[[:space:]]*strictTransportSecurity: FORCE_HTTPS,$/  strictTransportSecurity: FORCE_HTTPS\
    ? { maxAge: 31536000, includeSubDomains: true }\
    : false,/' "${APP_JS}"
    log "Patched strictTransportSecurity ternary (explicit false)"
  fi
  if grep -qE '[[:space:]]hsts:' "${APP_JS}"; then
    sed -i '/^[[:space:]]*hsts:/,/,$/c\  strictTransportSecurity: FORCE_HTTPS\
    ? { maxAge: 31536000, includeSubDomains: true }\
    : false,' "${APP_JS}"
    log "Replaced legacy hsts: with strictTransportSecurity ternary"
  fi

  # 3) Remove upgrade-insecure-requests from CSP when FORCE_HTTPS=false (Helmet 8 null override)
  if ! grep -q 'upgradeInsecureRequests: null' "${APP_JS}"; then
    sed -i '/"form-action": \["'\''self'\''"\],/a\          ...(FORCE_HTTPS ? {} : { upgradeInsecureRequests: null })' "${APP_JS}"
    log "Inserted upgradeInsecureRequests: null (when FORCE_HTTPS=false)"
  fi

  # 4) Fix inverted useDefaults if present (useDefaults: FORCE_HTTPS is WRONG)
  if grep -qE 'useDefaults: FORCE_HTTPS' "${APP_JS}"; then
    sed -i 's/useDefaults: FORCE_HTTPS/useDefaults: true/' "${APP_JS}"
    log "Fixed inverted useDefaults: FORCE_HTTPS → useDefaults: true"
  fi
}

ensure_force_https_false() {
  if [[ -f .env ]]; then
    if grep -qE '^FORCE_HTTPS=' .env; then
      sed -i 's/^FORCE_HTTPS=.*/FORCE_HTTPS=false/' .env
    else
      echo 'FORCE_HTTPS=false' >> .env
    fi
    log "Set FORCE_HTTPS=false in .env (Docker HTTP behind SSL proxy)"
  else
    log "WARN: .env missing — docker-compose.prod.yml should set FORCE_HTTPS=false"
  fi
}

rebuild_app() {
  log "Rebuilding app container (picks up patched src/app.js) ..."
  docker compose -f "${COMPOSE_FILE}" up -d --build --no-cache app
  sleep 8
  docker compose -f "${COMPOSE_FILE}" ps
}

verify_env() {
  log "=== Container env ==="
  docker exec "${CONTAINER}" printenv FORCE_HTTPS 2>/dev/null || log "WARN: FORCE_HTTPS unset in container"
  docker exec "${CONTAINER}" printenv NODE_ENV 2>/dev/null || true
}

verify_headers() {
  log "=== Header verification (app direct :5002 inside Docker network) ==="
  local csp_app hsts_app csp_8080 hsts_8080

  csp_app="$(docker exec "${CONTAINER}" wget -qSO- http://127.0.0.1:5002/ 2>&1 | grep -i content-security-policy || true)"
  hsts_app="$(docker exec "${CONTAINER}" wget -qSO- http://127.0.0.1:5002/ 2>&1 | grep -i strict-transport-security || true)"
  log "App container direct:"
  log "  CSP: ${csp_app:-<none>}"
  log "  HSTS: ${hsts_app:-<none>}"

  log "Port 8080 (Docker nginx):"
  curl -sI "http://127.0.0.1:8080/" | head -20 || true

  csp_8080="$(curl -sI "http://127.0.0.1:8080/" | grep -i content-security-policy || true)"
  hsts_8080="$(curl -sI "http://127.0.0.1:8080/" | grep -i strict-transport-security || true)"

  if [[ -z "${csp_app}" && -z "${csp_8080}" ]]; then
    log "FAIL: No Content-Security-Policy header — app may be down (502). Run: bash FIX-502-NOW.sh"
    return 1
  fi

  local csp_check="${csp_app:-${csp_8080}}"
  if echo "${csp_check}" | grep -qi 'upgrade-insecure-requests'; then
    log "FAIL: CSP still has upgrade-insecure-requests"
    return 1
  fi
  if [[ -n "${hsts_app}" ]]; then
    log "FAIL: App still sends HSTS while FORCE_HTTPS=false — rebuild may not have picked up app.js"
    return 1
  fi
  if [[ -n "${hsts_8080}" ]]; then
    log "NOTE: HSTS on :8080 may come from host nginx (expected on HTTPS public URL, not from Node)"
  fi
  log "OK: App CSP has no upgrade-insecure-requests; app sends no HSTS"
  return 0
}

# --- Main ---
log "=== Check fix on disk: ${APP_JS} ==="
if has_fix_on_disk; then
  log "OK: Helmet fix present on disk"
else
  log "WARN: Fix NOT on disk — applying sed patch"
  show_context "before patch" "${APP_JS}"
  patch_app_js
  if ! has_fix_on_disk; then
    log "ERROR: Sed patch failed. Upload latest src/app.js from Windows:"
    log "  Double-click RUN-DEPLOY.bat  OR  scp src/app.js root@46.202.135.220:/var/www/imis/src/app.js"
    exit 1
  fi
  log "OK: Fix applied on disk"
fi
show_context "disk" "${APP_JS}"

ensure_force_https_false

log "=== Check fix in container: ${CONTAINER} ==="
if docker ps --format '{{.Names}}' | grep -qx "${CONTAINER}" && has_fix_in_container; then
  log "OK: Fix present in running container"
else
  log "WARN: Fix NOT in container (or container down) — will rebuild"
  rebuild_app
  if has_fix_in_container; then
    log "OK: Fix now in container"
  else
    log "ERROR: Fix still missing in container after rebuild"
    docker exec "${CONTAINER}" grep -A8 'upgradeInsecureRequests\|strictTransportSecurity\|FORCE_HTTPS' /app/src/app.js 2>/dev/null \
      || log "FIX NOT IN CONTAINER"
    exit 1
  fi
fi

verify_env
verify_headers || {
  log "Next: bash FIX-502-NOW.sh  then  bash FIX-STATIC-ASSETS.sh"
  exit 1
}

log "SUCCESS — styled site should load. Open https://www.theimis.com/"
exit 0
