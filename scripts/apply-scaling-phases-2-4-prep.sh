#!/usr/bin/env bash
# Phase 2–4 scaling prep — run on VPS; documents next VPS purchases.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
echo "=== THE-IMIS Scaling Phases 2–4 ==="
echo ""
echo "PHASE 2 — Dedicated DB VPS (buy new VPS, 4 vCPU / 16GB)"
echo "  1. Provision MySQL VPS in same region (France) for low latency"
echo "  2. bash scripts/phase2-db-split-prep.sh <db-private-ip>"
echo "  3. Update .env DB_HOST=<private-ip> && pm2 reload imis"
echo ""
echo "PHASE 4 — Second app VPS + Nginx LB"
echo "  1. Clone /var/www/imis to second VPS"
echo "  2. Uncomment second server in deploy/nginx-themis-production.conf"
echo "  3. bash scripts/apply-horizontal-nginx.sh"
echo ""
echo "Current VPS capacity: 1-3 schools comfortable, 5-10 after Phase 3 PASS"
echo ""
echo "Applying local optimizations now..."
cd "$APP_DIR"
bash scripts/tune-mysql-vps.sh 2>/dev/null || true
node scripts/apply-performance-indexes.js 2>/dev/null || true
bash scripts/auto-repair-vps.sh 2>/dev/null || true
echo "Done. Buy additional VPS only when onboarding school #4+."
