#!/bin/sh
set -eu
APP=imis_app
# Finish deploy: dashboard.html, restart, verify API
docker cp /tmp/dashboard.html "$APP:/app/public/dashboard.html" 2>/dev/null || true
cp /tmp/dashboard.html /var/www/imis/public/dashboard.html 2>/dev/null || true
docker restart "$APP"
sleep 10
curl -s "http://127.0.0.1:8080/api/dashboard/institution/exam-status?institution_id=3" | head -c 2000
echo ""
