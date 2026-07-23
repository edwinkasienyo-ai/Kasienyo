# Run Wanyama institution + learner seed (always from project folder)
param(
  [switch]$RegisterOnly,
  [switch]$Force,
  [int]$InstitutionId = 0
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

Write-Host "Project folder: $Root" -ForegroundColor Cyan
Write-Host ""
Write-Host "*** LOCAL DATABASE ONLY - does NOT update www.theimis.com ***" -ForegroundColor Yellow
Write-Host "For the live website, run: RUN-SEED-WANYAMA-WEBSITE.ps1" -ForegroundColor Yellow
Write-Host ""

$argsList = @("scripts/ensure-wanyama-institution.js")
if ($RegisterOnly) { $argsList += "--register-only" }
if ($Force) { $argsList += "--force" }
if ($InstitutionId -gt 0) { $argsList += "--institution-id=$InstitutionId" }

node @argsList
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Done. Wanyama seed completed." -ForegroundColor Green
