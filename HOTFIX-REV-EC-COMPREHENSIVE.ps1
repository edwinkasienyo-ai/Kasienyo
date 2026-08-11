# IMIS deploy - package to .tgz, SCP archive + apply script, SSH run apply.
# Password twice (unless SSH key is set up).
#
# Usage:
#   cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
#   .\HOTFIX-REV-EC-COMPREHENSIVE.ps1

$ErrorActionPreference = "Stop"
$VpsHost = "46.202.135.220"
$Root = $PSScriptRoot

$files = @(
  "src/app.js",
  "src/services/otpService.js",
  "src/services/purgeAllDemoDataService.js",
  "src/services/imisModuleRegistry.js",
  "src/services/enterpriseCommunicationService.js",
  "src/services/examWorkflowPipelineService.js",
  "src/services/moduleSuspensionService.js",
  "src/services/marksEntrySuspensionService.js",
  "src/services/emailTemplateService.js",
  "src/services/examRecordProtection.js",
  "src/services/analytics/formativeAnalytics.js",
  "src/services/analytics/summativeAnalytics.js",
  "routes/enterprise-communication.js",
  "routes/assessment-intelligence.js",
  "routes/module-suspension.js",
  "routes/imis-module-gap.js",
  "jobs/nightlyExamArchive.js",
  "scripts/safe-disk-cleanup.ps1",
  "scripts/vps-apply-rev-ec.sh",
  "scripts/apply-migration-033.js",
  "scripts/restore-john2026-joel-omino.js",
  "scripts/verify-aic-phase1-vps.js",
  "scripts/vps-apply-triggers-033.sh",
  "scripts/test-otp-email-vps.js",
  "scripts/vps-finish-all.sh",
  "public/dashboard.js",
  "public/dashboard.html",
  "public/main.js",
  "public/js/imis-exam-engine-registry.js",
  "public/js/imis-exam-engine.js",
  "public/js/imis-exam-nav.js",
  "routes/exam-workflow-pipeline.js",
  "public/js/exam-v2/exam-workflow-state.js",
  "public/js/exam-v2/exam-batch-loader.js",
  "public/js/exam-v2/exam-marks-entry.js",
  "public/js/exam-v2/exam-merit-moderation.js",
  "public/js/exam-v2/exam-tab-router.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "scripts/test-exam-v2-vps.js",
  "scripts/audit-exam-indexes-vps.js",
  "public/js/imis-enterprise-modules-restore.js",
  "public/js/imis-enterprise-communication.js",
  "public/js/imis-assessment-intelligence-centre.js",
  "public/js/imis-module-suspension.js",
  "public/js/imis-sidebar-rev521.js",
  "public/js/imis-phase1-shell.js",
  "public/js/dashboard-v2-catalog.js",
  "public/css/imis-enterprise-communication.css",
  "public/css/imis-assessment-intelligence-centre.css",
  "sql/migrations/031_enterprise_communications.sql",
  "sql/migrations/032_formative_assessments.sql",
  "sql/migrations/033_exam_record_protection.sql"
)

$present = @()
foreach ($f in $files) {
  $win = Join-Path $Root ($f -replace '/', '\')
  if (Test-Path -LiteralPath $win) { $present += $f }
  else { Write-Warning "Skip missing $f" }
}
if ($present.Count -lt 1) { Write-Error "No deploy files found."; exit 1 }

$stamp = Get-Date -Format "yyyyMMddHHmmss"
$tarName = "imis-deploy-rev-ec-$stamp.tgz"
$tarLocal = Join-Path $env:TEMP $tarName
$tarRemote = "/tmp/$tarName"
$applyLocal = Join-Path $Root "scripts\vps-apply-rev-ec.sh"
$applyRemote = "/tmp/vps-apply-rev-ec.sh"

if (-not (Test-Path -LiteralPath $applyLocal)) {
  Write-Error "Missing scripts\vps-apply-rev-ec.sh"
  exit 1
}

if (Test-Path -LiteralPath $tarLocal) { Remove-Item -LiteralPath $tarLocal -Force }

Write-Host "Packaging $($present.Count) files..."
Push-Location -LiteralPath $Root
try {
  & tar.exe -czf $tarLocal @present
  if ($LASTEXITCODE -ne 0) { throw "tar failed" }
} finally {
  Pop-Location
}

Write-Host "Upload archive + apply script (password 1 of 2)..."
& scp.exe -o StrictHostKeyChecking=accept-new $tarLocal $applyLocal "root@${VpsHost}:/tmp/"
if ($LASTEXITCODE -ne 0) { throw "SCP failed" }

Write-Host "Apply on VPS (password 2 of 2)..."
$remoteCmd = 'sed -i ''s/\r$//'' /tmp/vps-apply-rev-ec.sh; bash /tmp/vps-apply-rev-ec.sh ' + $tarRemote
& ssh.exe -o StrictHostKeyChecking=accept-new "root@${VpsHost}" $remoteCmd
if ($LASTEXITCODE -ne 0) {
  Write-Warning "Remote apply returned exit code $LASTEXITCODE. Check output above."
}

Remove-Item -LiteralPath $tarLocal -Force -ErrorAction SilentlyContinue
Write-Host "DEPLOY OK. Hard-refresh dashboard with Ctrl+Shift+R"
