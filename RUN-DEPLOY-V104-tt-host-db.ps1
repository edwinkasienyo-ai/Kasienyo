#Requires -Version 5.1
$key="$env:USERPROFILE\.ssh\id_ed25519_imis"
$sshHost="root@46.202.135.220"
$remote="/var/www/imis"
$files = @(
  "scripts/data/joel-omino-endterm2-timetable-slots.js",
  "scripts/ensure-sel-batch-and-timetable.js",
  "scripts/ensure-all-batch-timetable.js",
  "scripts/verify-sel-timetable.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html"
)
foreach ($rel in $files) {
  Write-Host "SCP $rel"
  scp -o StrictHostKeyChecking=accept-new -i $key (Join-Path $PSScriptRoot $rel) "${sshHost}:${remote}/$($rel -replace '\\','/')"
}
Write-Host "Re-seed HOST MySQL (PM2) + verify..."
ssh -o StrictHostKeyChecking=accept-new -i $key $sshHost "cd $remote && node scripts/ensure-sel-batch-and-timetable.js && node scripts/ensure-all-batch-timetable.js && node scripts/verify-sel-timetable.js && pm2 restart imis && grep '720-tt-host-db-v104' public/dashboard.html"
Write-Host "[v104] Done - Ctrl+Shift+R then re-download timetable"
