#Requires -Version 5.1
[CmdletBinding()]
param(
  [string]$VpsHost = "46.202.135.220",
  [string]$VpsUser = "root",
  [string]$RemotePath = "/var/www/imis",
  [string]$SshKey = "$env:USERPROFILE\.ssh\id_ed25519_imis"
)

$ErrorActionPreference = "Stop"
$ProjectRoot = $PSScriptRoot
$RemoteHost = "${VpsUser}@${VpsHost}"
$SshOpts = @("-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=25")
$ScpOpts = @("-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=25")
if (Test-Path $SshKey) { $ScpOpts += @("-i", $SshKey); $SshOpts += @("-i", $SshKey) }

Write-Host "[v88] Timetabling Database load fix + SEL timetable confirm"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "routes/exam-workflow-pipeline.js",
  "src/services/examWorkflowPipelineService.js",
  "scripts/ensure-sel-batch-and-timetable.js"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')"
}

Write-Host "Sync public + restart app..."
ssh @SshOpts $RemoteHost @"
bash ${RemotePath}/scripts/sync-public-into-docker-on-vps.sh
docker cp ${RemotePath}/routes/exam-workflow-pipeline.js imis_app:/app/routes/exam-workflow-pipeline.js
docker cp ${RemotePath}/src/services/examWorkflowPipelineService.js imis_app:/app/src/services/examWorkflowPipelineService.js
docker cp ${RemotePath}/scripts/ensure-sel-batch-and-timetable.js imis_app:/app/scripts/ensure-sel-batch-and-timetable.js
docker cp ${RemotePath}/scripts/data/joel-omino-endterm2-timetable-slots.js imis_app:/app/scripts/data/joel-omino-endterm2-timetable-slots.js 2>/dev/null || true
docker restart imis_app
"@

Write-Host "Ensure SEL timetable in DB..."
ssh @SshOpts $RemoteHost "sleep 8 && docker exec -w /app imis_app node scripts/ensure-sel-batch-and-timetable.js"

Write-Host "[v88] Done - hard refresh dashboard (Ctrl+F5)"
