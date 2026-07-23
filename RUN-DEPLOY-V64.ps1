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
if (Test-Path $SshKey) { $SshOpts += @("-i", $SshKey); $ScpOpts += @("-i", $SshKey) }

Write-Host "[v64] CSG complete gateway - device sync, dashboard UI, E2E tests"

$mkdirCmd = "$RemotePath/src/services/csg/providers $RemotePath/routes $RemotePath/scripts $RemotePath/public/js"
& ssh @SshOpts $RemoteHost "mkdir -p $mkdirCmd"
if ($LASTEXITCODE -ne 0) { throw "mkdir failed" }

$files = @(
  "src/services/csg/csgRelayDevices.js",
  "src/services/csg/csgDeviceSyncService.js",
  "src/services/csg/csgService.js",
  "src/services/csg/csgRepository.js",
  "routes/central-sms-gateway.js",
  "src/server.js",
  "public/js/imis-comms-center.js",
  "public/dashboard.html",
  "scripts/test-csg-e2e-vps.js",
  "scripts/test-csg-module.js"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  if (-not (Test-Path $local)) { Write-Warning "Skip: $rel"; continue }
  Write-Host "  -> $rel"
  & scp @ScpOpts $local "${RemoteHost}:$RemotePath/$($rel -replace '\\','/')"
  if ($LASTEXITCODE -ne 0) { throw "scp failed: $rel" }
}

$remote = "cd $RemotePath && sed -i 's/\r$//' scripts/test-csg-e2e-vps.js scripts/test-csg-module.js && node scripts/test-csg-module.js && node scripts/test-csg-e2e-vps.js && bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; pm2 restart imis && sleep 10 && curl -skL https://127.0.0.1:5002/api/central-sms-gateway/health | head -c 300; echo"
& ssh @SshOpts $RemoteHost $remote
if ($LASTEXITCODE -ne 0) { throw "remote deploy failed" }

Write-Host "Done. Hard-refresh dashboard -> Communication Center -> SMS Gateway (v8). Use Test SMS button."
