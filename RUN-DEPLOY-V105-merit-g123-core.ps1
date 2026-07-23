#Requires -Version 5.1
$key="$env:USERPROFILE\.ssh\id_ed25519_imis"
$sshHost="root@46.202.135.220"
$remote="/var/www/imis"
$files = @(
  "public/js/imis-merit-list-report.js",
  "public/dashboard.html"
)
foreach ($rel in $files) {
  Write-Host "SCP $rel"
  scp -o StrictHostKeyChecking=accept-new -i $key (Join-Path $PSScriptRoot $rel) "${sshHost}:${remote}/$($rel -replace '\\','/')"
}
Write-Host "Restart PM2 + verify cache bust..."
ssh -o StrictHostKeyChecking=accept-new -i $key $sshHost "cd $remote && pm2 restart imis && grep '721-merit-g123-core-v105' public/dashboard.html"
Write-Host "[v105] Done - Ctrl+Shift+R then open Exam Moderation merit list for G1-3"
