# Assessment & Academic — full module data audit (Joel Omino inst #3 by default)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Write-Host "Running AA data audit from: $PWD" -ForegroundColor Cyan
node scripts/aa-full-module-data-audit.js @args
exit $LASTEXITCODE
