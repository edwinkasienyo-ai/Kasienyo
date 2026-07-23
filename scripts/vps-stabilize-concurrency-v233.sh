#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v233] Demo dashboards + concurrency stability"

# Remove duplicate nginx upstream if both sites enabled
if [ -f /etc/nginx/sites-enabled/themis ] && [ -f /etc/nginx/sites-enabled/themis.com ]; then
  rm -f /etc/nginx/sites-enabled/themis.com
  echo "[v233] disabled duplicate nginx site themis.com"
fi

SITE="/etc/nginx/sites-enabled/themis"
if [ -f "$SITE" ]; then
  sed -i 's/worker_connections\s*[0-9]\+;/worker_connections 2048;/' /etc/nginx/nginx.conf 2>/dev/null || true
  sed -i 's/proxy_read_timeout 60s/proxy_read_timeout 90s/g' "$SITE" 2>/dev/null || true
  sed -i 's/max_fails=3 fail_timeout=10s/max_fails=5 fail_timeout=15s/g' "$SITE" 2>/dev/null || true
  sed -i 's/keepalive 64/keepalive 128/g' "$SITE" 2>/dev/null || true
  if ! grep -q proxy_next_upstream "$SITE"; then
    sed -i '/location \/api\/auth\//,/proxy_read_timeout/ s/proxy_read_timeout 90s;/proxy_read_timeout 90s;\n        proxy_next_upstream error timeout http_502 http_503 http_504;\n        proxy_next_upstream_tries 2;/' "$SITE" 2>/dev/null || true
  fi
  # Remove accidental duplicate proxy_next_upstream blocks from prior patches
  awk '!seen[$0]++ || !/proxy_next_upstream/' "$SITE" > /tmp/themis.nginx && mv /tmp/themis.nginx "$SITE" 2>/dev/null || true
  nginx -t && systemctl reload nginx && echo "[v233] nginx patched"
fi

# Clear swap pressure if heavily used
SWAP_USED=$(free -m | awk '/Swap:/ {print $3}')
if [ "${SWAP_USED:-0}" -gt 1500 ]; then
  sync || true
  swapoff -a && swapon -a && echo "[v233] swap reset (${SWAP_USED}MB was used)"
fi

pm2 delete imis 2>/dev/null || true
pm2 start ecosystem.config.js --env production
pm2 save
sleep 8
pm2 list

echo "[v233] health check"
curl -sS -o /dev/null -w "health_http=%{http_code}\n" http://127.0.0.1:5002/api/health || true

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

echo "[v233] migrate governance store path if needed"
if [ -d src/_governance ] && [ ! -d _governance ]; then
  mv src/_governance _governance
elif [ -d src/_governance ] && [ -d _governance ]; then
  cp -rn src/_governance/* _governance/ 2>/dev/null || true
fi

echo "[v233] re-seed presentation demo institutions"
node scripts/seed-presentation-demo-full.js || true

echo "[v233] verify demo DB counts"
node scripts/verify-demo-quick.js || true

echo "[v233] staged load probe"
if command -v npx >/dev/null 2>&1; then
  npx --yes artillery run scripts/artillery-concurrency-stages.yml --quiet 2>&1 | tail -30 || echo "[v233] WARN artillery probe failed (non-fatal)"
fi

echo "[v233] complete — hard refresh dashboard (233-demo-stability-v1)"
