# Deploy v264 — PM2 cluster, memory tuning, marks cache, batch #56 stabilization
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VPS = "root@46.202.135.220"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path

$hotFiles = @(
  "src/services/examWorkflowPipelineService.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "ecosystem.config.js",
  "package.json",
  "Dockerfile",
  "docker-compose.prod.yml",
  "scripts/vps-exam-health-audit.js",
  "scripts/vps-exam-safe-cleanup.js",
  "scripts/vps-memory-remediation.sh",
  "scripts/vps-full-stabilize.sh",
  "scripts/vps-load-test-health.js",
  "scripts/vps-g9-process-moderation-batch56.js",
  "scripts/import-g9-blue-sst-cre-force.js"
)

foreach ($rel in $hotFiles) {
  $local = Join-Path $ROOT $rel
  if (-not (Test-Path $local)) { Write-Host "SKIP missing $rel"; continue }
  $base = Split-Path -Leaf $rel
  Write-Host "SCP $rel"
  scp -i $KEY -o StrictHostKeyChecking=no $local "${VPS}:/tmp/v264-$base"
}

$remoteScript = @'
set -e
IMIS_DIR=""
for d in /root/imis /root/BASIC-EDUCATION /opt/imis /var/www/imis; do
  if [ -f "$d/docker-compose.prod.yml" ]; then IMIS_DIR="$d"; break; fi
done
if [ -z "$IMIS_DIR" ]; then IMIS_DIR="/root"; fi
echo "IMIS_DIR=$IMIS_DIR"

bash /tmp/v264-vps-memory-remediation.sh 2>/dev/null || true

docker cp /tmp/v264-examWorkflowPipelineService.js imis_app:/app/src/services/examWorkflowPipelineService.js
docker cp /tmp/v264-imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js
docker cp /tmp/v264-dashboard.html imis_app:/app/public/dashboard.html
docker cp /tmp/v264-ecosystem.config.js imis_app:/app/ecosystem.config.js
docker cp /tmp/v264-package.json imis_app:/app/package.json
docker cp /tmp/v264-vps-exam-health-audit.js imis_app:/app/scripts/vps-exam-health-audit.js 2>/dev/null || true
docker cp /tmp/v264-vps-exam-safe-cleanup.js imis_app:/app/scripts/vps-exam-safe-cleanup.js 2>/dev/null || true
docker cp /tmp/v264-vps-full-stabilize.sh imis_app:/app/scripts/vps-full-stabilize.sh 2>/dev/null || true
docker cp /tmp/v264-vps-load-test-health.js imis_app:/app/scripts/vps-load-test-health.js 2>/dev/null || true
docker cp /tmp/v264-vps-g9-process-moderation-batch56.js imis_app:/app/scripts/vps-g9-process-moderation-batch56.js 2>/dev/null || true
docker cp /tmp/v264-import-g9-blue-sst-cre-force.js imis_app:/app/scripts/import-g9-blue-sst-cre-force.js 2>/dev/null || true

echo "Installing pm2 in container..."
docker exec imis_app npm install pm2@5.4.3 --omit=dev --no-audit --no-fund 2>&1 | tail -3

if [ -f "$IMIS_DIR/docker-compose.prod.yml" ]; then
  cp /tmp/v264-docker-compose.prod.yml "$IMIS_DIR/docker-compose.prod.yml"
  cp /tmp/v264-Dockerfile "$IMIS_DIR/Dockerfile" 2>/dev/null || true
  cd "$IMIS_DIR"
  export MYSQL_INNODB_BUFFER_POOL=384M
  docker compose -f docker-compose.prod.yml up -d --force-recreate app db 2>&1 | tail -5
else
  echo "No compose dir — restarting app with pm2-runtime inline"
  docker stop imis_app
  docker start imis_app
fi

sleep 15
docker exec imis_app node node_modules/pm2/bin/pm2 list 2>/dev/null || docker exec imis_app ps aux | head -8
docker exec imis_app node scripts/vps-load-test-health.js http://127.0.0.1:5002
docker exec imis_app bash scripts/vps-full-stabilize.sh 2>&1 | tail -40
free -h
'@

$remoteScript | ssh -i $KEY -o StrictHostKeyChecking=no $VPS "bash -s"

Write-Host "DONE v264 deploy" -ForegroundColor Green
