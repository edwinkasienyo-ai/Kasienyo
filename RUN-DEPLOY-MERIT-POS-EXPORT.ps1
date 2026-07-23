#Requires -Version 5.1
<#
.SYNOPSIS
  Deploy ST.POS / GD.POS + print/PDF filename fixes (2 password prompts max, often 1).

.EXAMPLE
  & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\RUN-DEPLOY-MERIT-POS-EXPORT.ps1"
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
$RevTag = "683-analytics-v32-pos-export"

$files = @(
  "public/js/imis-merit-list-report.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html"
)

Write-Host ""
Write-Host "=== Merit ST.POS / GD.POS + print filename deploy ===" -ForegroundColor Cyan
Write-Host "  ST.POS = stream rank | GD.POS = grade rank (can differ)" -ForegroundColor DarkGray
Write-Host "  Print/Save PDF -> Grade 7 Orange Mini Merit List.pdf" -ForegroundColor DarkGray
Write-Host "Target: ${RemoteHost}:${RemotePath}" -ForegroundColor DarkGray
Write-Host "Password: 1-2 prompts total (not once per file)." -ForegroundColor DarkGray
Write-Host ""

$remoteScript = @(
  "docker cp public/js/imis-merit-list-report.js imis_app:/app/public/js/imis-merit-list-report.js",
  "docker cp public/js/imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js",
  "docker cp public/dashboard.html imis_app:/app/public/dashboard.html",
  "docker exec imis_app chown imis:imis /app/public/js/imis-merit-list-report.js /app/public/js/imis-exam-workflow-pipeline.js /app/public/dashboard.html 2>/dev/null || true",
  "echo '--- Verify ---'",
  "docker exec imis_app grep -q 'rev683-analytics-v32-pos-export' /app/public/js/imis-merit-list-report.js && echo 'OK merit-list-report v32' || echo 'WARN merit-list-report'",
  "docker exec imis_app grep -q 'rev683-analytics-v32-pos-export' /app/public/js/imis-exam-workflow-pipeline.js && echo 'OK pipeline v32' || echo 'WARN pipeline'",
  "docker exec imis_app grep -q '$RevTag' /app/public/dashboard.html && echo 'OK dashboard $RevTag' || echo 'WARN dashboard'"
) -join " && "

Invoke-ImisArchiveDeploy `
  -RelativePaths $files `
  -RemoteScript $remoteScript `
  -RemoteHost $RemoteHost `
  -RemotePath $RemotePath `
  -ProjectRoot $ProjectRoot `
  -ArchiveName "merit-pos-export-patch" `
  -TryMultiplex

Write-Host ""
Write-Host "Done. Hard refresh dashboard: Ctrl+Shift+R" -ForegroundColor Green
Write-Host ""

if ($Host.Name -eq "ConsoleHost") {
  Read-Host "Press Enter to exit"
}
