# Phase 2 — Create THE-IMIS security folder structure
$ErrorActionPreference = "Stop"
$SecurityRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
if ((Split-Path -Leaf $SecurityRoot) -eq "scripts") {
  $SecurityRoot = Split-Path -Parent $SecurityRoot
}

$dirs = @(
  "reports", "reports/html", "reports/pdf", "reports/json", "reports/xml", "reports/markdown",
  "zap", "zap/scripts", "zap/policies", "zap/contexts",
  "test-data", "test-users", "screenshots", "logs",
  "api-tests", "sqlmap", "nmap", "wordlists", "backups", "remediation"
)

foreach ($rel in $dirs) {
  $path = Join-Path $SecurityRoot $rel
  if (-not (Test-Path $path)) {
    New-Item -ItemType Directory -Path $path -Force | Out-Null
  }
  $keep = Join-Path $path ".gitkeep"
  if (-not (Test-Path $keep)) {
    Set-Content -Path $keep -Value "" -Encoding UTF8
  }
}

Write-Host "Security structure ready under $SecurityRoot" -ForegroundColor Green
