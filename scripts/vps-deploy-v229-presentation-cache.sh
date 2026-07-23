#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
pm2 reload imis --update-env || true
echo "[v229] presentation demo cache bust deployed"
