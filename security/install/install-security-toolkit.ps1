# THE-IMIS Security Toolkit Installer - Phase 1
param(
  [string]$LogDir = ""
)

$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if (-not $LogDir) { $LogDir = Join-Path $Root "logs" }

$dirs = @(
  "reports", "reports/html", "reports/pdf", "reports/json", "reports/xml",
  "zap", "zap/scripts", "zap/policies", "test-data", "test-users",
  "screenshots", "logs", "api-tests", "sqlmap", "nmap", "wordlists", "backups", "remediation"
) | ForEach-Object { Join-Path $Root $_ }

foreach ($d in $dirs) {
  if (-not (Test-Path $d)) { New-Item -ItemType Directory -Path $d -Force | Out-Null }
}

$LogFile = Join-Path $LogDir ("install-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".log")

function Write-InstallLog {
  param([string]$Message)
  $line = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $Message"
  Add-Content -Path $LogFile -Value $line
  Write-Host $line
}

Write-InstallLog "=== THE-IMIS Security Toolkit Install ==="

$tools = @(
  @{ Name = "OWASP ZAP"; Check = "zap"; Install = "winget install -e --id ZAP.ZAP --accept-package-agreements --accept-source-agreements" },
  @{ Name = "Nmap"; Check = "nmap"; Install = "winget install -e --id Insecure.Nmap --accept-package-agreements --accept-source-agreements" },
  @{ Name = "Nikto"; Check = "nikto"; Install = "winget install -e --id Sullo.Nikto --accept-package-agreements --accept-source-agreements" },
  @{ Name = "ffuf"; Check = "ffuf"; Install = "winget install -e --id ffuf.ffuf --accept-package-agreements --accept-source-agreements" },
  @{ Name = "Node.js"; Check = "node"; Install = "winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements" },
  @{ Name = "Newman"; Check = "newman"; Install = "npm install -g newman" },
  @{ Name = "Git"; Check = "git"; Install = "winget install -e --id Git.Git --accept-package-agreements --accept-source-agreements" }
)

$results = @()
foreach ($t in $tools) {
  $found = Get-Command $t.Check -ErrorAction SilentlyContinue
  if ($found) {
    Write-InstallLog ("OK " + $t.Name + " at " + $found.Source)
    $results += @{ tool = $t.Name; status = "installed"; path = $found.Source }
  } else {
    Write-InstallLog ("INSTALL " + $t.Name + "...")
    try {
      Invoke-Expression $t.Install 2>&1 | Out-Null
      $found2 = Get-Command $t.Check -ErrorAction SilentlyContinue
      if ($found2) {
        Write-InstallLog ("OK " + $t.Name + " installed")
        $results += @{ tool = $t.Name; status = "installed_now"; path = $found2.Source }
      } else {
        Write-InstallLog ("WARN " + $t.Name + " - install manually")
        $results += @{ tool = $t.Name; status = "manual_required" }
      }
    } catch {
      Write-InstallLog ("FAIL " + $t.Name + " - " + $_.Exception.Message)
      $results += @{ tool = $t.Name; status = "failed"; error = $_.Exception.Message }
    }
  }
}

foreach ($pyTool in @("sqlmap", "dirsearch")) {
  $pyCmd = Get-Command python -ErrorAction SilentlyContinue
  if ($pyCmd) {
    Write-InstallLog ("Python available - install " + $pyTool + " via pip or GitHub")
  }
}

foreach ($browser in @("chrome", "firefox")) {
  $b = Get-Command $browser -ErrorAction SilentlyContinue
  if ($b) {
    Write-InstallLog ("OK Browser: " + $browser)
  } else {
    Write-InstallLog ("INFO Browser " + $browser + " not in PATH (optional for ZAP)")
  }
}

$summaryFile = Join-Path $LogDir "install-summary.json"
$results | ConvertTo-Json -Depth 4 | Set-Content -Path $summaryFile -Encoding utf8
Write-InstallLog ("Install log: " + $LogFile)
Write-InstallLog ("Summary: " + $summaryFile)
Write-InstallLog "=== Done. Next: run-tier1-passive-scan.ps1 ==="
