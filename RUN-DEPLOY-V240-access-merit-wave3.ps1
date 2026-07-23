# Deploy v241: Access Management submodules, merit print, wave3 marks, duplicate merge
param([string]$IdentityFile = "")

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
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-sidebar-rev521.js",
  "scripts/import-joel-handwritten-marks-batch83.js",
  "scripts/build-wave3-marks-json.js",
  "scripts/data/joel-handwritten-marks-batch83-wave3.json",
  "scripts/merge-joel-duplicate-learners.js"
)

Write-Host "Deploy v240 - access mgmt + merit print + wave3" -ForegroundColor Cyan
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

  Write-Host "Merge duplicate learners..." -ForegroundColor Yellow
  ssh @SshOpts $Remote "cd $RemoteDir && node scripts/merge-joel-duplicate-learners.js 2>&1 | tail -20"

  Write-Host "Apply wave3 import (4 sections)..." -ForegroundColor Yellow
  $sections = @(
    "Grade 9 / Orange / kiswahili",
    "Grade 9 / Yellow / pre_technical",
    "Grade 9 / Violet / pre_technical",
    "Grade 9 / Blue / pre_technical"
  )
  foreach ($sec in $sections) {
    Write-Host "  section: $sec" -ForegroundColor DarkYellow
    ssh @SshOpts $Remote "cd $RemoteDir && node scripts/import-joel-handwritten-marks-batch83.js --skip-moderation --no-create --section='$sec' 2>&1 | tail -25"
  }

  Write-Host "Composite audit..." -ForegroundColor Yellow
  ssh @SshOpts $Remote "cd $RemoteDir && node scripts/audit-joel-composite-full.js --apply --active-batch 2>&1 | tail -20"

  ssh @SshOpts $Remote "cd $RemoteDir; pm2 reload imis --update-env; curl -s https://www.theimis.com/api/health | head -c 120"
} finally {
  Pop-Location
}
Write-Host "Done." -ForegroundColor Green
