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

Write-Host "[v129] Inactive batches visible + Photo-3 two-row toolbar -> $RemoteHost (PM2)"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/css/imis-exam-workflow-gold-rev340.css",
  "public/dashboard.html"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  if (-not (Test-Path $local)) { throw "Missing file: $local" }
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')}"
}

ssh @SshOpts $RemoteHost "cd /var/www/imis; pm2 restart imis; sleep 4; grep -c '744-batch-photo3-v129' public/dashboard.html; grep -c 'allManageableBatches' public/js/imis-exam-workflow-pipeline.js; grep -c 'ex-wf-mod-merit-toolbar-photo3' public/js/imis-exam-workflow-pipeline.js; grep -c 'ex-wf-mod-merit-row-photo3--primary' public/css/imis-exam-workflow-gold-rev340.css; grep -c 'ex-wf-mod-process-btn' public/css/imis-exam-workflow-gold-rev340.css; pm2 list | grep imis"

Write-Host "[v129] Done - hard refresh (Ctrl+Shift+R) on https://www.theimis.com"
