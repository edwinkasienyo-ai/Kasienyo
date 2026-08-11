# Hot-sync rev621 SSD login + exam generation nginx timeout fix
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
if (-not (Test-Path $KEY)) { $KEY = "$env:USERPROFILE\.ssh\id_rsa" }
$VPS = "root@46.202.135.220"
$Root = $PSScriptRoot
$Stamp = "rev621-ssd-exam-timeout"

Write-Host "=== IMIS targeted deploy ($Stamp) ===" -ForegroundColor Cyan

$files = @(
  "src/bootstrap/legacy/misc-routes.js",
  "src/bootstrap/shared.js",
  "deploy/nginx-docker.conf",
  "deploy/nginx-host-ssl-proxy.conf",
  "scripts/restore-user-952252-ssd.js",
  "scripts/vps-hot-sync-v619.sh",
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
  & scp.exe -i $KEY -o StrictHostKeyChecking=no $local "${VPS}:/var/www/imis/$($f -replace '\\','/')"
  if ($LASTEXITCODE -ne 0) { throw "SCP failed for $f" }
}

$remoteCmd = @"
cd /var/www/imis && \
sed -i 's/\r$//' scripts/vps-hot-sync-v619.sh scripts/restore-user-952252-ssd.js 2>/dev/null; \
chmod +x scripts/vps-hot-sync-v619.sh; \
if [ -f /etc/nginx/sites-available/imis ]; then cp deploy/nginx-host-ssl-proxy.conf /etc/nginx/sites-available/imis && nginx -t && systemctl reload nginx; fi; \
bash scripts/vps-hot-sync-v619.sh $Stamp; \
docker exec imis_nginx nginx -t && docker exec imis_nginx nginx -s reload; \
docker exec imis_app node /app/scripts/restore-user-952252-ssd.js; \
docker restart imis_app; \
sleep 20; \
docker exec imis_app wget -qO- http://127.0.0.1:5002/api/build-info 2>/dev/null | head -c 400; \
echo; \
docker exec imis_app node -e "const {query}=require('./src/config/db'); query('SELECT username,role FROM users WHERE username=?',['952252']).then(r=>{console.log(JSON.stringify(r));process.exit(0);}).catch(e=>{console.error(e);process.exit(1);});"
"@

& ssh.exe -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
if ($LASTEXITCODE -ne 0) { Write-Warning "Deploy exit code $LASTEXITCODE" }

Write-Host "=== DEPLOY OK ($Stamp) ===" -ForegroundColor Green
