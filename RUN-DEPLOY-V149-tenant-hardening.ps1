# IMIS v149 tenant-hardening deploy — run from Windows PowerShell
param(
  [switch]$SkipUpload,
  [string]$IdentityFile = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-production.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-production.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-v149"

$DeployFiles = @(
  "src/app.js",
  "src/middleware/tenantGate.js",
  "src/middleware/examTenantGate.js",
  "src/middleware/institutionUploadsGate.js",
  "src/utils/globalTemplateGuard.js",
  "src/utils/tenantQueryScope.js",
  "routes/exam-workflow-pipeline.js",
  "routes/security-module-v527.js",
  "routes/security-users.js",
  "src/services/examWorkflowPipelineService.js",
  "src/services/opsAlertService.js",
  "src/services/institutionExamProfile.js",
  "src/services/leaveRecoveryService.js",
  "public/dashboard.html",
  "public/css/imis-amendments-rev489.css",
  "scripts/verify-tenant-gate-registration.js",
  "scripts/test-cross-tenant-access.js",
  "scripts/test-login-tenant-integrity.js",
  "scripts/test-global-template-protection.js",
  "scripts/seed-global-template-for-test.js",
  "scripts/run-directive-500-login-marks-http-test.js",
  "scripts/run-directive-500-fresh-login-test.js",
  "scripts/vps-deploy-rev149.sh"
)

function Convert-FileToUnixLf {
  param([string]$Path)
  if (-not (Test-Path $Path)) { return }
  $bytes = [System.IO.File]::ReadAllBytes($Path)
  $text = [System.Text.Encoding]::UTF8.GetString($bytes)
  $text = $text -replace "`r`n", "`n" -replace "`r", "`n"
  $utf8 = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::WriteAllText($Path, $text, $utf8)
}

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-production.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-rev149.sh 2>/dev/null; bash scripts/vps-deploy-rev149.sh'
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
Write-Host "=== IMIS v149 tenant-hardening deploy ===" -ForegroundColor Cyan
Write-Host "Deploy root: $Root" -ForegroundColor DarkGray
Write-Host ""

Push-Location $Root
try {
  if (-not $SkipUpload) {
    $existing = @($DeployFiles | Where-Object { Test-Path $_ })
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
    & tar -czf $LocalArchive -C $Staging .
    $kb = [math]::Round((Get-Item $LocalArchive).Length / 1KB)
    Write-Host ""
    Write-Host "Archive: $LocalArchive ($kb KB, $($existing.Count) files)"
    Write-Host "Uploading to VPS..."
    if ($IdentityFile -and (Test-Path $IdentityFile)) {
      scp -i $IdentityFile $LocalArchive "${Remote}:${RemoteArchive}"
    } else {
      scp $LocalArchive "${Remote}:${RemoteArchive}"
    }
  }
  else {
    Write-Host "SkipUpload: using existing $RemoteArchive on VPS"
  }

  Write-Host "Deploying on VPS (may take 2-3 min)..."
  ssh @SshOpts $Remote $RemoteCmd
  if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "Remote SSH failed (exit $LASTEXITCODE). Upload may have succeeded." -ForegroundColor Yellow
    Write-Host "Retry remote only (skip re-upload):" -ForegroundColor Cyan
    Write-Host '  & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\RUN-DEPLOY-V149-tenant-hardening.ps1" -SkipUpload' -ForegroundColor White
    Write-Host "Or on VPS Web Terminal:" -ForegroundColor Cyan
    Write-Host '  cd /var/www/imis && tar xzf /tmp/imis-deploy-production.tgz && bash scripts/vps-deploy-rev149.sh' -ForegroundColor White
    throw "Remote deploy failed (exit $LASTEXITCODE)"
  }
}
finally {
  Pop-Location
}

Write-Host ""
Write-Host 'DONE v149. Hard refresh browser: Ctrl+Shift+R' -ForegroundColor Green
Write-Host ""
