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
$SshOpts = @("-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=20")
$ScpOpts = @("-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=20")
if (Test-Path $SshKey) { $SshOpts += @("-i", $SshKey); $ScpOpts += @("-i", $SshKey) }

Write-Host "[v61] Fix welcome SMS via Africa's Talking + return OTP on login when delivery fails"

& scp @ScpOpts "$ProjectRoot\src\app.js" "${RemoteHost}:$RemotePath/src/"
& scp @ScpOpts "$ProjectRoot\public\main.js" "${RemoteHost}:$RemotePath/public/"
& scp @ScpOpts "$ProjectRoot\public\index.html" "${RemoteHost}:$RemotePath/public/"
& scp @ScpOpts "$ProjectRoot\public\dashboard.js" "${RemoteHost}:$RemotePath/public/"

$cmd = 'cd ''' + $RemotePath + ''' && bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; pm2 restart imis --update-env 2>/dev/null || pm2 restart imis'
& ssh @SshOpts $RemoteHost $cmd
Write-Host "Done. Register a test user and hard-refresh login (Ctrl+Shift+R)."
