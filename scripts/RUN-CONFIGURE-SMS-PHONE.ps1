#Requires -Version 5.1
<#
.SYNOPSIS
  Configure IMIS SMS credentials on VPS (after phone shows Online in SMS Gateway app).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\RUN-CONFIGURE-SMS-PHONE.ps1
#>
param(
  [string]$ApiUser = "HXCATV",
  [string]$ApiPassword = "mvgf6hyw9vtvpd",
  [string]$DeviceId = "amdRrzmvnfZIVJzHMr3ff"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Key = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VpsHost = "46.202.135.220"
$RemotePath = "/var/www/imis"
$RemoteHost = "root@$VpsHost"
$Root = Split-Path $PSScriptRoot -Parent
$SshOpts = @("-i", $Key, "-o", "StrictHostKeyChecking=accept-new", "-o", "BatchMode=yes", "-o", "ConnectTimeout=30")

function Log([string]$m) { Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $m" }

Log "=== Configure IMIS SMS credentials on VPS ==="

& scp @SshOpts `
  (Join-Path $Root "src\services\comms\commsRepository.js") `
  "${RemoteHost}:${RemotePath}/src/services/comms/"
if ($LASTEXITCODE -ne 0) { throw "Upload commsRepository.js failed" }

& scp @SshOpts `
  (Join-Path $Root "scripts\sync-comms-sms-credentials.js") `
  (Join-Path $Root "scripts\vps-test-sms-send.py") `
  (Join-Path $Root "scripts\vps-configure-sms-phone.sh") `
  "${RemoteHost}:${RemotePath}/scripts/"
if ($LASTEXITCODE -ne 0) { throw "Upload sync/test scripts failed" }

Log "Updating .env, syncing provider, restarting PM2..."
& ssh @SshOpts $RemoteHost "sed -i 's/\r$//' ${RemotePath}/scripts/vps-configure-sms-phone.sh && chmod +x ${RemotePath}/scripts/vps-configure-sms-phone.sh && bash ${RemotePath}/scripts/vps-configure-sms-phone.sh"
if ($LASTEXITCODE -ne 0) { throw "Remote configure failed" }

Log "=== SMS credentials configured ==="
Log "In IMIS: Communication Center -> Providers -> Ping, then Test SMS."
