# v268: Fix live dashboard sync, nginx upstream, OpenAI OCR env, full marks wizard deploy
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VPS = "root@46.202.135.220"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Test-Path $KEY)) { throw "SSH key not found: $KEY" }

$rev = "268-dashboard-openai-fix"

$files = @(
  @{ Local = "$ROOT\public\dashboard.html"; Remote = "/tmp/dashboard.html"; Dest = "/app/public/dashboard.html"; Host = "/var/www/imis/public/dashboard.html" },
  @{ Local = "$ROOT\public\js\imis-exam-workflow-pipeline.js"; Remote = "/tmp/imis-exam-workflow-pipeline.js"; Dest = "/app/public/js/imis-exam-workflow-pipeline.js"; Host = "/var/www/imis/public/js/imis-exam-workflow-pipeline.js" },
  @{ Local = "$ROOT\public\js\imis-marks-entry-wizard.js"; Remote = "/tmp/imis-marks-entry-wizard.js"; Dest = "/app/public/js/imis-marks-entry-wizard.js"; Host = "/var/www/imis/public/js/imis-marks-entry-wizard.js" },
  @{ Local = "$ROOT\public\js\imis-exam-ocr-upload.js"; Remote = "/tmp/imis-exam-ocr-upload.js"; Dest = "/app/public/js/imis-exam-ocr-upload.js"; Host = "/var/www/imis/public/js/imis-exam-ocr-upload.js" },
  @{ Local = "$ROOT\public\css\imis-exam-ocr-upload.css"; Remote = "/tmp/imis-exam-ocr-upload.css"; Dest = "/app/public/css/imis-exam-ocr-upload.css"; Host = "/var/www/imis/public/css/imis-exam-ocr-upload.css" },
  @{ Local = "$ROOT\routes\exam-workflow-pipeline.js"; Remote = "/tmp/exam-workflow-pipeline-routes.js"; Dest = "/app/routes/exam-workflow-pipeline.js"; Host = "" },
  @{ Local = "$ROOT\src\services\ocr\cloudOcrProvider.js"; Remote = "/tmp/cloudOcrProvider.js"; Dest = "/app/src/services/ocr/cloudOcrProvider.js"; Host = "" },
  @{ Local = "$ROOT\src\services\ocr\ocrMarksUploadService.js"; Remote = "/tmp/ocrMarksUploadService.js"; Dest = "/app/src/services/ocr/ocrMarksUploadService.js"; Host = "" },
  @{ Local = "$ROOT\src\services\ocr\extractionRouter.js"; Remote = "/tmp/extractionRouter.js"; Dest = "/app/src/services/ocr/extractionRouter.js"; Host = "" },
  @{ Local = "$ROOT\deploy\nginx-host-ssl-proxy.conf"; Remote = "/tmp/nginx-host-ssl-proxy.conf"; Dest = ""; Host = "" },
  @{ Local = "$ROOT\scripts\vps-check-dashboard-openai.sh"; Remote = "/tmp/vps-check-dashboard-openai.sh"; Dest = ""; Host = "" }
)

foreach ($f in $files) {
  Write-Host "SCP $($f.Local)"
  scp -i $KEY -o StrictHostKeyChecking=no $f.Local "${VPS}:$($f.Remote)"
}

$dockerCpParts = @()
foreach ($f in $files) {
  if ($f.Dest) { $dockerCpParts += "docker cp $($f.Remote) imis_app:$($f.Dest)" }
  if ($f.Host) { $dockerCpParts += "cp $($f.Remote) $($f.Host)" }
}
$dockerCp = ($dockerCpParts -join "; ")

$remoteCmd = @"
set -eu
$dockerCp
sed -i 's/server 127.0.0.1:5002/server 127.0.0.1:8080/g' /etc/nginx/sites-enabled/themis 2>/dev/null || true
rm -f /etc/nginx/sites-enabled/themis.bak.* 2>/dev/null || true
nginx -t && systemctl reload nginx
if ! grep -q '^OPENAI_API_KEY=' /var/www/imis/.env 2>/dev/null; then
  for f in /var/www/imis/.env.bak /var/www/imis/.env.save /root/.imis.env; do
    if [ -f "$f" ] && grep -q '^OPENAI_API_KEY=sk-' "$f" 2>/dev/null; then
      grep '^OPENAI_API_KEY=' "$f" >> /var/www/imis/.env
      grep -q '^OCR_PROVIDER=' /var/www/imis/.env || echo 'OCR_PROVIDER=openai' >> /var/www/imis/.env
      echo OPENAI_RESTORED_FROM_BACKUP
      break
    fi
  done
fi
docker compose -f /var/www/imis/docker-compose.prod.yml up -d --no-recreate app 2>/dev/null || docker restart imis_app
sleep 14
chmod +x /tmp/vps-check-dashboard-openai.sh
sed -i 's/\r$//' /tmp/vps-check-dashboard-openai.sh
sh /tmp/vps-check-dashboard-openai.sh
"@

ssh -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
Write-Host "DONE v268 - hard refresh dashboard (Ctrl+Shift+R)" -ForegroundColor Green
