#!/bin/sh
set -eu
echo "=== NGINX UPSTREAM ==="
grep server /etc/nginx/sites-enabled/themis | head -5
echo "=== LIVE DASHBOARD REV ==="
curl -sS https://www.theimis.com/dashboard.html | grep -E 'marks-entry-wizard|267-mod|262-marks' | head -5 || true
echo "=== HOST PUBLIC ==="
grep -E 'marks-entry-wizard|267-mod|262-marks' /var/www/imis/public/dashboard.html 2>/dev/null | head -5 || echo "(no host public match)"
echo "=== CONTAINER ==="
docker exec imis_app grep -E 'marks-entry-wizard|267-mod|262-marks' /app/public/dashboard.html | head -5 || true
echo "=== OPENAI ENV ==="
grep -E '^OPENAI|^OCR_' /var/www/imis/.env 2>/dev/null || echo "NO_OPENAI_IN_ENV"
docker exec imis_app printenv OPENAI_API_KEY OCR_PROVIDER 2>/dev/null | wc -c
echo "=== OCR INFO ==="
docker exec imis_app node -e 'const g=require("./src/services/ocr/cloudOcrProvider");console.log(JSON.stringify(g.getOcrProviderInfo()))' 2>/dev/null || echo OCR_MODULE_FAIL
echo "=== HTTP ==="
curl -sS -o /dev/null -w 'dashboard=%{http_code} health=%{http_code}\n' https://www.theimis.com/dashboard.html https://www.theimis.com/api/health
