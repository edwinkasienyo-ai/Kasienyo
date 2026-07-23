# IMIS — start with Laragon MySQL (recommended on your PC)
# Right-click → Run with PowerShell, or paste into terminal from project folder.

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "=== IMIS + Laragon quick start ===" -ForegroundColor Cyan

Write-Host "`n1) Stopping Docker MySQL (avoids fighting Laragon on port 3306)..." -ForegroundColor Yellow
docker stop imis-mysql imis_mysql 2>$null | Out-Null

Write-Host "2) Testing MySQL (Laragon should be Started in Laragon UI)..." -ForegroundColor Yellow
node scripts/preflight-mysql.js
if ($LASTEXITCODE -ne 0) {
  Write-Host "`nOpen Laragon → Start All → wait until MySQL is green, then run this script again." -ForegroundColor Red
  exit 1
}

Write-Host "3) Syncing dashboard CSS/JS cache versions..." -ForegroundColor Yellow
node scripts/sync-dashboard-asset-versions.js

Write-Host "`n4) Starting IMIS (Ctrl+C to stop)..." -ForegroundColor Green
Write-Host "   Open: http://localhost:5002/dashboard.html" -ForegroundColor Green
Write-Host "   Then press Ctrl+Shift+R (hard refresh)`n" -ForegroundColor Green
npm run dev
