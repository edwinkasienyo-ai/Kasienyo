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

Write-Host "[v87] SEL batch timetable + save validation fix"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "scripts/ensure-sel-batch-and-timetable.js"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  $remoteRel = $rel -replace '\\','/'
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/${remoteRel}"
}

Write-Host "Syncing public..."
ssh @SshOpts $RemoteHost "bash ${RemotePath}/scripts/sync-public-into-docker-on-vps.sh"

Write-Host "Ensure SEL batch + timetable..."
ssh @SshOpts $RemoteHost "docker cp ${RemotePath}/scripts/ensure-sel-batch-and-timetable.js imis_app:/app/scripts/ensure-sel-batch-and-timetable.js && docker cp ${RemotePath}/scripts/data/joel-omino-endterm2-timetable-slots.js imis_app:/app/scripts/data/joel-omino-endterm2-timetable-slots.js && docker exec -w /app imis_app node scripts/ensure-sel-batch-and-timetable.js"

Write-Host "[v87] Done - hard refresh dashboard (Ctrl+F5)"
