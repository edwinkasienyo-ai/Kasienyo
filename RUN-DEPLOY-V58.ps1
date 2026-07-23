#Requires -Version 5.1
[CmdletBinding()]
param(
  [string]$VpsHost = "46.202.135.220",
  [string]$VpsUser = "root",
  [string]$RemotePath = "/var/www/imis",
  [string]$SshKey = "$env:USERPROFILE\.ssh\id_ed25519_imis"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$ProjectRoot = $PSScriptRoot
Set-Location $ProjectRoot

$RemoteHost = "${VpsUser}@${VpsHost}"
$SshOpts = @("-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=20")
$ScpOpts = @("-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=20")
if (Test-Path $SshKey) {
  $SshOpts += @("-i", $SshKey)
  $ScpOpts += @("-i", $SshKey)
}

function Invoke-DirectSsh {
  param([string]$RemoteCommand, [string]$Label)
  if ($Label) { Write-Host $Label }
  & ssh @SshOpts $RemoteHost $RemoteCommand
  if ($LASTEXITCODE -ne 0) { throw "SSH failed (exit $LASTEXITCODE)" }
}

function Invoke-DirectScp {
  param([string[]]$LocalPaths, [string]$RemoteTarget, [string]$Label)
  if ($Label) { Write-Host $Label }
  foreach ($p in $LocalPaths) {
    if (-not (Test-Path $p)) { throw "Local file not found: $p" }
  }
  & scp @ScpOpts @LocalPaths "${RemoteHost}:$RemoteTarget"
  if ($LASTEXITCODE -ne 0) { throw "SCP failed (exit $LASTEXITCODE)" }
}

Write-Host "============================================================"
Write-Host "[v58] G1 compact + instant merit save + comms SMS fix"
Write-Host "Target: ${RemoteHost}:${RemotePath}"
Write-Host "============================================================"

Invoke-DirectSsh -Label "mkdir..." -RemoteCommand "mkdir -p '$RemotePath/public/js' '$RemotePath/public/css' '$RemotePath/public' '$RemotePath/src/services/comms/adapters' '$RemotePath/routes' '$RemotePath/scripts'"

Invoke-DirectScp -Label "Upload JS..." -LocalPaths @(
  (Join-Path $ProjectRoot "public\js\imis-merit-list-report.js"),
  (Join-Path $ProjectRoot "public\js\imis-exam-workflow-pipeline.js"),
  (Join-Path $ProjectRoot "public\js\imis-comms-center.js")
) -RemoteTarget "$RemotePath/public/js/"

Invoke-DirectScp -Label "Upload CSS..." -LocalPaths @(
  (Join-Path $ProjectRoot "public\css\imis-exam-workflow-gold-rev340.css"),
  (Join-Path $ProjectRoot "public\css\imis-comms-center.css")
) -RemoteTarget "$RemotePath/public/css/"

Invoke-DirectScp -Label "Upload dashboard..." -LocalPaths @(
  (Join-Path $ProjectRoot "public\dashboard.html")
) -RemoteTarget "$RemotePath/public/"

Invoke-DirectScp -Label "Upload server..." -LocalPaths @(
  (Join-Path $ProjectRoot "src\services\joelOminoLearningAreaGroups.js"),
  (Join-Path $ProjectRoot "src\services\institutionMeritReportService.js"),
  (Join-Path $ProjectRoot "src\services\comms\commsRepository.js"),
  (Join-Path $ProjectRoot "src\services\comms\commsService.js"),
  (Join-Path $ProjectRoot "src\services\comms\adapters\androidSmsGatewayRelayAdapter.js"),
  (Join-Path $ProjectRoot "routes\comms.js")
) -RemoteTarget "$RemotePath/src/services/"

Invoke-DirectScp -Label "Upload routes..." -LocalPaths @(
  (Join-Path $ProjectRoot "routes\comms.js")
) -RemoteTarget "$RemotePath/routes/"

Invoke-DirectScp -Label "Upload comms adapter..." -LocalPaths @(
  (Join-Path $ProjectRoot "src\services\comms\adapters\androidSmsGatewayRelayAdapter.js")
) -RemoteTarget "$RemotePath/src/services/comms/adapters/"

Invoke-DirectScp -Label "Upload comms services..." -LocalPaths @(
  (Join-Path $ProjectRoot "src\services\comms\commsRepository.js"),
  (Join-Path $ProjectRoot "src\services\comms\commsService.js")
) -RemoteTarget "$RemotePath/src/services/comms/"

if (Test-Path (Join-Path $ProjectRoot "scripts\vps-configure-sms-phone.sh")) {
  Invoke-DirectScp -Label "Upload SMS config script..." -LocalPaths @(
    (Join-Path $ProjectRoot "scripts\vps-configure-sms-phone.sh"),
    (Join-Path $ProjectRoot "scripts\vps-test-sms-send.py")
  ) -RemoteTarget "$RemotePath/scripts/"
}

$syncCmd = 'cd ''' + $RemotePath + ''' && bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; bash scripts/vps-configure-sms-phone.sh 2>/dev/null; pm2 restart imis; sleep 3; curl -sf http://127.0.0.1:5002/api/comms/health || true'
Invoke-DirectSsh -Label "Sync + SMS config + restart..." -RemoteCommand $syncCmd

Write-Host ""
Write-Host 'Done. Hard-refresh dashboard (Ctrl+F5).'
