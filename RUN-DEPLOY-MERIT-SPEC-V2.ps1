#Requires -Version 5.1
<#
.SYNOPSIS
  Deploy Merit List Spec v2 Phase 1 (calculation + compliance fixes).

.DESCRIPTION
  Implements THE-IMIS Merit List Fix Instructions v2 (Sections 4, 7, 10 partial):
    - Full curriculum denominator for learner % (Section 4.1)
    - Shared meritListCalculationService.js
    - Removed Bottom 10 from group analytics (Section 10.1)
    - Split Attendance vs Marks-Entry completion labels (Sections 3, 4.9)
    - Standardized PL remark lookup (Section 4.8)
    - ST.POS/GD.POS + print filename fixes (v32)

  Password: 1-2 prompts total (archive upload).

.EXAMPLE
  & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\RUN-DEPLOY-MERIT-SPEC-V2.ps1"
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
$RevTag = "683-analytics-v33-spec-v2"

$files = @(
  "src/services/meritListCalculationService.js",
  "src/services/joelOminoLearningAreaGroups.js",
  "src/services/institutionMeritReportService.js",
  "public/js/imis-merit-list-report.js",
  "public/js/imis-merit-grade-analytics.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html"
)

Write-Host ""
Write-Host "=== Merit List Spec v2 Phase 1 deploy ===" -ForegroundColor Cyan
Write-Host "  - Learner % = total / (curriculum LAs x 100) x 100" -ForegroundColor DarkGray
Write-Host "  - Bottom 10 removed from group analytics" -ForegroundColor DarkGray
Write-Host "  - Attendance vs Marks-Entry completion split" -ForegroundColor DarkGray
Write-Host "  - ST.POS / GD.POS + print PDF filename" -ForegroundColor DarkGray
Write-Host "Target: ${RemoteHost}:${RemotePath}" -ForegroundColor DarkGray
Write-Host "Cache bust: $RevTag" -ForegroundColor DarkGray
Write-Host ""

$remoteScript = @(
  "docker cp src/services/meritListCalculationService.js imis_app:/app/src/services/meritListCalculationService.js",
  "docker cp src/services/joelOminoLearningAreaGroups.js imis_app:/app/src/services/joelOminoLearningAreaGroups.js",
  "docker cp src/services/institutionMeritReportService.js imis_app:/app/src/services/institutionMeritReportService.js",
  "docker cp public/js/imis-merit-list-report.js imis_app:/app/public/js/imis-merit-list-report.js",
  "docker cp public/js/imis-merit-grade-analytics.js imis_app:/app/public/js/imis-merit-grade-analytics.js",
  "docker cp public/js/imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js",
  "docker cp public/dashboard.html imis_app:/app/public/dashboard.html",
  "docker exec imis_app chown -R imis:imis /app/public /app/src/services 2>/dev/null || true",
  "echo '--- Verify ---'",
  "docker exec imis_app grep -q 'rev683-analytics-v33-spec-v2' /app/public/js/imis-merit-list-report.js && echo 'OK merit-list-report v33' || echo 'WARN merit-list-report'",
  "docker exec imis_app grep -q 'learnerPctFromGrandTotal' /app/src/services/meritListCalculationService.js && echo 'OK calculation service' || echo 'WARN calculation service'",
  "docker exec imis_app grep -q 'Bottom 10' /app/public/js/imis-merit-grade-analytics.js && echo 'WARN Bottom 10 still present' || echo 'OK Bottom 10 removed'",
  "docker restart imis_app"
) -join " && "

Invoke-ImisArchiveDeploy `
  -RelativePaths $files `
  -RemoteScript $remoteScript `
  -RemoteHost $RemoteHost `
  -RemotePath $RemotePath `
  -ProjectRoot $ProjectRoot `
  -ArchiveName "merit-spec-v2-phase1" `
  -TryMultiplex

Write-Host ""
Write-Host "Done. Hard refresh: Ctrl+Shift+R on dashboard." -ForegroundColor Green
Write-Host ""

if ($Host.Name -eq "ConsoleHost") {
  Read-Host "Press Enter to exit"
}
