#Requires -Version 5.1
<#
.SYNOPSIS
  Fast deploy — Grade 1 merit compact 4-column layout (v57). No moderation reprocess.
#>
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
$SshOpts = @("-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=15")
$ScpOpts = @("-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=15")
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
Write-Host "[v57] Grade 1 compact merit - ENG/KSL, KIS/KSL, MATHS, ILA"
Write-Host "Target: ${RemoteHost}:${RemotePath}"
Write-Host "============================================================"

Invoke-DirectSsh -Label "Creating remote dirs..." -RemoteCommand "mkdir -p '$RemotePath/public/js' '$RemotePath/public' '$RemotePath/src/services' '$RemotePath/scripts'"

Invoke-DirectScp -Label "Upload JS..." -LocalPaths @(
  (Join-Path $ProjectRoot "public\js\imis-merit-list-report.js"),
  (Join-Path $ProjectRoot "public\js\imis-exam-workflow-pipeline.js")
) -RemoteTarget "$RemotePath/public/js/"

Invoke-DirectScp -Label "Upload dashboard..." -LocalPaths @(
  (Join-Path $ProjectRoot "public\dashboard.html")
) -RemoteTarget "$RemotePath/public/"

Invoke-DirectScp -Label "Upload server services..." -LocalPaths @(
  (Join-Path $ProjectRoot "src\services\joelOminoLearningAreaGroups.js"),
  (Join-Path $ProjectRoot "src\services\institutionMeritReportService.js")
) -RemoteTarget "$RemotePath/src/services/"

Write-Host ""
Write-Host "Syncing public into container..."
$syncCmd = 'cd ''' + $RemotePath + ''' && sed -i ''s/\r$//'' scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; chmod +x scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; pm2 restart imis; sleep 2; curl -sf http://127.0.0.1:5002/health || true'
Invoke-DirectSsh -Label "Sync + pm2 restart..." -RemoteCommand $syncCmd

Write-Host ""
Write-Host 'Done. Hard-refresh dashboard (Ctrl+F5) and re-download Grade 1 merit PDF.'
