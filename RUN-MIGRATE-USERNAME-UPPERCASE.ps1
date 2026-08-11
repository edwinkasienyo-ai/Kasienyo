# Run from project root: .\RUN-MIGRATE-USERNAME-UPPERCASE.ps1
Set-Location $PSScriptRoot
Write-Host "Running IMIS username uppercase migration..."
node scripts/migrate-usernames-uppercase.js
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Done."
