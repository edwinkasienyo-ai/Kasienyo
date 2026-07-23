# Moderation total_marks fix + merit sync after load (rev640)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$Vps = "root@46.202.135.220"
$Remote = "/var/www/imis"

Write-Host "Uploading moderation/merit sync fix..."
scp src/services/examWorkflowPipelineService.js "${Vps}:${Remote}/src/services/"
scp routes/exam-workflow-pipeline.js "${Vps}:${Remote}/routes/"
scp public/js/imis-exam-workflow-pipeline.js "${Vps}:${Remote}/public/js/"
scp public/dashboard.html "${Vps}:${Remote}/public/"
scp scripts/sync-public-into-docker-on-vps.sh "${Vps}:${Remote}/scripts/"

ssh $Vps "cd $Remote && rm -f public/js/dashboard.html && sed -i 's/\r$//' scripts/sync-public-into-docker-on-vps.sh && bash scripts/sync-public-into-docker-on-vps.sh && docker cp src/services/examWorkflowPipelineService.js imis_app:/app/src/services/examWorkflowPipelineService.js && docker cp routes/exam-workflow-pipeline.js imis_app:/app/routes/exam-workflow-pipeline.js && docker exec -u root imis_app chown -R imis:imis /app/src /app/routes 2>/dev/null || true && docker restart imis_app"

Write-Host ""
Write-Host "Done. Ctrl+Shift+R. Then: Moderation -> Full load all marks to merit list."
