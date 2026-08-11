# Deploy v266: marks wizard fixes, OCR register compare, perf service, disk-safe
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VPS = "root@46.202.135.220"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Test-Path $KEY)) { throw "SSH key not found: $KEY" }

$files = @(
  @{ Local = "$ROOT\public\dashboard.html"; Remote = "/tmp/dashboard.html"; Dest = "/app/public/dashboard.html" },
  @{ Local = "$ROOT\public\js\imis-exam-workflow-pipeline.js"; Remote = "/tmp/imis-exam-workflow-pipeline.js"; Dest = "/app/public/js/imis-exam-workflow-pipeline.js" },
  @{ Local = "$ROOT\public\js\imis-marks-entry-wizard.js"; Remote = "/tmp/imis-marks-entry-wizard.js"; Dest = "/app/public/js/imis-marks-entry-wizard.js" },
  @{ Local = "$ROOT\public\js\imis-exam-ocr-upload.js"; Remote = "/tmp/imis-exam-ocr-upload.js"; Dest = "/app/public/js/imis-exam-ocr-upload.js" },
  @{ Local = "$ROOT\public\css\imis-exam-ocr-upload.css"; Remote = "/tmp/imis-exam-ocr-upload.css"; Dest = "/app/public/css/imis-exam-ocr-upload.css" },
  @{ Local = "$ROOT\routes\exam-workflow-pipeline.js"; Remote = "/tmp/exam-workflow-pipeline-routes.js"; Dest = "/app/routes/exam-workflow-pipeline.js" },
  @{ Local = "$ROOT\src\services\examWorkflowPipelineService.js"; Remote = "/tmp/examWorkflowPipelineService.js"; Dest = "/app/src/services/examWorkflowPipelineService.js" },
  @{ Local = "$ROOT\src\services\ocr\ocrMarksUploadService.js"; Remote = "/tmp/ocrMarksUploadService.js"; Dest = "/app/src/services/ocr/ocrMarksUploadService.js" },
  @{ Local = "$ROOT\src\services\ocr\cloudOcrProvider.js"; Remote = "/tmp/cloudOcrProvider.js"; Dest = "/app/src/services/ocr/cloudOcrProvider.js" },
  @{ Local = "$ROOT\src\services\ocr\extractionRouter.js"; Remote = "/tmp/extractionRouter.js"; Dest = "/app/src/services/ocr/extractionRouter.js" },
  @{ Local = "$ROOT\src\services\joelOminoBatchRegistry.js"; Remote = "/tmp/joelOminoBatchRegistry.js"; Dest = "/app/src/services/joelOminoBatchRegistry.js" },
  @{ Local = "$ROOT\scripts\ensure-sel-batch-and-timetable.js"; Remote = "/tmp/ensure-sel-batch-and-timetable.js"; Dest = "/app/scripts/ensure-sel-batch-and-timetable.js" }
)

foreach ($f in $files) {
  Write-Host "SCP $($f.Local)"
  $dest = "$VPS`:$($f.Remote)"
  scp -i $KEY -o StrictHostKeyChecking=no $f.Local $dest
}

$dockerCp = ($files | ForEach-Object { "docker cp $($_.Remote) imis_app:$($_.Dest)" }) -join "; "
$remoteCmd = "$dockerCp; docker restart imis_app; sleep 12; docker exec imis_app grep -o '266-marks-wizard-perf' /app/public/dashboard.html | head -1; docker exec imis_app node scripts/ensure-sel-batch-and-timetable.js 2>&1 | tail -2"
ssh -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
Write-Host "DONE v266" -ForegroundColor Green
