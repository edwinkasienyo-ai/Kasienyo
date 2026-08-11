# Hot-sync rev620 resources + SSD role fix
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
if (-not (Test-Path $KEY)) { $KEY = "$env:USERPROFILE\.ssh\id_rsa" }
$VPS = "root@46.202.135.220"
$Root = $PSScriptRoot
$Stamp = "rev620-resources-ssd-fix"

Write-Host "=== IMIS targeted deploy ($Stamp) ===" -ForegroundColor Cyan

$files = @(
  "src/auth/effectiveAuthContext.js",
  "routes/public-resource-library.js",
  "scripts/restore-user-952252-ssd.js",
  "scripts/vps-hot-sync-v619.sh",
  "scripts/vps-cleanup-residue.sh",
  "scripts/data/public-resource-catalog-matrix.js",
  "public/dashboard.js",
  "public/dashboard.html",
  "public/js/imis-dashboard-asset-rev.js",
  "public/js/modules/assessment-academic/aa-shared.js",
  "public/js/modules/assessment-academic/aa-rev.js"
)

foreach ($f in $files) {
  $local = Join-Path $Root $f
  if (-not (Test-Path $local)) { throw "Missing $local" }
  $remoteDir = Split-Path $f -Parent
  & ssh.exe -i $KEY -o StrictHostKeyChecking=no $VPS "mkdir -p /var/www/imis/$($remoteDir -replace '\\','/')"
  & scp.exe -i $KEY -o StrictHostKeyChecking=no $local "${VPS}:/var/www/imis/$($f -replace '\\','/')"
  if ($LASTEXITCODE -ne 0) { throw "SCP failed for $f" }
}

$remoteCmd = "cd /var/www/imis && sed -i 's/\r$//' scripts/vps-hot-sync-v619.sh scripts/vps-cleanup-residue.sh scripts/restore-user-952252-ssd.js 2>/dev/null; chmod +x scripts/vps-hot-sync-v619.sh scripts/vps-cleanup-residue.sh; bash scripts/vps-hot-sync-v619.sh $Stamp; docker exec imis_app node /app/scripts/restore-user-952252-ssd.js; docker restart imis_app; sleep 20; docker exec imis_app wget -qO- http://127.0.0.1:5002/api/public/resource-library?page=1`&limit=2 2>/dev/null | head -c 300"
& ssh.exe -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
if ($LASTEXITCODE -ne 0) { Write-Warning "Deploy exit code $LASTEXITCODE" }

Write-Host "=== DEPLOY OK ($Stamp) ===" -ForegroundColor Green
