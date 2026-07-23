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

Write-Host "[v130] Register letterhead + toolbar layout -> $RemoteHost (PM2)"

$files = @(
  "public/js/imis-institution-letterhead.js",
  "public/css/imis-exam-workflow-gold-rev340.css",
  "public/dashboard.html",
  "public/dashboard.js",
  "src/app.js"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  if (-not (Test-Path $local)) { throw "Missing file: $local" }
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')}"
}

ssh @SshOpts $RemoteHost "cd /var/www/imis; pm2 restart imis; sleep 4; grep -c '745-register-toolbar-v130' public/dashboard.html; grep -c 'register-header-meta' src/app.js; grep -c 'width: auto !important' public/css/imis-exam-workflow-gold-rev340.css; grep -c 'buildAdmissionRegisterScopedDocumentTitle' public/dashboard.js; pm2 list | grep imis"

Write-Host "[v130] Done - hard refresh (Ctrl+Shift+R)"
