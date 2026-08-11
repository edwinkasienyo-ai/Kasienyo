# Full localhost to www.theimis.com deploy (code replace + residue cleanup + Docker rebuild).
# Usage: cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
#        .\RUN-DEPLOY-V618-full-local-sync.ps1
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
if (-not (Test-Path $KEY)) { $KEY = "$env:USERPROFILE\.ssh\id_rsa" }
$VPS = "root@46.202.135.220"
$Remote = "/var/www/imis"
$Root = $PSScriptRoot
$Stamp = "rev618-aa-qbank-consolidate"

$excludeDirs = @(
  "node_modules", ".git", "backups", "uploads", "coverage",
  "_vps-rev589-pull", "dashboard-export", "_archive-dashboard-export-2026-06-design-bundle",
  "terminals", ".cursor"
)

Write-Host "=== IMIS full local to production deploy ($Stamp) ===" -ForegroundColor Cyan
Write-Host "VPS: $VPS  Remote: $Remote" -ForegroundColor Gray

$stampTs = Get-Date -Format "yyyyMMddHHmmss"
$tarName = "imis-deploy-v618-$stampTs.tgz"
$tarLocal = Join-Path $env:TEMP $tarName
$tarRemote = "/tmp/$tarName"
$applyLocal = Join-Path $Root "scripts\vps-deploy-v618-full-local-sync.sh"
$applyRemote = "/tmp/vps-deploy-v618-full-local-sync.sh"

if (-not (Test-Path $applyLocal)) { throw "Missing $applyLocal" }
if (Test-Path $tarLocal) { Remove-Item $tarLocal -Force }

Write-Host "Packaging codebase (excluding node_modules, .git, backups, uploads)..." -ForegroundColor Cyan
Push-Location $Root
try {
  $tarArgs = @("-czf", $tarLocal)
  Get-ChildItem -Force | Where-Object {
    $n = $_.Name
    $excludeDirs -notcontains $n -and $n -notmatch '^\.env'
  } | ForEach-Object { $tarArgs += $_.Name }
  & tar.exe @tarArgs
  if ($LASTEXITCODE -ne 0) { throw "tar packaging failed" }
  $sizeMb = [math]::Round((Get-Item $tarLocal).Length / 1MB, 1)
  Write-Host "Archive: $tarLocal ($sizeMb MB)" -ForegroundColor Green
} finally {
  Pop-Location
}

Write-Host "Uploading archive + apply script..." -ForegroundColor Cyan
& scp.exe -i $KEY -o StrictHostKeyChecking=no $tarLocal $applyLocal (Join-Path $Root "scripts\vps-hot-sync-v618.sh") "${VPS}:/tmp/"
if ($LASTEXITCODE -ne 0) { throw "SCP upload failed" }

Write-Host "Running deploy on VPS (backup, clean, rebuild, verify)..." -ForegroundColor Cyan
$remoteCmd = 'sed -i ''s/\r$//'' /tmp/vps-deploy-v618-full-local-sync.sh; chmod +x /tmp/vps-deploy-v618-full-local-sync.sh; bash /tmp/vps-deploy-v618-full-local-sync.sh ' + $tarRemote + ' ' + $Stamp
& ssh.exe -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
if ($LASTEXITCODE -ne 0) {
  Write-Warning "Remote deploy exit code $LASTEXITCODE - check output above."
  exit $LASTEXITCODE
}

Remove-Item $tarLocal -Force -ErrorAction SilentlyContinue
Write-Host ""
Write-Host "=== DEPLOY OK ===" -ForegroundColor Green
Write-Host "Site: https://www.theimis.com - hard refresh Ctrl+Shift+R"
Write-Host "Expected footer/build: $Stamp"
