# DEPLOY rev674 G6 moderation + dashboard fix - run from Windows PowerShell ONLY (not VPS SSH)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$Base = "/var/www/imis"

Write-Host ""
Write-Host "=== IMIS rev674 G6 moderation + dashboard deploy ===" -ForegroundColor Cyan
Write-Host "Enter VPS password when scp/ssh prompts." -ForegroundColor Yellow
Write-Host ""

Write-Host "Uploading services..."
scp "$Root\src\services\examWorkflowPipelineService.js" "${Remote}:${Base}/src/services/"
scp "$Root\src\services\institutionMeritReportService.js" "${Remote}:${Base}/src/services/"
scp "$Root\src\utils\gradeLabels.js" "${Remote}:${Base}/src/utils/"

Write-Host "Uploading routes..."
scp "$Root\routes\dashboard-api.js" "${Remote}:${Base}/routes/"
scp "$Root\routes\exam-workflow-pipeline.js" "${Remote}:${Base}/routes/"

Write-Host "Uploading public JS and HTML..."
scp "$Root\public\js\dashboard-institution.js" "${Remote}:${Base}/public/js/"
scp "$Root\public\js\dashboard-data.js" "${Remote}:${Base}/public/js/"
scp "$Root\public\js\imis-exam-workflow-pipeline.js" "${Remote}:${Base}/public/js/"
scp "$Root\public\dashboard.html" "${Remote}:${Base}/public/"
scp "$Root\public\css\dashboard-widgets.css" "${Remote}:${Base}/public/css/"
scp "$Root\public\css\imis-amendments-rev489.css" "${Remote}:${Base}/public/css/"

Write-Host "Uploading VPS scripts..."
scp "$Root\scripts\vps-deploy-674.sh" "${Remote}:${Base}/scripts/"
scp "$Root\scripts\rebuild-batch-moderation-joel.js" "${Remote}:${Base}/scripts/"
scp "$Root\scripts\fix-grade6-midterm-batch.js" "${Remote}:${Base}/scripts/"

Write-Host "Running deploy on VPS..."
ssh $Remote "bash /var/www/imis/scripts/vps-deploy-674.sh"

Write-Host ""
Write-Host "DONE. Hard-refresh browser with Ctrl+Shift+R" -ForegroundColor Green
