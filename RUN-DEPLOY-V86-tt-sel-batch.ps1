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

Write-Host "[v86] Timetable on SEL batch + save validation fix"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "scripts/seed-joel-omino-endterm2-timetable.js",
  "scripts/data/joel-omino-endterm2-timetable-slots.js"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  $remoteRel = $rel -replace '\\','/'
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/${remoteRel}"
}

Write-Host "Syncing public..."
ssh @SshOpts $RemoteHost "bash ${RemotePath}/scripts/sync-public-into-docker-on-vps.sh"

Write-Host "Copy seed scripts and run..."
ssh @SshOpts $RemoteHost "docker exec imis_app mkdir -p /app/scripts/data && docker cp ${RemotePath}/scripts/seed-joel-omino-endterm2-timetable.js imis_app:/app/scripts/seed-joel-omino-endterm2-timetable.js && docker cp ${RemotePath}/scripts/data/joel-omino-endterm2-timetable-slots.js imis_app:/app/scripts/data/joel-omino-endterm2-timetable-slots.js && docker exec -w /app imis_app node scripts/seed-joel-omino-endterm2-timetable.js"

Write-Host "[v86] Done - hard refresh (Ctrl+F5)"
