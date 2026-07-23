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

Write-Host "[v126] Batch Status + Photo3 toolbar + backend -> $RemoteHost"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-exam-engine-registry.js",
  "public/js/imis-exam-engine.js",
  "public/js/imis-exam-nav.js",
  "public/css/imis-exam-workflow-gold-rev340.css",
  "public/dashboard.html",
  "routes/exam-workflow-pipeline.js",
  "src/services/examWorkflowPipelineService.js",
  "src/services/examPhaseTablesService.js",
  "sql/migrations/028_exam_batch_inactive_status.sql"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  if (-not (Test-Path $local)) { throw "Missing file: $local" }
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')}"
}

Write-Host "Restart app + sync public -> Docker..."
$remoteCmd = "cd ${RemotePath}; docker compose restart imis_app 2>/dev/null || docker restart imis_app; sleep 4; bash scripts/sync-public-into-docker-on-vps.sh; docker exec imis_app grep -c 'renderBatchStatus' /app/public/js/imis-exam-workflow-pipeline.js; docker exec imis_app grep -c 'ex-wf-mod-merit-row-photo3' /app/public/css/imis-exam-workflow-gold-rev340.css; curl -sSk https://www.theimis.com/dashboard.html | grep -o '741-batch-status-v126' | head -1"
ssh @SshOpts $RemoteHost $remoteCmd

Write-Host "[v126] Done - hard refresh Ctrl+Shift+R"
