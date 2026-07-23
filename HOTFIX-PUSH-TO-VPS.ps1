# Quick push of dashboard + polyfill fixes to Hostinger (no full tarball)
# Usage: .\HOTFIX-PUSH-TO-VPS.ps1
# Prefer full list: .\scripts\hotfix-public-to-vps.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = $PSScriptRoot

$files = @(
  "public\imis-browser-polyfill.js",
  "public\imis-frontend-guard.js",
  "public\dashboard.html",
  "public\dashboard.js",
  "public\dashboard-photo-layout.js",
  "public\index.html",
  "public\admission-portal.html",
  "public\institution-application.html",
  "public\vacancies-portal.html",
  "public\styles\theimis-login.css"
)

foreach ($f in $files) {
  $local = Join-Path $Root $f
  if (-not (Test-Path $local)) { Write-Error "Missing $local"; exit 1 }
  $remotePath = "$RemoteBase/" + ($f -replace '\\','/')
  Write-Host "Uploading $f -> $remotePath"
  scp -o StrictHostKeyChecking=accept-new $local "root@${VpsHost}:${remotePath}"
  if ($LASTEXITCODE -ne 0) { Write-Error "SCP failed for $f"; exit 1 }
}

Write-Host "Done. On VPS run: cd /var/www/imis && docker compose -f docker-compose.prod.yml restart nginx app"
Write-Host "Then hard-refresh: https://www.theimis.com/ and https://www.theimis.com/dashboard.html"
Write-Host "Confirm <head> loads /imis-browser-polyfill.js before dashboard scripts."
