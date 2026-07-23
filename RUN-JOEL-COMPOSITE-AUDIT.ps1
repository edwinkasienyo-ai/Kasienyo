# Run Joel Omino composite audit on the VPS (not from System32).
# Usage:
#   .\RUN-JOEL-COMPOSITE-AUDIT.ps1              # dry-run, active batch only
#   .\RUN-JOEL-COMPOSITE-AUDIT.ps1 -Apply        # apply fixes on active batch
#   .\RUN-JOEL-COMPOSITE-AUDIT.ps1 -AllBatches   # include last 3 batches

param(
  [switch]$Apply,
  [switch]$AllBatches,
  [string]$IdentityFile = ""
)

$ErrorActionPreference = "Stop"
$Remote = "root@46.202.135.220"
$RemoteDir = "/var/www/imis"

function Resolve-ImisIdentityFile {
  param([string]$Explicit = "")
  if ($Explicit -and (Test-Path $Explicit)) { return $Explicit }
  foreach ($c in @(
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"),
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519"),
    (Join-Path $env:USERPROFILE ".ssh\id_rsa")
  )) { if (Test-Path $c) { return $c } }
  return ""
}

$IdentityFile = Resolve-ImisIdentityFile -Explicit $IdentityFile
$SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ConnectTimeout=30", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }

$mode = if ($Apply) { "--apply" } else { "--dry-run" }
$scope = if ($AllBatches) { "" } else { "--active-batch" }

Write-Host "Joel Omino composite audit on VPS ($mode, active batch: $(-not $AllBatches))" -ForegroundColor Cyan
Write-Host "Institution ID = 3 (042/CS/001)" -ForegroundColor Yellow
Write-Host ""

$cmd = "cd $RemoteDir && node scripts/audit-joel-composite-full.js $mode $scope"
ssh @SshOpts $Remote $cmd

if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ""
Write-Host "Per-learner report on VPS:" -ForegroundColor Cyan
$reportCmd = "cd $RemoteDir && node scripts/joel-composite-per-learner-report.js --active-batch 2>&1 | tail -80"
ssh @SshOpts $Remote $reportCmd
