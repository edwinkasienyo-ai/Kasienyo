#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Key = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VpsHost = "46.202.135.220"
$RemotePath = "/var/www/imis"
$RemoteHost = "root@$VpsHost"
$Root = Split-Path $PSScriptRoot -Parent
$Log = Join-Path $Root "logs\v50-deploy.log"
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

Log "=== v50 merit edit deploy ==="

Invoke-Ssh "mkdir -p '$RemotePath/public/js' '$RemotePath/public/css' '$RemotePath/public' '$RemotePath/src/services' '$RemotePath/scripts'" "Ensure remote dirs"

Invoke-Scp @(
  (Join-Path $Root "public\js\imis-exam-workflow-pipeline.js"),
  (Join-Path $Root "public\js\imis-merit-list-report.js")
) "$RemotePath/public/js/" "Upload merit JS"

Invoke-Scp @(Join-Path $Root "public\css\imis-exam-workflow-gold-rev340.css") "$RemotePath/public/css/" "Upload workflow CSS"
Invoke-Scp @(Join-Path $Root "public\dashboard.html") "$RemotePath/public/" "Upload dashboard.html"
Invoke-Scp @(Join-Path $Root "src\services\examWorkflowPipelineService.js") "$RemotePath/src/services/" "Upload backend service"
Invoke-Scp @(Join-Path $Root "scripts\sync-public-into-docker-on-vps.sh") "$RemotePath/scripts/" "Upload sync script"

$remoteDeploy = "cd /var/www/imis && sed -i 's/\r$//' scripts/sync-public-into-docker-on-vps.sh && chmod +x scripts/sync-public-into-docker-on-vps.sh && bash scripts/sync-public-into-docker-on-vps.sh && docker cp src/services/examWorkflowPipelineService.js imis_app:/app/src/services/examWorkflowPipelineService.js && docker restart imis_app && sleep 18 && docker exec -w /app imis_app node scripts/flush-moderation-cache.js || true"
Invoke-Ssh $remoteDeploy "Sync public + restart container"

$verify = "grep -o v50-merit-edit-persist-fix /var/www/imis/public/js/imis-exam-workflow-pipeline.js | head -1; docker exec imis_app grep -o v50-merit-edit-persist-fix /app/public/js/imis-exam-workflow-pipeline.js | head -1; docker exec imis_app grep -o v50-merit-edit /app/public/dashboard.html | head -1; docker exec imis_app grep -q 'only X or Y allowed' /app/src/services/examWorkflowPipelineService.js && echo backend_v50_ok; curl -sf http://127.0.0.1:8080/api/health && echo health_ok || echo health_warn"
Invoke-Ssh $verify "Verify deployment"

Log "=== DEPLOY COMPLETE ==="
Log "Hard refresh dashboard: Ctrl+Shift+R"
