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

Write-Host "[v107] Tier 1 remediation deploy -> $RemoteHost"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "routes/exam-marking.js",
  "routes/exam-workflow-pipeline.js",
  "routes/dashboard-api.js",
  "src/services/examWorkflowPipelineService.js",
  "src/services/meritListService.js",
  "src/services/joelOminoExamImportService.js",
  "src/services/joelOminoHeadStartImportService.js",
  "src/config/db.js",
  "sql/migrations/028_tier1_exam_remediation.sql",
  "scripts/tier1-duplicate-orphan-check.js",
  "scripts/vps-run-tier1-migration.sh",
  "docs/EXAM_DB_CONNECTION.md"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  if (-not (Test-Path $local)) { throw "Missing file: $local" }
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')"
}

ssh @SshOpts $RemoteHost "chmod +x ${RemotePath}/scripts/vps-run-tier1-migration.sh"

if (-not $SkipMigration) {
  Write-Host "Pre-check on VPS (before backup/migration)..."
  ssh @SshOpts $RemoteHost "cd ${RemotePath}; node scripts/tier1-duplicate-orphan-check.js"
  Write-Host "Apply Phase 0 backup + migration 028 on VPS..."
  ssh @SshOpts $RemoteHost "bash ${RemotePath}/scripts/vps-run-tier1-migration.sh"
}
else {
  Write-Host "SkipMigration set - code deploy only."
}

Write-Host "Restart PM2..."
ssh @SshOpts $RemoteHost "cd ${RemotePath}; pm2 restart imis --update-env; grep 723-tier1-v107 public/dashboard.html"

Write-Host "[v107] Done - hard refresh Ctrl+Shift+R"
