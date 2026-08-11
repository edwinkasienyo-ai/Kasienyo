# Deploy v297: moderation/merit perf + provisional inline edit sync
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VPS = "root@46.202.135.220"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Test-Path $KEY)) { throw "SSH key not found: $KEY" }

$files = @(
  @{ Local = "$ROOT\src\services\examWorkflowPipelineService.js"; Remote = "/tmp/examWorkflowPipelineService.js"; Dest = "/app/src/services/examWorkflowPipelineService.js" },
  @{ Local = "$ROOT\public\js\imis-exam-workflow-pipeline.js"; Remote = "/tmp/imis-exam-workflow-pipeline.js"; Dest = "/app/public/js/imis-exam-workflow-pipeline.js" },
  @{ Local = "$ROOT\public\js\imis-dashboard-asset-rev.js"; Remote = "/tmp/imis-dashboard-asset-rev.js"; Dest = "/app/public/js/imis-dashboard-asset-rev.js" },
  @{ Local = "$ROOT\public\dashboard.html"; Remote = "/tmp/dashboard.html"; Dest = "/app/public/dashboard.html" }
)

foreach ($f in $files) {
  Write-Host "SCP $($f.Local) -> $($f.Remote)"
  scp -i $KEY -o StrictHostKeyChecking=no $f.Local "${VPS}:$($f.Remote)"
}

$dockerCp = ($files | ForEach-Object { "docker cp $($_.Remote) imis_app:$($_.Dest)" }) -join "; "
$remoteCmd = "$dockerCp; docker restart imis_app; sleep 10; docker exec imis_app grep -o '297-mod-merit-perf' /app/public/dashboard.html | head -1"
ssh -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
Write-Host "DONE v297-mod-merit-perf - hard refresh dashboard (Ctrl+Shift+R)" -ForegroundColor Green
