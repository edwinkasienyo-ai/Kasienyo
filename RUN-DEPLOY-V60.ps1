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

Write-Host "[v60] Unified Communication Center - instant SMS queue, announcements, events"

& scp @ScpOpts "$ProjectRoot\public\js\imis-comms-center.js" "${RemoteHost}:$RemotePath/public/js/"
& scp @ScpOpts "$ProjectRoot\public\css\imis-comms-center.css" "${RemoteHost}:$RemotePath/public/css/"
& scp @ScpOpts "$ProjectRoot\public\dashboard.html" "${RemoteHost}:$RemotePath/public/"
& scp @ScpOpts "$ProjectRoot\public\dashboard.js" "${RemoteHost}:$RemotePath/public/"
& scp @ScpOpts "$ProjectRoot\routes\comms.js" "${RemoteHost}:$RemotePath/routes/"
& scp @ScpOpts "$ProjectRoot\src\services\comms\commsService.js" "${RemoteHost}:$RemotePath/src/services/comms/"
& scp @ScpOpts "$ProjectRoot\src\services\comms\commsRepository.js" "${RemoteHost}:$RemotePath/src/services/comms/"

$cmd = 'cd ''' + $RemotePath + ''' && bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; pm2 restart imis --update-env 2>/dev/null || pm2 restart imis'
& ssh @SshOpts $RemoteHost $cmd
Write-Host "Done. Hard-refresh dashboard (Ctrl+Shift+R) and retry Send SMS."
