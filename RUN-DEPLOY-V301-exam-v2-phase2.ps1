# Deploy exam Phase 2 (v2 architecture + merit snapshot) to VPS via PM2 path
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VPS = "root@46.202.135.220"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Test-Path $KEY)) { throw "SSH key not found: $KEY" }

$files = @(
  "$ROOT\src\services\examWorkflowPipelineService.js",
  "$ROOT\routes\exam-workflow-pipeline.js",
  "$ROOT\public\dashboard.html",
  "$ROOT\public\js\imis-exam-workflow-pipeline.js",
  "$ROOT\public\js\exam-v2\exam-workflow-state.js",
  "$ROOT\public\js\exam-v2\exam-batch-loader.js",
  "$ROOT\public\js\exam-v2\exam-marks-entry.js",
  "$ROOT\public\js\exam-v2\exam-merit-moderation.js",
  "$ROOT\public\js\exam-v2\exam-tab-router.js",
  "$ROOT\scripts\test-exam-v2-vps.js"
)

foreach ($f in $files) {
  $name = Split-Path $f -Leaf
  Write-Host "SCP $name"
  scp -i $KEY -o StrictHostKeyChecking=no $f "${VPS}:/tmp/$name"
}

$remote = @'
mkdir -p /var/www/imis/public/js/exam-v2
cp /tmp/examWorkflowPipelineService.js /var/www/imis/src/services/
cp /tmp/exam-workflow-pipeline.js /var/www/imis/routes/
cp /tmp/dashboard.html /var/www/imis/public/
cp /tmp/imis-exam-workflow-pipeline.js /var/www/imis/public/js/
cp /tmp/exam-workflow-state.js /tmp/exam-batch-loader.js /tmp/exam-marks-entry.js /tmp/exam-merit-moderation.js /tmp/exam-tab-router.js /var/www/imis/public/js/exam-v2/
cp /tmp/test-exam-v2-vps.js /var/www/imis/scripts/
pm2 restart imis
sleep 8
cd /var/www/imis && node scripts/test-exam-v2-vps.js 56 3
'@

ssh -i $KEY -o StrictHostKeyChecking=no $VPS $remote
Write-Host "DONE - hard refresh dashboard (Ctrl+Shift+R)" -ForegroundColor Green
