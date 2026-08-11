#!/bin/bash
set -euo pipefail
echo "=== STEP 7 RESOURCES ==="
free -h
echo "--- CPU ---"
nproc
echo "--- DISK ---"
df -h / /var/lib/docker /var/www 2>/dev/null || df -h /
echo "--- SWAP ---"
free -h | grep Swap
echo "--- DOCKER STATS ---"
docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}'
echo "--- LOAD TEST ---"
if command -v autocannon >/dev/null 2>&1; then
  autocannon -c 20 -d 30 https://www.theimis.com/api/health/live
else
  npx --yes autocannon -c 20 -d 30 https://www.theimis.com/api/health/live
fi
echo "--- POST-LOAD STATS ---"
docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}'
docker logs imis_app --tail 20 2>&1
