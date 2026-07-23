#Requires -Version 5.1
<#
.SYNOPSIS
  Deploy Merit List Spec v2 Phase 2 FULL (Sections 1-8, 10).

.DESCRIPTION
  Implements THE-IMIS Merit List Fix Instructions v2 through Phase 2:
    - Unified MeritListService.generate() for all surfaces
    - QR verification + serial records (Section 1)
    - IP / System Status capture (Section 2)
    - Enrollment columns + attendance/marks completion split (Sections 3, 4.9)
    - Cascade supersede on mark edit (Section 6)
    - Gender analytics populate/suppress (Section 7.3)
    - Title builder + server HTML parity (Sections 8)
    - Removed named lowest performer cards (Section 10)

  Password: 1-2 prompts total (archive upload).

.EXAMPLE
  & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\RUN-DEPLOY-MERIT-SPEC-V2-FULL.ps1"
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
$RevTag = "683-analytics-v34-spec-v2-full"

$files = @(
  "src/app.js",
  "src/services/meritListCalculationService.js",
  "src/services/meritListService.js",
  "src/services/meritReportTitleService.js",
  "src/services/meritDocumentSerialService.js",
  "src/services/institutionMeritReportService.js",
  "src/services/meritReportHtmlRenderer.js",
  "src/services/joelOminoLearningAreaGroups.js",
  "src/services/examWorkflowPipelineService.js",
  "routes/merit-verify.js",
  "routes/exam-workflow-pipeline.js",
  "routes/exam-result-database.js",
  "public/verify-merit.html",
  "public/js/imis-merit-list-report.js",
  "public/js/imis-merit-grade-analytics.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "sql/migrations/024_merit_document_serials.sql"
)

Write-Host ""
Write-Host "=== Merit List Spec v2 Phase 2 FULL deploy ===" -ForegroundColor Cyan
Write-Host "  - MeritListService + QR serial verification" -ForegroundColor DarkGray
Write-Host "  - Enrollment columns + completion split" -ForegroundColor DarkGray
Write-Host "  - Mark-edit cascade + serial supersede" -ForegroundColor DarkGray
Write-Host "  - Gender analytics + server HTML parity" -ForegroundColor DarkGray
Write-Host "Target: ${RemoteHost}:${RemotePath}" -ForegroundColor DarkGray
Write-Host "Cache bust: $RevTag" -ForegroundColor DarkGray
Write-Host ""

$remoteScript = @(
  "docker cp src/app.js imis_app:/app/src/app.js",
  "docker cp src/services/meritListCalculationService.js imis_app:/app/src/services/meritListCalculationService.js",
  "docker cp src/services/meritListService.js imis_app:/app/src/services/meritListService.js",
  "docker cp src/services/meritReportTitleService.js imis_app:/app/src/services/meritReportTitleService.js",
  "docker cp src/services/meritDocumentSerialService.js imis_app:/app/src/services/meritDocumentSerialService.js",
  "docker cp src/services/institutionMeritReportService.js imis_app:/app/src/services/institutionMeritReportService.js",
  "docker cp src/services/meritReportHtmlRenderer.js imis_app:/app/src/services/meritReportHtmlRenderer.js",
  "docker cp src/services/joelOminoLearningAreaGroups.js imis_app:/app/src/services/joelOminoLearningAreaGroups.js",
  "docker cp src/services/examWorkflowPipelineService.js imis_app:/app/src/services/examWorkflowPipelineService.js",
  "docker cp routes/merit-verify.js imis_app:/app/routes/merit-verify.js",
  "docker cp routes/exam-workflow-pipeline.js imis_app:/app/routes/exam-workflow-pipeline.js",
  "docker cp routes/exam-result-database.js imis_app:/app/routes/exam-result-database.js",
  "docker cp public/verify-merit.html imis_app:/app/public/verify-merit.html",
  "docker cp public/js/imis-merit-list-report.js imis_app:/app/public/js/imis-merit-list-report.js",
  "docker cp public/js/imis-merit-grade-analytics.js imis_app:/app/public/js/imis-merit-grade-analytics.js",
  "docker cp public/js/imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js",
  "docker cp public/dashboard.html imis_app:/app/public/dashboard.html",
  "docker cp sql/migrations/024_merit_document_serials.sql imis_app:/app/sql/migrations/024_merit_document_serials.sql",
  "docker exec imis_app chown -R imis:imis /app/public /app/src /app/routes 2>/dev/null || true",
  "echo '--- Verify ---'",
  "docker exec imis_app grep -q 'rev683-analytics-v34-spec-v2-full' /app/public/js/imis-merit-list-report.js && echo 'OK merit-list-report v34' || echo 'WARN merit-list-report'",
  "docker exec imis_app grep -q 'mountMeritVerifyRoutes' /app/src/app.js && echo 'OK verify routes mounted' || echo 'WARN verify routes'",
  "docker exec imis_app grep -q 'generateMeritList' /app/routes/exam-workflow-pipeline.js && echo 'OK unified merit service' || echo 'WARN merit service'",
  "docker exec imis_app grep -q 'NOMINAL ROLL' /app/src/services/meritReportHtmlRenderer.js && echo 'OK enrollment columns' || echo 'WARN enrollment columns'",
  "docker exec imis_app grep -q 'Highest Boy' /app/public/js/imis-merit-grade-analytics.js && echo 'WARN Highest Boy still present' || echo 'OK named lowest cards removed'",
  "docker restart imis_app"
) -join " && "

Invoke-ImisArchiveDeploy `
  -RelativePaths $files `
  -RemoteScript $remoteScript `
  -RemoteHost $RemoteHost `
  -RemotePath $RemotePath `
  -ProjectRoot $ProjectRoot `
  -ArchiveName "merit-spec-v2-phase2-full" `
  -TryMultiplex

Write-Host ""
Write-Host "Done. Hard refresh: Ctrl+Shift+R on dashboard." -ForegroundColor Green
Write-Host "Verify QR: print any merit list, scan code -> https://theimis.com/verify/{serial}" -ForegroundColor Green
Write-Host ""

if ($Host.Name -eq "ConsoleHost") {
  Read-Host "Press Enter to exit"
}
