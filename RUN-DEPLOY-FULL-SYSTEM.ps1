# IMIS full-system deploy - ALL institutions (multi-tenant). No single-school seeding.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File "RUN-DEPLOY-FULL-SYSTEM.ps1"
#   powershell -ExecutionPolicy Bypass -File "RUN-DEPLOY-FULL-SYSTEM.ps1" -SkipUpload
param(
  [string]$Remote = "root@46.202.135.220",
  [string]$IdentityFile = "",
  [switch]$SkipUpload
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$RemoteArchive = "/tmp/imis-deploy-full-system.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-full-system.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-full-system"

# System-wide code - every institution on the platform.
$DeployFiles = @(
  "src/app.js",
  "src/server.js",
  "src/middleware/securityHardening.js",
  "src/middleware/securityStateGate.js",
  "src/services/examWorkflowPipelineService.js",
  "src/services/institutionProfileService.js",
  "src/services/institutionProvisioningService.js",
  "src/services/securityScanService.js",
  "src/services/securityModuleService.js",
  "routes/institution-profile.js",
  "public/index.html",
  "public/main.js",
  "public/dashboard.html",
  "public/dashboard.js",
  "public/css/imis-compact-toolbar-rev159.css",
  "public/site.webmanifest",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-institution-profile.js",
  "public/js/imis-institution-letterhead.js",
  "public/js/imis-institution-command-center.js",
  "public/js/imis-admission-documents.js",
  "deploy/nginx-themis-production.conf",
  "deploy/nginx-snippet-security-headers.conf",
  "scripts/vps-deploy-full-system.sh",
  "scripts/ensure-institution-profile-module-grants.js",
  "scripts/pentest-vulnerability-report.js",
  "scripts/security-scan-cron.js",
  "security/README.md",
  "security/remediation/THE-IMIS_Security_Hardening_Phase2_Directive.md",
  "security/scripts/init-security-structure.ps1",
  "security/scripts/run-tier1-header-check.ps1",
  "security/scripts/run-tier1-passive-scan.ps1",
  "security/scripts/run-full-security-audit.ps1",
  "security/scripts/generate-executive-report.ps1",
  "security/scripts/run-staging-active-scan.ps1",
  "security/scripts/run-rbac-matrix.js",
  "security/scripts/run-business-logic-tests.js",
  "security/scripts/compare-scan-baselines.ps1",
  "security/install/install-security-toolkit.ps1",
  "security/test-users/test-users.template.json",
  "security/zap/imis-baseline-scan.yaml",
  "RUN-IMIS-COMPLETE.ps1",
  ".github/workflows/security-scan.yml"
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

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-full-system.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-full-system.sh && bash scripts/vps-deploy-full-system.sh'

Write-Host ""
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host " IMIS FULL-SYSTEM DEPLOY - ALL INSTITUTIONS (multi-tenant)" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "Target VPS:  $Remote (/var/www/imis)" -ForegroundColor DarkGray
Write-Host "Scope:       System-wide - no Wanyama-only seeding" -ForegroundColor DarkGray
Write-Host ""

Push-Location $Root
try {
  if (-not $SkipUpload) {
    $existing = @($DeployFiles | Where-Object { Test-Path (Join-Path $Root $_) })
    $missing = @($DeployFiles | Where-Object { -not (Test-Path (Join-Path $Root $_)) })
    if ($missing.Count -gt 0) {
      Write-Host "Missing (skipped):" -ForegroundColor Yellow
      $missing | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
    }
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
    $sizeKb = [math]::Round((Get-Item $LocalArchive).Length / 1KB)
    Write-Host ""
    Write-Host "Archive: $LocalArchive - $sizeKb KB, $($existing.Count) files"
    Write-Host "Uploading to VPS..."
    if ($IdentityFile) {
      scp @SshOpts $LocalArchive "${Remote}:${RemoteArchive}"
    } else {
      scp $LocalArchive "${Remote}:${RemoteArchive}"
    }
  } else {
    Write-Host "SkipUpload: using existing archive on VPS"
  }

  Write-Host ""
  Write-Host "Applying on VPS..." -ForegroundColor Yellow
  if ($IdentityFile) { ssh @SshOpts $Remote $RemoteCmd }
  else { ssh $Remote $RemoteCmd }
  if ($LASTEXITCODE -ne 0) {
    throw "Remote deploy failed (exit $LASTEXITCODE)"
  }
}
finally {
  Pop-Location
}

Write-Host ""
Write-Host "DONE (system-wide). Log out of www.theimis.com, Ctrl+Shift+R." -ForegroundColor Green
Write-Host ""
Write-Host "Re-run passive ZAP scan locally:" -ForegroundColor Cyan
Write-Host "Re-run passive ZAP scan: security\scripts\run-tier1-passive-scan.ps1" -ForegroundColor White
Write-Host ""
