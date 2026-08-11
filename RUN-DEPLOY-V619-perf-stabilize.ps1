# Hot-sync rev619 perf fixes to www.theimis.com (no Docker rebuild — stable CPU).
# Usage: cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
#        .\RUN-DEPLOY-V619-perf-stabilize.ps1
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
if (-not (Test-Path $KEY)) { $KEY = "$env:USERPROFILE\.ssh\id_rsa" }
$VPS = "root@46.202.135.220"
$Remote = "/var/www/imis"
$Root = $PSScriptRoot
$Stamp = "rev619-perf-stabilize"

$excludeDirs = @(
  "node_modules", ".git", "backups", "uploads", "coverage",
  "_vps-rev589-pull", "dashboard-export", "_archive-dashboard-export-2026-06-design-bundle",
  "terminals", ".cursor"
)

Write-Host "=== IMIS hot-sync deploy ($Stamp) ===" -ForegroundColor Cyan

$stampTs = Get-Date -Format "yyyyMMddHHmmss"
$tarName = "imis-deploy-v619-$stampTs.tgz"
$tarLocal = Join-Path $env:TEMP $tarName
$tarRemote = "/tmp/$tarName"
$hotSyncLocal = Join-Path $Root "scripts\vps-hot-sync-v619.sh"
$cleanupLocal = Join-Path $Root "scripts\vps-cleanup-residue.sh"

if (-not (Test-Path $hotSyncLocal)) { throw "Missing $hotSyncLocal" }
if (Test-Path $tarLocal) { Remove-Item $tarLocal -Force }

Write-Host "Packaging changed code..." -ForegroundColor Cyan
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

Write-Host "Uploading..." -ForegroundColor Cyan
& scp.exe -i $KEY -o StrictHostKeyChecking=no $tarLocal $hotSyncLocal $cleanupLocal "${VPS}:/tmp/"
if ($LASTEXITCODE -ne 0) { throw "SCP upload failed" }

Write-Host "Extract + hot-sync on VPS..." -ForegroundColor Cyan
$remoteCmd = "sed -i 's/\r$//' /tmp/vps-hot-sync-v619.sh /tmp/vps-cleanup-residue.sh 2>/dev/null; cd /var/www/imis && tar -xzf $tarRemote && cp /tmp/vps-hot-sync-v619.sh scripts/ && cp /tmp/vps-cleanup-residue.sh scripts/ && chmod +x scripts/vps-hot-sync-v619.sh scripts/vps-cleanup-residue.sh && bash scripts/vps-hot-sync-v619.sh $Stamp"
& ssh.exe -i $KEY -o StrictHostKeyChecking=no $VPS $remoteCmd
if ($LASTEXITCODE -ne 0) {
  Write-Warning "Remote deploy exit code $LASTEXITCODE"
  exit $LASTEXITCODE
}

Remove-Item $tarLocal -Force -ErrorAction SilentlyContinue
Write-Host ""
Write-Host "=== DEPLOY OK ===" -ForegroundColor Green
Write-Host "Site: https://www.theimis.com - hard refresh Ctrl+Shift+R"
Write-Host "Expected footer: $Stamp"
