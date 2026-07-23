# IMIS v157 Batch B deploy - access management, registry, SSD, attendance, misconduct
param(
  [switch]$SkipUpload,
  [string]$IdentityFile = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-v157-batch-b.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-v157-batch-b.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-v157"

$DeployFiles = @(
  "src/app.js",
  "src/services/biometricPlatformService.js",
  "src/services/institutionStaffIdentitySyncService.js",
  "routes/misconduct.js",
  "routes/learners-progression.js",
  "routes/security-users.js",
  "public/dashboard.js",
  "public/dashboard.html",
  "public/js/imis-sidebar-rev521.js",
  "public/js/imis-enterprise-modules-restore.js",
  "public/js/imis-admission-ext.js",
  "public/js/imis-users-profile-hub.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/modules/misconduct/hub.js",
  "public/css/imis-attendance-register-rev158.css",
  "public/css/imis-compact-toolbar-rev159.css",
  "public/css/imis-amendments-rev489.css",
  "public/css/imis-amendments-rev414.css",
  "scripts/vps-deploy-v157-batch-b.sh"
)

function Convert-FileToUnixLf {
  param([string]$Path)
  if (-not (Test-Path $Path)) { return }
  $text = [System.IO.File]::ReadAllText($Path)
  $text = $text -replace "`r`n", "`n" -replace "`r", "`n"
  [System.IO.File]::WriteAllText($Path, $text, (New-Object System.Text.UTF8Encoding $false))
}

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-v157-batch-b.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-v157-batch-b.sh && bash scripts/vps-deploy-v157-batch-b.sh'
$SshOpts = @(
  "-o", "ServerAliveInterval=15",
  "-o", "ServerAliveCountMax=20",
  "-o", "ConnectTimeout=30",
  "-o", "BatchMode=no"
)
if ($IdentityFile -and (Test-Path $IdentityFile)) {
  $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes")
}

Write-Host ""
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host " IMIS v157 BATCH B DEPLOY - ALL INSTITUTIONS" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "Deploy root: $Root" -ForegroundColor DarkGray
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
      Convert-FileToUnixLf $dest
    }

    if (Test-Path $LocalArchive) { Remove-Item $LocalArchive -Force }
    tar -czf $LocalArchive -C $Staging .
    Write-Host "Created archive: $LocalArchive" -ForegroundColor Green

    Write-Host "Uploading to VPS..." -ForegroundColor Yellow
    scp @SshOpts $LocalArchive "${Remote}:${RemoteArchive}"
    Write-Host "Running remote deploy..." -ForegroundColor Yellow
    ssh @SshOpts $Remote $RemoteCmd
  } else {
    Write-Host "SkipUpload set - run on VPS only:" -ForegroundColor Yellow
    Write-Host "  bash /var/www/imis/scripts/vps-deploy-v157-batch-b.sh"
  }
} finally {
  Pop-Location
}

Write-Host ""
Write-Host "Deploy script finished." -ForegroundColor Cyan
