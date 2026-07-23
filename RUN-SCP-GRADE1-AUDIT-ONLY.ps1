#Requires -Version 5.1
<#
.SYNOPSIS
  Grade 1 audit - minimal upload (~200 KB) with a single VPS password prompt.
  Uses fixed Windows ControlPath (%USERPROFILE%\.ssh\imis-deploy-control.sock).

.EXAMPLE
  .\RUN-SCP-GRADE1-AUDIT-ONLY.ps1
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
Write-Host "Grade 1 audit - minimal upload (~200 KB, no Docker rebuild)"
Write-Host "============================================================"
Write-Host "Target: ${RemoteHost}:${RemotePath}"
Write-Host "You will be prompted for the VPS root password once."
Write-Host ""
Write-Host "After upload, SSH to VPS and run:"
Write-Host "  cd /var/www/imis"
Write-Host "  bash scripts/vps-grade1-audit.sh audit-all"
Write-Host "  bash scripts/vps-grade1-audit.sh restore-all"
Write-Host ""

Test-ImisNativeSsh

try {
  Initialize-ImisSshMultiplex -RemoteHost $RemoteHost

  Invoke-ImisSsh -Label "Creating remote directories..." -RemoteCommand "mkdir -p '$RemotePath/scripts' '$RemotePath/src/services' '$RemotePath/src/utils'"

  Invoke-ImisScp -Label "Uploading grade1 audit scripts..." -LocalPaths @(
    (Join-Path $ProjectRoot "scripts\audit-reconcile-grade1-joel-omino.js"),
    (Join-Path $ProjectRoot "scripts\audit-grade1-marks-joel-omino.js"),
    (Join-Path $ProjectRoot "scripts\regenerate-merit-from-moderation.js"),
    (Join-Path $ProjectRoot "scripts\vps-grade1-audit.sh")
  ) -RemoteTarget "$RemotePath/scripts/"

  Invoke-ImisScp -Label "Uploading examWorkflowPipelineService.js..." -LocalPaths @(
    (Join-Path $ProjectRoot "src\services\examWorkflowPipelineService.js")
  ) -RemoteTarget "$RemotePath/src/services/"

  Invoke-ImisScp -Label "Uploading gradeLabels.js..." -LocalPaths @(
    (Join-Path $ProjectRoot "src\utils\gradeLabels.js")
  ) -RemoteTarget "$RemotePath/src/utils/"

  Write-Host ""
  Write-Host "Fixing line endings, chmod, syncing into imis_app ..."
  $syncCmd = 'cd ''' + $RemotePath + ''' && sed -i ''s/\r$//'' scripts/vps-grade1-audit.sh && chmod +x scripts/vps-grade1-audit.sh && bash scripts/vps-grade1-audit.sh sync-only'
  Invoke-ImisSsh -RemoteCommand $syncCmd

  Write-Host ""
  Write-Host "Upload complete. On VPS run:"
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
