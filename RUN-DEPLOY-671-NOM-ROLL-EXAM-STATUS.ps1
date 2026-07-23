# =============================================================================
# DEPLOY rev672 to Joel Omino VPS — run from WINDOWS PowerShell (NOT from VPS SSH)
# =============================================================================
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$Base = "/var/www/imis"

Write-Host ""
Write-Host "=== IMIS rev672 deploy (nominal roll + exam status + means) ===" -ForegroundColor Cyan
Write-Host "Uploading files to VPS (enter password when prompted)..." -ForegroundColor Yellow

scp "$Root\src\services\examWorkflowPipelineService.js" `
  "$Root\src\services\institutionMeritReportService.js" `
  "${Remote}:${Base}/src/services/"

scp "$Root\routes\exam-workflow-pipeline.js" `
  "$Root\routes\dashboard-api.js" `
  "${Remote}:${Base}/routes/"

scp "$Root\public\js\imis-exam-workflow-pipeline.js" `
  "$Root\public\js\dashboard-institution.js" `
  "${Remote}:${Base}/public/js/"

scp "$Root\public\dashboard.html" "${Remote}:${Base}/public/"
scp "$Root\public\css\imis-amendments-rev489.css" "${Remote}:${Base}/public/css/"

scp "$Root\scripts\rebuild-batch-moderation-joel.js" `
  "$Root\scripts\survey-batch-grades-joel.js" `
  "$Root\scripts\vps-deploy-671.sh" `
  "${Remote}:${Base}/scripts/"

Write-Host "Running deploy on VPS..." -ForegroundColor Yellow
$RemoteCmd = "cd ${Base}; sed -i 's/\r`$//' scripts/vps-deploy-671.sh; bash scripts/vps-deploy-671.sh"
ssh $Remote $RemoteCmd

Write-Host ""
Write-Host "=== DONE ===" -ForegroundColor Green
Write-Host "1. Hard-refresh browser: Ctrl+Shift+R"
Write-Host "2. Nominal Roll: edit/save/delete icons + search next to Refresh"
Write-Host "3. Dashboard Exam Status: on-roll count, grade/stream marks breakdown"
