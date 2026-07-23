#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Key = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VpsHost = "46.202.135.220"
$RemotePath = "/var/www/imis"
$RemoteHost = "root@$VpsHost"
$Root = Split-Path $PSScriptRoot -Parent
$Log = Join-Path $Root "logs\v51-g123-deploy.log"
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

Log "=== v51 G1-3 composite fix deploy ==="

Invoke-Ssh "mkdir -p '$RemotePath/public/js' '$RemotePath/public' '$RemotePath/src/services' '$RemotePath/scripts' '$RemotePath/scripts/data'" "Ensure remote dirs"

Invoke-Scp @(Join-Path $Root "public\js\imis-merit-list-report.js") "$RemotePath/public/js/" "Upload merit report JS"
Invoke-Scp @(Join-Path $Root "public\dashboard.html") "$RemotePath/public/" "Upload dashboard.html"
Invoke-Scp @(Join-Path $Root "src\services\joelOminoLearningAreaGroups.js") "$RemotePath/src/services/" "Upload joel LA groups service"
Invoke-Scp @(Join-Path $Root "scripts\audit-g123-composite-marks-joel.js") "$RemotePath/scripts/" "Upload audit script"
Invoke-Scp @(Join-Path $Root "scripts\data\whole-school-marks-26-27-02-MT-ALL-001.csv") "$RemotePath/scripts/data/" "Upload CSV source"

$remote = @"
cd /var/www/imis
bash scripts/sync-public-into-docker-on-vps.sh
docker cp src/services/joelOminoLearningAreaGroups.js imis_app:/app/src/services/joelOminoLearningAreaGroups.js
docker cp scripts/audit-g123-composite-marks-joel.js imis_app:/app/scripts/audit-g123-composite-marks-joel.js
docker cp scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv imis_app:/app/scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv
docker restart imis_app
sleep 18
docker exec -w /app imis_app node scripts/audit-g123-composite-marks-joel.js audit --batch 26-27-02-MT-ALL-001 || true
docker exec -w /app imis_app node scripts/audit-g123-composite-marks-joel.js fix --batch 26-27-02-MT-ALL-001 || true
docker exec -w /app imis_app node scripts/flush-moderation-cache.js || true
"@

Invoke-Ssh $remote "Sync, restart, audit and fix G1-3 marks"

Log "=== DEPLOY + FIX COMPLETE ==="
Log "Report on VPS: /var/www/imis/logs/g123-composite-audit-*.json (inside container /app/logs)"
