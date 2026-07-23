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

Write-Host "[v101] Restore full End Term 2 timetable slots (Part A + all learning areas)"

$files = @(
  "scripts/data/joel-omino-endterm2-timetable-slots.js",
  "scripts/ensure-sel-batch-and-timetable.js",
  "scripts/seed-joel-omino-endterm2-timetable.js",
  "scripts/dump-tt-slots-by-grade.js"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  $remoteRel = $rel -replace '\\','/'
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/${remoteRel}"
}

Write-Host "Copying seed scripts into Docker..."
ssh @SshOpts $RemoteHost @"
docker cp ${RemotePath}/scripts/data/joel-omino-endterm2-timetable-slots.js imis_app:/app/scripts/data/joel-omino-endterm2-timetable-slots.js
docker cp ${RemotePath}/scripts/ensure-sel-batch-and-timetable.js imis_app:/app/scripts/ensure-sel-batch-and-timetable.js
docker cp ${RemotePath}/scripts/seed-joel-omino-endterm2-timetable.js imis_app:/app/scripts/seed-joel-omino-endterm2-timetable.js
"@

Write-Host "Re-seeding timetable (merge invigilators)..."
ssh @SshOpts $RemoteHost "docker exec -w /app imis_app node scripts/ensure-sel-batch-and-timetable.js"

Write-Host "Verifying slot counts..."
ssh @SshOpts $RemoteHost "docker exec -w /app imis_app node scripts/dump-tt-slots-by-grade.js"

Write-Host "[v101] Done - hard refresh dashboard (Ctrl+F5) then re-print timetable"
