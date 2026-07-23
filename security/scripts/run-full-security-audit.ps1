# THE-IMIS Full Security Audit Orchestrator - Phases 0-7 (production-safe Tier 1)
param(
  [string]$ProductionUrl = "https://www.theimis.com",
  [string]$StagingUrl = "",
  [switch]$SkipDeploy,
  [switch]$Tier1Only
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$SecurityRoot = Split-Path -Parent $ScriptDir
$RepoRoot = Split-Path -Parent $SecurityRoot
$ReportDir = Join-Path $SecurityRoot "reports"
$LogDir = Join-Path $SecurityRoot "logs"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$MasterLog = Join-Path $LogDir "full-audit-$stamp.log"

function Write-AuditLog {
  param([string]$Message)
  $line = "[$(Get-Date -Format 'HH:mm:ss')] $Message"
  Add-Content -Path $MasterLog -Value $line
  Write-Host $line
}

New-Item -ItemType Directory -Path $ReportDir, (Join-Path $ReportDir "json"), $LogDir -Force | Out-Null

$initScript = Join-Path $ScriptDir "init-security-structure.ps1"
& powershell -ExecutionPolicy Bypass -File $initScript | Out-Null
Write-AuditLog "=== THE-IMIS Full Security Audit $stamp ==="

if (-not $SkipDeploy) {
  Write-AuditLog "Phase 0: System-wide deploy..."
  $deployScript = Join-Path $RepoRoot "RUN-DEPLOY-FULL-SYSTEM.ps1"
  if (Test-Path $deployScript) {
    & powershell -ExecutionPolicy Bypass -File $deployScript
    if ($LASTEXITCODE -ne 0) {
      Write-AuditLog "WARN: deploy exited $LASTEXITCODE"
    } else {
      Write-AuditLog "Deploy finished OK"
    }
  } else {
    Write-AuditLog "WARN: RUN-DEPLOY-FULL-SYSTEM.ps1 not found - skip deploy"
  }
}

Write-AuditLog "Tier 1: Header verification (production-safe)..."
$headerScript = Join-Path $ScriptDir "run-tier1-header-check.ps1"
& powershell -ExecutionPolicy Bypass -File $headerScript -BaseUrl $ProductionUrl

Write-AuditLog "Tier 1: Passive ZAP scan..."
$tier1Script = Join-Path $ScriptDir "run-tier1-passive-scan.ps1"
if (Test-Path $tier1Script) {
  try {
    & powershell -ExecutionPolicy Bypass -File $tier1Script -Target $ProductionUrl -ProjectRoot $SecurityRoot
    if ($LASTEXITCODE -ne 0) {
      Write-AuditLog "WARN: ZAP passive scan skipped or failed (install ZAP for full scan)"
    }
  } catch {
    Write-AuditLog "WARN: ZAP passive scan error (non-fatal)"
  }
}

Write-AuditLog "Tier 7: npm audit + secret grep..."
$prevEap = $ErrorActionPreference
$ErrorActionPreference = "Continue"
Push-Location $RepoRoot
try {
  if (Test-Path "package.json") {
    $npmOut = Join-Path $ReportDir "json\npm-audit-$stamp.json"
    npm audit --json 2>$null | Out-File -FilePath $npmOut -Encoding utf8
    Write-AuditLog "npm audit saved"
  }

  $secretPatterns = @(
    'password\s*=\s*[''"]'
    'api_key\s*='
    'JWT_SECRET\s*='
    'BEGIN RSA PRIVATE'
  )
  $grepOut = Join-Path $ReportDir "json\secret-grep-$stamp.json"
  $hits = @()
  Get-ChildItem -Path $RepoRoot -Include *.js, *.env*, *.json -Recurse -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch 'node_modules|\.git|security\\reports' } |
    ForEach-Object {
      $content = Get-Content $_.FullName -Raw -ErrorAction SilentlyContinue
      if (-not $content) { return }
      foreach ($pat in $secretPatterns) {
        if ($content -match $pat) {
          $hits += @{ file = $_.FullName; pattern = $pat }
        }
      }
    }
  $hits | ConvertTo-Json | Set-Content -Path $grepOut -Encoding utf8
  Write-AuditLog "Secret grep: $($hits.Count) potential hits (review manually)"
} finally {
  Pop-Location
  $ErrorActionPreference = $prevEap
}

Write-AuditLog "Internal security scan service..."
Push-Location $RepoRoot
try {
  if (Test-Path "scripts\pentest-vulnerability-report.js") {
    node scripts/pentest-vulnerability-report.js 2>&1 | Tee-Object -FilePath $MasterLog -Append
  }
} catch {
  Write-AuditLog "WARN: pentest-vulnerability-report failed (non-fatal)"
} finally {
  Pop-Location
}

Write-AuditLog "Phase 13: Executive report..."
$execScript = Join-Path $ScriptDir "generate-executive-report.ps1"
& powershell -ExecutionPolicy Bypass -File $execScript -ProductionUrl $ProductionUrl

if ($Tier1Only) {
  Write-AuditLog "Tier1Only - stopping before staging active scans"
  Write-AuditLog "Complete. Master log: $MasterLog"
  exit 0
}

if (-not $StagingUrl) {
  Write-AuditLog ""
  Write-AuditLog "Tiers 3-6 require staging. Re-run with -StagingUrl https://staging.theimis.com"
  Write-AuditLog "Active scans are BLOCKED on production per directive."
  Write-AuditLog "Complete. Master log: $MasterLog"
  exit 0
}

Write-AuditLog "Staging active suite on $StagingUrl"
$stagingScript = Join-Path $ScriptDir "run-staging-active-scan.ps1"
& powershell -ExecutionPolicy Bypass -File $stagingScript -StagingUrl $StagingUrl -SkipConfirm
Write-AuditLog "Audit orchestrator complete. Master log: $MasterLog"
