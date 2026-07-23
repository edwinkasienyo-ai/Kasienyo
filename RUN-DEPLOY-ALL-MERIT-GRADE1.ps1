#Requires -Version 5.1
<#
.SYNOPSIS
  Combined merit fix + Grade 1 audit upload with a single VPS password prompt.
  Uses fixed Windows ControlPath (%USERPROFILE%\.ssh\imis-deploy-control.sock).

.EXAMPLE
  .\RUN-DEPLOY-ALL-MERIT-GRADE1.ps1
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

. (Join-Path $ProjectRoot "Imis-SshMultiplex.ps1")

$RemoteHost = "${VpsUser}@${VpsHost}"

Write-Host "============================================================"
Write-Host "Combined deploy - merit fix + Grade 1 audit (~600 KB total)"
Write-Host "============================================================"
Write-Host "Target: ${RemoteHost}:${RemotePath}"
Write-Host "You will be prompted for the VPS root password once."
Write-Host ""

Test-ImisNativeSsh

try {
  Initialize-ImisSshMultiplex -RemoteHost $RemoteHost

  Invoke-ImisSsh -Label "Creating remote directories..." -RemoteCommand "mkdir -p '$RemotePath/public/js' '$RemotePath/public/css' '$RemotePath/public' '$RemotePath/src/services' '$RemotePath/src/utils' '$RemotePath/scripts'"

  Write-Host ""
  Write-Host "--- Merit fix files ---"

  Invoke-ImisScp -Label "Uploading merit JS files..." -LocalPaths @(
    (Join-Path $ProjectRoot "public\js\imis-merit-list-report.js"),
    (Join-Path $ProjectRoot "public\js\imis-exam-workflow-pipeline.js")
  ) -RemoteTarget "$RemotePath/public/js/"

  Invoke-ImisScp -Label "Uploading merit CSS..." -LocalPaths @(
    (Join-Path $ProjectRoot "public\css\imis-merit-list-report.css")
  ) -RemoteTarget "$RemotePath/public/css/"

  Invoke-ImisScp -Label "Uploading dashboard.html..." -LocalPaths @(
    (Join-Path $ProjectRoot "public\dashboard.html")
  ) -RemoteTarget "$RemotePath/public/"

  Invoke-ImisScp -Label "Uploading institutionMeritReportService.js..." -LocalPaths @(
    (Join-Path $ProjectRoot "src\services\institutionMeritReportService.js")
  ) -RemoteTarget "$RemotePath/src/services/"

  Invoke-ImisScp -Label "Uploading sync-public-into-docker-on-vps.sh..." -LocalPaths @(
    (Join-Path $ProjectRoot "scripts\sync-public-into-docker-on-vps.sh")
  ) -RemoteTarget "$RemotePath/scripts/"

  Write-Host ""
  Write-Host "Syncing public files into imis_app container ..."
  $meritSyncCmd = 'cd ''' + $RemotePath + ''' && sed -i ''s/\r$//'' scripts/sync-public-into-docker-on-vps.sh && chmod +x scripts/sync-public-into-docker-on-vps.sh && bash scripts/sync-public-into-docker-on-vps.sh'
  Invoke-ImisSsh -RemoteCommand $meritSyncCmd

  Write-Host ""
  Write-Host "--- Grade 1 audit files ---"

  Invoke-ImisScp -Label "Uploading grade1 audit scripts..." -LocalPaths @(
    (Join-Path $ProjectRoot "scripts\audit-reconcile-grade1-joel-omino.js"),
    (Join-Path $ProjectRoot "scripts\audit-grade1-marks-joel-omino.js"),
    (Join-Path $ProjectRoot "scripts\vps-grade1-audit.sh")
  ) -RemoteTarget "$RemotePath/scripts/"

  Invoke-ImisScp -Label "Uploading examWorkflowPipelineService.js..." -LocalPaths @(
    (Join-Path $ProjectRoot "src\services\examWorkflowPipelineService.js")
  ) -RemoteTarget "$RemotePath/src/services/"

  Invoke-ImisScp -Label "Uploading gradeLabels.js..." -LocalPaths @(
    (Join-Path $ProjectRoot "src\utils\gradeLabels.js")
  ) -RemoteTarget "$RemotePath/src/utils/"

  Write-Host ""
  Write-Host "Fixing line endings, chmod, syncing grade1 audit into imis_app ..."
  $grade1SyncCmd = 'cd ''' + $RemotePath + ''' && sed -i ''s/\r$//'' scripts/vps-grade1-audit.sh && chmod +x scripts/vps-grade1-audit.sh && bash scripts/vps-grade1-audit.sh sync-only'
  Invoke-ImisSsh -RemoteCommand $grade1SyncCmd

  Write-Host ""
  Write-Host "All uploads complete."
  Write-Host "Merit: hard-refresh www.theimis.com/dashboard.html (Ctrl+F5)"
  Write-Host "Grade 1 audit on VPS:"
  Write-Host "  cd /var/www/imis"
  Write-Host "  bash scripts/vps-grade1-audit.sh audit-all"
  Write-Host "  bash scripts/vps-grade1-audit.sh restore-all"
}
finally {
  Close-ImisSshMultiplex
}

if ($Host.Name -eq "ConsoleHost") {
  Read-Host "Press Enter to exit"
}
