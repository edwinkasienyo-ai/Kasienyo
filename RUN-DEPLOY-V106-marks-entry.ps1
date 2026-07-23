#Requires -Version 5.1
$key="$env:USERPROFILE\.ssh\id_ed25519_imis"
$sshHost="root@46.202.135.220"
$remote="/var/www/imis"
$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/css/imis-amendments-rev489.css",
  "public/dashboard.html",
  "routes/exam-workflow-pipeline.js",
  "src/services/examWorkflowPipelineService.js",
  "src/services/emailTemplateService.js"
)
foreach ($rel in $files) {
  Write-Host "SCP $rel"
  scp -o StrictHostKeyChecking=accept-new -i $key (Join-Path $PSScriptRoot $rel) "${sshHost}:${remote}/$($rel -replace '\\','/')"
}
Write-Host "Restart PM2 + verify cache bust..."
ssh -o StrictHostKeyChecking=accept-new -i $key $sshHost "cd $remote && pm2 restart imis && grep '722-marks-entry-v106' public/dashboard.html"
Write-Host "[v106] Done - Ctrl+Shift+R then open Marks Entry"
