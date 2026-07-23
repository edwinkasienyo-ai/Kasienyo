#!/usr/bin/env bash
# Phase 5 — Start monitoring stack (Prometheus, Grafana, exporters, Uptime Kuma)
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
cd "${APP_DIR}"

export GRAFANA_ADMIN_PASSWORD="${GRAFANA_ADMIN_PASSWORD:-changeme-on-first-login}"

docker compose -f deploy/docker-compose.monitoring.yml up -d

echo "[phase5] Monitoring stack started:"
echo "  Prometheus: http://127.0.0.1:9090"
echo "  Grafana:    http://127.0.0.1:3000 (admin / ${GRAFANA_ADMIN_PASSWORD})"
echo "  Uptime Kuma: http://127.0.0.1:3001"
echo "[phase5] Bind to localhost only — expose via SSH tunnel or nginx auth if needed"
