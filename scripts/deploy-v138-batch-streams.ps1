#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Key = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VpsHost = "46.202.135.220"
$RemotePath = "/var/www/imis"
$RemoteHost = "root@$VpsHost"
$Root = Split-Path $PSScriptRoot -Parent
$Log = Join-Path $Root "logs\v138-batch-streams-deploy.log"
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

Log "=== v138 batch streams + learning areas register deploy ==="

if (-not (Test-Path $Key)) {
  throw "SSH key not found: $Key"
}

Invoke-Ssh "mkdir -p '$RemotePath/public/js' '$RemotePath/public' '$RemotePath/src/services'" "Ensure remote dirs"

Invoke-Scp @(Join-Path $Root "public\js\imis-exam-workflow-pipeline.js") "$RemotePath/public/js/" "Upload workflow pipeline JS"
Invoke-Scp @(Join-Path $Root "public\js\imis-exam-nav.js") "$RemotePath/public/js/" "Upload exam nav JS"
Invoke-Scp @(Join-Path $Root "public\js\imis-exam-engine-registry.js") "$RemotePath/public/js/" "Upload exam engine registry JS"
Invoke-Scp @(Join-Path $Root "public\dashboard.html") "$RemotePath/public/" "Upload dashboard.html"
Invoke-Scp @(Join-Path $Root "src\services\examWorkflowPipelineService.js") "$RemotePath/src/services/" "Upload batch service"

$remote = "cd /var/www/imis; if docker ps --format '{{.Names}}' 2>/dev/null | grep -q imis_app; then docker cp public/js/imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js; docker cp public/js/imis-exam-nav.js imis_app:/app/public/js/imis-exam-nav.js; docker cp public/js/imis-exam-engine-registry.js imis_app:/app/public/js/imis-exam-engine-registry.js; docker cp public/dashboard.html imis_app:/app/public/dashboard.html; docker cp src/services/examWorkflowPipelineService.js imis_app:/app/src/services/examWorkflowPipelineService.js; docker restart imis_app; sleep 12; else pm2 restart imis; sleep 5; fi; curl -fsS http://127.0.0.1:5002/api/health || true"

Invoke-Ssh $remote "Sync files and restart app"

Log "=== DEPLOY COMPLETE - hard refresh www.theimis.com with Ctrl+Shift+R ==="
Log "Cache bust: 751-recycle-restore-batch-edit-v138"
