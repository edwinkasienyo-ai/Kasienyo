# Merit LA mean + grade-scope fixes (rev638)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$Vps = "root@46.202.135.220"
$Remote = "/var/www/imis"

Write-Host "Uploading rev638 merit/LA fixes..."
scp src/services/examWorkflowPipelineService.js "${Vps}:${Remote}/src/services/"
scp src/services/institutionMeritReportService.js "${Vps}:${Remote}/src/services/"
scp public/js/imis-exam-workflow-pipeline.js "${Vps}:${Remote}/public/js/"
scp public/js/imis-merit-list-report.js "${Vps}:${Remote}/public/js/"
scp public/dashboard.html "${Vps}:${Remote}/public/"
scp scripts/sync-public-into-docker-on-vps.sh "${Vps}:${Remote}/scripts/"

ssh $Vps "cd $Remote && rm -f public/js/dashboard.html && sed -i 's/\r$//' scripts/sync-public-into-docker-on-vps.sh && bash scripts/sync-public-into-docker-on-vps.sh && docker cp src/services/examWorkflowPipelineService.js imis_app:/app/src/services/examWorkflowPipelineService.js && docker cp src/services/institutionMeritReportService.js imis_app:/app/src/services/institutionMeritReportService.js && docker exec -u root imis_app chown -R imis:imis /app/src/services 2>/dev/null || true && docker restart imis_app"

Write-Host ""
Write-Host "Done. Ctrl+Shift+R on dashboard. Regenerate merit list once per batch for stored analysis JSON."
