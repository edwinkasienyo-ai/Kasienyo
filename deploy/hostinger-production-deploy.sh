#!/usr/bin/env bash
# IMIS full production deploy — www.theimis.com (Ubuntu 24.04 / Hostinger VPS)
# Run on VPS as deploy user with sudo for nginx/certbot.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
BRANCH="${BRANCH:-main}"
DOMAIN="${DOMAIN:-www.theimis.com}"

echo "==> IMIS production deploy rev135 → ${DOMAIN}"

if [ ! -d "$APP_DIR/.git" ]; then
  echo "Clone repo first: git clone <repo-url> $APP_DIR"
  exit 1
fi

cd "$APP_DIR"
git fetch origin
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

if [ ! -f .env.production ]; then
  echo "Copy .env.production.example → .env.production and fill secrets."
  exit 1
fi

cp .env.production .env
export NODE_ENV=production

npm ci --omit=dev
npm run check

mkdir -p logs uploads backups
chmod +x deploy/*.sh 2>/dev/null || true

echo "==> PM2 cluster (2 instances)"
pm2 delete imis 2>/dev/null || true
pm2 start ecosystem.config.js --env production
pm2 save

echo "==> Nginx"
sudo cp deploy/nginx-themis-production.conf "/etc/nginx/sites-available/themis"
sudo ln -sf "/etc/nginx/sites-available/themis" "/etc/nginx/sites-enabled/themis"
sudo nginx -t
sudo systemctl reload nginx

echo "==> Health check"
sleep 3
curl -sf "http://127.0.0.1:5002/api/health" | head -c 400
echo ""
echo "Deploy complete. Open https://${DOMAIN}/dashboard.html?v=135"
