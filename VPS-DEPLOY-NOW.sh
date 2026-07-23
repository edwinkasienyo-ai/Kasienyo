#!/usr/bin/env bash
# ============================================================
# IMIS — run this ON THE VPS (after Windows upload OR git pull)
#   ssh root@46.202.135.220
#   bash /var/www/imis/scripts/vps-deploy-rev683.sh
#
# If tarball was uploaded from Windows but SSH deploy failed:
#   cd /var/www/imis && tar xzf /tmp/imis-deploy-production.tgz && bash scripts/vps-deploy-rev683.sh
# ============================================================
exec bash "$(dirname "$0")/scripts/vps-deploy-rev683.sh" "$@"
