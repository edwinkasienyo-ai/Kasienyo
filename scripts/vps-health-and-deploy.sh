#!/usr/bin/env bash
# Run on Ubuntu VPS as root or sudo — health check + nginx reload for www.theimis.com
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/imis}"
PORT="${PORT:-5002}"

echo "== IMIS health =="
curl -sS -m 10 -o /dev/null -w "local health HTTP %{http_code}\n" "http://127.0.0.1:${PORT}/api/health" || echo "local health FAILED"

if command -v pm2 >/dev/null 2>&1; then
  pm2 list || true
  pm2 restart imis 2>/dev/null || pm2 restart all 2>/dev/null || true
fi

if [ -f "${APP_DIR}/deploy/nginx-themis-production.conf" ]; then
  cp "${APP_DIR}/deploy/nginx-themis-production.conf" /etc/nginx/sites-available/theimis 2>/dev/null || true
  ln -sf /etc/nginx/sites-available/theimis /etc/nginx/sites-enabled/theimis 2>/dev/null || true
  nginx -t && systemctl reload nginx
fi

curl -sS -m 15 -o /dev/null -w "public health HTTP %{http_code}\n" "https://www.theimis.com/api/health" || echo "public health FAILED — check DNS/SSL/firewall"

echo "Done. Hard-refresh browser; expect footer rev213-full-suite."
