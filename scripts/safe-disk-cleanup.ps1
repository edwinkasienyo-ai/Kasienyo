# Safe cleanup — does NOT touch Windows/Microsoft system files or IMIS source code.
$ErrorActionPreference = "SilentlyContinue"
$project = "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
$freed = 0

function Remove-AndCount($path) {
  if (-not (Test-Path $path)) { return }
  $size = (Get-ChildItem $path -Recurse -File -EA SilentlyContinue | Measure-Object Length -Sum).Sum
  Remove-Item $path -Recurse -Force -EA SilentlyContinue
  if ($size) { $script:freed += $size }
}

# 1) User temp files (safe — not system)
$tempDirs = @($env:TEMP, "$env:LOCALAPPDATA\Temp")
foreach ($t in $tempDirs) {
  if (Test-Path $t) {
    Get-ChildItem $t -Force -EA SilentlyContinue | ForEach-Object {
      try {
        $s = if ($_.PSIsContainer) {
          (Get-ChildItem $_.FullName -Recurse -File -EA SilentlyContinue | Measure-Object Length -Sum).Sum
        } else { $_.Length }
        Remove-Item $_.FullName -Recurse -Force -EA SilentlyContinue
        if ($s) { $script:freed += $s }
      } catch {}
    }
  }
}

# 2) Prune duplicate IMIS backups — keep latest tier copies + newest DB dump
$backupDir = Join-Path $project "backups"
if (Test-Path $backupDir) {
  $keepDb = Get-ChildItem $backupDir -Filter "imis-db-*.sql" -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  $keepHourly = Get-ChildItem $backupDir -Filter "imis-tier-hourly-*.json" -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  $keepDaily = Get-ChildItem $backupDir -Filter "imis-tier-daily-*.json" -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  $keepWeekly = Get-ChildItem $backupDir -Filter "imis-tier-weekly-*.json" -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  $keepMonthly = Get-ChildItem $backupDir -Filter "imis-tier-monthly-*.json" -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  $keepUploads = Get-ChildItem $backupDir -Filter "imis-uploads-*.json" -File | Sort-Object LastWriteTime -Descending | Select-Object -First 3
  $keepNames = @("backup-manifest.json")
  foreach ($k in @($keepDb, $keepHourly, $keepDaily, $keepWeekly, $keepMonthly) + $keepUploads) {
    if ($k) { $keepNames += $k.Name }
  }
  Get-ChildItem $backupDir -File | Where-Object { $keepNames -notcontains $_.Name } | ForEach-Object {
    $s = $_.Length
    Remove-Item $_.FullName -Force
    $script:freed += $s
  }
}

# 3) Old Cursor chat transcripts (safe cache)
$transcripts = "C:\Users\PSC-0013\.cursor\projects\c-Users-PSC-0013-Desktop-BASIC-EDUCATION\agent-transcripts"
if (Test-Path $transcripts) {
  Get-ChildItem $transcripts -Filter "*.jsonl" | Sort-Object LastWriteTime -Descending | Select-Object -Skip 2 | ForEach-Object {
    $script:freed += $_.Length
    Remove-Item $_.FullName -Force
  }
}

$freeNow = (Get-PSDrive C).Free
Write-Output "Freed approximately $([math]::Round($freed/1MB,1)) MB"
Write-Output "C: free space now $([math]::Round($freeNow/1MB,1)) MB"
