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

Write-Host "[v94] Uniform 3-column matrix + per-grade full pages"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-merit-list-report.js",
  "public/dashboard.html"
)

foreach ($rel in $files) {
  Write-Host "  -> $rel"
  scp @ScpOpts (Join-Path $PSScriptRoot $rel) "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')"
}

Write-Host "Restart PM2..."
ssh @SshOpts $RemoteHost "cd ${RemotePath}; pm2 restart imis --update-env; grep -o '712-tt-grade-pages-v94' public/dashboard.html"

Write-Host "[v94] Done - Ctrl+F5 then Download timetable PDF"
