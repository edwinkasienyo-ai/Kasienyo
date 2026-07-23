# Deploy v239: moderation/merit load fix, users directory icons, wave2 marks import
param([string]$IdentityFile = "", [switch]$SkipImport)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteDir = "/var/www/imis"

function Resolve-ImisIdentityFile {
  param([string]$Explicit = "")
  if ($Explicit -and (Test-Path $Explicit)) { return $Explicit }
  foreach ($c in @(
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"),
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519")
  )) { if (Test-Path $c) { return $c } }
  return ""
}

$IdentityFile = Resolve-ImisIdentityFile -Explicit $IdentityFile
$SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ConnectTimeout=30", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }

$Files = @(
  "public/dashboard.html",
  "public/dashboard.js",
  "public/css/imis-amendments-rev414.css",
  "public/js/imis-exam-workflow-pipeline.js",
  "scripts/import-joel-handwritten-marks-batch83.js",
  "scripts/build-wave2-marks-json.js",
  "scripts/data/joel-handwritten-marks-batch83-wave2.json",
  "scripts/audit-joel-marks-coverage.js",
  "scripts/audit-joel-composite-full.js"
)

Write-Host "Deploy v239 - mod/merit fix + wave2 marks" -ForegroundColor Cyan
Push-Location $Root
try {
  foreach ($rel in $Files) {
    $local = Join-Path $Root $rel
    if (-not (Test-Path $local)) { Write-Warning "Skip missing: $rel"; continue }
    $remotePath = "$RemoteDir/$($rel -replace '\\','/')"
    $remoteParent = Split-Path $remotePath -Parent
    ssh @SshOpts $Remote "mkdir -p '$remoteParent'"
    scp @SshOpts $local "${Remote}:${remotePath}"
    Write-Host "  uploaded $rel"
  }

  if (-not $SkipImport) {
    Write-Host "Dry-run wave2 import..." -ForegroundColor Yellow
    ssh @SshOpts $Remote "cd $RemoteDir && node scripts/import-joel-handwritten-marks-batch83.js --dry-run 2>&1 | tail -80"
    Write-Host "Apply wave2 import (skip moderation)..." -ForegroundColor Yellow
    ssh @SshOpts $Remote "cd $RemoteDir && node scripts/import-joel-handwritten-marks-batch83.js --skip-moderation 2>&1 | tail -100"
    Write-Host "Composite audit..." -ForegroundColor Yellow
    ssh @SshOpts $Remote "cd $RemoteDir && node scripts/audit-joel-composite-full.js --apply --active-batch 2>&1 | tail -40"
    Write-Host "Coverage audit..." -ForegroundColor Yellow
    ssh @SshOpts $Remote "cd $RemoteDir && node scripts/audit-joel-marks-coverage.js --batch-id=83 2>&1 | tail -80"
  }

  ssh @SshOpts $Remote "cd $RemoteDir; pm2 reload imis --update-env; curl -s https://www.theimis.com/api/health | head -c 120"
} finally {
  Pop-Location
}
Write-Host "Done." -ForegroundColor Green
