# Deploy v299: Generate Zonal Script sidebar + cache-bust rev 299-zonal-deploy-v1
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VPS = "root@46.202.135.220"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Test-Path $KEY)) { throw "SSH key not found: $KEY" }

$files = @(
  @{ Local = "$ROOT\public\js\imis-exam-engine-registry.js"; Remote = "/tmp/imis-exam-engine-registry.js"; Dest = "/app/public/js/imis-exam-engine-registry.js" },
  @{ Local = "$ROOT\public\js\imis-exam-domain-primary.js"; Remote = "/tmp/imis-exam-domain-primary.js"; Dest = "/app/public/js/imis-exam-domain-primary.js" },
  @{ Local = "$ROOT\public\js\imis-exam-workflow-pipeline.js"; Remote = "/tmp/imis-exam-workflow-pipeline.js"; Dest = "/app/public/js/imis-exam-workflow-pipeline.js" },
  @{ Local = "$ROOT\public\js\imis-exam-workspace-hub.js"; Remote = "/tmp/imis-exam-workspace-hub.js"; Dest = "/app/public/js/imis-exam-workspace-hub.js" },
  @{ Local = "$ROOT\public\js\imis-merit-list-report.js"; Remote = "/tmp/imis-merit-list-report.js"; Dest = "/app/public/js/imis-merit-list-report.js" },
  @{ Local = "$ROOT\public\js\imis-dashboard-asset-rev.js"; Remote = "/tmp/imis-dashboard-asset-rev.js"; Dest = "/app/public/js/imis-dashboard-asset-rev.js" },
  @{ Local = "$ROOT\public\dashboard.html"; Remote = "/tmp/dashboard.html"; Dest = "/app/public/dashboard.html" }
)

foreach ($f in $files) {
  Write-Host "SCP $($f.Local) -> $($f.Remote)"
  scp -i $KEY -o StrictHostKeyChecking=no $f.Local "${VPS}:$($f.Remote)"
}

$dockerCp = ($files | ForEach-Object { "docker cp $($_.Remote) imis_app:$($_.Dest)" }) -join "; "
$remoteCmd = "$dockerCp; docker restart imis_app; sleep 12; docker exec imis_app grep -o '299-zonal-deploy-v1' /app/public/dashboard.html | head -3"
ssh -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
Write-Host "DONE v299-zonal-deploy-v1 - hard refresh dashboard (Ctrl+Shift+R)" -ForegroundColor Green
