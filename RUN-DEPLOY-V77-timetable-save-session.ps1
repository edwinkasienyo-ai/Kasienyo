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

Write-Host "[v77] Timetable save without full invigilators + session continue prompt"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "public/dashboard.js",
  "src/app.js",
  "src/middleware/auth.js",
  "scripts/sync-public-into-docker-on-vps.sh"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  $remoteRel = $rel -replace '\\','/'
  Write-Host "  -> $rel"
  & scp @ScpOpts $local "${RemoteHost}:${RemotePath}/${remoteRel}"
  if ($LASTEXITCODE -ne 0) { throw "scp failed: $rel" }
}

$remote = "cd $RemotePath; bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; docker cp src/app.js imis_app:/app/src/app.js; docker cp src/middleware/auth.js imis_app:/app/src/middleware/auth.js; docker exec -u root imis_app chown imis:imis /app/src/app.js /app/src/middleware/auth.js 2>/dev/null || true; docker restart imis_app; sleep 8; echo OK"
& ssh @SshOpts $RemoteHost $remote
Write-Host "Done. Hard-refresh dashboard (Ctrl+Shift+R), then test Timetabling Save and session continue."
