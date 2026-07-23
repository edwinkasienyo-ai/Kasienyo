#!/usr/bin/env bash
# Public HTTPS access to Uptime Kuma when port 3001 and monitor.theimis.com are unavailable.
# URL changes if container is recreated — check: docker logs kuma-tunnel 2>&1 | grep trycloudflare
set -euo pipefail

if docker ps --format '{{.Names}}' | grep -q '^kuma-tunnel$'; then
  echo "Tunnel already running. URL:"
  docker logs kuma-tunnel 2>&1 | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1
  exit 0
fi

docker run -d --name kuma-tunnel --restart unless-stopped --network host \
  cloudflare/cloudflared:latest tunnel --no-autoupdate --url http://127.0.0.1:3001
sleep 6
echo "Uptime Kuma public URL:"
docker logs kuma-tunnel 2>&1 | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1
