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

Write-Host "[v109] Complete remediation deploy -> $RemoteHost"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-merit-list-report.js",
  "public/dashboard.html",
  "public/css/imis-amendments-rev550.css",
  "routes/exam-workflow-pipeline.js",
  "routes/dashboard-api.js",
  "routes/joel-omino-exam.js",
  "src/services/examWorkflowPipelineService.js",
  "src/services/institutionMeritReportService.js",
  "src/services/institutionExamScriptService.js",
  "src/utils/examMarksSpecialCodes.js",
  "scripts/ensure-exam-marks-entry-trail.js",
  "scripts/setup-pm2-exam-cron.sh",
  "scripts/nightly-exam-reconcile-cron.js",
  "scripts/run-exam-marks-load-test.js",
  "scripts/test-tier18-double-entry.js",
  "scripts/test-marks-entry-progress.js",
  "scripts/vps-run-full-remediation.sh",
  "docs/EXAM_DB_CONNECTION.md"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  if (-not (Test-Path $local)) { throw "Missing file: $local" }
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')"
}

ssh @SshOpts $RemoteHost "sed -i 's/\r$//' ${RemotePath}/scripts/vps-run-full-remediation.sh ${RemotePath}/scripts/setup-pm2-exam-cron.sh 2>/dev/null; chmod +x ${RemotePath}/scripts/vps-run-full-remediation.sh ${RemotePath}/scripts/setup-pm2-exam-cron.sh 2>/dev/null; true"

if (-not $SkipMigration) {
  Write-Host "Trail + remediation on VPS..."
  ssh @SshOpts $RemoteHost "cd ${RemotePath}; node scripts/ensure-exam-marks-entry-trail.js; bash scripts/vps-run-full-remediation.sh"
}
else {
  Write-Host "SkipMigration set - code deploy only."
}

Write-Host "PM2 cron + restart..."
ssh @SshOpts $RemoteHost "cd ${RemotePath}; bash scripts/setup-pm2-exam-cron.sh; pm2 restart imis --update-env; grep 725-v109-complete public/dashboard.html"

Write-Host "[v109] Done - hard refresh Ctrl+Shift+R"
