# IMIS V169 - Wanyama letterhead (logo, motto, contacts, postal) on all documents
param([switch]$SkipUpload, [string]$IdentityFile = "")

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-v169-wanyama-letterhead.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-v169-wanyama-letterhead.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-v169"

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

$DeployFiles = @(
  "public/dashboard.html",
  "public/dashboard.js",
  "public/js/imis-institution-profile.js",
  "public/js/imis-institution-letterhead.js",
  "public/js/imis-admission-documents.js",
  "public/images/wanyama-school-logo.png",
  "routes/institution-profile.js",
  "src/app.js",
  "src/services/institutionProfileService.js",
  "src/services/institutionProvisioningService.js",
  "src/services/wanyamaLearnersSeed.js",
  "scripts/fix-wanyama-user-link.js",
  "scripts/ensure-institution-profile-module-grants.js",
  "scripts/vps-deploy-wanyama-pm2.sh",
  "RUN-DEPLOY-WANYAMA-PM2.ps1"
)

Write-Host "=== IMIS V169 Wanyama letterhead deploy ===" -ForegroundColor Cyan

if (-not $SkipUpload) {
  if (Test-Path $Staging) { Remove-Item -Recurse -Force $Staging }
  New-Item -ItemType Directory -Force -Path $Staging | Out-Null
  foreach ($rel in $DeployFiles) {
    $src = Join-Path $Root $rel
    if (-not (Test-Path $src)) { Write-Host "MISSING $rel" -ForegroundColor Yellow; continue }
    $dest = Join-Path $Staging $rel
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Copy-Item $src $dest -Force
    Convert-FileToUnixLf -Path $dest
  }
  if (Test-Path $LocalArchive) { Remove-Item -Force $LocalArchive }
  tar -czf $LocalArchive -C $Staging .
  $IdentityFile = Resolve-ImisIdentityFile -Explicit $IdentityFile
  $SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ConnectTimeout=30", "-o", "StrictHostKeyChecking=accept-new")
  if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }
  if ($IdentityFile) { scp @SshOpts $LocalArchive "${Remote}:$RemoteArchive" }
  else { scp $LocalArchive "${Remote}:$RemoteArchive" }
  $ExtractCmd = "mkdir -p /var/www/imis && tar -xzf $RemoteArchive -C /var/www/imis && rm -f $RemoteArchive && cd /var/www/imis && sed -i 's/\r$//' scripts/vps-deploy-wanyama-pm2.sh && bash scripts/vps-deploy-wanyama-pm2.sh"
  if ($IdentityFile) { ssh @SshOpts $Remote $ExtractCmd }
  else { ssh $Remote $ExtractCmd }
} else {
  Write-Host "SkipUpload set — run deploy on server manually." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Done. Log out of www.theimis.com, log back in, Ctrl+Shift+R on Admission Form." -ForegroundColor Green
