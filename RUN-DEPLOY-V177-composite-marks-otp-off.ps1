# IMIS v177 — temporary OTP off + composite marks save fix (PP1/PP2/Kusoma isolation)
param(
  [switch]$SkipUpload,
  [string]$IdentityFile = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-v177-composite-marks-otp-off.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-v177-composite-marks-otp-off.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-v177"

$DeployFiles = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "src/services/joelOminoLearningAreaGroups.js",
  "scripts/vps-deploy-v177-composite-marks-otp-off.sh"
)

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

function Convert-FileToUnixLf {
  param([string]$Path)
  if (-not (Test-Path $Path)) { return }
  $text = [System.IO.File]::ReadAllText($Path) -replace "`r`n", "`n" -replace "`r", "`n"
  [System.IO.File]::WriteAllText($Path, $text, (New-Object System.Text.UTF8Encoding $false))
}

$IdentityFile = Resolve-ImisIdentityFile -Explicit $IdentityFile
$SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ConnectTimeout=30", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-v177-composite-marks-otp-off.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-v177-composite-marks-otp-off.sh && bash scripts/vps-deploy-v177-composite-marks-otp-off.sh'

Write-Host ""
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host " IMIS v177 - OTP OFF + COMPOSITE MARKS SAVE FIX" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "Target VPS:  $Remote (/var/www/imis)" -ForegroundColor DarkGray
Write-Host ""

Push-Location $Root
try {
  if (-not $SkipUpload) {
    $existing = @($DeployFiles | Where-Object { Test-Path (Join-Path $Root $_) })
    if ($existing.Count -eq 0) { throw "No deploy files found in $Root" }

    if (Test-Path $Staging) { Remove-Item $Staging -Recurse -Force }
    New-Item -ItemType Directory -Path $Staging -Force | Out-Null

    foreach ($rel in $existing) {
      $src = Join-Path $Root $rel
      $dest = Join-Path $Staging $rel
      $destDir = Split-Path $dest -Parent
      if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
      Copy-Item $src $dest -Force
      if ($rel -like "*.sh") { Convert-FileToUnixLf -Path $dest }
    }

    if (Test-Path $LocalArchive) { Remove-Item $LocalArchive -Force }
    tar -czf $LocalArchive -C $Staging .
    $kb = [math]::Round((Get-Item $LocalArchive).Length / 1KB)
    Write-Host "Archive: $LocalArchive (${kb} KB, $($existing.Count) files)"
    Write-Host "Uploading to VPS..."
    if ($IdentityFile) {
      scp -i $IdentityFile $LocalArchive "${Remote}:${RemoteArchive}"
    } else {
      scp $LocalArchive "${Remote}:${RemoteArchive}"
    }
  } else {
    Write-Host "SkipUpload: using existing archive on VPS"
  }

  Write-Host ""
  Write-Host "Applying on VPS..." -ForegroundColor Yellow
  ssh @SshOpts $Remote $RemoteCmd
  if ($LASTEXITCODE -ne 0) { throw "Remote deploy failed (exit $LASTEXITCODE)" }
}
finally {
  Pop-Location
}

Write-Host ""
Write-Host "DONE v177. Hard refresh: Ctrl+Shift+R on https://www.theimis.com/" -ForegroundColor Green
Write-Host "Login is password-only until OTP is re-enabled." -ForegroundColor Yellow
Write-Host ""
