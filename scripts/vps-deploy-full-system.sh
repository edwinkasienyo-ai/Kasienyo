#!/usr/bin/env bash
# System-wide deploy — code + nginx + PM2 for ALL institutions. No Wanyama-only seeding.
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
NGINX_CONF="/etc/nginx/sites-available/themis"
NGINX_SRC="$IMIS_ROOT/deploy/nginx-themis-production.conf"
cd "$IMIS_ROOT"

echo "[IMIS] Full-system deploy — all institutions"

# Install nginx config if present (Tier 1 ZAP header fixes).
if [ -f "$NGINX_SRC" ]; then
  echo "=== Nginx config ==="
  if [ -f "$NGINX_CONF" ]; then
    cp "$NGINX_CONF" "${NGINX_CONF}.bak.$(date +%Y%m%d%H%M%S)" || true
  fi
  cp "$NGINX_SRC" "$NGINX_CONF" 2>/dev/null || true
  cp "$NGINX_SRC" /etc/nginx/sites-enabled/themis 2>/dev/null || true
  ln -sf "$NGINX_CONF" /etc/nginx/sites-enabled/themis 2>/dev/null || true
  nginx -t && systemctl reload nginx && echo "nginx reloaded OK" || echo "[WARN] nginx reload skipped"
fi

# Grant profile modules to ALL institutions (no institution id = all).
if [ -f scripts/ensure-institution-profile-module-grants.js ]; then
  echo "=== Module grants (all institutions) ==="
  node scripts/ensure-institution-profile-module-grants.js || echo "[WARN] module grants script failed (non-fatal)"
fi

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  sed -i 's/\r$//' scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

if command -v pm2 >/dev/null 2>&1; then
  echo "=== PM2 restart ==="
  pm2 restart imis --update-env || pm2 restart all --update-env || true
  pm2 save || true
  pm2 status imis 2>/dev/null | head -8 || pm2 list | head -12
else
  echo "[WARN] pm2 not found"
fi

if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "=== Docker restart ==="
  docker restart "$CONTAINER" || true
  sleep 12
fi

echo "=== Health checks ==="
curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 health OK]" || echo "[WARN] PM2 health failed"
curl -fsS -m 10 http://127.0.0.1:8080/api/health 2>/dev/null && echo " [Docker health OK]" || true

# Verify Tier 1 headers on static asset.
echo "=== Header spot-check (icon.svg) ==="
curl -sSI -m 10 https://www.theimis.com/icon.svg 2>/dev/null | grep -iE '^(strict-transport|x-content-type|server):' || true

echo "[IMIS] Full-system deploy complete."
