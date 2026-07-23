#Requires -Version 5.1
<#
.SYNOPSIS
  Fix Grade 1 Violet/Orange composite marks (2 password prompts max, often 1).

.EXAMPLE
  & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\RUN-FIX-GRADE1-VIOLET-ORANGE.ps1"
  & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\RUN-FIX-GRADE1-VIOLET-ORANGE.ps1" -DryRun
#>
[CmdletBinding()]
param(
  [string]$Batch = "26-27-02-MT-ALL-001",
  [switch]$DryRun,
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
$dryFlag = if ($DryRun) { " --dry-run" } else { "" }

$files = @(
  "src/services/joelOminoLearningAreaGroups.js",
  "public/js/imis-merit-list-report.js",
  "scripts/fix-grade1-violet-orange-composite-joel.js",
  "scripts/reconcile-csv-marks-joel.js",
  "public/dashboard.html"
)

Write-Host ""
Write-Host "=== Grade 1 Violet/Orange composite marks fix ===" -ForegroundColor Cyan
Write-Host "Batch: $Batch | DryRun: $DryRun" -ForegroundColor DarkGray
Write-Host "Password: 1-2 prompts total (not once per file)." -ForegroundColor DarkGray
Write-Host ""

$remoteScript = @(
  "docker cp src/services/joelOminoLearningAreaGroups.js imis_app:/app/src/services/joelOminoLearningAreaGroups.js",
  "docker cp public/js/imis-merit-list-report.js imis_app:/app/public/js/imis-merit-list-report.js",
  "docker cp public/dashboard.html imis_app:/app/public/dashboard.html",
  "docker cp scripts/fix-grade1-violet-orange-composite-joel.js imis_app:/app/scripts/fix-grade1-violet-orange-composite-joel.js",
  "docker cp scripts/reconcile-csv-marks-joel.js imis_app:/app/scripts/reconcile-csv-marks-joel.js",
  "docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 imis_app node scripts/fix-grade1-violet-orange-composite-joel.js --batch '$Batch'$dryFlag"
) -join " && "

if (-not $DryRun) {
  $remoteScript += " && docker restart imis_app"
}

Invoke-ImisArchiveDeploy `
  -RelativePaths $files `
  -RemoteScript $remoteScript `
  -RemoteHost $RemoteHost `
  -RemotePath $RemotePath `
  -ProjectRoot $ProjectRoot `
  -ArchiveName "grade1-violet-orange-patch" `
  -TryMultiplex

Write-Host ""
Write-Host "Done. Hard refresh dashboard: Ctrl+Shift+R" -ForegroundColor Green
Write-Host ""

if ($Host.Name -eq "ConsoleHost") {
  Read-Host "Press Enter to exit"
}
