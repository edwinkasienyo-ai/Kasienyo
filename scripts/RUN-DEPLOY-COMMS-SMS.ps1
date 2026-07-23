#Requires -Version 5.1
<#
.SYNOPSIS
  Deploy IMIS Communication Center + SMS relay (HTTPS phone registration) to VPS.

.USAGE
  .\scripts\RUN-DEPLOY-COMMS-SMS.ps1
  .\scripts\RUN-DEPLOY-COMMS-SMS.ps1 -SkipRelay
#>
param(
  [switch]$SkipRelay
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Key = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VpsHost = "46.202.135.220"
$RemotePath = "/var/www/imis"
$RemoteHost = "root@$VpsHost"
$Root = Split-Path $PSScriptRoot -Parent
$Log = Join-Path $Root "logs\comms-sms-deploy.log"
New-Item -ItemType Directory -Force -Path (Split-Path $Log) | Out-Null

$SshOpts = @("-i", $Key, "-o", "StrictHostKeyChecking=accept-new", "-o", "BatchMode=yes", "-o", "ConnectTimeout=30")

function Log([string]$m) {
  $line = "[$(Get-Date -Format 'HH:mm:ss')] $m"
  Write-Host $line
  Add-Content -Path $Log -Value $line
}

function Invoke-Ssh([string]$cmd, [string]$label) {
  Log $label
  & ssh @SshOpts $RemoteHost $cmd
  if ($LASTEXITCODE -ne 0) { throw "$label failed (exit $LASTEXITCODE)" }
}

function Invoke-Scp([string[]]$locals, [string]$remote, [string]$label) {
  Log $label
  & scp @SshOpts @locals "${RemoteHost}:$remote"
  if ($LASTEXITCODE -ne 0) { throw "$label failed (exit $LASTEXITCODE)" }
}

Log "=== IMIS Communication Center + SMS relay deploy ==="

Invoke-Ssh "mkdir -p '$RemotePath/routes' '$RemotePath/src/services/comms/adapters' '$RemotePath/public/js' '$RemotePath/public/css' '$RemotePath/deploy/sms-relay' '$RemotePath/sql/migrations'" "Ensure remote dirs"

Invoke-Scp @(Join-Path $Root "routes\comms.js") "$RemotePath/routes/" "Upload routes/comms.js"
Invoke-Scp @(Join-Path $Root "src\services\comms\commsRepository.js") "$RemotePath/src/services/comms/" "Upload commsRepository.js"
Invoke-Scp @(Join-Path $Root "src\services\comms\commsService.js") "$RemotePath/src/services/comms/" "Upload commsService.js"
Invoke-Scp @(Join-Path $Root "src\services\comms\commsWorker.js") "$RemotePath/src/services/comms/" "Upload commsWorker.js"
Invoke-Scp @(Join-Path $Root "src\services\comms\commsEncryption.js") "$RemotePath/src/services/comms/" "Upload commsEncryption.js"
Invoke-Scp @(Join-Path $Root "src\services\comms\adapters\androidSmsGatewayRelayAdapter.js") "$RemotePath/src/services/comms/adapters/" "Upload relay adapter"
Invoke-Scp @(Join-Path $Root "public\js\imis-comms-center.js") "$RemotePath/public/js/" "Upload comms JS"
Invoke-Scp @(Join-Path $Root "public\css\imis-comms-center.css") "$RemotePath/public/css/" "Upload comms CSS"
Invoke-Scp @(Join-Path $Root "sql\migrations\025_comms_center_phase1.sql") "$RemotePath/sql/migrations/" "Upload migration 025"
Invoke-Scp @(Join-Path $Root "deploy\setup-sms-relay-vps.sh") "$RemotePath/deploy/" "Upload relay setup script"
Invoke-Scp @(Join-Path $Root "deploy\nginx-sms-relay-location.conf") "$RemotePath/deploy/" "Upload nginx snippet"
Invoke-Scp @(Join-Path $Root "deploy\sms-relay\config.example.yml") "$RemotePath/deploy/sms-relay/" "Upload relay config example"
Invoke-Scp @(Join-Path $Root "SMS-PHONE-SETUP.md") "$RemotePath/" "Upload phone setup guide"

Invoke-Scp @(Join-Path $Root "scripts\run-comms-migration.js") "$RemotePath/scripts/" "Upload migration runner"
Invoke-Scp @(Join-Path $Root "scripts\sync-comms-sms-credentials.js") "$RemotePath/scripts/" "Upload SMS credential sync"

$relayPart = ""
if (-not $SkipRelay) {
  $relayPart = " && bash deploy/setup-sms-relay-vps.sh"
}

$remoteDeploy = "cd /var/www/imis && sed -i 's/\r$//' deploy/setup-sms-relay-vps.sh scripts/run-comms-migration.js && chmod +x deploy/setup-sms-relay-vps.sh && node scripts/run-comms-migration.js && pm2 restart imis && sleep 8${relayPart}"

Invoke-Ssh $remoteDeploy "Run migration + PM2 restart + SMS relay setup"

$verify = 'echo --- relay local ---; curl -sf http://127.0.0.1:8081/health | head -c 300 || echo relay_local_fail; echo; echo --- relay HTTPS ---; curl -sfk https://www.theimis.com/sms-relay/health | head -c 300 || echo relay_https_fail; echo; echo --- comms module ---; test -f /var/www/imis/src/services/comms/adapters/androidSmsGatewayRelayAdapter.js && echo adapter_ok; grep -q rev-comms-center /var/www/imis/routes/comms.js && echo comms_route_ok; echo --- private token ---; cat /opt/sms-relay/private_token 2>/dev/null || echo token_pending'

Invoke-Ssh $verify "Verify deployment"

Log "=== DEPLOY COMPLETE ==="
Log "Phone setup: /var/www/imis/SMS-PHONE-SETUP.md on VPS (also in repo root)"
Log "After phone Online: set COMMS_SMS_API_USER/PASSWORD/DEVICE_ID in .env then pm2 restart imis"
