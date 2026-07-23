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

Write-Host "[SMS fix v59] Worker LIMIT + outbox actions + live online status"

& scp @ScpOpts "$ProjectRoot\public\js\imis-comms-center.js" "${RemoteHost}:$RemotePath/public/js/"
& scp @ScpOpts "$ProjectRoot\public\css\imis-comms-center.css" "${RemoteHost}:$RemotePath/public/css/"
& scp @ScpOpts "$ProjectRoot\public\dashboard.html" "${RemoteHost}:$RemotePath/public/"
& scp @ScpOpts "$ProjectRoot\routes\comms.js" "${RemoteHost}:$RemotePath/routes/"
& scp @ScpOpts "$ProjectRoot\src\services\comms\commsRepository.js" "${RemoteHost}:$RemotePath/src/services/comms/"
& scp @ScpOpts "$ProjectRoot\src\services\comms\commsService.js" "${RemoteHost}:$RemotePath/src/services/comms/"
& scp @ScpOpts "$ProjectRoot\src\services\comms\commsWorker.js" "${RemoteHost}:$RemotePath/src/services/comms/"
& scp @ScpOpts "$ProjectRoot\src\services\comms\adapters\androidSmsGatewayRelayAdapter.js" "${RemoteHost}:$RemotePath/src/services/comms/adapters/"
& scp @ScpOpts "$ProjectRoot\scripts\vps-configure-sms-phone.sh" "${RemoteHost}:$RemotePath/scripts/"

$cmd = 'cd ''' + $RemotePath + ''' && bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; sed -i ''s/\r$//'' scripts/vps-configure-sms-phone.sh; bash scripts/vps-configure-sms-phone.sh'
& ssh @SshOpts $RemoteHost $cmd
Write-Host "Done. Ctrl+F5, grant SMS permission on phone, Test SMS."
