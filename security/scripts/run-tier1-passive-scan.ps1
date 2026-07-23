# Tier 1 - Passive OWASP ZAP baseline scan (production-safe)
param(
  [string]$Target = "https://www.theimis.com",
  [string]$ProjectRoot = ""
)

$ErrorActionPreference = "Stop"
if (-not $ProjectRoot) {
  $ProjectRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
}

$ReportDir = Join-Path $ProjectRoot "reports"
$HtmlDir = Join-Path $ReportDir "html"
$JsonDir = Join-Path $ReportDir "json"
$LogDir = Join-Path $ProjectRoot "logs"
foreach ($d in @($ReportDir, $HtmlDir, $JsonDir, $LogDir)) {
  if (-not (Test-Path $d)) { New-Item -ItemType Directory -Path $d -Force | Out-Null }
}

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$LogFile = Join-Path $LogDir ("tier1-passive-" + $stamp + ".log")

function Write-ScanLog {
  param([string]$Message)
  $line = "[$(Get-Date -Format 'HH:mm:ss')] $Message"
  Add-Content -Path $LogFile -Value $line
  Write-Host $line
}

Write-ScanLog "=== Tier 1 Passive ZAP Scan ==="
Write-ScanLog ("Target: " + $Target)

$zapSh = Get-Command zap.sh -ErrorAction SilentlyContinue
$zapExe = Get-Command zap -ErrorAction SilentlyContinue
$zapCmd = $null
if ($zapSh) { $zapCmd = $zapSh.Source }
elseif ($zapExe) { $zapCmd = $zapExe.Source }

if (-not $zapCmd) {
  $zapPaths = @(
    "$env:ProgramFiles\ZAP\ZAP.exe",
    "${env:ProgramFiles(x86)}\ZAP\ZAP.exe",
    "$env:LOCALAPPDATA\Programs\ZAP\ZAP.exe"
  )
  foreach ($p in $zapPaths) {
    if (Test-Path $p) { $zapCmd = $p; break }
  }
}

if (-not $zapCmd) {
  Write-Host ""
  Write-Host "ZAP not found. Install first:" -ForegroundColor Yellow
  Write-Host "  powershell -ExecutionPolicy Bypass -File security\install\install-security-toolkit.ps1" -ForegroundColor White
  Write-Host ""
  Write-Host ("Or run ZAP manually: Quick Start -> Automated Scan -> " + $Target) -ForegroundColor Yellow
  exit 0
}

Write-ScanLog ("ZAP: " + $zapCmd)

$outHtml = Join-Path $HtmlDir ("imis-tier1-" + $stamp + ".html")
$outJson = Join-Path $JsonDir ("imis-tier1-" + $stamp + ".json")
$yaml = Join-Path $ProjectRoot "zap\imis-baseline-scan.yaml"

$baselinePy = Join-Path (Split-Path $zapCmd -Parent) "scripts\scripts\baseline\baseline.py"
if (-not (Test-Path $baselinePy)) {
  $baselinePy = Join-Path (Split-Path $zapCmd -Parent) "baseline.py"
}

if (Test-Path $baselinePy) {
  Write-ScanLog "Running baseline.py..."
  python $baselinePy -t $Target -r $outHtml -J $outJson 2>&1 | Tee-Object -FilePath $LogFile -Append
} else {
  Write-ScanLog "baseline.py not found - trying ZAP automation YAML"
  if (Test-Path $yaml) {
    & $zapCmd -cmd -autorun $yaml 2>&1 | Tee-Object -FilePath $LogFile -Append
  } else {
    Write-ScanLog ("Manual scan required. Open ZAP -> Automated Scan -> " + $Target)
    exit 1
  }
}

Write-ScanLog "Reports:"
Write-ScanLog ("  HTML: " + $outHtml)
Write-ScanLog ("  JSON: " + $outJson)
Write-ScanLog "=== Tier 1 scan complete. Target: zero Medium and High findings ==="
