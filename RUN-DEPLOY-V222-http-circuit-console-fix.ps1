# IMIS v222 - Central HTTP circuit breaker (stop console spam)
param(
  [switch]$SkipUpload,
  [string]$IdentityFile = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-v222-http-circuit.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-v222-http-circuit.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-v222"

$DeployFiles = @(
  "public/js/imis-http-circuit.js",
  "public/js/imis-polling-guard.js",
  "public/js/dashboard-data.js",
  "public/js/dashboard-institution.js",
  "public/js/dashboard-teacher.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "public/dashboard.js",
  "routes/dashboard-api.js",
  "scripts/vps-verify-exam-perf-v220.js",
  "scripts/wave0-verify.sh",
  "scripts/wave0-verify-live.sh",
  "scripts/vps-deploy-v222-http-circuit-console-fix.sh"
)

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

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-v222-http-circuit.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-v222-http-circuit-console-fix.sh && bash scripts/vps-deploy-v222-http-circuit-console-fix.sh'

Write-Host "IMIS v222 - HTTP circuit breaker deploy" -ForegroundColor Cyan

Push-Location $Root
try {
  if (-not $SkipUpload) {
    if (Test-Path $Staging) { Remove-Item $Staging -Recurse -Force }
    New-Item -ItemType Directory -Path $Staging -Force | Out-Null
    foreach ($rel in $DeployFiles) {
      $src = Join-Path $Root $rel
      if (-not (Test-Path $src)) { continue }
      $dest = Join-Path $Staging $rel
      $destDir = Split-Path $dest -Parent
      if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
      Copy-Item $src $dest -Force
      if ($rel -like "*.sh") { Convert-FileToUnixLf -Path $dest }
    }
    if (Test-Path $LocalArchive) { Remove-Item $LocalArchive -Force }
    tar -czf $LocalArchive -C $Staging .
    if ($IdentityFile) { scp -i $IdentityFile $LocalArchive "${Remote}:${RemoteArchive}" }
    else { scp $LocalArchive "${Remote}:${RemoteArchive}" }
  }
  ssh @SshOpts $Remote $RemoteCmd
}
finally { Pop-Location }

Write-Host "DONE v222" -ForegroundColor Green
