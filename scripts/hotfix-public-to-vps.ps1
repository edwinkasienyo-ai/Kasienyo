# Deploy ALL public/ assets into Docker imis_app (fixes "global is not defined" permanently).
# Live static files are served from /app/public INSIDE the container, not host disk alone.
#
# Usage: .\scripts\hotfix-public-to-vps.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = Split-Path $PSScriptRoot -Parent
$PublicDir = Join-Path $Root "public"

if (-not (Test-Path $PublicDir)) {
  Write-Error "Missing $PublicDir"
  exit 1
}

Write-Host "Uploading entire public/ tree -> ${RemoteBase}/public/"
scp -o StrictHostKeyChecking=accept-new -r "$PublicDir" "root@${VpsHost}:${RemoteBase}/"
if ($LASTEXITCODE -ne 0) { exit 1 }

$PasteGlobal = Join-Path $Root "PASTE-FIX-GLOBAL-DOCKER-NOW.txt"
$SyncSh = Join-Path $Root "scripts\sync-public-into-docker-on-vps.sh"
foreach ($extra in @($PasteGlobal, $SyncSh)) {
  $name = Split-Path $extra -Leaf
  $dest = if ($name -like "PASTE*") { "${RemoteBase}/$name" } else { "${RemoteBase}/scripts/$name" }
  scp -o StrictHostKeyChecking=accept-new $extra "root@${VpsHost}:${dest}"
  if ($LASTEXITCODE -ne 0) { exit 1 }
}

Write-Host ""
Write-Host "Syncing into Docker + verify..."
$remoteCmd = @"
set -e
cd $RemoteBase
chmod +x PASTE-FIX-GLOBAL-DOCKER-NOW.txt scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true
bash PASTE-FIX-GLOBAL-DOCKER-NOW.txt
"@
ssh -o StrictHostKeyChecking=accept-new "root@${VpsHost}" $remoteCmd
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host ""
Write-Host "Done. Hard refresh (Ctrl+Shift+R): https://www.theimis.com/dashboard.html"
Write-Host "  - View source must show inline /*IMIS*/ var global=..."
Write-Host "  - https://www.theimis.com/dashboard-photo-layout.js should contain 'const root' not 'global.'"
