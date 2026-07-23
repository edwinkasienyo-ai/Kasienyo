# Deploy merit/marks fixes (rev670) to Joel Omino VPS and run full apply.
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$Base = "/var/www/imis"

Write-Host "Uploading files to VPS..."
scp "$Root\scripts\fix-merit-missing-marks-joel.js" "$Root\scripts\audit-merit-missing-marks-joel.js" `
  "$Root\scripts\vps-fix-all-merit.sh" "$Root\scripts\vps-fix-merit-missing.sh" `
  "$Root\scripts\vps-audit-merit-missing.sh" "$Root\scripts\vps-import-grade6-endterm.sh" `
  "$Root\scripts\import-grade6-endterm-joel.js" `
  "${Remote}:${Base}/scripts/"

scp "$Root\src\services\joelOminoLearningAreaGroups.js" `
  "$Root\src\services\institutionMeritReportService.js" `
  "$Root\src\services\examWorkflowPipelineService.js" `
  "${Remote}:${Base}/src/services/"

scp "$Root\public\js\imis-exam-workflow-pipeline.js" `
  "$Root\public\js\imis-merit-list-report.js" `
  "${Remote}:${Base}/public/js/"

scp "$Root\public\dashboard.html" "${Remote}:${Base}/public/"
scp "$Root\scripts\data\grade6-endterm-marks.json" "${Remote}:${Base}/scripts/data/"

Write-Host "Running full merit fix on VPS (audit -> fix -> G6 import -> refresh)..."
ssh $Remote "cd $Base && sed -i 's/\r$//' scripts/vps-*.sh && bash scripts/vps-fix-all-merit.sh apply"

Write-Host "Done. Hard-refresh browser: Ctrl+Shift+R"
