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

Write-Host "[v79] Timetable letterhead preview - per grade, per day layout"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "public/css/imis-exam-workflow-gold-rev340.css",
  "src/services/examTimetableDocumentService.js",
  "scripts/sync-public-into-docker-on-vps.sh"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  $remoteRel = $rel -replace '\\','/'
  Write-Host "  -> $rel"
  & scp @ScpOpts $local "${RemoteHost}:${RemotePath}/${remoteRel}"
  if ($LASTEXITCODE -ne 0) { throw "scp failed: $rel" }
}

$remote = "cd $RemotePath; bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; docker cp src/services/examTimetableDocumentService.js imis_app:/app/src/services/examTimetableDocumentService.js; docker exec -u root imis_app chown imis:imis /app/src/services/examTimetableDocumentService.js 2>/dev/null || true; docker restart imis_app; sleep 8; echo OK"
& ssh @SshOpts $RemoteHost $remote
Write-Host "Done. Hard-refresh (Ctrl+Shift+R), Save timetable and check letterhead preview."
