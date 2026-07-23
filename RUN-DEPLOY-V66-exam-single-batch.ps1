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
if (Test-Path $SshKey) { $SshOpts += @("-i", $SshKey); $ScpOpts += @("-i", $SshKey) }

Write-Host "[v66] Manual batch - single batch for selected grades (multi-grade + multi-LA)"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/css/imis-exam-workflow-gold-rev340.css",
  "public/dashboard.html",
  "src/services/examWorkflowPipelineService.js"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  Write-Host "  -> $rel"
  & scp @ScpOpts $local "${RemoteHost}:$RemotePath/$($rel -replace '\\','/')}"
  if ($LASTEXITCODE -ne 0) { throw "scp failed: $rel" }
}

$remote = "cd $RemotePath; bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; pm2 restart imis; sleep 6; echo OK"
& ssh @SshOpts $RemoteHost $remote
Write-Host "Done. Hard-refresh dashboard (Ctrl+Shift+R), then Manual Batch Generation with Selected grades."
