# Deploy handwritten marks import (v237) and run on VPS
param([string]$IdentityFile = "", [switch]$DryRunOnly, [switch]$SkipImport)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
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

$Files = @(
  "scripts/import-joel-handwritten-marks-batch83.js",
  "scripts/data/joel-handwritten-marks-batch83.json",
  "scripts/audit-joel-composite-full.js"
)

Write-Host "Deploy v237 - Joel handwritten marks import" -ForegroundColor Cyan
Push-Location $Root
try {
  foreach ($rel in $Files) {
    $local = Join-Path $Root $rel
    if (-not (Test-Path $local)) { throw "Missing: $local" }
    $remotePath = "$RemoteDir/$($rel -replace '\\','/')"
    $remoteParent = Split-Path $remotePath -Parent
    ssh @SshOpts $Remote "mkdir -p '$remoteParent'"
    scp @SshOpts $local "${Remote}:${remotePath}"
    Write-Host "  uploaded $rel"
  }

  if (-not $SkipImport) {
    if ($DryRunOnly) {
      ssh @SshOpts $Remote "cd $RemoteDir; node scripts/import-joel-handwritten-marks-batch83.js --dry-run"
    } else {
      ssh @SshOpts $Remote "cd $RemoteDir; node scripts/import-joel-handwritten-marks-batch83.js; node scripts/audit-joel-composite-full.js --apply --active-batch"
    }
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }

  ssh @SshOpts $Remote "cd $RemoteDir; pm2 reload imis --update-env; curl -s https://www.theimis.com/api/health | head -c 120"
} finally {
  Pop-Location
}

Write-Host "Done." -ForegroundColor Green
