# Deploy exam perf stabilization (v263) to VPS
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VPS = "root@46.202.135.220"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Test-Path $KEY)) { throw "SSH key not found: $KEY" }

$files = @(
  @{ Local = "$ROOT\src\services\examWorkflowPipelineService.js"; Remote = "/tmp/examWorkflowPipelineService.js"; Dest = "/app/src/services/examWorkflowPipelineService.js" },
  @{ Local = "$ROOT\public\js\imis-exam-workflow-pipeline.js"; Remote = "/tmp/imis-exam-workflow-pipeline.js"; Dest = "/app/public/js/imis-exam-workflow-pipeline.js" },
  @{ Local = "$ROOT\public\dashboard.html"; Remote = "/tmp/dashboard.html"; Dest = "/app/public/dashboard.html" },
  @{ Local = "$ROOT\scripts\vps-exam-health-audit.js"; Remote = "/tmp/vps-exam-health-audit.js"; Dest = "/app/scripts/vps-exam-health-audit.js" },
  @{ Local = "$ROOT\scripts\vps-exam-safe-cleanup.js"; Remote = "/tmp/vps-exam-safe-cleanup.js"; Dest = "/app/scripts/vps-exam-safe-cleanup.js" }
)

foreach ($f in $files) {
  Write-Host "SCP $($f.Local) -> $($f.Remote)"
  scp -i $KEY -o StrictHostKeyChecking=no $f.Local "${VPS}:$($f.Remote)"
}

$dockerCp = ($files | ForEach-Object { "docker cp $($_.Remote) imis_app:$($_.Dest)" }) -join "; "
ssh -i $KEY -o StrictHostKeyChecking=no $VPS "$dockerCp; docker restart imis_app; sleep 8; docker exec imis_app node scripts/vps-exam-safe-cleanup.js --dry-run --inst=3"

Write-Host "DONE - verify dashboard.html contains 263-exam-perf-stabilize" -ForegroundColor Green
