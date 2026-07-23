#Requires -Version 5.1
[CmdletBinding()]
param(
  [string]$VpsHost = "46.202.135.220",
  [string]$VpsUser = "root",
  [string]$RemotePath = "/var/www/imis",
  [string]$SshKey = "$env:USERPROFILE\.ssh\id_ed25519_imis",
  [switch]$DockerSync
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

Write-Host "[v127] Learners Register print/PDF fix -> $RemoteHost (PM2)"

$files = @(
  "public/js/imis-institution-letterhead.js",
  "public/dashboard.js",
  "public/dashboard.html",
  "src/services/exportService.js",
  "src/app.js"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  if (-not (Test-Path $local)) { throw "Missing file: $local" }
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')}"
}

$remoteCmd = "cd ${RemotePath}; pm2 restart imis; sleep 3; pm2 status imis | head -5; grep -c 'imis-letterhead--modest' public/js/imis-institution-letterhead.js; grep -c 'ADMISSION_REGISTER_FOOTER_RESERVE' src/services/exportService.js"
if ($DockerSync) {
  $remoteCmd += "; bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true"
}
ssh @SshOpts $RemoteHost $remoteCmd

Write-Host "[v127] Done - hard refresh Ctrl+Shift+R on dashboard"
