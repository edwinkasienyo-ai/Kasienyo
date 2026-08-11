# Hot-sync rev622 SSD/SD login fix (seed role downgrade + portal labels)
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
if (-not (Test-Path $KEY)) { $KEY = "$env:USERPROFILE\.ssh\id_rsa" }
$VPS = "root@46.202.135.220"
$Root = $PSScriptRoot
$Stamp = "rev622-ssd-sd-login"

Write-Host "=== IMIS targeted deploy ($Stamp) ===" -ForegroundColor Cyan

$files = @(
  "src/server.js",
  "src/bootstrap/legacy/misc-routes.js",
  "scripts/restore-user-952252-ssd.js",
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
  & ssh.exe -i $KEY -o StrictHostKeyChecking=no $VPS "mkdir -p /var/www/imis/$($remoteDir -replace '\\','/')"
  & scp.exe -i $KEY -o StrictHostKeyChecking=no $local "${VPS}:/var/www/imis/$($f -replace '\\','/')}"
  if ($LASTEXITCODE -ne 0) { throw "SCP failed for $f" }
}

$remoteCmd = "cd /var/www/imis; sed -i 's/\r$//' scripts/vps-hot-sync-v619.sh scripts/restore-user-952252-ssd.js 2>/dev/null; chmod +x scripts/vps-hot-sync-v619.sh; if grep -q '^SYSTEM_DEVELOPER_USERNAME=952252' .env 2>/dev/null; then sed -i 's/^SYSTEM_DEVELOPER_USERNAME=952252$/SYSTEM_DEVELOPER_USERNAME=/' .env; fi; bash scripts/vps-hot-sync-v619.sh $Stamp; docker exec imis_app node /app/scripts/restore-user-952252-ssd.js; docker restart imis_app; sleep 25; docker exec imis_app node /app/scripts/restore-user-952252-ssd.js"

& ssh.exe -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
if ($LASTEXITCODE -ne 0) { Write-Warning "Deploy exit code $LASTEXITCODE" }

Write-Host "=== DEPLOY OK ($Stamp) ===" -ForegroundColor Green
