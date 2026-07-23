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

Write-Host "[v85] End Term 2 timetable seed + edit restore + session continue fix"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "src/middleware/auth.js",
  "src/app.js",
  "scripts/seed-joel-omino-endterm2-timetable.js",
  "scripts/data/joel-omino-endterm2-timetable-slots.js"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  $remoteRel = $rel -replace '\\','/'
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/${remoteRel}"
}

Write-Host "Syncing public into Docker..."
ssh @SshOpts $RemoteHost "bash ${RemotePath}/scripts/sync-public-into-docker-on-vps.sh"

Write-Host "Copying server files into container..."
ssh @SshOpts $RemoteHost @"
docker cp ${RemotePath}/src/middleware/auth.js imis_app:/app/src/middleware/auth.js
docker cp ${RemotePath}/src/app.js imis_app:/app/src/app.js
docker cp ${RemotePath}/scripts/seed-joel-omino-endterm2-timetable.js imis_app:/app/scripts/seed-joel-omino-endterm2-timetable.js
docker cp ${RemotePath}/scripts/data/joel-omino-endterm2-timetable-slots.js imis_app:/app/scripts/data/joel-omino-endterm2-timetable-slots.js
"@

Write-Host "Restarting app..."
ssh @SshOpts $RemoteHost "docker restart imis_app"

Write-Host "Seeding End Term Two timetable..."
Start-Sleep -Seconds 8
ssh @SshOpts $RemoteHost "docker exec -w /app imis_app node scripts/seed-joel-omino-endterm2-timetable.js"

Write-Host "[v85] Deploy complete - hard refresh dashboard (Ctrl+F5)"
