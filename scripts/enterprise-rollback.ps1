# Restore from an enterprise-safety backup folder
# Usage: .\scripts\enterprise-rollback.ps1 -BackupDir "C:\...\backups\enterprise-safety-2026-..."

param(
  [Parameter(Mandatory = $true)]
  [string]$BackupDir,
  [string]$ProjectRoot = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path $BackupDir)) {
  throw "Backup directory not found: $BackupDir"
}

Write-Host "[enterprise-rollback] Restoring from $BackupDir"
Write-Host "STOP Node/PM2 processes before continuing. Press Enter to continue or Ctrl+C to abort."
Read-Host

$zip = Join-Path $BackupDir "source\app-src.zip"
if (Test-Path $zip) {
  Expand-Archive -Path $zip -DestinationPath $ProjectRoot -Force
}

foreach ($folder in @("uploads", "storage")) {
  $src = Join-Path $BackupDir $folder
  if (Test-Path $src) {
    $dest = Join-Path $ProjectRoot $folder
    robocopy $src $dest /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
  }
}

$envSrc = Join-Path $BackupDir "env\.env"
if (Test-Path $envSrc) {
  Copy-Item $envSrc (Join-Path $ProjectRoot ".env") -Force
}

Write-Host "[enterprise-rollback] Done. Run: npm run enterprise:init && npm start"
