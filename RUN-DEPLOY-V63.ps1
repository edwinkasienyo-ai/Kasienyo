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

Write-Host "[v63] Central SMS Gateway - Phases A-D"

# Create all remote dirs in one shot (Split-Path on Windows breaks Unix paths).
$mkdirCmd = @(
  "$RemotePath/src/services/csg/providers",
  "$RemotePath/routes",
  "$RemotePath/scripts",
  "$RemotePath/sql/migrations",
  "$RemotePath/docs"
) -join " "
& ssh @SshOpts $RemoteHost "mkdir -p $mkdirCmd"
if ($LASTEXITCODE -ne 0) { throw "Remote mkdir failed (exit $LASTEXITCODE)" }

$files = @(
  "sql/migrations/026_central_sms_gateway.sql",
  "scripts/run-csg-migration.js",
  "scripts/test-csg-module.js",
  "src/services/csg/smsProviderInterface.js",
  "src/services/csg/csgRepository.js",
  "src/services/csg/providerRegistry.js",
  "src/services/csg/csgService.js",
  "src/services/csg/csgWorker.js",
  "src/services/csg/csgCapacityService.js",
  "src/services/csg/csgTemplateService.js",
  "src/services/csg/providers/centralSmsGatewayProvider.js",
  "src/services/csg/providers/africasTalkingProvider.js",
  "src/services/csg/providers/twilioProvider.js",
  "routes/central-sms-gateway.js",
  "src/app.js",
  "src/server.js",
  "src/services/otpService.js",
  "src/services/comms/commsService.js",
  "public/js/imis-comms-center.js",
  "public/dashboard.html",
  "docs/CSG_ADMIN_GUIDE.md",
  "TEST_REPORT.md",
  "RECONCILIATION_REPORT.md"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  if (-not (Test-Path $local)) { Write-Warning "Skip missing: $rel"; continue }
  $remote = "$RemotePath/$($rel -replace '\\','/')"
  Write-Host "  -> $rel"
  & scp @ScpOpts $local "${RemoteHost}:$remote"
  if ($LASTEXITCODE -ne 0) { throw "scp failed for $rel (exit $LASTEXITCODE)" }
}

$remoteDeploy = "cd $RemotePath && sed -i 's/\r$//' scripts/run-csg-migration.js scripts/test-csg-module.js && node scripts/run-csg-migration.js && node scripts/test-csg-module.js && bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; grep -q '^CSG_ENABLED=' .env 2>/dev/null || echo 'CSG_ENABLED=1' >> .env; pm2 restart imis && sleep 8 && curl -skL https://127.0.0.1:5002/api/central-sms-gateway/health | head -c 500; echo"

& ssh @SshOpts $RemoteHost $remoteDeploy
if ($LASTEXITCODE -ne 0) { throw "Remote deploy step failed (exit $LASTEXITCODE)" }

Write-Host "Done. Hard-refresh dashboard (Ctrl+Shift+R) and open Communication Center -> SMS Gateway tab."
