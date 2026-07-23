#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v232] Concurrency + login stability + presentation demo refresh"

# Nginx — patch upstream timeouts in existing site (avoid duplicate upstream block)
if [ -f /etc/nginx/sites-enabled/themis.com ] || [ -f /etc/nginx/sites-enabled/themis ]; then
  SITE="/etc/nginx/sites-enabled/themis.com"
  [ -f "$SITE" ] || SITE="/etc/nginx/sites-enabled/themis"
  sed -i 's/worker_connections\s*[0-9]\+;/worker_connections 2048;/' /etc/nginx/nginx.conf 2>/dev/null || true
  sed -i 's/proxy_read_timeout 60s/proxy_read_timeout 90s/g' "$SITE" 2>/dev/null || true
  sed -i 's/max_fails=3 fail_timeout=10s/max_fails=5 fail_timeout=15s/g' "$SITE" 2>/dev/null || true
  sed -i 's/keepalive 64/keepalive 128/g' "$SITE" 2>/dev/null || true
  if ! grep -q proxy_next_upstream "$SITE"; then
    sed -i '/location \/api\/auth\//,/proxy_read_timeout/ s/proxy_read_timeout 90s;/proxy_read_timeout 90s;\n        proxy_next_upstream error timeout http_502 http_503 http_504;\n        proxy_next_upstream_tries 2;/' "$SITE" 2>/dev/null || true
  fi
  nginx -t && systemctl reload nginx && echo "[v232] nginx patched"
else
  echo "[v232] WARN: nginx site config not found — skipped"
fi

# PM2 cluster with higher memory ceiling (stops restart storm → 502)
pm2 delete imis 2>/dev/null || true
pm2 start ecosystem.config.js --env production
pm2 save
sleep 8
pm2 list

echo "[v232] health check"
curl -sS -o /dev/null -w "health_http=%{http_code}\n" http://127.0.0.1:5002/api/health || true

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

echo "[v232] re-seed presentation demo institutions"
node scripts/seed-presentation-demo-full.js || {
  echo "[v232] WARN: host seed failed — trying via PM2 app env"
  cd /var/www/imis && export $(grep -v '^#' .env | xargs) && node scripts/seed-presentation-demo-full.js || true
}

echo "[v232] staged load probe (health only)"
if command -v npx >/dev/null 2>&1; then
  npx --yes artillery run scripts/artillery-concurrency-stages.yml --quiet || echo "[v232] WARN artillery probe failed (non-fatal)"
fi

echo "[v232] complete — hard refresh dashboard (232-stability-v1)"
