# IMIS v221 - Wave 0: isJoel + polling circuit breaker + REV reload fix
param(
  [switch]$SkipUpload,
  [string]$IdentityFile = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-v221-wave0-exam-perf-poll-fix.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-v221-wave0-exam-perf-poll-fix.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-v221"

$DeployFiles = @(
  "routes/dashboard-api.js",
  "public/js/imis-polling-guard.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/dashboard-data.js",
  "public/js/dashboard-institution.js",
  "public/js/dashboard-teacher.js",
  "public/dashboard.html",
  "scripts/vps-verify-exam-perf-v220.js",
  "scripts/test-wave0-exam-perf-live.js",
  "scripts/test-wave0-exam-perf-static.js",
  "scripts/wave0-verify.sh",
  "scripts/wave0-verify-live.sh",
  "scripts/vps-deploy-v221-wave0-exam-perf-poll-fix.sh"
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

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-v221-wave0-exam-perf-poll-fix.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-v221-wave0-exam-perf-poll-fix.sh && bash scripts/vps-deploy-v221-wave0-exam-perf-poll-fix.sh'

Write-Host ""
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host " IMIS v221 - WAVE 0 EXAM PERF + POLLING + REV RELOAD" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host ""

Push-Location $Root
try {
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
}
finally { Pop-Location }

Write-Host ""
Write-Host "DONE v221. On VPS: cd /var/www/imis && node scripts/vps-verify-exam-perf-v220.js" -ForegroundColor Green
Write-Host ""
