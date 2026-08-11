#!/bin/bash
# VPS memory remediation — truncate logs, prune docker, show before/after.
set -euo pipefail

echo "=== MEMORY BEFORE ==="
free -h
echo ""
echo "=== TOP PROCESSES (RSS) ==="
ps aux --sort=-%mem | head -12
echo ""
echo "=== DOCKER STATS ==="
docker stats --no-stream --format "table {{.Name}}\t{{.MemUsage}}\t{{.MemPerc}}\t{{.CPUPerc}}"
echo ""

echo "=== Truncating container JSON logs ==="
find /var/lib/docker/containers -name "*-json.log" -size +10M 2>/dev/null | while read -r f; do
  echo "  truncate: $f ($(du -h "$f" 2>/dev/null | cut -f1))"
  truncate -s 0 "$f" 2>/dev/null || true
done

echo "=== Pruning unused Docker data (72h+) ==="
docker system prune -f --filter "until=72h" 2>/dev/null || true

echo "=== Clearing page cache (safe) ==="
sync
echo 1 > /proc/sys/vm/drop_caches 2>/dev/null || echo "  (skip drop_caches — need root)"

echo ""
echo "=== DISK ==="
df -h /

echo ""
echo "=== MEMORY AFTER ==="
free -h

SWAP_USED=$(free -m | awk '/Swap:/ {print $3}')
SWAP_TOTAL=$(free -m | awk '/Swap:/ {print $2}')
if [ "$SWAP_TOTAL" -gt 0 ]; then
  PCT=$((SWAP_USED * 100 / SWAP_TOTAL))
  echo "Swap usage: ${PCT}% (${SWAP_USED}Mi / ${SWAP_TOTAL}Mi)"
fi
