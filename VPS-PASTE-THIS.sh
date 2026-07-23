#!/bin/bash
# Run this ON THE VPS (Linux bash) - NOT on Windows PowerShell
cd /var/www/imis && tar xzf /tmp/imis-deploy-production.tgz && bash scripts/vps-deploy-rev683.sh
