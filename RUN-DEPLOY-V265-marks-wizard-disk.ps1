# Deploy v265: marks entry wizard, ET-SEL batch fix, OCR email, disk audit scripts
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VPS = "root@46.202.135.220"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Test-Path $KEY)) { throw "SSH key not found: $KEY" }

$files = @(
  @{ Local = "$ROOT\public\js\imis-marks-entry-wizard.js"; Remote = "/tmp/imis-marks-entry-wizard.js"; Dest = "/app/public/js/imis-marks-entry-wizard.js" },
  @{ Local = "$ROOT\public\js\imis-exam-workflow-pipeline.js"; Remote = "/tmp/imis-exam-workflow-pipeline.js"; Dest = "/app/public/js/imis-exam-workflow-pipeline.js" },
  @{ Local = "$ROOT\public\js\imis-exam-ocr-upload.js"; Remote = "/tmp/imis-exam-ocr-upload.js"; Dest = "/app/public/js/imis-exam-ocr-upload.js" },
  @{ Local = "$ROOT\public\dashboard.html"; Remote = "/tmp/dashboard.html"; Dest = "/app/public/dashboard.html" },
  @{ Local = "$ROOT\public\css\imis-exam-ocr-upload.css"; Remote = "/tmp/imis-exam-ocr-upload.css"; Dest = "/app/public/css/imis-exam-ocr-upload.css" },
  @{ Local = "$ROOT\routes\exam-workflow-pipeline.js"; Remote = "/tmp/exam-workflow-pipeline-routes.js"; Dest = "/app/routes/exam-workflow-pipeline.js" },
  @{ Local = "$ROOT\src\services\joelOminoBatchRegistry.js"; Remote = "/tmp/joelOminoBatchRegistry.js"; Dest = "/app/src/services/joelOminoBatchRegistry.js" },
  @{ Local = "$ROOT\src\services\ocr\ocrMarksUploadService.js"; Remote = "/tmp/ocrMarksUploadService.js"; Dest = "/app/src/services/ocr/ocrMarksUploadService.js" },
  @{ Local = "$ROOT\scripts\ensure-sel-batch-and-timetable.js"; Remote = "/tmp/ensure-sel-batch-and-timetable.js"; Dest = "/app/scripts/ensure-sel-batch-and-timetable.js" },
  @{ Local = "$ROOT\scripts\utils\purgeImportSourceFile.js"; Remote = "/tmp/purgeImportSourceFile.js"; Dest = "/app/scripts/utils/purgeImportSourceFile.js" },
  @{ Local = "$ROOT\scripts\vps-disk-audit.sh"; Remote = "/tmp/vps-disk-audit.sh"; Dest = "/app/scripts/vps-disk-audit.sh" },
  @{ Local = "$ROOT\scripts\backup-retention-cron.sh"; Remote = "/tmp/backup-retention-cron.sh"; Dest = "/app/scripts/backup-retention-cron.sh" }
)

foreach ($f in $files) {
  Write-Host "SCP $($f.Local) -> $($f.Remote)"
  scp -i $KEY -o StrictHostKeyChecking=no $f.Local "${VPS}:$($f.Remote)"
}

$dockerCp = ($files | ForEach-Object { "docker cp $($_.Remote) imis_app:$($_.Dest)" }) -join "; "
$remoteCmd = @"
$dockerCp;
docker restart imis_app;
sleep 10;
sed -i 's/\r$//' /app/scripts/vps-disk-audit.sh /app/scripts/backup-retention-cron.sh 2>/dev/null || true;
chmod +x /app/scripts/vps-disk-audit.sh /app/scripts/backup-retention-cron.sh 2>/dev/null || true;
docker exec imis_app node scripts/ensure-sel-batch-and-timetable.js 2>&1 | tail -5;
docker exec imis_app grep -o '265-marks-entry-wizard' /app/public/dashboard.html | head -1;
"@

ssh -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd

Write-Host "DONE - v265 deployed. Run disk audit: ssh ... 'bash /app/scripts/vps-disk-audit.sh'" -ForegroundColor Green
