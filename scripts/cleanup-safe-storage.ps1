# SAFE STORAGE CLEANUP - Run AFTER closing Cursor completely
# Frees ~36 GB from bloated Cursor state DB + minor caches
# Does NOT delete: Laragon, VS Code settings, project source, backups, uploads, node_modules

$ErrorActionPreference = 'Continue'
Write-Host "=== IMIS Safe Storage Cleanup ===" -ForegroundColor Cyan

if (Get-Process Cursor -ErrorAction SilentlyContinue) {
  Write-Host "ERROR: Close Cursor completely first, then re-run this script." -ForegroundColor Red
  exit 1
}

$freed = 0
function Try-Remove($path) {
  if (Test-Path $path) {
    $s = (Get-ChildItem $path -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
  if (-not $s) { $s = (Get-Item $path -ErrorAction SilentlyContinue).Length }
    Remove-Item $path -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "Removed: $path ($([math]::Round($s/1MB,1)) MB)"
    return $s
  }
  return 0
}

# Bloated Cursor state database (chat/checkpoint bloat - IDE recreates on launch)
$freed += Try-Remove "$env:APPDATA\Cursor\User\globalStorage\state.vscdb"
Remove-Item "$env:APPDATA\Cursor\User\globalStorage\state.vscdb-wal" -Force -ErrorAction SilentlyContinue
Remove-Item "$env:APPDATA\Cursor\User\globalStorage\state.vscdb-shm" -Force -ErrorAction SilentlyContinue

# Safe caches
foreach ($sub in @('GPUCache','Cache','Code Cache','CachedData','snapshots')) {
  $freed += Try-Remove (Join-Path "$env:APPDATA\Cursor" $sub)
}

# User temp
Get-ChildItem $env:TEMP -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "Cleared user TEMP"

npm cache clean --force 2>$null

$free = [math]::Round((Get-Volume C).SizeRemaining / 1GB, 2)
Write-Host "Estimated freed MB: $([math]::Round($freed/1MB,1))" -ForegroundColor Green
Write-Host "C drive free GB now: $free" -ForegroundColor Green
Write-Host "Tip: Run scripts\extend-c-drive.ps1 as Admin to add ~130 GB unallocated SSD space to C:" -ForegroundColor Yellow
