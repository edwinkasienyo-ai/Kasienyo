# Seed Wanyama on the LIVE website (www.theimis.com) - NOT localhost
param(
  [switch]$Force,
  [int]$InstitutionId = 0,
  [string]$Remote = "root@46.202.135.220",
  [string]$IdentityFile = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

function Resolve-ImisIdentityFile {
  param([string]$Explicit = "")
  if ($Explicit -and (Test-Path $Explicit)) { return $Explicit }
  foreach ($c in @(
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"),
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519"),
    (Join-Path $env:USERPROFILE ".ssh\id_rsa")
  )) { if (Test-Path $c) { return $c } }
  return ""
}

$IdentityFile = Resolve-ImisIdentityFile -Explicit $IdentityFile
$SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ConnectTimeout=30", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }

$DeployScripts = @(
  "scripts/ensure-wanyama-institution.js",
  "scripts/export-institution-json.js",
  "scripts/find-wanyama-institution.js",
  "scripts/count-wanyama-learners.js",
  "scripts/find-wanyama-users.js",
  "scripts/fix-wanyama-user-link.js",
  "scripts/resolve-institution-id.js",
  "src/services/wanyamaLearnersSeed.js",
  "src/services/institutionProfileService.js"
)

Write-Host "=== Seed Wanyama on LIVE website (production) ===" -ForegroundColor Cyan
Write-Host "This updates www.theimis.com - NOT your local PC database." -ForegroundColor Yellow

foreach ($rel in $DeployScripts) {
  $src = Join-Path $Root $rel
  if (-not (Test-Path $src)) { Write-Host "SKIP missing $rel" -ForegroundColor Yellow; continue }
  $remotePath = "/var/www/imis/$rel".Replace("\", "/")
  if ($IdentityFile) { scp @SshOpts $src "${Remote}:$remotePath" }
  else { scp $src "${Remote}:$remotePath" }
  $containerPath = "/app/$($rel.Replace('\','/'))"
  if ($IdentityFile) { ssh @SshOpts $Remote "docker cp $remotePath imis_app:$containerPath" }
  else { ssh $Remote "docker cp $remotePath imis_app:$containerPath" }
  Write-Host "OK $rel" -ForegroundColor DarkGreen
}

Write-Host ""
Write-Host "Before seed - learner counts on production:" -ForegroundColor Cyan
if ($IdentityFile) {
  ssh @SshOpts $Remote "docker exec imis_app node /app/scripts/count-wanyama-learners.js"
} else {
  ssh $Remote "docker exec imis_app node /app/scripts/count-wanyama-learners.js"
}

$seedArgs = "node /app/scripts/ensure-wanyama-institution.js"
if ($Force) { $seedArgs += " --force" }
if ($InstitutionId -gt 0) { $seedArgs += " --institution-id=$InstitutionId" }

Write-Host ""
Write-Host "Running seed on production..." -ForegroundColor Cyan
if ($IdentityFile) {
  ssh @SshOpts $Remote "docker exec imis_app $seedArgs"
} else {
  ssh $Remote "docker exec imis_app $seedArgs"
}

Write-Host ""
Write-Host "Fixing Wanyama user links (so dashboard shows all learners)..." -ForegroundColor Cyan
if ($IdentityFile) {
  ssh @SshOpts $Remote "docker exec imis_app node /app/scripts/fix-wanyama-user-link.js"
} else {
  ssh $Remote "docker exec imis_app node /app/scripts/fix-wanyama-user-link.js"
}

Write-Host ""
Write-Host "After seed - learner counts on production:" -ForegroundColor Cyan
if ($IdentityFile) {
  ssh @SshOpts $Remote "docker exec imis_app node /app/scripts/count-wanyama-learners.js"
} else {
  ssh $Remote "docker exec imis_app node /app/scripts/count-wanyama-learners.js"
}

Write-Host ""
Write-Host "Done. Hard refresh www.theimis.com (Ctrl+Shift+R) and check Wanyama dashboard." -ForegroundColor Green
