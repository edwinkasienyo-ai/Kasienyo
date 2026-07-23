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

Write-Host "[v124] UI refine + Docker sync -> $RemoteHost"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-exam-engine-registry.js",
  "public/js/imis-exam-nav.js",
  "public/js/imis-enterprise-modules-restore.js",
  "public/dashboard.js",
  "public/css/imis-amendments-rev489.css",
  "public/css/imis-exam-workflow-gold-rev340.css",
  "public/dashboard.html",
  "public/sw.js"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  if (-not (Test-Path $local)) { throw "Missing file: $local" }
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')"
}

Write-Host "Sync public -> Docker (live site)..."
ssh @SshOpts $RemoteHost "cd ${RemotePath}; bash scripts/sync-public-into-docker-on-vps.sh; docker exec imis_app grep -c 'marksEntryProgressGrades' /app/public/js/imis-exam-workflow-pipeline.js; docker exec imis_app grep 'Marks Entry' /app/public/js/imis-exam-nav.js | head -1; curl -sSk https://www.theimis.com/dashboard.html | grep -o '739-ui-refine-v124' | head -1"

Write-Host "[v124] Done - hard refresh Ctrl+Shift+R (or close tab and reopen dashboard)"
