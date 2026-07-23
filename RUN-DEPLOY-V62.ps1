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

Write-Host "[v62] Restore login email OTP + welcome email/SMS on registration"

& scp @ScpOpts "$ProjectRoot\src\app.js" "${RemoteHost}:$RemotePath/src/"
& scp @ScpOpts "$ProjectRoot\public\main.js" "${RemoteHost}:$RemotePath/public/"
& scp @ScpOpts "$ProjectRoot\public\index.html" "${RemoteHost}:$RemotePath/public/"
& scp @ScpOpts "$ProjectRoot\scripts\vps-enable-login-otp-email.sh" "${RemoteHost}:$RemotePath/scripts/"

$cmd = 'cd ''' + $RemotePath + ''' && bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; sed -i ''s/\r$//'' scripts/vps-enable-login-otp-email.sh; bash scripts/vps-enable-login-otp-email.sh'
& ssh @SshOpts $RemoteHost $cmd
Write-Host "Done. Hard-refresh login page (Ctrl+Shift+R). Email OTP is back."
