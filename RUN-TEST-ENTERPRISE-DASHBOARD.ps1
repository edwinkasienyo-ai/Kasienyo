# Run from project folder — works even if PowerShell started in System32
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$env:PORT = if ($env:PORT) { $env:PORT } else { "5081" }
Write-Host "Project: $PSScriptRoot" -ForegroundColor Cyan
Write-Host "PORT=$env:PORT" -ForegroundColor DarkGray
node scripts/test-enterprise-dashboard-auth.js
