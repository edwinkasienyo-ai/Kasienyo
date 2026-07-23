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

Write-Host "[v91] Timetable print/download - client preview export (no server DOCX API)"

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
ssh @SshOpts $RemoteHost "cd ${RemotePath} && pm2 restart imis --update-env && grep -o '709-tt-client-export-v91' public/dashboard.html"

Write-Host "Done. Hard-refresh dashboard (Ctrl+F5) then test Print and Download on Timetabling Database."
