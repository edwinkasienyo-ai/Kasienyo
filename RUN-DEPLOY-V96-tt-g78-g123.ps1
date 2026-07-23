#Requires -Version 5.1
[CmdletBinding()]
param(
  [string]$VpsHost = "46.202.135.220",
  [string]$VpsUser = "root",
  [string]$RemotePath = "/var/www/imis",
  [string]$SshKey = "$env:USERPROFILE\.ssh\id_ed25519_imis"
)

$ErrorActionPreference = "Stop"
$RemoteHost = "${VpsUser}@${VpsHost}"
$SshOpts = @("-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=25")
$ScpOpts = @("-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=25")
if (Test-Path $SshKey) { $ScpOpts += @("-i", $SshKey); $SshOpts += @("-i", $SshKey) }

Write-Host "[v96] G78 INT SCI + G123 times + G1/G2 invigilators merge"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "scripts/data/joel-omino-endterm2-timetable-slots.js",
  "scripts/ensure-sel-batch-and-timetable.js"
)

foreach ($rel in $files) {
  Write-Host "  -> $rel"
  scp @ScpOpts (Join-Path $PSScriptRoot $rel) "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')"
}

Write-Host "Merge-update timetable (preserve invigilators)..."
ssh @SshOpts $RemoteHost "cd ${RemotePath}; node scripts/ensure-sel-batch-and-timetable.js"

Write-Host "Restart PM2..."
ssh @SshOpts $RemoteHost "cd ${RemotePath}; pm2 restart imis --update-env; grep -o '714-tt-g78-g123-v96' public/dashboard.html"

Write-Host "[v96] Done - Ctrl+F5 then View/Download"
