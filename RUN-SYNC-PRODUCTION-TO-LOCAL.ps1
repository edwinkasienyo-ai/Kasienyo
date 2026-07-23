# Pull Wanyama (or any institution) from www.theimis.com production into local MySQL
param(
  [string]$InstitutionCode = "043/CS/001",
  [int]$InstitutionId = 4,
  [string]$Remote = "root@46.202.135.220",
  [string]$FromFile = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

Write-Host "Project folder: $Root" -ForegroundColor Cyan
Write-Host "Syncing institution $InstitutionCode from production to local DB…" -ForegroundColor Cyan

$argsList = @("scripts/sync-institution-from-production.js", "--code=$InstitutionCode", "--remote=$Remote")
if ($InstitutionId -gt 0) { $argsList += "--id=$InstitutionId" }
if ($FromFile) { $argsList += "--from-file=$FromFile" }

node @argsList
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Done. Online changes for $InstitutionCode are now in your local database." -ForegroundColor Green
Write-Host "Tip: run this again after you change data on www.theimis.com" -ForegroundColor Yellow
