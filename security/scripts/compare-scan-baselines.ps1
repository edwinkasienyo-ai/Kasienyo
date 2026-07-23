# Phase 15 — Compare two Tier 1 JSON reports for regressions
param(
  [string]$Baseline = "",
  [string]$Current = ""
)

$ErrorActionPreference = "Stop"
$JsonDir = Join-Path (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)) "reports\json"

if (-not $Baseline) {
  $Baseline = (Get-ChildItem (Join-Path $JsonDir "tier1-header-check-*.json") | Sort-Object LastWriteTime | Select-Object -SkipLast 1 -Last 1).FullName
}
if (-not $Current) {
  $Current = (Get-ChildItem (Join-Path $JsonDir "tier1-header-check-*.json") | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName
}

if (-not (Test-Path $Baseline) -or -not (Test-Path $Current)) {
  Write-Host "Need baseline and current tier1 JSON reports in security/reports/json/" -ForegroundColor Yellow
  exit 1
}

$b = Get-Content $Baseline -Raw | ConvertFrom-Json
$c = Get-Content $Current -Raw | ConvertFrom-Json
$newFindings = @()
foreach ($f in @($c.findings)) {
  $key = "$($f.check)|$($f.url)"
  $old = @($b.findings | Where-Object { "$($_.check)|$($_.url)" -eq $key })
  if (-not $old) { $newFindings += $f }
}

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$out = Join-Path $JsonDir "regression-$stamp.json"
@{
  baseline = (Split-Path -Leaf $Baseline)
  current = (Split-Path -Leaf $Current)
  new_findings = $newFindings
  baseline_count = $b.finding_count
  current_count = $c.finding_count
  regression = ($newFindings.Count -gt 0)
} | ConvertTo-Json -Depth 6 | Set-Content $out

Write-Host "Regression report: $out (new: $($newFindings.Count))" -ForegroundColor $(if ($newFindings.Count -eq 0) { "Green" } else { "Yellow" })
