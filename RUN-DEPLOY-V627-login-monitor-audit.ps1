# Deploy rev627-login-monitor-audit — login API fallback, users access monitor, AI scope guard
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
if (-not (Test-Path $KEY)) { $KEY = "$env:USERPROFILE\.ssh\id_rsa" }
$VPS = "root@46.202.135.220"
$Root = $PSScriptRoot
$Stamp = "rev627-login-monitor-audit"

Write-Host "=== IMIS targeted deploy ($Stamp) ===" -ForegroundColor Cyan

$files = @(
  "src/bootstrap/shared.js",
  "src/bootstrap/legacy/misc-routes.js",
  "src/services/dashboardAssistantService.js",
  "routes/security-users.js",
  "public/main.js",
  "public/index.html",
  "public/dashboard.js",
  "public/dashboard.html",
  "public/js/imis-dashboard-asset-rev.js",
  "public/resources.html",
  "public/js/imis-public-resources.js",
  "scripts/vps-hot-sync-v619.sh"
)

foreach ($f in $files) {
  $local = Join-Path $Root $f
  if (-not (Test-Path $local)) { throw "Missing $local" }
  $remoteDir = Split-Path $f -Parent
  if ($remoteDir -and $remoteDir -ne ".") {
    & ssh.exe -i $KEY -o StrictHostKeyChecking=no $VPS "mkdir -p /var/www/imis/$($remoteDir -replace '\\','/')"
  }
  & scp.exe -i $KEY -o StrictHostKeyChecking=no $local "${VPS}:/var/www/imis/$($f -replace '\\','/')"
  if ($LASTEXITCODE -ne 0) { throw "SCP failed for $f" }
  Write-Host "  synced $f" -ForegroundColor DarkGray
}

$remoteCmd = "cd /var/www/imis; sed -i 's/\r$//' scripts/vps-hot-sync-v619.sh 2>/dev/null; chmod +x scripts/vps-hot-sync-v619.sh; if grep -q '^IIMS_BUILD_STAMP=' .env 2>/dev/null; then sed -i 's|^IIMS_BUILD_STAMP=.*|IIMS_BUILD_STAMP=${Stamp}|' .env; else echo IIMS_BUILD_STAMP=${Stamp} >> .env; fi; bash scripts/vps-hot-sync-v619.sh ${Stamp}; docker exec imis_app wget -qO- http://127.0.0.1:5002/api/health/live"

& ssh.exe -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
if ($LASTEXITCODE -ne 0) { throw "Remote deploy failed with exit code $LASTEXITCODE" }

Write-Host ""
Write-Host "=== DEPLOY OK ($Stamp) ===" -ForegroundColor Green
Write-Host "Verify: index main.js?v=$Stamp, login credential errors, users directory with IP/location" -ForegroundColor Yellow
Write-Host "Hard-refresh login and dashboard (Ctrl+F5) after deploy." -ForegroundColor Yellow
