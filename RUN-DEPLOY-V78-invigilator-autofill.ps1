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

Write-Host "[v78] Invigilator auto-fill by grade/stream across learning areas"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "scripts/sync-public-into-docker-on-vps.sh"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  $remoteRel = $rel -replace '\\','/'
  Write-Host "  -> $rel"
  & scp @ScpOpts $local "${RemoteHost}:${RemotePath}/${remoteRel}"
  if ($LASTEXITCODE -ne 0) { throw "scp failed: $rel" }
}

$remote = "cd $RemotePath; bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null; docker restart imis_app; sleep 8; echo OK"
& ssh @SshOpts $RemoteHost $remote
Write-Host "Done. Hard-refresh (Ctrl+Shift+R), generate timetable, pick Blue invigilator on English PP1 - others auto-fill."
