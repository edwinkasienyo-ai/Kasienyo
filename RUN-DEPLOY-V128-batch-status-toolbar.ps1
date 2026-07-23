#Requires -Version 5.1
[CmdletBinding()]
param(
  [string]$VpsHost = "46.202.135.220",
  [string]$VpsUser = "root",
  [string]$RemotePath = "/var/www/imis",
  [string]$SshKey = "$env:USERPROFILE\.ssh\id_ed25519_imis"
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

Write-Host "[v128] Batch status API + toolbar no-scroll -> $RemoteHost (PM2)"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/css/imis-exam-workflow-gold-rev340.css",
  "public/dashboard.html",
  "routes/exam-workflow-pipeline.js",
  "src/services/examWorkflowPipelineService.js",
  "src/services/examPhaseTablesService.js",
  "src/app.js",
  "sql/migrations/028_exam_batch_inactive_status.sql"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  if (-not (Test-Path $local)) { throw "Missing file: $local" }
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')}"
}

ssh @SshOpts $RemoteHost "cd ${RemotePath}; pm2 restart imis; sleep 4; grep -c 'batches/:id/activate' routes/exam-workflow-pipeline.js; grep -c 'batchStatusHandler' src/app.js; grep -c 'flex-wrap: wrap' public/css/imis-exam-workflow-gold-rev340.css | head -1"

Write-Host "[v128] Done - Ctrl+Shift+R"
