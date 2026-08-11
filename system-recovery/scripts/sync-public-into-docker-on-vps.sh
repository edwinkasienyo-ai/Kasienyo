#!/usr/bin/env bash
# Copy host /var/www/imis/public into running imis_app:/app/public (required for live site).
set -euo pipefail
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
SRC="${IMIS_ROOT}/public"
DEST="/app/public"

if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "[sync-public] ERROR: $CONTAINER not running"
  exit 1
fi

echo "[sync-public] $SRC -> ${CONTAINER}:${DEST}"
docker cp "${SRC}/." "${CONTAINER}:${DEST}/"
docker exec -u root "$CONTAINER" chown -R imis:imis /app/public 2>/dev/null || true

echo "[sync-public] Verify inside container:"
docker exec "$CONTAINER" head -1 /app/public/imis-browser-polyfill.js 2>/dev/null || true
if docker exec "$CONTAINER" grep -qE '[^a-zA-Z]global\.' /app/public/dashboard-photo-layout.js 2>/dev/null; then
  echo "[sync-public] WARN: dashboard-photo-layout.js still has bare global."
else
  echo "[sync-public] OK: dashboard-photo-layout.js (no bare global.)"
fi

echo "[sync-public] Live via :8080:"
curl -sS "http://127.0.0.1:8080/dashboard.html" 2>/dev/null | grep -o 'var global=typeof globalThis' | head -1 || echo "WARN: inline polyfill not in served dashboard.html"
curl -sS "http://127.0.0.1:8080/dashboard-photo-layout.js" 2>/dev/null | grep -E 'const root|global\.' | head -3 || true
if docker exec "$CONTAINER" grep -q "rev697-timetable-letterhead-v79" /app/public/js/imis-exam-workflow-pipeline.js 2>/dev/null; then
  echo "[sync-public] OK: exam workflow pipeline (697 timetable letterhead) in container."
else
  echo "[sync-public] WARN: imis-exam-workflow-pipeline.js missing rev697-timetable-letterhead-v79 — re-run deploy from PC."
fi
if docker exec "$CONTAINER" grep -q "697-timetable-letterhead-v79" /app/public/dashboard.html 2>/dev/null; then
  echo "[sync-public] OK: dashboard.html cache bust 697 present."
else
  echo "[sync-public] WARN: dashboard.html missing 697 cache bust — re-run deploy from PC."
fi
echo "[sync-public] Done — Ctrl+Shift+R on dashboard (697-timetable-letterhead-v79)"
