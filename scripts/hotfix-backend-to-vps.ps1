# Deploy backend fixes (CS institution code, question bank APIs) into running imis_app
# Usage: .\scripts\hotfix-backend-to-vps.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = Split-Path $PSScriptRoot -Parent

$files = @(
  "src\app.js",
  "src\config\registrationData.js",
  "src\config\cbcLibrary.js",
  "src\services\platformQuestionBankFileService.js",
  "src\server.js",
  "docker-compose.prod.yml"
)

foreach ($f in $files) {
  $local = Join-Path $Root $f
  if (-not (Test-Path $local)) {
    Write-Error "Missing $local"
    exit 1
  }
  $remotePath = "$RemoteBase/" + ($f -replace '\\', '/')
  Write-Host "Uploading $f -> $remotePath"
  scp -o StrictHostKeyChecking=accept-new $local "root@${VpsHost}:${remotePath}"
  if ($LASTEXITCODE -ne 0) { exit 1 }
}

Write-Host ""
Write-Host "Patching app.js (category CS aliases) on VPS..."
$patchApp = @'
cd /var/www/imis
grep -n 'public:/app/public' docker-compose.prod.yml 2>/dev/null && sed -i '/public:\/app\/public/d' docker-compose.prod.yml || true
sed -i '/Host public/d' docker-compose.prod.yml 2>/dev/null || true
grep -q '^NGINX_PORT_BIND=' .env 2>/dev/null && sed -i 's|^NGINX_PORT_BIND=.*|NGINX_PORT_BIND=127.0.0.1:8080:80|' .env || echo 'NGINX_PORT_BIND=127.0.0.1:8080:80' >> .env
grep -q '^USE_HOST_SSL=' .env 2>/dev/null && sed -i 's|^USE_HOST_SSL=.*|USE_HOST_SSL=1|' .env || echo 'USE_HOST_SSL=1' >> .env
export COMPOSE_WAIT=0
docker compose -f docker-compose.prod.yml up -d --no-wait app 2>/dev/null || docker compose -f docker-compose.prod.yml up -d app
sleep 20
for f in src/config/registrationData.js src/config/cbcLibrary.js src/services/platformQuestionBankFileService.js src/server.js src/app.js; do
  docker cp "$f" imis_app:/app/"$f"
done
docker exec -u root imis_app chown -R imis:imis /app/src 2>/dev/null || true
docker restart imis_app
sleep 50
docker compose -f docker-compose.prod.yml up -d --no-wait --no-deps nginx 2>/dev/null || docker compose -f docker-compose.prod.yml up -d --no-deps nginx
docker start imis_nginx 2>/dev/null || true
sleep 8
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
curl -sS -o /dev/null -w '8080=%{http_code}\n' http://127.0.0.1:8080/ || true
nginx -t && systemctl reload nginx
docker logs imis_app --tail 20
echo ""
'@
ssh -o StrictHostKeyChecking=accept-new "root@${VpsHost}" $patchApp

Write-Host ""
Write-Host "Verify in browser: Register Institution -> Comprehensive (CS) -> pick county -> code shows e.g. 047/CS/001"
