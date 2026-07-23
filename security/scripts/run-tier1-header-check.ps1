# Tier 1 - Verify the 9 ZAP findings via HTTP headers (no ZAP required)
param(
  [string]$BaseUrl = "https://www.theimis.com"
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$SecurityRoot = Split-Path -Parent $ScriptDir
$JsonDir = Join-Path $SecurityRoot "reports\json"
$LogDir = Join-Path $SecurityRoot "logs"
New-Item -ItemType Directory -Path $JsonDir, $LogDir -Force | Out-Null | Out-Null

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$targets = @(
  @{ path = "/"; name = "homepage" },
  @{ path = "/institution-application.html"; name = "institution-application" },
  @{ path = "/icon.svg"; name = "icon-svg" },
  @{ path = "/uploads/index-hero.jpg"; name = "uploads-hero" },
  @{ path = "/site.webmanifest"; name = "webmanifest" },
  @{ path = "/main.js?v=575"; name = "main-js" }
)

function Get-HeaderMap($url) {
  try {
    $resp = Invoke-WebRequest -Uri $url -Method Head -UseBasicParsing -TimeoutSec 30
    $map = @{}
    foreach ($k in $resp.Headers.Keys) {
      $map[$k.ToLower()] = ($resp.Headers[$k] -join ", ")
    }
    return @{ ok = $true; status = $resp.StatusCode; headers = $map; body = $null }
  } catch {
    if ($_.Exception.Response) {
      $r = $_.Exception.Response
      $map = @{}
      foreach ($h in $r.Headers.AllKeys) { $map[$h.ToLower()] = ($r.Headers[$h] -join ", ") }
      return @{ ok = $false; status = [int]$r.StatusCode; headers = $map; error = $_.Exception.Message }
    }
    return @{ ok = $false; status = 0; headers = @{}; error = $_.Exception.Message }
  }
}

$findings = @()
foreach ($t in $targets) {
  $url = ($BaseUrl.TrimEnd("/") + $t.path)
  Write-Host "Checking $url ..."
  $res = Get-HeaderMap $url
  $h = $res.headers

  $csp = $h["content-security-policy"]
  if ($csp -and ($csp -match "unsafe-inline")) {
    $findings += @{ severity = "Medium"; check = "CSP unsafe-inline"; url = $url; detail = $csp }
  }

  $hsts = @($h.GetEnumerator() | Where-Object { $_.Key -eq "strict-transport-security" })
  if ($t.name -match "uploads|icon|webmanifest|main-js" -and -not $h["strict-transport-security"]) {
    $findings += @{ severity = "Medium"; check = "HSTS missing"; url = $url }
  }
  if (($h["strict-transport-security"] -split ",").Count -gt 1) {
    $findings += @{ severity = "Low"; check = "HSTS duplicate"; url = $url; detail = $h["strict-transport-security"] }
  }

  if (-not $h["x-content-type-options"]) {
    $findings += @{ severity = "Low"; check = "X-Content-Type-Options missing"; url = $url }
  }

  if ($t.name -eq "webmanifest" -and -not $h["cache-control"]) {
    $findings += @{ severity = "Info"; check = "Cache-Control missing on webmanifest"; url = $url }
  }

  if ($h["server"] -match "nginx/\d|Apache/\d") {
    $findings += @{ severity = "Low"; check = "Server version leak"; url = $url; detail = $h["server"] }
  }
}

# SRI on homepage HTML
try {
  $html = (Invoke-WebRequest -Uri ($BaseUrl.TrimEnd("/") + "/") -UseBasicParsing -TimeoutSec 30).Content
  if ($html -match 'font-awesome' -and $html -notmatch 'integrity=') {
    $findings += @{ severity = "Medium"; check = "SRI missing on Font Awesome"; url = "$BaseUrl/" }
  }
  if ($html -match '574-otp-email-restore|Node server terminal') {
    $findings += @{ severity = "Info"; check = "Suspicious client string in index.html"; url = "$BaseUrl/" }
  }
} catch {
  $findings += @{ severity = "Info"; check = "Could not fetch homepage HTML"; url = $BaseUrl; detail = $_.Exception.Message }
}

$report = @{
  generated_at = (Get-Date).ToUniversalTime().ToString("o")
  base_url = $BaseUrl
  tier = 1
  finding_count = $findings.Count
  medium_or_high = @($findings | Where-Object { $_.severity -in @("High", "Medium") }).Count
  findings = $findings
  pass = (@($findings | Where-Object { $_.severity -in @("High", "Medium") }).Count -eq 0)
}

$outFile = Join-Path $JsonDir "tier1-header-check-$stamp.json"
$report | ConvertTo-Json -Depth 6 | Set-Content $outFile -Encoding UTF8

Write-Host ""
if ($report.pass) {
  Write-Host "Tier 1 header check PASSED (0 Medium/High). Report: $outFile" -ForegroundColor Green
  exit 0
}
Write-Host "Tier 1 header check FAILED ($($report.medium_or_high) Medium/High). Report: $outFile" -ForegroundColor Yellow
exit 1
