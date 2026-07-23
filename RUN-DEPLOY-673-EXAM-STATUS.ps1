# DEPLOY rev673 Exam Status fix - run from Windows PowerShell ONLY (not VPS SSH)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$Base = "/var/www/imis"

Write-Host ""
Write-Host "=== IMIS rev673 Exam Status deploy ===" -ForegroundColor Cyan
Write-Host "Enter VPS password when scp/ssh prompts." -ForegroundColor Yellow
Write-Host ""

Write-Host "Uploading routes..."
scp "$Root\routes\dashboard-api.js" "${Remote}:${Base}/routes/"
scp "$Root\routes\exam-workflow-pipeline.js" "${Remote}:${Base}/routes/"

Write-Host "Uploading services..."
scp "$Root\src\services\examWorkflowPipelineService.js" "${Remote}:${Base}/src/services/"
scp "$Root\src\services\institutionMeritReportService.js" "${Remote}:${Base}/src/services/"

Write-Host "Uploading public JS..."
scp "$Root\public\js\dashboard-institution.js" "${Remote}:${Base}/public/js/"
scp "$Root\public\js\dashboard-data.js" "${Remote}:${Base}/public/js/"
scp "$Root\public\js\imis-exam-workflow-pipeline.js" "${Remote}:${Base}/public/js/"

Write-Host "Uploading HTML and CSS..."
scp "$Root\public\dashboard.html" "${Remote}:${Base}/public/"
scp "$Root\public\css\dashboard-widgets.css" "${Remote}:${Base}/public/css/"
scp "$Root\public\css\imis-amendments-rev489.css" "${Remote}:${Base}/public/css/"

Write-Host "Uploading VPS script..."
scp "$Root\scripts\vps-deploy-673.sh" "${Remote}:${Base}/scripts/"
scp "$Root\scripts\rebuild-batch-moderation-joel.js" "${Remote}:${Base}/scripts/"

Write-Host "Running deploy on VPS..."
ssh $Remote "bash /var/www/imis/scripts/vps-deploy-673.sh"

Write-Host ""
Write-Host "DONE. Hard-refresh browser with Ctrl+Shift+R" -ForegroundColor Green
