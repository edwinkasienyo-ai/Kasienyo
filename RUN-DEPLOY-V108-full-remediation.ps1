#Requires -Version 5.1
[CmdletBinding()]
param(
  [string]$VpsHost = "46.202.135.220",
  [string]$VpsUser = "root",
  [string]$RemotePath = "/var/www/imis",
  [string]$SshKey = "$env:USERPROFILE\.ssh\id_ed25519_imis",
  [switch]$SkipMigration
)

$ErrorActionPreference = "Stop"
$ProjectRoot = $PSScriptRoot
$RemoteHost = "${VpsUser}@${VpsHost}"
$SshOpts = @("-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=25")
$ScpOpts = @("-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=25")
if (Test-Path $SshKey) {
  $ScpOpts += @("-i", $SshKey)
  $SshOpts += @("-i", $SshKey)
}

Write-Host "[v108] Full remediation deploy -> $RemoteHost"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "routes/exam-marking.js",
  "routes/exam-workflow-pipeline.js",
  "routes/dashboard-api.js",
  "src/services/examWorkflowPipelineService.js",
  "src/services/meritListService.js",
  "src/services/institutionMeritReportService.js",
  "src/services/joelOminoExamImportService.js",
  "src/services/joelOminoHeadStartImportService.js",
  "src/config/db.js",
  "src/utils/marksMeanCalculation.js",
  "src/middleware/rateLimitRedis.js",
  "sql/migrations/028_tier1_exam_remediation.sql",
  "sql/migrations/029_exam_integrity_hardening.sql",
  "scripts/tier1-duplicate-orphan-check.js",
  "scripts/tier18-historic-duplicate-scan.js",
  "scripts/test-mean-calculation-rules.js",
  "scripts/test-tier18-double-entry.js",
  "scripts/report-incomplete-marks-backfill.js",
  "scripts/apply-incomplete-on-window-close.js",
  "scripts/test-backup-restore-verify.js",
  "scripts/nightly-exam-reconcile-cron.js",
  "scripts/run-exam-marks-load-test.js",
  "scripts/apply-migration-029.js",
  "public/js/imis-merit-list-report.js",
  "scripts/vps-run-full-remediation.sh",
  "scripts/test-marks-entry-progress.js",
  "scripts/test-merit-g123-active.js",
  "scripts/test-merit-surface-consistency.js",
  "scripts/test-merit-concurrent.js",
  "docs/EXAM_DB_CONNECTION.md"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  if (-not (Test-Path $local)) { throw "Missing file: $local" }
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')"
}

ssh @SshOpts $RemoteHost "sed -i 's/\r$//' ${RemotePath}/scripts/vps-run-full-remediation.sh 2>/dev/null; chmod +x ${RemotePath}/scripts/vps-run-full-remediation.sh ${RemotePath}/scripts/vps-run-tier1-migration.sh 2>/dev/null; true"

if (-not $SkipMigration) {
  Write-Host "Full remediation on VPS (backup + 029 + tests)..."
  ssh @SshOpts $RemoteHost "bash ${RemotePath}/scripts/vps-run-full-remediation.sh"
}
else {
  Write-Host "SkipMigration set - code deploy only."
}

Write-Host "Restart PM2..."
ssh @SshOpts $RemoteHost "cd ${RemotePath}; pm2 restart imis --update-env; grep 723-tier1-v108 public/dashboard.html"

Write-Host "[v108] Done - hard refresh Ctrl+Shift+R"
