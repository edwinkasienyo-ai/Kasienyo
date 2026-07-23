#!/usr/bin/env bash
# Fix nginx duplicate limit_req_zone + 502 (app on :5002 is OK)
# VPS: bash /var/www/imis/PASTE-FIX-NGINX-502-VPS.sh
set -euo pipefail

APP_DIR="/var/www/imis"
cd "$APP_DIR"
sed -i 's/\r$//' "$0" 2>/dev/null || true

echo "[nginx-fix] sites-enabled before:"
ls -la /etc/nginx/sites-enabled/ || true

# Remove duplicate site configs (keep single themis)
rm -f /etc/nginx/sites-enabled/default
for f in /etc/nginx/sites-enabled/imis /etc/nginx/sites-enabled/imis.conf; do
  [[ -e "$f" ]] && rm -f "$f" && echo "[nginx-fix] removed duplicate $f"
done

# Install clean config (no limit_req_zone — avoids duplicate zone error)
if [[ -f deploy/nginx-themis-production.conf ]]; then
  cp deploy/nginx-themis-production.conf /etc/nginx/sites-available/themis
else
  echo "[nginx-fix] WARN: deploy/nginx-themis-production.conf missing — stripping zones from existing themis"
  sed -i '/^limit_req_zone/d' /etc/nginx/sites-available/themis 2>/dev/null || true
  sed -i 's/limit_req zone=imis_api[^;]*;//' /etc/nginx/sites-available/themis 2>/dev/null || true
fi

ln -sf /etc/nginx/sites-available/themis /etc/nginx/sites-enabled/themis

# Ensure upstream is 5002
grep -q '127.0.0.1:5002' /etc/nginx/sites-available/themis || {
  echo "[nginx-fix] ERROR: upstream not 5002 in themis config"
  exit 1
}

nginx -t
systemctl reload nginx

echo "[nginx-fix] Redis URL cleanup..."
sed -i 's|^REDIS_URL=.*|REDIS_URL=|' .env 2>/dev/null || true
pm2 restart imis --update-env 2>/dev/null || true
sleep 4

echo "[nginx-fix] local health:"
curl -sI -H "X-Forwarded-Proto: https" http://127.0.0.1:5002/api/health | head -3 || true
echo "[nginx-fix] public health:"
curl -sI https://www.theimis.com/api/health | head -5 || true
echo "[nginx-fix] DONE — open https://www.theimis.com"
