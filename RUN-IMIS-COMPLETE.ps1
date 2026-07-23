# THE-IMIS - Complete system deploy + security framework bootstrap
# Usage:
#   powershell -ExecutionPolicy Bypass -File "RUN-IMIS-COMPLETE.ps1"
#   powershell -ExecutionPolicy Bypass -File "RUN-IMIS-COMPLETE.ps1" -SkipDeploy
#   powershell -ExecutionPolicy Bypass -File "RUN-IMIS-COMPLETE.ps1" -StagingUrl "https://staging.theimis.com"
param(
  [string]$ProductionUrl = "https://www.theimis.com",
  [string]$StagingUrl = "",
  [switch]$SkipDeploy,
  [switch]$InstallTools,
  [switch]$Tier1Only
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host ""
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host " THE-IMIS COMPLETE - Deploy + Security Framework" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host ""

if ($InstallTools) {
  Write-Host "[1/4] Installing security toolkit..." -ForegroundColor Yellow
  $installScript = Join-Path $Root "security\install\install-security-toolkit.ps1"
  & powershell -ExecutionPolicy Bypass -File $installScript
}

Write-Host "[Phase 2] Security folder structure..." -ForegroundColor Yellow
$initScript = Join-Path $Root "security\scripts\init-security-structure.ps1"
& powershell -ExecutionPolicy Bypass -File $initScript

Write-Host "[Phases 0-13] Full security audit orchestrator..." -ForegroundColor Yellow
$auditScript = Join-Path $Root "security\scripts\run-full-security-audit.ps1"

if ($StagingUrl) {
  if ($SkipDeploy) {
    if ($Tier1Only) {
      & powershell -ExecutionPolicy Bypass -File $auditScript -ProductionUrl $ProductionUrl -StagingUrl $StagingUrl -SkipDeploy -Tier1Only
    } else {
      & powershell -ExecutionPolicy Bypass -File $auditScript -ProductionUrl $ProductionUrl -StagingUrl $StagingUrl -SkipDeploy
    }
  } else {
    if ($Tier1Only) {
      & powershell -ExecutionPolicy Bypass -File $auditScript -ProductionUrl $ProductionUrl -StagingUrl $StagingUrl -Tier1Only
    } else {
      & powershell -ExecutionPolicy Bypass -File $auditScript -ProductionUrl $ProductionUrl -StagingUrl $StagingUrl
    }
  }
} elseif ($SkipDeploy) {
  if ($Tier1Only) {
    & powershell -ExecutionPolicy Bypass -File $auditScript -ProductionUrl $ProductionUrl -SkipDeploy -Tier1Only
  } else {
    & powershell -ExecutionPolicy Bypass -File $auditScript -ProductionUrl $ProductionUrl -SkipDeploy
  }
} elseif ($Tier1Only) {
  & powershell -ExecutionPolicy Bypass -File $auditScript -ProductionUrl $ProductionUrl -Tier1Only
} else {
  & powershell -ExecutionPolicy Bypass -File $auditScript -ProductionUrl $ProductionUrl
}

Write-Host ""
Write-Host "COMPLETE." -ForegroundColor Green
Write-Host "Reports: security\reports\" -ForegroundColor Cyan
Write-Host "Staging (optional): RUN-IMIS-COMPLETE.ps1 -SkipDeploy -StagingUrl https://staging.theimis.com" -ForegroundColor DarkGray
Write-Host ""
