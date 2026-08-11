#!/usr/bin/env bash
STAMP="${1:-rev632-dash-gov-security}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
echo "[audit-rev632] Expected stamp: $STAMP"
docker exec "$CONTAINER" wget -qO- http://127.0.0.1:5002/api/health/live && echo "[audit-rev632] health OK"
docker exec "$CONTAINER" grep -q "$STAMP" /app/public/dashboard.js 2>/dev/null && echo "[audit-rev632] dashboard.js bundle OK" || echo "[audit-rev632] WARN dashboard.js stamp"
docker exec "$CONTAINER" grep -q "632-dash-gov-security" /app/public/dashboard.html 2>/dev/null && echo "[audit-rev632] dashboard.html cache bust OK" || echo "[audit-rev632] WARN dashboard.html"
curl -sS "http://127.0.0.1:8080/dashboard.html" 2>/dev/null | grep -o "632-dash-gov-security" | head -1 || echo "[audit-rev632] WARN live HTML"
