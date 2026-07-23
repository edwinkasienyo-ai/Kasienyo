#Requires -Version 5.1
<#
.SYNOPSIS
  Merit list fix - no SSH multiplex (password prompt per ssh/scp call).

.DESCRIPTION
  Fallback when ControlMaster fails on Windows. Set up ssh-key auth to avoid repeated
  password prompts: ssh-copy-id root@46.202.135.220

.EXAMPLE
  .\RUN-DEPLOY-MERIT-FIX-SIMPLE.ps1
#>
[CmdletBinding()]
param(
  [string]$VpsHost = "46.202.135.220",
  [string]$VpsUser = "root",
  [string]$RemotePath = "/var/www/imis"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ProjectRoot = $PSScriptRoot
Set-Location $ProjectRoot

$RemoteHost = "${VpsUser}@${VpsHost}"
$SshOpts = @("-o", "StrictHostKeyChecking=accept-new")

function Invoke-DirectSsh {
  param(
    [string]$RemoteCommand,
    [string]$Label
  )

  if ($Label) {
    Write-Host $Label
  }

  & ssh @SshOpts $RemoteHost $RemoteCommand
  if ($LASTEXITCODE -ne 0) {
    throw "SSH failed (exit $LASTEXITCODE)"
  }
}

function Invoke-DirectScp {
  param(
    [string[]]$LocalPaths,
    [string]$RemoteTarget,
    [string]$Label
  )

  if ($Label) {
    Write-Host $Label
  }

  foreach ($localPath in $LocalPaths) {
    if (-not (Test-Path $localPath)) {
      throw "Local file not found: $localPath"
    }
  }

  & scp @SshOpts @LocalPaths "${RemoteHost}:$RemoteTarget"
  if ($LASTEXITCODE -ne 0) {
    throw "SCP failed (exit $LASTEXITCODE)"
  }
}

Write-Host "============================================================"
Write-Host "Merit list fix - NO multiplex (password per ssh/scp step)"
Write-Host 'Teachers register + B&W print + signatures cache bust v635'
Write-Host "============================================================"
Write-Host "Target: ${RemoteHost}:${RemotePath}"
Write-Host ""
Write-Host "Tip: configure ssh-key auth to skip repeated password prompts."
Write-Host "After upload, hard-refresh dashboard: Ctrl+F5"
Write-Host ""

foreach ($cmd in @("ssh", "scp")) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    throw "$cmd is required but not found in PATH."
  }
}

Invoke-DirectSsh -Label "Creating remote directories..." -RemoteCommand "mkdir -p '$RemotePath/public/js' '$RemotePath/public/css' '$RemotePath/public' '$RemotePath/src/services' '$RemotePath/scripts'"

Invoke-DirectScp -Label "Uploading merit JS files..." -LocalPaths @(
  (Join-Path $ProjectRoot "public\js\imis-merit-list-report.js"),
  (Join-Path $ProjectRoot "public\js\imis-exam-workflow-pipeline.js")
) -RemoteTarget "$RemotePath/public/js/"

Invoke-DirectScp -Label "Uploading merit CSS..." -LocalPaths @(
  (Join-Path $ProjectRoot "public\css\imis-merit-list-report.css")
) -RemoteTarget "$RemotePath/public/css/"

Invoke-DirectScp -Label "Uploading dashboard.html..." -LocalPaths @(
  (Join-Path $ProjectRoot "public\dashboard.html")
) -RemoteTarget "$RemotePath/public/"

Invoke-DirectScp -Label "Uploading institutionMeritReportService.js..." -LocalPaths @(
  (Join-Path $ProjectRoot "src\services\institutionMeritReportService.js")
) -RemoteTarget "$RemotePath/src/services/"

Invoke-DirectScp -Label "Uploading sync-public-into-docker-on-vps.sh..." -LocalPaths @(
  (Join-Path $ProjectRoot "scripts\sync-public-into-docker-on-vps.sh")
) -RemoteTarget "$RemotePath/scripts/"

Write-Host ""
Write-Host "Syncing public files into imis_app container ..."
$syncCmd = 'cd ''' + $RemotePath + ''' && sed -i ''s/\r$//'' scripts/sync-public-into-docker-on-vps.sh && chmod +x scripts/sync-public-into-docker-on-vps.sh && bash scripts/sync-public-into-docker-on-vps.sh'
Invoke-DirectSsh -RemoteCommand $syncCmd

Write-Host ""
Write-Host "Done. Open www.theimis.com/dashboard.html and press Ctrl+F5."

if ($Host.Name -eq "ConsoleHost") {
  Read-Host "Press Enter to exit"
}
