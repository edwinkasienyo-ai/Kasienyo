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

Write-Host "[v89] Seed timetable into PM2 host MySQL + deploy JS to PM2 public"

$files = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "routes/exam-workflow-pipeline.js",
  "src/services/examWorkflowPipelineService.js",
  "scripts/ensure-sel-batch-and-timetable.js",
  "scripts/data/joel-omino-endterm2-timetable-slots.js",
  "scripts/check-host-vs-docker-db.js"
)

foreach ($rel in $files) {
  $local = Join-Path $ProjectRoot $rel
  Write-Host "  -> $rel"
  scp @ScpOpts $local "${RemoteHost}:${RemotePath}/$($rel -replace '\\','/')"
}

Write-Host "Before seed (PM2 host MySQL)..."
ssh @SshOpts $RemoteHost "cd ${RemotePath} && node scripts/check-host-vs-docker-db.js"

Write-Host "Seed SEL batch + timetable on PM2 host MySQL..."
ssh @SshOpts $RemoteHost "cd ${RemotePath} && node scripts/ensure-sel-batch-and-timetable.js"

Write-Host "After seed..."
ssh @SshOpts $RemoteHost "cd ${RemotePath} && node scripts/check-host-vs-docker-db.js"

Write-Host "Restart PM2 (production)..."
ssh @SshOpts $RemoteHost "cd ${RemotePath} && pm2 restart imis --update-env"

Write-Host "[v89] Done - hard refresh theimis.com (Ctrl+F5)"
