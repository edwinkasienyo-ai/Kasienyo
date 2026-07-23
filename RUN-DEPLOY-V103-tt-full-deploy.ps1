#Requires -Version 5.1
$key="$env:USERPROFILE\.ssh\id_ed25519_imis"
$sshHost="root@46.202.135.220"
$remote="/var/www/imis"
$files = @(
  "scripts/data/joel-omino-endterm2-timetable-slots.js",
  "scripts/ensure-sel-batch-and-timetable.js",
  "scripts/dump-tt-slots-by-grade.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html"
)
foreach ($rel in $files) {
  $local = Join-Path $PSScriptRoot $rel
  Write-Host "SCP $rel"
  scp -o StrictHostKeyChecking=accept-new -i $key $local "${sshHost}:${remote}/$($rel -replace '\\','/')"
}
Write-Host "Docker copy + reseed + dump..."
ssh -o StrictHostKeyChecking=accept-new -i $key $sshHost @'
set -e
docker cp /var/www/imis/scripts/data/joel-omino-endterm2-timetable-slots.js imis_app:/app/scripts/data/joel-omino-endterm2-timetable-slots.js
docker cp /var/www/imis/scripts/ensure-sel-batch-and-timetable.js imis_app:/app/scripts/ensure-sel-batch-and-timetable.js
docker cp /var/www/imis/scripts/dump-tt-slots-by-grade.js imis_app:/app/scripts/dump-tt-slots-by-grade.js
docker exec -w /app imis_app node scripts/ensure-sel-batch-and-timetable.js
docker exec -w /app imis_app node scripts/dump-tt-slots-by-grade.js | head -55
bash /var/www/imis/scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || docker cp /var/www/imis/public/js/imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js
docker cp /var/www/imis/public/dashboard.html imis_app:/app/public/dashboard.html 2>/dev/null || true
cd /var/www/imis && pm2 restart imis
grep "719-tt-full-slots-v103" public/dashboard.html
docker exec imis_app grep -o "719-tt-full-slots-v103" /app/public/dashboard.html || true
'@
