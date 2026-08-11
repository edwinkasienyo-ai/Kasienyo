# Pre-deploy checklist — rev626-username-uppercase
$Root = $PSScriptRoot
Set-Location $Root

Write-Host "=== rev626 pre-deploy checks ===" -ForegroundColor Cyan

$checks = @(
  @{ file = "public/dashboard.js"; pattern = "CLIENT_UI_BUNDLE_ID = `"rev626-username-uppercase`"" },
  @{ file = "public/index.html"; pattern = "main.js?v=rev626-username-uppercase" },
  @{ file = "public/js/imis-dashboard-asset-rev.js"; pattern = "rev626-username-uppercase" },
  @{ file = ".env"; pattern = "IIMS_BUILD_STAMP=rev626-username-uppercase" }
)

foreach ($c in $checks) {
  $path = Join-Path $Root $c.file
  $text = Get-Content $path -Raw -ErrorAction SilentlyContinue
  if ($text -and $text.Contains($c.pattern)) {
    Write-Host "OK  $($c.file)" -ForegroundColor Green
  } else {
    Write-Host "FAIL $($c.file)" -ForegroundColor Red
  }
}

Write-Host ""
Write-Host "Deploy: .\RUN-DEPLOY-V626-username-uppercase.ps1" -ForegroundColor Yellow
Write-Host "Migrate: .\RUN-MIGRATE-USERNAME-UPPERCASE.ps1" -ForegroundColor Yellow
