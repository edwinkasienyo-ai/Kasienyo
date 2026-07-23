#!/usr/bin/env bash
# Deploy mobile login layout fix only (theimis-login.css v6 + index.html)
# Run ON VPS after uploading the two files from Windows.
#
# === FROM WINDOWS (upload these two files first) ===
# cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
# scp public/index.html public/styles/theimis-login.css root@46.202.135.220:/var/www/imis/public/
# scp public/styles/theimis-login.css root@46.202.135.220:/var/www/imis/public/styles/
#
# === ON VPS ===
#   bash /var/www/imis/DEPLOY-MOBILE-LOGIN-FIX.sh
#
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
cd "${APP_DIR}"

log() { echo "[MOBILE-LOGIN] $*"; }

for f in public/index.html public/styles/theimis-login.css; do
  if [[ ! -f "${f}" ]]; then
    log "ERROR: ${f} missing — upload from Windows first (see script header)."
    exit 1
  fi
done

if ! grep -q 'theimis-login.css?v=6' public/index.html; then
  log "WARN: index.html does not reference theimis-login.css?v=6 — cache bust may be stale."
fi

if grep -q 'login-left-scale\|transform:scale' public/styles/theimis-login.css; then
  log "ERROR: CSS still contains transform:scale — upload the fixed theimis-login.css."
  exit 1
fi

log "Rebuilding app container (public/ is baked into image)..."
docker compose -f docker-compose.prod.yml up -d --build app

log "Waiting for health..."
sleep 15

if command -v systemctl >/dev/null 2>&1 && systemctl is-active nginx >/dev/null 2>&1; then
  systemctl reload nginx 2>/dev/null || true
fi

log "Verify cache version on homepage:"
curl -s http://127.0.0.1:8080/ 2>/dev/null | grep -o 'theimis-login.css[^"]*' || \
  curl -s http://127.0.0.1/ 2>/dev/null | grep -o 'theimis-login.css[^"]*' || true

log "Verify horizontal-scroll rule in served CSS:"
curl -s http://127.0.0.1:8080/styles/theimis-login.css 2>/dev/null | grep -c 'min-width:680px' || \
  curl -s http://127.0.0.1/styles/theimis-login.css 2>/dev/null | grep -c 'min-width:680px' || true

log "Done. On phone: private/incognito tab → https://www.theimis.com — swipe sideways if needed."
