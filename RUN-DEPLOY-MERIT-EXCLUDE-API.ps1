#Requires -Version 5.1
<#
.SYNOPSIS
  Deploy merit-list exclude/include API fix to production VPS.

.DESCRIPTION
  Uploads app.js, exam-workflow routes, examWorkflowPipelineService, and merit UI.
  Restarts imis_app so POST .../merit-list/:batchId/exclude-learner stops returning 404.

.EXAMPLE
  & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\RUN-DEPLOY-MERIT-EXCLUDE-API.ps1"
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

Write-Host ""
Write-Host "=== Merit exclude/include API deploy ===" -ForegroundColor Cyan
Write-Host "Fixes: POST /api/exam-engine/workflow/merit-list/:id/exclude-learner (404)" -ForegroundColor DarkGray
Write-Host "Target: ${RemoteHost}:${RemotePath}" -ForegroundColor DarkGray
Write-Host "Password prompts: up to 2 (scp + ssh)." -ForegroundColor DarkGray
Write-Host ""

Invoke-ImisMeritArchiveDeploy -RemoteHost $RemoteHost -RemotePath $RemotePath -ProjectRoot $ProjectRoot

Write-Host ""
Write-Host "After deploy: Ctrl+Shift+R on dashboard, then retry Remove from merit list." -ForegroundColor Green

if ($Host.Name -eq "ConsoleHost") {
  Read-Host "Press Enter to exit"
}
