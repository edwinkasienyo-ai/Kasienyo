# STORAGE-CLEANUP.ps1 — Free disk space on this PC (run in PowerShell as your user)
# Close Cursor before step 4 for maximum savings (~15 GB).

param(
  [switch]$IncludeDockerPrune,
  [switch]$IncludeCursorDbReset,
  [switch]$IncludeAuditReports,
  [switch]$DryRun
)

$ErrorActionPreference = "Continue"
function Write-Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }
function Remove-Safe($path, $label) {
  if (-not (Test-Path $path)) { Write-Host "  skip (missing): $label"; return 0 }
  if ($DryRun) { Write-Host "  [dry-run] would remove: $path"; return 0 }
  try {
    Remove-Item -LiteralPath $path -Recurse -Force -ErrorAction Stop
    Write-Host "  removed: $label"
    return 1
  } catch {
    Write-Host "  failed: $label — $($_.Exception.Message)" -ForegroundColor Yellow
    return 0
  }
}

Write-Host "THE-IMIS storage cleanup $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
$before = (Get-PSDrive C).Free
Write-Host "C: free before: $([math]::Round($before/1GB, 2)) GB"

# 1) Windows temp (often 1–5 GB)
Write-Step "Windows TEMP (files older than 3 days)"
$tempRoots = @($env:TEMP, "$env:LOCALAPPDATA\Temp")
foreach ($tr in $tempRoots) {
  if (-not (Test-Path $tr)) { continue }
  Get-ChildItem $tr -Force -ErrorAction SilentlyContinue | Where-Object {
    $_.LastWriteTime -lt (Get-Date).AddDays(-3)
  } | ForEach-Object {
    if ($DryRun) { Write-Host "  [dry-run] $($_.FullName)"; return }
    Remove-Item $_.FullName -Recurse -Force -ErrorAction SilentlyContinue
  }
}

# 2) npm cache
Write-Step "npm cache"
if (Get-Command npm -ErrorAction SilentlyContinue) {
  if ($DryRun) { Write-Host "  [dry-run] npm cache clean --force" }
  else { npm cache clean --force 2>&1 }
}

# 3) Docker build cache only (safe; keeps volumes/containers)
if ($IncludeDockerPrune -and (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Step "Docker builder + unused images (not volumes)"
  if ($DryRun) {
    docker system df
  } else {
    docker builder prune -af 2>&1
    docker image prune -af 2>&1
  }
}

# 4) Cursor bloated DB (~15 GB) — MUST close Cursor first
$cursorDb = "$env:APPDATA\Cursor\User\globalStorage\state.vscdb"
$cursorBackup = "$cursorDb.backup"
if ($IncludeCursorDbReset) {
  Write-Step "Cursor state DB (close Cursor completely first)"
  if (Get-Process Cursor -ErrorAction SilentlyContinue) {
    Write-Host "  ERROR: Cursor is still running. Close it and run again." -ForegroundColor Red
  } else {
    Remove-Safe $cursorBackup "state.vscdb.backup (~500 MB)"
    if (-not $DryRun -and (Test-Path $cursorDb)) {
      # Keeps a renamed backup once; delete backup later if all is well
      $archive = "$cursorDb.old_$(Get-Date -Format 'yyyyMMdd')"
      if (-not (Test-Path $archive)) {
        Move-Item -LiteralPath $cursorDb -Destination $archive -Force
        Write-Host "  archived state.vscdb -> $(Split-Path $archive -Leaf) (~15 GB freed after Cursor recreates DB)"
      }
    }
  }
} else {
  Write-Step "Cursor (optional: -IncludeCursorDbReset after closing Cursor)"
  if (Test-Path $cursorBackup) {
    $mb = [math]::Round((Get-Item $cursorBackup).Length / 1MB, 1)
    Write-Host "  Can delete backup now: state.vscdb.backup ($mb MB) if Cursor is closed"
  }
  if (Test-Path $cursorDb) {
    $mb = [math]::Round((Get-Item $cursorDb).Length / 1GB, 2)
    Write-Host "  state.vscdb size: $mb GB — reset with -IncludeCursorDbReset when Cursor is closed"
  }
}

# 5) Project: Word lock files + optional audit markdown at repo root
Write-Step "Project junk"
$proj = Split-Path $PSScriptRoot -Parent
Get-ChildItem $proj -Recurse -Filter '~$*' -File -ErrorAction SilentlyContinue | ForEach-Object {
  if ($DryRun) { Write-Host "  [dry-run] $($_.FullName)" }
  else { Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue; Write-Host "  removed lock: $($_.Name)" }
}

if ($IncludeAuditReports) {
  Get-ChildItem $proj -File -Filter '*.md' -ErrorAction SilentlyContinue |
    Where-Object { $_.DirectoryName -eq $proj -and $_.Name -notmatch '^(README|CHANGELOG|LICENSE)' } |
    ForEach-Object {
      if ($DryRun) { Write-Host "  [dry-run] $($_.Name)" }
      else { Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue }
    }
  Write-Host "  removed root-level audit *.md (not README)"
}

$after = (Get-PSDrive C).Free
Write-Host "`nC: free after:  $([math]::Round($after/1GB, 2)) GB"
Write-Host "Freed approx:    $([math]::Round(($after - $before)/1GB, 2)) GB"
Write-Host @"

Docker Desktop + Laragon:
  Your .env uses Laragon MySQL (port 3306). Docker is optional locally.
  To remove Docker (~7–8 GB): stop stacks, uninstall Docker Desktop from Windows Settings.
    cd `"$proj`"
    docker compose down
  VPS/production deploy still uses Docker on the server — keep docker-compose files in git.

"@
