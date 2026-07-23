# Upload public/ + src/app.js to VPS and sync into Docker (rev206 institution modules).
# Usage: .\scripts\hotfix-institution-modules-to-vps.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = Split-Path $PSScriptRoot -Parent
$PublicDir = Join-Path $Root "public"
$AppJs = Join-Path $Root "src\app.js"
$Paste = Join-Path $Root "PASTE-FIX-INSTITUTION-MODULES-NOW.txt"

if (-not (Test-Path $PublicDir)) { Write-Error "Missing public/"; exit 1 }
if (-not (Test-Path $AppJs)) { Write-Error "Missing src/app.js"; exit 1 }

Write-Host "Upload public/ -> ${RemoteBase}/public/"
scp -o StrictHostKeyChecking=accept-new -r "$PublicDir" "root@${VpsHost}:${RemoteBase}/"
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "Upload src/app.js"
scp -o StrictHostKeyChecking=accept-new $AppJs "root@${VpsHost}:${RemoteBase}/src/app.js"
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "Upload paste script"
scp -o StrictHostKeyChecking=accept-new $Paste "root@${VpsHost}:${RemoteBase}/PASTE-FIX-INSTITUTION-MODULES-NOW.txt"
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "Run paste on VPS..."
ssh -o StrictHostKeyChecking=accept-new "root@${VpsHost}" "cd $RemoteBase && bash PASTE-FIX-INSTITUTION-MODULES-NOW.txt"
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host ""
Write-Host "Done. Ctrl+Shift+R https://www.theimis.com/dashboard.html"
Write-Host "Confirm top bar shows: rev206-institution-modules"
