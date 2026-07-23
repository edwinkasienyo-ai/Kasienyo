#Requires -Version 5.1
<#
.SYNOPSIS
  Merit list fix - single-archive deploy (no SSH ControlMaster).

.DESCRIPTION
  Builds merit-patch.tar.gz locally, uploads with ONE scp, extracts with ONE ssh
  (two password prompts max; one if ssh-key auth is configured).

.EXAMPLE
  .\RUN-DEPLOY-MERIT-FIX-ONCE.ps1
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
Write-Host "Merit list fix - SINGLE ARCHIVE (no ControlMaster)"
Write-Host "rev659 merit print + PDF download fix"
Write-Host "============================================================"
Write-Host "Target: ${RemoteHost}:${RemotePath}"
Write-Host "Password prompts: up to 2 (one scp + one ssh)."
Write-Host ""
Write-Host "Includes: merit JS/CSS, dashboard.html, dashboard.js, service, sync script."
Write-Host "After upload, hard-refresh dashboard: Ctrl+F5"
Write-Host ""

Invoke-ImisMeritArchiveDeploy -RemoteHost $RemoteHost -RemotePath $RemotePath -ProjectRoot $ProjectRoot

if ($Host.Name -eq "ConsoleHost") {
  Read-Host 'Press Enter to exit'
}
