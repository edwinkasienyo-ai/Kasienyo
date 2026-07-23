#Requires -Version 5.1
<#
.SYNOPSIS
  Deploy merit v56 fixes: total-only composites, G5 RE, moderation edit, search, merit save.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File ".\RUN-DEPLOY-MERIT-V56.ps1"
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Key = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VpsHost = "46.202.135.220"
$RemotePath = "/var/www/imis"
$RemoteHost = "root@$VpsHost"
$Root = if (Test-Path (Join-Path $PSScriptRoot "public\js\imis-merit-list-report.js")) { $PSScriptRoot } else { Split-Path $PSScriptRoot -Parent }
$Batch = "26-27-02-MT-ALL-001"
$Log = Join-Path $Root "logs\deploy-merit-v56-$(Get-Date -Format 'yyyyMMdd-HHmmss').log"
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

function Invoke-Scp([string]$local, [string]$remote, [string]$label) {
  Log $label
  & scp @SshOpts $local "${RemoteHost}:$remote"
  if ($LASTEXITCODE -ne 0) { throw "$label failed" }
}

Log "=== Merit v56 deploy (total-only, G5 RE, moderation edit, search) ==="

Invoke-Ssh "mkdir -p '$RemotePath/public/js' '$RemotePath/public' '$RemotePath/src/services' '$RemotePath/scripts'" "Ensure remote dirs"

$files = @(
  @{ L = "public\js\imis-merit-list-report.js"; R = "$RemotePath/public/js/" },
  @{ L = "public\js\imis-exam-workflow-pipeline.js"; R = "$RemotePath/public/js/" },
  @{ L = "public\dashboard.html"; R = "$RemotePath/public/" },
  @{ L = "src\services\joelOminoLearningAreaGroups.js"; R = "$RemotePath/src/services/" },
  @{ L = "src\services\examWorkflowPipelineService.js"; R = "$RemotePath/src/services/" },
  @{ L = "scripts\rebuild-batch-moderation-joel.js"; R = "$RemotePath/scripts/" },
  @{ L = "scripts\flush-moderation-cache.js"; R = "$RemotePath/scripts/" },
  @{ L = "scripts\vps-deploy-merit-v56.sh"; R = "$RemotePath/scripts/" }
)

foreach ($f in $files) {
  $local = Join-Path $Root $f.L
  if (-not (Test-Path $local)) { throw "Missing: $local" }
  Invoke-Scp $local $f.R "Upload $($f.L)"
}

Invoke-Ssh "sed -i 's/\r$//' ${RemotePath}/scripts/vps-deploy-merit-v56.sh && chmod +x ${RemotePath}/scripts/vps-deploy-merit-v56.sh && bash ${RemotePath}/scripts/vps-deploy-merit-v56.sh" "Rebuild moderation, flush cache, restart PM2"

Log "=== COMPLETE ==="
Log "Hard refresh dashboard (Ctrl+Shift+R). Re-download Grade 1 / Grade 5 merit lists."
Write-Host ""
Write-Host ("Log saved: " + $Log) -ForegroundColor Green
