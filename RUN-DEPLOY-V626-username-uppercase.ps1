# Deploy rev626-username-uppercase — uppercase usernames, credential auto-verify, login portal sections
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
if (-not (Test-Path $KEY)) { $KEY = "$env:USERPROFILE\.ssh\id_rsa" }
$VPS = "root@46.202.135.220"
$Root = $PSScriptRoot
$Stamp = "rev626-username-uppercase"

Write-Host "=== IMIS targeted deploy ($Stamp) ===" -ForegroundColor Cyan

$files = @(
  "src/server.js",
  "src/bootstrap/shared.js",
  "src/bootstrap/legacy/misc-routes.js",
  "src/bootstrap/legacy/institution-routes.js",
  "src/services/joelOminoStaffSeed.js",
  "routes/user-profile-registration.js",
  "scripts/migrate-usernames-uppercase.js",
  "scripts/vps-hot-sync-v619.sh",
  "public/main.js",
  "public/index.html",
  "public/dashboard.js",
  "public/dashboard.html",
  "public/js/imis-dashboard-asset-rev.js",
  "public/js/modules/assessment-academic/aa-rev.js"
)

foreach ($f in $files) {
  $local = Join-Path $Root $f
  if (-not (Test-Path $local)) { throw "Missing $local" }
  $remoteDir = Split-Path $f -Parent
  if ($remoteDir -and $remoteDir -ne ".") {
    & ssh.exe -i $KEY -o StrictHostKeyChecking=no $VPS "mkdir -p /var/www/imis/$($remoteDir -replace '\\','/')"
  }
  & scp.exe -i $KEY -o StrictHostKeyChecking=no $local "${VPS}:/var/www/imis/$($f -replace '\\','/')}"
  if ($LASTEXITCODE -ne 0) { throw "SCP failed for $f" }
  Write-Host "  synced $f" -ForegroundColor DarkGray
}

$remoteCmd = "cd /var/www/imis; sed -i 's/\r$//' scripts/vps-hot-sync-v619.sh scripts/migrate-usernames-uppercase.js 2>/dev/null; chmod +x scripts/vps-hot-sync-v619.sh; if grep -q '^IIMS_BUILD_STAMP=' .env 2>/dev/null; then sed -i 's|^IIMS_BUILD_STAMP=.*|IIMS_BUILD_STAMP=${Stamp}|' .env; else echo IIMS_BUILD_STAMP=${Stamp} >> .env; fi; bash scripts/vps-hot-sync-v619.sh ${Stamp}; docker cp scripts/migrate-usernames-uppercase.js imis_app:/app/scripts/migrate-usernames-uppercase.js; docker exec imis_app node /app/scripts/migrate-usernames-uppercase.js; docker exec imis_app wget -qO- http://127.0.0.1:5002/api/health/live"

& ssh.exe -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
if ($LASTEXITCODE -ne 0) { throw "Remote deploy failed with exit code $LASTEXITCODE" }

Write-Host ""
Write-Host "=== DEPLOY OK ($Stamp) ===" -ForegroundColor Green
Write-Host "Verify: index main.js?v=$Stamp, dashboard footer chip, /api/build-info build_stamp" -ForegroundColor Yellow
Write-Host "Hard-refresh login and dashboard (Ctrl+F5) after deploy." -ForegroundColor Yellow
