# IMIS v191 - Teacher marks entry access, window hydration, EA checkbox fix
param(
  [switch]$SkipUpload,
  [string]$IdentityFile = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-v191-marks-entry-fix.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-v191-marks-entry-fix.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-v191"

$DeployFiles = @(
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "scripts/audit-new-batch-marks-md.js",
  "scripts/vps-query-marks-summary.js",
  "scripts/vps-query-window-auth.js",
  "scripts/vps-deploy-v191-marks-entry-fix.sh"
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

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-v191-marks-entry-fix.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-v191-marks-entry-fix.sh && bash scripts/vps-deploy-v191-marks-entry-fix.sh'

Write-Host ""
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host " IMIS v191 - MARKS ENTRY FIX + AUDIT" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host ""

Push-Location $Root
try {
  if (-not (Test-Path (Join-Path $Root "reports"))) { New-Item -ItemType Directory -Path (Join-Path $Root "reports") | Out-Null }
  if (-not $SkipUpload) {
    $existing = @($DeployFiles | Where-Object { Test-Path (Join-Path $Root $_) })
    if ($existing.Count -eq 0) { throw "No deploy files found" }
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
    $kb = [math]::Round((Get-Item $LocalArchive).Length / 1KB)
    Write-Host "Archive: $LocalArchive (${kb} KB)"
    if ($IdentityFile) { scp -i $IdentityFile $LocalArchive "${Remote}:${RemoteArchive}" }
    else { scp $LocalArchive "${Remote}:${RemoteArchive}" }
  }
  ssh @SshOpts $Remote $RemoteCmd
  if ($LASTEXITCODE -ne 0) { throw "Remote deploy failed" }
  if ($IdentityFile) {
    scp -i $IdentityFile "${Remote}:/var/www/imis/reports/new-batch-marks-audit.md" (Join-Path $Root "reports\new-batch-marks-audit.md") 2>$null
  } else {
    scp "${Remote}:/var/www/imis/reports/new-batch-marks-audit.md" (Join-Path $Root "reports\new-batch-marks-audit.md") 2>$null
  }
}
finally { Pop-Location }

Write-Host ""
Write-Host "DONE v191. Hard refresh: Ctrl+Shift+R" -ForegroundColor Green
Write-Host ""
