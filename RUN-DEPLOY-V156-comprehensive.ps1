# IMIS v156 comprehensive system-wide deploy — all institutions (multi-tenant)
param(
  [switch]$SkipUpload,
  [string]$IdentityFile = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-v156-comprehensive.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-v156-comprehensive.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-v156"

$DeployFiles = @(
  "src/app.js",
  "src/server.js",
  "src/middleware/securityStateGate.js",
  "src/services/institutionLearnerIdentitySyncService.js",
  "src/services/securitySessionService.js",
  "src/config/constants.js",
  "src/services/examWorkflowPipelineService.js",
  "src/services/systemSecurityStateService.js",
  "src/services/securityOrchestratorService.js",
  "src/services/securityForensicService.js",
  "src/services/securityScanService.js",
  "src/services/selfHealingService.js",
  "src/services/securityModuleService.js",
  "src/services/softDeleteService.js",
  "src/services/backupService.js",
  "public/dashboard.js",
  "public/js/dashboard-v2-shared.js",
  "public/js/dashboard-institution.js",
  "public/css/imis-amendments-rev489.css",
  "public/css/imis-amendments-rev414.css",
  "public/styles.css",
  "scripts/security-scan-cron.js",
  "scripts/backup-restore-acceptance.js",
  "scripts/brute-force-acceptance-test.js",
  "scripts/pentest-vulnerability-report.js",
  "scripts/vps-deploy-v156-comprehensive.sh"
)

function Convert-FileToUnixLf {
  param([string]$Path)
  if (-not (Test-Path $Path)) { return }
  $text = [System.IO.File]::ReadAllText($Path)
  $text = $text -replace "`r`n", "`n" -replace "`r", "`n"
  [System.IO.File]::WriteAllText($Path, $text, (New-Object System.Text.UTF8Encoding $false))
}

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-v156-comprehensive.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-v156-comprehensive.sh && bash scripts/vps-deploy-v156-comprehensive.sh'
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
Write-Host " IMIS v156 COMPREHENSIVE DEPLOY - SYSTEM-WIDE ALL SCHOOLS" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "Deploy root: $Root" -ForegroundColor DarkGray
Write-Host "Target VPS:  $Remote (/var/www/imis)" -ForegroundColor DarkGray
Write-Host "Scope:       All registered institutions - NOT single-school" -ForegroundColor DarkGray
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
      if ($rel -like "*.sh") {
        Convert-FileToUnixLf -Path $dest
        Write-Host "  LF: $rel"
      }
    }

    if (Test-Path $LocalArchive) { Remove-Item $LocalArchive -Force }
    tar -czf $LocalArchive -C $Staging .
    $kb = [math]::Round((Get-Item $LocalArchive).Length / 1KB)
    Write-Host ""
    Write-Host "Archive: $LocalArchive ($kb KB, $($existing.Count) files)"
    Write-Host "Uploading to VPS..."
    if ($IdentityFile -and (Test-Path $IdentityFile)) {
      scp -i $IdentityFile $LocalArchive "${Remote}:${RemoteArchive}"
    } else {
      scp $LocalArchive "${Remote}:${RemoteArchive}"
    }
  } else {
    Write-Host "SkipUpload: using existing archive on VPS"
  }

  Write-Host ""
  Write-Host "Applying on VPS (per-item verification report follows)..." -ForegroundColor Yellow
  ssh @SshOpts $Remote $RemoteCmd
  if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "Remote deploy finished with failures (exit $LASTEXITCODE). Review [FAIL] lines above." -ForegroundColor Yellow
    Write-Host "Retry remote only:" -ForegroundColor Cyan
    Write-Host '  & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\RUN-DEPLOY-V156-comprehensive.ps1" -SkipUpload' -ForegroundColor White
    throw "Remote deploy failed (exit $LASTEXITCODE)"
  }
}
finally {
  Pop-Location
}

Write-Host ""
Write-Host "DONE v156. Hard refresh: Ctrl+Shift+R on https://www.theimis.com/" -ForegroundColor Green
Write-Host ""
