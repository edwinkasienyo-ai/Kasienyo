# Upload reconcile bundle to VPS and run once (2 password prompts: upload + SSH).
# Usage: & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\RUN-DEPLOY-RECONCILE-MARKS.ps1"

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-reconcile-marks.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-reconcile-marks.tgz"
$Staging = Join-Path $env:TEMP "imis-reconcile-staging"

$DeployFiles = @(
  "scripts/reconcile-csv-marks-joel.js",
  "scripts/fix-merit-missing-marks-joel.js",
  "scripts/cleanup-wrong-absent-x-joel.js",
  "scripts/audit-grade-stream-marks-joel.js",
  "scripts/vps-reconcile-marks-joel.sh",
  "scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv",
  "src/services/joelOminoLearningAreaGroups.js"
)

foreach ($rel in $DeployFiles) {
  $full = Join-Path $Root ($rel -replace "/", [IO.Path]::DirectorySeparatorChar)
  if (-not (Test-Path $full)) { throw "Missing required file: $full" }
}

function Convert-FileToUnixLf {
  param([string]$Path)
  if (-not (Test-Path $Path)) { return }
  $text = [System.IO.File]::ReadAllText($Path)
  $text = $text -replace "`r`n", "`n" -replace "`r", "`n"
  $utf8 = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::WriteAllText($Path, $text, $utf8)
}

Write-Host ""
Write-Host "=== IMIS reconcile marks (whole school CSV) ===" -ForegroundColor Cyan
Write-Host "Root: $Root" -ForegroundColor DarkGray
Write-Host ""

if (Test-Path $Staging) { Remove-Item $Staging -Recurse -Force }
New-Item -ItemType Directory -Path $Staging -Force | Out-Null

foreach ($rel in $DeployFiles) {
  $src = Join-Path $Root ($rel -replace "/", [IO.Path]::DirectorySeparatorChar)
  $dest = Join-Path $Staging $rel
  $destDir = Split-Path $dest -Parent
  if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
  Copy-Item $src $dest -Force
  if ($rel -like "*.sh") {
    Convert-FileToUnixLf -Path $dest
  }
}

if (Test-Path $LocalArchive) { Remove-Item $LocalArchive -Force }
& tar -czf $LocalArchive -C $Staging .
$kb = [math]::Round((Get-Item $LocalArchive).Length / 1KB)
Write-Host "Archive: $LocalArchive ($kb KB)"
Write-Host "Uploading (password 1 of 2)..." -ForegroundColor Yellow
scp $LocalArchive "${Remote}:${RemoteArchive}"

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-reconcile-marks.tgz && sed -i ''s/\r$//'' scripts/vps-reconcile-marks-joel.sh 2>/dev/null; bash scripts/vps-reconcile-marks-joel.sh'
$SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ServerAliveCountMax=20", "-o", "ConnectTimeout=30")

Write-Host "Running reconcile on VPS (password 2 of 2)..." -ForegroundColor Yellow
ssh @SshOpts $Remote $RemoteCmd
$exitCode = $LASTEXITCODE
if ($exitCode -ne 0) {
  Write-Host ""
  Write-Host "Remote pipeline finished with gaps (exit $exitCode)." -ForegroundColor Yellow
  Write-Host "Check grade/stream audit output on VPS. Browser: Ctrl+Shift+R" -ForegroundColor Yellow
  Write-Host '  cd /var/www/imis && bash scripts/vps-reconcile-marks-joel.sh' -ForegroundColor White
  exit $exitCode
}

Write-Host ""
Write-Host "DONE. Browser: Ctrl+Shift+R then sessionStorage.clear(); location.reload();" -ForegroundColor Green
Write-Host ""
