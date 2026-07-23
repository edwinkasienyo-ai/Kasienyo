# Phase 13 - Generate executive + technical security reports from scan artifacts
param(
  [string]$ProductionUrl = "https://www.theimis.com"
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$SecurityRoot = Split-Path -Parent $ScriptDir
$RepoRoot = Split-Path -Parent $SecurityRoot

$HtmlDir = Join-Path $SecurityRoot "reports\html"
$JsonDir = Join-Path $SecurityRoot "reports\json"
$MdDir = Join-Path $SecurityRoot "reports\markdown"
New-Item -ItemType Directory -Path $HtmlDir, $JsonDir, $MdDir -Force | Out-Null | Out-Null

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$tier1 = Get-ChildItem (Join-Path $JsonDir "tier1-*.json") -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
$npmAudit = Get-ChildItem (Join-Path $JsonDir "npm-audit-*.json") -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
$internal = Join-Path $RepoRoot "data\pentest-vulnerability-report.json"

$score = 100
$findings = @()
if ($tier1) {
  $t1 = Get-Content $tier1.FullName -Raw | ConvertFrom-Json
  foreach ($f in @($t1.findings)) {
    $findings += $f
    if ($f.severity -eq "High") { $score -= 15 }
    elseif ($f.severity -eq "Medium") { $score -= 8 }
    elseif ($f.severity -eq "Low") { $score -= 3 }
  }
}
if ($score -lt 0) { $score = 0 }

$summary = @{
  generated_at = (Get-Date).ToUniversalTime().ToString("o")
  platform = "THE-IMIS"
  production_url = $ProductionUrl
  security_score = $score
  tier1_source = if ($tier1) { $tier1.Name } else { "none" }
  npm_audit_source = if ($npmAudit) { $npmAudit.Name } else { "none" }
  internal_report = Test-Path $internal
  finding_count = $findings.Count
  owasp_top10 = @{
    A01_broken_access_control = "Tier 4 staging RBAC tests required"
    A02_cryptographic_failures = "TLS/HSTS verified Tier 1"
    A03_injection = "Tier 3 staging active scan required"
    A04_insecure_design = "Tier 2 auth audit required"
    A05_security_misconfiguration = "Tier 1 headers/CSP"
    A06_vulnerable_components = "Tier 7 npm audit"
    A07_auth_failures = "Tier 2 + staging"
    A08_integrity_failures = "SRI Tier 1"
    A09_logging_failures = "Audit module review"
    A10_ssrf = "Tier 3 staging"
  }
  remediation_roadmap = @(
    @{ priority = 1; item = "Deploy Tier 1 fixes system-wide"; status = "ready" },
    @{ priority = 2; item = "Re-run passive ZAP + header check"; status = "after deploy" },
    @{ priority = 3; item = "Staging: seed test-users + active scan"; status = "blocked until STAGING_URL" },
    @{ priority = 4; item = "RBAC matrix all roles"; status = "staging" },
    @{ priority = 5; item = "Finance/exam business logic tests"; status = "staging" }
  )
}

$jsonOut = Join-Path $JsonDir "executive-summary-$stamp.json"
$summary | ConvertTo-Json -Depth 8 | Set-Content $jsonOut -Encoding UTF8

$md = @"
# THE-IMIS Security Executive Report
Generated: $($summary.generated_at)

| Metric | Value |
|--------|-------|
| Security score | **$score / 100** |
| Production URL | $ProductionUrl |
| Tier 1 findings | $($findings.Count) |
| Internal scan | $(if (Test-Path $internal) { 'yes' } else { 'no' }) |

## Prioritized remediation
$(
($summary.remediation_roadmap | ForEach-Object { "- P$($_.priority): $($_.item) ($($_.status))" }) -join "`n"
)

## OWASP Top 10 (2021) checklist
See JSON report for full mapping.

## Artifacts
- JSON: $jsonOut
- Run ZAP HTML report under ``security/reports/html/``
"@

$mdOut = Join-Path $MdDir "executive-report-$stamp.md"
Set-Content -Path $mdOut -Value $md -Encoding UTF8

$html = @"
<!DOCTYPE html><html><head><meta charset="utf-8"><title>THE-IMIS Security Dashboard</title>
<style>body{font-family:Segoe UI,sans-serif;margin:2rem;background:#0f172a;color:#e2e8f0}
.card{background:#1e293b;padding:1.5rem;border-radius:8px;max-width:720px}
.score{font-size:3rem;color:#22c55e}</style></head><body>
<div class="card"><h1>THE-IMIS Security Dashboard</h1>
<p class="score">$score / 100</p>
<p>Production: $ProductionUrl</p>
<p>Tier 1 findings: $($findings.Count)</p>
<p>Generated: $($summary.generated_at)</p></div></body></html>
"@
$htmlOut = Join-Path $HtmlDir "executive-dashboard-$stamp.html"
Set-Content -Path $htmlOut -Value $html -Encoding UTF8

Write-Host "Executive report: $mdOut" -ForegroundColor Green
Write-Host "Dashboard HTML: $htmlOut" -ForegroundColor Green
Write-Host "JSON summary: $jsonOut" -ForegroundColor Green
