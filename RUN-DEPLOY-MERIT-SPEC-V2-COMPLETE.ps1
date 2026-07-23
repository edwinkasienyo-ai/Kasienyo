#Requires -Version 5.1
<#
.SYNOPSIS
  Deploy Merit List Spec v2 COMPLETE to www.theimis.com (uses SSH key, no password).

.EXAMPLE
  & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\RUN-DEPLOY-MERIT-SPEC-V2-COMPLETE.ps1"
#>
[CmdletBinding()]
param(
  [string]$VpsHost = "46.202.135.220",
  [string]$VpsUser = "root",
  [string]$RemotePath = "/var/www/imis",
  [string]$SshKey = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ProjectRoot = $PSScriptRoot
Set-Location $ProjectRoot

if (-not $SshKey) {
  $SshKey = Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"
}
if (-not (Test-Path -LiteralPath $SshKey)) {
  throw "SSH key not found: $SshKey"
}

$RemoteHost = "${VpsUser}@${VpsHost}"
$SshBase = @("-i", $SshKey, "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=20")

$files = @(
  "src/app.js",
  "src/services/meritListCalculationService.js",
  "src/services/meritListService.js",
  "src/services/meritReportTitleService.js",
  "src/services/meritDocumentSerialService.js",
  "src/services/meritAnalysisEnhancementsService.js",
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
  "public/js/imis-exam-engine-registry.js",
  "public/js/imis-exam-nav.js",
  "public/css/imis-exam-workflow-gold-rev340.css",
  "public/css/imis-merit-grade-analytics.css",
  "public/css/imis-merit-list-report.css",
  "public/dashboard.html",
  "sql/migrations/024_merit_document_serials.sql",
  "scripts/sync-public-into-docker-on-vps.sh",
  "scripts/vps-deploy-merit-spec-v2-complete.sh",
  "scripts/vps-audit-merit-v2.sh",
  "scripts/test-merit-surface-consistency.js",
  "scripts/archive-sstre-marks-recovery.js",
  "scripts/fix-joel-batch-names-sstre.js",
  "scripts/refresh-joel-merit-cache.js"
)

Write-Host ""
Write-Host "=== Merit Spec v2 COMPLETE -> www.theimis.com ===" -ForegroundColor Cyan
Write-Host "  Key: $SshKey" -ForegroundColor DarkGray
Write-Host "  Target: ${RemoteHost}:${RemotePath}" -ForegroundColor DarkGray
Write-Host ""

$ArchiveLocal = Join-Path $env:TEMP "merit-spec-v2-complete.tar.gz"
$RemoteArchive = "/tmp/merit-spec-v2-complete.tar.gz"

if (Test-Path -LiteralPath $ArchiveLocal) {
  Remove-Item -LiteralPath $ArchiveLocal -Force
}

Write-Host "Building archive ($($files.Count) files) ..."
$tarArgs = @("-czf", $ArchiveLocal)
foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot ($rel -replace "/", [IO.Path]::DirectorySeparatorChar)
  if (-not (Test-Path -LiteralPath $local)) { throw "Missing: $local" }
  $tarArgs += $rel
}
& tar @tarArgs
if ($LASTEXITCODE -ne 0) { throw "tar failed" }
Write-Host "Archive: $([math]::Round((Get-Item $ArchiveLocal).Length / 1KB, 1)) KB"

Write-Host "Uploading ..."
& scp @SshBase $ArchiveLocal "${RemoteHost}:$RemoteArchive"
if ($LASTEXITCODE -ne 0) { throw "SCP failed" }

Write-Host "Extract + deploy on VPS ..."
$remoteCmd = @(
  "set -e",
  "cd '$RemotePath'",
  "tar -xzf '$RemoteArchive'",
  "rm -f '$RemoteArchive'",
  "sed -i 's/\r$//' scripts/vps-deploy-merit-spec-v2-complete.sh scripts/vps-audit-merit-v2.sh scripts/sync-public-into-docker-on-vps.sh",
  "chmod +x scripts/vps-deploy-merit-spec-v2-complete.sh scripts/vps-audit-merit-v2.sh scripts/sync-public-into-docker-on-vps.sh",
  "bash scripts/vps-deploy-merit-spec-v2-complete.sh",
  "echo '--- Post-deploy audit ---'",
  "bash scripts/vps-audit-merit-v2.sh"
) -join " && "

& ssh @SshBase $RemoteHost $remoteCmd
if ($LASTEXITCODE -ne 0) { throw "Remote deploy failed" }

Remove-Item -LiteralPath $ArchiveLocal -Force -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "Deploy complete. Hard refresh: Ctrl+Shift+R on www.theimis.com/dashboard.html" -ForegroundColor Green
Write-Host ""
