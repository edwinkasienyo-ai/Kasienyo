#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis

node scripts/test-v225-nginx-csp-static.js

echo "[v225] Installing nginx production config with unsafe-inline CSP..."
cp deploy/nginx-themis-production.conf /etc/nginx/sites-available/themis
ln -sf /etc/nginx/sites-available/themis /etc/nginx/sites-enabled/themis
nginx -t
systemctl reload nginx

pm2 reload imis --update-env
sleep 2
curl -sf http://127.0.0.1:3000/health | head -c 200 || true
echo ""

CSP="$(curl -sI https://www.theimis.com/dashboard.html 2>/dev/null | grep -i content-security-policy || true)"
if echo "$CSP" | grep -q "unsafe-inline"; then
  echo "[v225] Live CSP includes unsafe-inline"
else
  echo "[v225] WARN: CSP header missing unsafe-inline — check nginx config"
  echo "$CSP"
  exit 1
fi

grep -q "225-nginx-csp-fix" public/dashboard.html
echo "v225 deploy OK"
