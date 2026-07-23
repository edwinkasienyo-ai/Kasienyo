#Requires -Version 5.1
<#
.SYNOPSIS
  Merit list fix - minimal upload (~400 KB).

.DESCRIPTION
  Tries SSH ControlMaster first. On Windows multiplex failure (getsockname / Not a socket),
  automatically falls back to single-archive deploy (RUN-DEPLOY-MERIT-FIX-ONCE method).

.EXAMPLE
  .\RUN-DEPLOY-MERIT-FIX.ps1
  .\RUN-DEPLOY-MERIT-FIX.ps1 -ArchiveOnly
#>
[CmdletBinding()]
param(
  [string]$VpsHost = "46.202.135.220",
  [string]$VpsUser = "root",
  [string]$RemotePath = "/var/www/imis",
  [switch]$ArchiveOnly
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ProjectRoot = $PSScriptRoot
Set-Location $ProjectRoot

. (Join-Path $ProjectRoot "Imis-SshMultiplex.ps1")

$RemoteHost = "${VpsUser}@${VpsHost}"

Write-Host "============================================================"
Write-Host "Merit list fix - minimal upload (~400 KB, no full archive)"
Write-Host 'Teachers register + B&W print + signatures cache bust v635'
Write-Host "============================================================"
Write-Host "Target: ${RemoteHost}:${RemotePath}"
Write-Host ""

function Invoke-MeritArchiveFallback {
  param([string]$Reason)

  Write-Host ""
  Write-Host "============================================================"
  Write-Host "Falling back to single-archive deploy (no ControlMaster)"
  if ($Reason) {
    Write-Host "Reason: $Reason"
  }
  Write-Host "Or run directly: .\RUN-DEPLOY-MERIT-FIX-ONCE.ps1"
  Write-Host "============================================================"
  Write-Host ""
  Invoke-ImisMeritArchiveDeploy -RemoteHost $RemoteHost -RemotePath $RemotePath -ProjectRoot $ProjectRoot
}

if ($ArchiveOnly) {
  Invoke-MeritArchiveFallback -Reason "ArchiveOnly switch set."
  if ($Host.Name -eq "ConsoleHost") {
    Read-Host "Press Enter to exit"
  }
  return
}

Test-ImisNativeSsh

$useArchive = $false
$archiveReason = ""

try {
  Initialize-ImisSshMultiplex -RemoteHost $RemoteHost
}
catch {
  $useArchive = $true
  $archiveReason = $_.Exception.Message
}

if ($useArchive -or $script:ImisControlMasterBroken) {
  Invoke-MeritArchiveFallback -Reason $archiveReason
  if ($Host.Name -eq "ConsoleHost") {
    Read-Host "Press Enter to exit"
  }
  return
}

Write-Host "ControlMaster OK — uploading files (single password session)."
Write-Host "After upload, hard-refresh dashboard: Ctrl+F5"
Write-Host ""

try {
  Invoke-ImisSsh -Label "Creating remote directories..." -RemoteCommand "mkdir -p '$RemotePath/public/js' '$RemotePath/public/css' '$RemotePath/public' '$RemotePath/src/services' '$RemotePath/src' '$RemotePath/routes' '$RemotePath/scripts'"

  Invoke-ImisScp -Label "Uploading merit JS files..." -LocalPaths @(
    (Join-Path $ProjectRoot "public\js\imis-merit-list-report.js"),
    (Join-Path $ProjectRoot "public\js\imis-exam-workflow-pipeline.js")
  ) -RemoteTarget "$RemotePath/public/js/"

  Invoke-ImisScp -Label "Uploading merit CSS..." -LocalPaths @(
    (Join-Path $ProjectRoot "public\css\imis-merit-list-report.css")
  ) -RemoteTarget "$RemotePath/public/css/"

  Invoke-ImisScp -Label "Uploading dashboard.html + dashboard.js..." -LocalPaths @(
    (Join-Path $ProjectRoot "public\dashboard.html"),
    (Join-Path $ProjectRoot "public\dashboard.js")
  ) -RemoteTarget "$RemotePath/public/"

  Invoke-ImisScp -Label "Uploading app.js..." -LocalPaths @(
    (Join-Path $ProjectRoot "src\app.js")
  ) -RemoteTarget "$RemotePath/src/"

  Invoke-ImisScp -Label "Uploading exam-workflow routes..." -LocalPaths @(
    (Join-Path $ProjectRoot "routes\exam-workflow-pipeline.js")
  ) -RemoteTarget "$RemotePath/routes/"

  Invoke-ImisScp -Label "Uploading services..." -LocalPaths @(
    (Join-Path $ProjectRoot "src\services\examWorkflowPipelineService.js"),
    (Join-Path $ProjectRoot "src\services\institutionMeritReportService.js"),
    (Join-Path $ProjectRoot "src\services\meritReportPdfService.js")
  ) -RemoteTarget "$RemotePath/src/services/"

  Invoke-ImisScp -Label "Uploading VPS sync scripts..." -LocalPaths @(
    (Join-Path $ProjectRoot "scripts\sync-public-into-docker-on-vps.sh"),
    (Join-Path $ProjectRoot "scripts\vps-sync-merit-exclude-api-on-vps.sh")
  ) -RemoteTarget "$RemotePath/scripts/"

  Write-Host ""
  Write-Host "Syncing into imis_app + restarting (exclude-learner API) ..."
  $syncCmd = 'cd ''' + $RemotePath + ''' && sed -i ''s/\r$//'' scripts/sync-public-into-docker-on-vps.sh scripts/vps-sync-merit-exclude-api-on-vps.sh && chmod +x scripts/sync-public-into-docker-on-vps.sh scripts/vps-sync-merit-exclude-api-on-vps.sh && bash scripts/vps-sync-merit-exclude-api-on-vps.sh'
  Invoke-ImisSsh -RemoteCommand $syncCmd

  Write-Host ""
  Write-Host "Done. Open www.theimis.com/dashboard.html and press Ctrl+F5."
}
catch {
  $msg = $_.Exception.Message
  if ($msg -match 'getsockname failed|Not a socket|ControlMaster') {
    Close-ImisSshMultiplex
    Invoke-MeritArchiveFallback -Reason $msg
  }
  else {
    throw
  }
}
finally {
  Close-ImisSshMultiplex
}

if ($Host.Name -eq "ConsoleHost") {
  Read-Host "Press Enter to exit"
}
