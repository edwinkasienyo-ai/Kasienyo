# Deploy Wanyama seed + user fix to PM2 (live website) and restart
param(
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

function Convert-FileToUnixLf {
  param([string]$Path)
  if (-not (Test-Path $Path)) { return }
  $text = [System.IO.File]::ReadAllText($Path) -replace "`r`n", "`n" -replace "`r", "`n"
  [System.IO.File]::WriteAllText($Path, $text, (New-Object System.Text.UTF8Encoding $false))
}

$IdentityFile = Resolve-ImisIdentityFile -Explicit $IdentityFile
$SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ConnectTimeout=30", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }

$DeployFiles = @(
  "src/app.js",
  "src/services/institutionProfileService.js",
  "src/services/institutionProvisioningService.js",
  "src/services/wanyamaLearnersSeed.js",
  "routes/institution-profile.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "public/dashboard.js",
  "public/js/imis-institution-profile.js",
  "public/js/imis-institution-letterhead.js",
  "public/js/imis-admission-documents.js",
  "public/images/wanyama-school-logo.png",
  "scripts/ensure-wanyama-institution.js",
  "scripts/fix-wanyama-user-link.js",
  "scripts/ensure-institution-profile-module-grants.js",
  "scripts/diagnose-wanyama-runtime.js",
  "scripts/count-wanyama-learners.js",
  "scripts/find-wanyama-institution.js",
  "scripts/find-wanyama-users.js",
  "scripts/find-edwin-users.js",
  "scripts/export-institution-json.js",
  "scripts/resolve-institution-id.js",
  "scripts/vps-deploy-wanyama-pm2.sh"
)

Write-Host "=== Deploy Wanyama to PM2 (live website) ===" -ForegroundColor Cyan

foreach ($rel in $DeployFiles) {
  $src = Join-Path $Root $rel
  if (-not (Test-Path $src)) { Write-Host "MISSING $rel" -ForegroundColor Yellow; continue }
  $remotePath = "/var/www/imis/$($rel.Replace('\','/'))"
  if ($IdentityFile) { scp @SshOpts $src "${Remote}:$remotePath" }
  else { scp $src "${Remote}:$remotePath" }
  Write-Host "OK $rel" -ForegroundColor DarkGreen
}

$RemoteCmd = 'cd /var/www/imis && sed -i ''s/\r$//'' scripts/vps-deploy-wanyama-pm2.sh && bash scripts/vps-deploy-wanyama-pm2.sh'
if ($IdentityFile) { ssh @SshOpts $Remote $RemoteCmd }
else { ssh $Remote $RemoteCmd }

Write-Host ""
Write-Host "Done. Log out of www.theimis.com, log back in, Ctrl+Shift+R." -ForegroundColor Green
