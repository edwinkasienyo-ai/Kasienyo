#Requires -Version 5.1
# X/Y merit rules + LA mean rules - ONE archive, TWO password prompts max (scp + ssh)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$VpsHost = "46.202.135.220"
$RemoteHost = "root@$VpsHost"
$RemotePath = "/var/www/imis"
$ArchiveLocal = Join-Path $env:TEMP "imis-xy-merit-patch.tar.gz"
$RemoteArchive = "/tmp/imis-xy-merit-patch.tar.gz"
$SshOpts = @("-o", "StrictHostKeyChecking=accept-new")

$files = @(
  "src/app.js",
  "src/services/examWorkflowPipelineService.js",
  "src/services/joelOminoLearningAreaGroups.js",
  "src/services/institutionMeritReportService.js",
  "src/services/meritReportPdfService.js",
  "src/services/htmlToPdfService.js",
  "routes/exam-workflow-pipeline.js",
  "public/dashboard.html",
  "public/css/imis-amendments-rev489.css",
  "public/css/dashboard-widgets.css",
  "public/js/dashboard-data.js",
  "public/js/dashboard-institution.js",
  "public/js/dashboard-v2-shared.js",
  "public/js/dashboard-teacher.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-merit-list-report.js",
  "scripts/sync-public-into-docker-on-vps.sh"
)

Write-Host "Building imis-xy-merit-patch.tar.gz ..."
if (Test-Path $ArchiveLocal) { Remove-Item $ArchiveLocal -Force }
$tarArgs = @("-czf", $ArchiveLocal)
foreach ($f in $files) {
  if (-not (Test-Path $f)) { throw "Missing: $f" }
  $tarArgs += $f
}
& tar @tarArgs
if ($LASTEXITCODE -ne 0) { throw "tar failed" }

Write-Host ""
Write-Host "Step 1/2 - SCP upload [enter password once] ..."
& scp @SshOpts $ArchiveLocal "${RemoteHost}:${RemoteArchive}"
if ($LASTEXITCODE -ne 0) { throw "scp failed" }

Write-Host ""
Write-Host "Step 2/2 - Extract, sync, restart [enter password once] ..."
$remoteCmd = "cd $RemotePath && tar -xzf $RemoteArchive && rm -f $RemoteArchive && sed -i 's/\r$//' scripts/sync-public-into-docker-on-vps.sh && bash scripts/sync-public-into-docker-on-vps.sh && docker cp src/app.js imis_app:/app/src/app.js && docker cp src/services/examWorkflowPipelineService.js imis_app:/app/src/services/examWorkflowPipelineService.js && docker cp src/services/joelOminoLearningAreaGroups.js imis_app:/app/src/services/joelOminoLearningAreaGroups.js && docker cp src/services/institutionMeritReportService.js imis_app:/app/src/services/institutionMeritReportService.js && docker cp src/services/meritReportPdfService.js imis_app:/app/src/services/meritReportPdfService.js && docker cp src/services/htmlToPdfService.js imis_app:/app/src/services/htmlToPdfService.js && docker cp routes/exam-workflow-pipeline.js imis_app:/app/routes/exam-workflow-pipeline.js && docker exec -u root imis_app chown -R imis:imis /app/src /app/routes 2>/dev/null || true && docker restart imis_app && docker update --restart=unless-stopped imis_app 2>/dev/null || true && docker exec imis_app grep -q rev658-marks-entry-export-fix /app/public/js/imis-exam-workflow-pipeline.js && echo OK-rev658-marks-entry-export-fix-deployed || echo WARN-verify-deploy"
& ssh @SshOpts $RemoteHost $remoteCmd
if ($LASTEXITCODE -ne 0) { throw "ssh failed" }

Remove-Item $ArchiveLocal -Force -ErrorAction SilentlyContinue
Write-Host ""
Write-Host "Done. Ctrl+Shift+R. Marks entry print/download export fix (rev658)."
