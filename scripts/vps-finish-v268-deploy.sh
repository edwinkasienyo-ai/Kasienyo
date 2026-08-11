#!/bin/sh
set -eu
IMIS=/var/www/imis
docker cp /tmp/dashboard.html imis_app:/app/public/dashboard.html
docker cp /tmp/imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js
docker cp /tmp/imis-marks-entry-wizard.js imis_app:/app/public/js/imis-marks-entry-wizard.js
docker cp /tmp/imis-exam-ocr-upload.js imis_app:/app/public/js/imis-exam-ocr-upload.js
docker cp /tmp/imis-exam-ocr-upload.css imis_app:/app/public/css/imis-exam-ocr-upload.css
docker cp /tmp/exam-workflow-pipeline-routes.js imis_app:/app/routes/exam-workflow-pipeline.js
docker cp /tmp/cloudOcrProvider.js imis_app:/app/src/services/ocr/cloudOcrProvider.js
docker cp /tmp/ocrMarksUploadService.js imis_app:/app/src/services/ocr/ocrMarksUploadService.js
docker cp /tmp/extractionRouter.js imis_app:/app/src/services/ocr/extractionRouter.js
cp /tmp/dashboard.html "$IMIS/public/dashboard.html"
cp /tmp/imis-exam-workflow-pipeline.js "$IMIS/public/js/imis-exam-workflow-pipeline.js"
cp /tmp/imis-marks-entry-wizard.js "$IMIS/public/js/imis-marks-entry-wizard.js"
cp /tmp/imis-exam-ocr-upload.js "$IMIS/public/js/imis-exam-ocr-upload.js"
cp /tmp/imis-exam-ocr-upload.css "$IMIS/public/css/imis-exam-ocr-upload.css"
sed -i 's/server 127.0.0.1:5002/server 127.0.0.1:8080/g' /etc/nginx/sites-enabled/themis 2>/dev/null || true
rm -f /etc/nginx/sites-enabled/themis.bak.* 2>/dev/null || true
nginx -t && systemctl reload nginx
if ! grep -q '^OPENAI_API_KEY=sk-' "$IMIS/.env" 2>/dev/null; then
  for f in "$IMIS/.env.bak" "$IMIS/.env.save" /root/.imis.env; do
    if [ -f "$f" ] && grep -q '^OPENAI_API_KEY=sk-' "$f" 2>/dev/null; then
      grep '^OPENAI_API_KEY=' "$f" >> "$IMIS/.env"
      grep -q '^OCR_PROVIDER=' "$IMIS/.env" || echo 'OCR_PROVIDER=openai' >> "$IMIS/.env"
      echo OPENAI_RESTORED_FROM_BACKUP
      break
    fi
  done
fi
cd "$IMIS" && docker compose -f docker-compose.prod.yml up -d --no-recreate app 2>/dev/null || docker restart imis_app
sleep 14
sh /tmp/vps-check-dashboard-openai.sh
