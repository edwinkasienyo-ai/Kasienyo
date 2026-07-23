# IMIS v230 - sub-1s marks save, stylesheet fix, AbortError guard
param([switch]$SkipUpload, [string]$IdentityFile = "")

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-v230-mf.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-v230-mf.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-v230"

$DeployFiles = @(
  "public/dashboard.html",
  "public/dashboard.js",
  "public/imis-frontend-guard.js",
  "public/css/imis-exam-script-report.css",
  "public/js/imis-dashboard-asset-rev.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "src/services/examWorkflowPipelineService.js",
  "scripts/test-v227-marks-entry-static.js",
  "scripts/vps-deploy-v230-marks-fast.sh"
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

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-v230-mf.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-v230-marks-fast.sh && bash scripts/vps-deploy-v230-marks-fast.sh'

Write-Host "IMIS v230 - marks fast save deploy" -ForegroundColor Cyan
Push-Location $Root
try {
  node scripts/test-v227-marks-entry-static.js
  if (-not $SkipUpload) {
    if (Test-Path $Staging) { Remove-Item $Staging -Recurse -Force }
    New-Item -ItemType Directory -Path $Staging -Force | Out-Null
    foreach ($rel in $DeployFiles) {
      $src = Join-Path $Root $rel
      if (-not (Test-Path $src)) { throw "Missing: $rel" }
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
} finally { Pop-Location }
Write-Host "DONE v230" -ForegroundColor Green
