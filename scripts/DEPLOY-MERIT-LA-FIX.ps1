# Deploy merit-list learning-area matching fix to VPS
# Usage: .\scripts\DEPLOY-MERIT-LA-FIX.ps1
#
# After deploy: regenerate merit list in Exam Workflow (Moderation -> Generate Merit List)

$ErrorActionPreference = "Stop"
$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = Split-Path $PSScriptRoot -Parent
$SshKey = Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"

$scpArgs = @("-o", "StrictHostKeyChecking=accept-new")
$sshArgs = @("-o", "StrictHostKeyChecking=accept-new")
if (Test-Path $SshKey) {
  $scpArgs += @("-i", $SshKey)
  $sshArgs += @("-i", $SshKey)
  Write-Host "Using SSH key: $SshKey"
} else {
  Write-Warning "SSH key not found at $SshKey - using default SSH identity."
}

$files = @(
  "src\services\joelOminoLearningAreaGroups.js",
  "src\services\institutionMeritReportService.js",
  "src\services\examWorkflowPipelineService.js"
)

foreach ($f in $files) {
  $local = Join-Path $Root $f
  if (-not (Test-Path $local)) {
    Write-Error "Missing local file: $local"
    exit 1
  }
  $remotePath = "$RemoteBase/" + ($f -replace '\\', '/')
  Write-Host "Uploading $f -> root@${VpsHost}:$remotePath"
  & scp @scpArgs $local "root@${VpsHost}:${remotePath}"
  if ($LASTEXITCODE -ne 0) { exit 1 }
}

Write-Host ""
Write-Host "Restarting imis via pm2 on VPS..."
$remoteCmd = @'
bash -lc 'set -e; cd /var/www/imis; if command -v pm2 >/dev/null 2>&1; then pm2 restart imis || pm2 restart all; pm2 status imis 2>/dev/null || pm2 status; else echo pm2-not-found-trying-docker; docker restart imis_app 2>/dev/null || docker compose -f docker-compose.prod.yml restart app; fi; echo Merit-LA-fix-deployed-regenerate-merit-list'
'@
& ssh @sshArgs "root@${VpsHost}" $remoteCmd
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host ""
Write-Host "SUCCESS: Merit learning-area fix deployed to $VpsHost"
Write-Host "Next step: open Exam Workflow -> Moderation -> Generate Merit List for each batch with X marks."
