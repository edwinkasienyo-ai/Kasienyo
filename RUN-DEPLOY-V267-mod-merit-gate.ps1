# Deploy v267: moderation/merit batch gate + marks repair
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VPS = "root@46.202.135.220"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path

$files = @(
  @{ Local = "$ROOT\public\dashboard.html"; Remote = "/tmp/dashboard.html"; Dest = "/app/public/dashboard.html" },
  @{ Local = "$ROOT\public\js\imis-exam-workflow-pipeline.js"; Remote = "/tmp/imis-exam-workflow-pipeline.js"; Dest = "/app/public/js/imis-exam-workflow-pipeline.js" },
  @{ Local = "$ROOT\public\css\imis-exam-ocr-upload.css"; Remote = "/tmp/imis-exam-ocr-upload.css"; Dest = "/app/public/css/imis-exam-ocr-upload.css" },
  @{ Local = "$ROOT\scripts\repair-joel-moderation-batch.js"; Remote = "/tmp/repair-joel-moderation-batch.js"; Dest = "/app/scripts/repair-joel-moderation-batch.js" }
)

foreach ($f in $files) {
  $dest = "$VPS`:$($f.Remote)"
  scp -i $KEY -o StrictHostKeyChecking=no $f.Local $dest
}

$dockerCp = ($files | ForEach-Object { "docker cp $($_.Remote) imis_app:$($_.Dest)" }) -join "; "
$remoteCmd = "$dockerCp; docker restart imis_app; sleep 12; docker exec imis_app grep -o '267-mod-merit-batch-gate' /app/public/dashboard.html | head -1; docker exec imis_app node scripts/repair-joel-moderation-batch.js 2>&1 | tail -8; df -h / | tail -1"
ssh -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
Write-Host "DONE v267" -ForegroundColor Green
