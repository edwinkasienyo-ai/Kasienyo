# Deploy v242: Joel batch fix, merit layout, zonal script, stabilize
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
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-merit-list-report.js",
  "public/css/imis-merit-list-report.css",
  "scripts/audit-joel-g9-missing-marks.js"
)

Write-Host "Deploy v242 stabilize + merit fixes" -ForegroundColor Cyan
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

  Write-Host "G9 missing marks audit..." -ForegroundColor Yellow
  ssh @SshOpts $Remote "cd $RemoteDir && node scripts/audit-joel-g9-missing-marks.js 2>&1 | head -100"

  Write-Host "PM2 reload..." -ForegroundColor Yellow
  ssh @SshOpts $Remote "cd $RemoteDir; /usr/bin/pm2 reload imis --update-env; curl -s https://www.theimis.com/api/health | head -c 120"
} finally {
  Pop-Location
}
Write-Host "Done." -ForegroundColor Green
