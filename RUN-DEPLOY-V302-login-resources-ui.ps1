# Deploy v302: login/resources UI fixes (compact layout, resource types, welcome line)
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VPS = "root@46.202.135.220"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Test-Path $KEY)) { throw "SSH key not found: $KEY" }

$publicFiles = @("index.html", "resources.html", "main.js")
foreach ($f in $publicFiles) {
  $local = Join-Path $ROOT "public\$f"
  Write-Host "SCP $f -> /var/www/imis/public/"
  scp -i $KEY -o StrictHostKeyChecking=no $local "${VPS}:/var/www/imis/public/"
}

Write-Host "SCP public-resource-library.js -> /var/www/imis/routes/"
scp -i $KEY -o StrictHostKeyChecking=no "$ROOT\routes\public-resource-library.js" "${VPS}:/var/www/imis/routes/"

$remoteCmd = @"
pm2 restart imis
sleep 5
curl -s -o /dev/null -w 'resources:%{http_code}\n' http://127.0.0.1:5002/resources.html
curl -s http://127.0.0.1:5002/api/public/resource-library/filters | head -c 400
echo
pm2 list | grep imis
"@
ssh -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
Write-Host "DONE v302-login-resources-ui - hard refresh www.theimis.com (Ctrl+Shift+R)" -ForegroundColor Green
