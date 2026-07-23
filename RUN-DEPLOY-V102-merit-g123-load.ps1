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

Write-Host "[v102] Merit G1-3 fix + provisional load fix"

$files = @(
  "public/js/imis-merit-list-report.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html"
)

foreach ($rel in $files) {
  Write-Host "  -> $rel"
  scp @ScpOpts (Join-Path $PSScriptRoot $rel) "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')}"
}

Write-Host "Sync public into Docker..."
ssh @SshOpts $RemoteHost "bash ${RemotePath}/scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true"

Write-Host "Restart app..."
ssh @SshOpts $RemoteHost "cd ${RemotePath}; pm2 restart imis --update-env 2>/dev/null || docker restart imis_app; grep -o '719-merit-g123-fix-v102' public/dashboard.html; grep -o '719-merit-load-g123-v102' public/dashboard.html"

Write-Host "[v102] Done - Ctrl+F5 then open Provisional Merit List"
