# Deploy v300: Zonal LA analysis + Emergency Marks + Generate Zonal Script (full stack)
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VPS = "root@46.202.135.220"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Test-Path $KEY)) { throw "SSH key not found: $KEY" }

$files = @(
  @{ Local = "$ROOT\src\services\examWorkflowPipelineService.js"; Remote = "/tmp/examWorkflowPipelineService.js"; Dest = "/app/src/services/examWorkflowPipelineService.js" },
  @{ Local = "$ROOT\routes\exam-workflow-pipeline.js"; Remote = "/tmp/exam-workflow-pipeline.js"; Dest = "/app/routes/exam-workflow-pipeline.js" },
  @{ Local = "$ROOT\public\js\imis-exam-engine-registry.js"; Remote = "/tmp/imis-exam-engine-registry.js"; Dest = "/app/public/js/imis-exam-engine-registry.js" },
  @{ Local = "$ROOT\public\js\imis-exam-domain-primary.js"; Remote = "/tmp/imis-exam-domain-primary.js"; Dest = "/app/public/js/imis-exam-domain-primary.js" },
  @{ Local = "$ROOT\public\js\imis-exam-workflow-pipeline.js"; Remote = "/tmp/imis-exam-workflow-pipeline.js"; Dest = "/app/public/js/imis-exam-workflow-pipeline.js" },
  @{ Local = "$ROOT\public\js\imis-exam-workspace-hub.js"; Remote = "/tmp/imis-exam-workspace-hub.js"; Dest = "/app/public/js/imis-exam-workspace-hub.js" },
  @{ Local = "$ROOT\public\js\imis-merit-list-report.js"; Remote = "/tmp/imis-merit-list-report.js"; Dest = "/app/public/js/imis-merit-list-report.js" },
  @{ Local = "$ROOT\public\js\imis-dashboard-asset-rev.js"; Remote = "/tmp/imis-dashboard-asset-rev.js"; Dest = "/app/public/js/imis-dashboard-asset-rev.js" },
  @{ Local = "$ROOT\public\dashboard.html"; Remote = "/tmp/dashboard.html"; Dest = "/app/public/dashboard.html" },
  @{ Local = "$ROOT\scripts\run-moderation-batch.js"; Remote = "/tmp/run-moderation-batch.js"; Dest = "/app/scripts/run-moderation-batch.js" }
)

foreach ($f in $files) {
  Write-Host "SCP $($f.Local)"
  scp -i $KEY -o StrictHostKeyChecking=no $f.Local "${VPS}:$($f.Remote)"
}

$dockerCp = ($files | ForEach-Object { "docker cp $($_.Remote) imis_app:$($_.Dest)" }) -join "; "
$remoteCmd = @"
$dockerCp
docker restart imis_app
sleep 14
docker exec imis_app grep -o '300-zonal-la-analysis-v1' /app/public/dashboard.html | head -1
docker exec imis_app grep -o 'emergency-marks-entry' /app/public/js/imis-exam-engine-registry.js | head -1
docker exec imis_app grep -o 'generate-zonal-script' /app/public/js/imis-exam-engine-registry.js | head -1
docker exec imis_app grep -o 'computeZonalGradeLaAnalysis' /app/public/js/imis-merit-list-report.js | head -1
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 imis_app node scripts/run-moderation-batch.js 56
"@
ssh -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
Write-Host "DONE v300 - hard refresh dashboard (Ctrl+Shift+R)" -ForegroundColor Green
