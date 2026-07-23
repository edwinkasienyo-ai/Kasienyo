# IMIS V161 - Compact admission toolbars + comprehensive documents
param(
  [switch]$SkipUpload,
  [string]$IdentityFile = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-v161-admission-docs.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-v161-admission-docs.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-v161"

function Resolve-ImisIdentityFile {
  param([string]$Explicit = "")
  if ($Explicit -and (Test-Path $Explicit)) { return $Explicit }
  $candidates = @(
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"),
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519"),
    (Join-Path $env:USERPROFILE ".ssh\id_rsa")
  )
  foreach ($c in $candidates) {
    if (Test-Path $c) { return $c }
  }
  return ""
}

function Convert-FileToUnixLf {
  param([string]$Path)
  if (-not (Test-Path $Path)) { return }
  $text = [System.IO.File]::ReadAllText($Path)
  $text = $text -replace "`r`n", "`n" -replace "`r", "`n"
  [System.IO.File]::WriteAllText($Path, $text, (New-Object System.Text.UTF8Encoding $false))
}

$DeployFiles = @(
  "public/dashboard.js",
  "public/dashboard.html",
  "public/js/imis-admission-documents.js",
  "public/js/imis-admission-ext.js",
  "public/css/imis-compact-toolbar-rev159.css",
  "public/css/imis-admission-amendments-rev449.css",
  "scripts/vps-deploy-v161-admission-docs.sh"
)

$IdentityFile = Resolve-ImisIdentityFile -Explicit $IdentityFile
$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-v161-admission-docs.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-v161-admission-docs.sh && bash scripts/vps-deploy-v161-admission-docs.sh'
$SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ServerAliveCountMax=20", "-o", "ConnectTimeout=30", "-o", "BatchMode=no", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }

Write-Host ""
Write-Host " IMIS V161 DEPLOY - ADMISSION DOCS + COMPACT TOOLBARS" -ForegroundColor Cyan
Write-Host ""

Push-Location $Root
try {
  if (-not $SkipUpload) {
    $existing = @($DeployFiles | Where-Object { Test-Path (Join-Path $Root $_) })
    if (Test-Path $Staging) { Remove-Item $Staging -Recurse -Force }
    New-Item -ItemType Directory -Path $Staging -Force | Out-Null
    foreach ($rel in $existing) {
      $src = Join-Path $Root $rel
      $dest = Join-Path $Staging $rel
      $destDir = Split-Path $dest -Parent
      if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
      Copy-Item $src $dest -Force
      if ($rel -like "*.sh") { Convert-FileToUnixLf -Path $dest }
    }
    if (Test-Path $LocalArchive) { Remove-Item $LocalArchive -Force }
    tar -czf $LocalArchive -C $Staging .
    if ($IdentityFile) { scp @SshOpts $LocalArchive "${Remote}:${RemoteArchive}" } else { scp $LocalArchive "${Remote}:${RemoteArchive}" }
    if ($IdentityFile) { ssh @SshOpts $Remote $RemoteCmd } else { ssh $Remote $RemoteCmd }
  } else {
    if ($IdentityFile) { ssh @SshOpts $Remote $RemoteCmd } else { ssh $Remote $RemoteCmd }
  }
} finally { Pop-Location }

Write-Host "DONE V161. Hard refresh: Ctrl+Shift+R" -ForegroundColor Green
