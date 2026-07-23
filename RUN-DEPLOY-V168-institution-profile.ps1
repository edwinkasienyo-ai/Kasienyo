# IMIS V168 - Institution profile module + Wanyama seed

param([switch]$SkipUpload, [string]$IdentityFile = "")

$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

$Remote = "root@46.202.135.220"

$RemoteArchive = "/tmp/imis-deploy-v168-institution-profile.tgz"

$LocalArchive = Join-Path $env:TEMP "imis-deploy-v168-institution-profile.tgz"

$Staging = Join-Path $env:TEMP "imis-deploy-staging-v168"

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

  "public/images/wanyama-school-logo.png",

  "routes/institution-profile.js",

  "src/services/institutionProfileService.js",

  "src/services/wanyamaLearnersSeed.js",

  "src/config/moduleKeys.js",

  "src/app.js",

  "scripts/seed-wanyama-profile-and-learners.js",

  "scripts/ensure-wanyama-institution.js",

  "scripts/export-institution-json.js",

  "scripts/sync-institution-from-production.js",

  "src/services/institutionSyncService.js",

  "scripts/find-wanyama-institution.js",

  "RUN-WANYAMA-SEED.ps1",

  "RUN-SYNC-PRODUCTION-TO-LOCAL.ps1",

  "scripts/vps-deploy-v168-institution-profile.sh"

)

$IdentityFile = Resolve-ImisIdentityFile -Explicit $IdentityFile

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-v168-institution-profile.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-v168-institution-profile.sh && bash scripts/vps-deploy-v168-institution-profile.sh'

$SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ConnectTimeout=30", "-o", "StrictHostKeyChecking=accept-new")

if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }

Push-Location $Root

try {

  if (-not $SkipUpload) {

    if (Test-Path $Staging) { Remove-Item $Staging -Recurse -Force }

    New-Item -ItemType Directory -Path $Staging -Force | Out-Null

    foreach ($rel in $DeployFiles) {

      $src = Join-Path $Root $rel

      if (-not (Test-Path $src)) { Write-Host "MISSING $rel" -ForegroundColor Yellow; continue }

      $dest = Join-Path $Staging $rel

      $destDir = Split-Path $dest -Parent

      if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }

      Copy-Item $src $dest -Force

      if ($rel -like "*.sh") { Convert-FileToUnixLf -Path $dest }

    }

    if (Test-Path $LocalArchive) { Remove-Item $LocalArchive -Force }

    tar -czf $LocalArchive -C $Staging .

    if ($IdentityFile) { scp @SshOpts $LocalArchive "${Remote}:${RemoteArchive}"; ssh @SshOpts $Remote $RemoteCmd }

    else { scp $LocalArchive "${Remote}:${RemoteArchive}"; ssh $Remote $RemoteCmd }

  } else {

    if ($IdentityFile) { ssh @SshOpts $Remote $RemoteCmd } else { ssh $Remote $RemoteCmd }

  }

} finally { Pop-Location }

Write-Host "DONE V168. Hard refresh: Ctrl+Shift+R" -ForegroundColor Green

