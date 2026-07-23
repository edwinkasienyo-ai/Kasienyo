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

Write-Host "[v123] UI refine batch 2 -> $RemoteHost"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-enterprise-modules-restore.js",
  "public/dashboard.js",
  "public/css/imis-amendments-rev489.css",
  "public/dashboard.html"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  if (-not (Test-Path $local)) { throw "Missing file: $local" }
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')"
}

Write-Host "Sync public -> Docker (live site)..."
ssh @SshOpts $RemoteHost "cd ${RemotePath}; bash scripts/sync-public-into-docker-on-vps.sh; docker exec imis_app grep -c 'resolvePreferredBatchForUser' /app/public/js/imis-exam-workflow-pipeline.js; curl -sS http://127.0.0.1:8080/dashboard.html | grep -o '738-ui-refine-v123' | head -1"

Write-Host "[v123] Done - hard refresh Ctrl+Shift+R"
