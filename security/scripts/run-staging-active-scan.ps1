# Phases 3-8 - Active security testing (STAGING ONLY - never production)
param(
  [Parameter(Mandatory = $true)]
  [string]$StagingUrl,
  [switch]$SkipConfirm
)

$ErrorActionPreference = "Stop"
if ($StagingUrl -match "theimis\.com" -and $StagingUrl -notmatch "staging|localhost|127\.0\.0\.1") {
  Write-Host "BLOCKED: Active scans cannot run against production ($StagingUrl)" -ForegroundColor Red
  exit 1
}

if (-not $SkipConfirm) {
  Write-Host "Active scan target: $StagingUrl" -ForegroundColor Yellow
  Write-Host "Press Ctrl+C to abort within 5 seconds..." -ForegroundColor Yellow
  Start-Sleep -Seconds 5
}

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$SecurityRoot = Split-Path -Parent $ScriptDir
$LogDir = Join-Path $SecurityRoot "logs"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$log = Join-Path $LogDir ("staging-active-" + $stamp + ".log")

function Write-StagingLog {
  param([string]$Message)
  $line = "[" + (Get-Date -Format "HH:mm:ss") + "] " + $Message
  Add-Content -Path $log -Value $line
  Write-Host $line
}

Write-StagingLog "=== Staging active scan suite ==="
Write-StagingLog ("Target: " + $StagingUrl)

$nmap = Get-Command nmap -ErrorAction SilentlyContinue
if ($nmap) {
  $targetHost = ([uri]$StagingUrl).Host
  Write-StagingLog ("Nmap quick scan on " + $targetHost)
  & nmap -sV -T4 --top-ports 100 $targetHost 2>&1 | Tee-Object -FilePath $log -Append
} else {
  Write-StagingLog "WARN: nmap not installed"
}

$nikto = Get-Command nikto -ErrorAction SilentlyContinue
if ($nikto) {
  Write-StagingLog "Nikto scan"
  $niktoOut = Join-Path $SecurityRoot ("reports\html\nikto-" + $stamp + ".txt")
  & nikto -h $StagingUrl -output $niktoOut 2>&1 | Tee-Object -FilePath $log -Append
}

$collection = Join-Path $SecurityRoot "api-tests\imis-staging.postman_collection.json"
$newman = Get-Command newman -ErrorAction SilentlyContinue
if ((Test-Path $collection) -and $newman) {
  Write-StagingLog "Newman API tests"
  $newmanOut = Join-Path $SecurityRoot ("reports\json\newman-" + $stamp + ".json")
  & newman run $collection --env-var ("baseUrl=" + $StagingUrl) --reporters cli,json --reporter-json-export $newmanOut 2>&1 | Tee-Object -FilePath $log -Append
} else {
  Write-StagingLog "INFO: Add Postman collection at security/api-tests/imis-staging.postman_collection.json"
}

$RepoRoot = Split-Path -Parent $SecurityRoot
Push-Location $RepoRoot
try {
  if (Test-Path "security\scripts\run-rbac-matrix.js") {
    Write-StagingLog "RBAC matrix"
    node security/scripts/run-rbac-matrix.js --base-url $StagingUrl 2>&1 | Tee-Object -FilePath $log -Append
  }
  if (Test-Path "security\scripts\run-business-logic-tests.js") {
    Write-StagingLog "Business logic tests"
    node security/scripts/run-business-logic-tests.js --base-url $StagingUrl 2>&1 | Tee-Object -FilePath $log -Append
  }
} finally {
  Pop-Location
}

Write-StagingLog ("Active staging suite complete. Log: " + $log)
Write-StagingLog "For full ZAP active scan, configure security/zap/imis-staging-active.yaml"
