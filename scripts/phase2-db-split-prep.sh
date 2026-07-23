#!/usr/bin/env bash
# Phase 2 prep — DB split checklist (run on NEW DB VPS after provisioning).
# App VPS keeps pointing at DB private IP via DB_HOST in .env
set -euo pipefail

DB_VPS_IP="${1:-}"
if [ -z "$DB_VPS_IP" ]; then
  echo "Usage: $0 <db-vps-private-ip>"
  echo "Steps:"
  echo "  1. Provision 4 vCPU / 16GB VPS for MySQL 8"
  echo "  2. mysqldump from app VPS, restore on DB VPS"
  echo "  3. Set bind-address=0.0.0.0, firewall allow 3306 from app VPS only"
  echo "  4. Update app .env: DB_HOST=<private-ip>"
  echo "  5. pm2 reload imis --update-env"
  exit 1
fi

echo "Phase 2 DB split — target DB host: $DB_VPS_IP"
echo "On APP VPS: mysqldump -u root -p imis > /tmp/imis-migrate.sql"
echo "On DB VPS: mysql -u root -p imis < imis-migrate.sql"
echo "Verify: mysql -h $DB_VPS_IP -u imis -p -e 'SELECT COUNT(*) FROM institutions;'"
