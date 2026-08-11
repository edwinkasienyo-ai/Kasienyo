# Run from project folder — NOT from C:\WINDOWS\System32
$ErrorActionPreference = "Stop"
Set-Location "$PSScriptRoot"
$env:PORT = if ($env:PORT) { $env:PORT } else { "5081" }
Write-Host "MoE dashboard tests against http://127.0.0.1:$($env:PORT)" -ForegroundColor Cyan
node scripts/test-moe-dashboard-auth.js
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node scripts/test-moe-dashboard-local.js
