# IMIS MySQL backup for Windows Task Scheduler
# Example: daily at 02:00 — Action: powershell.exe -File "C:\path\to\scripts\backup-db.ps1"

param(
  [string]$BackupDir = $env:BACKUP_DIR,
  [int]$RetainDays = [int]($env:BACKUP_RETAIN_DAYS ?? $env:RETAIN_DAYS ?? 14)
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if (-not $BackupDir) { $BackupDir = Join-Path $root "backups" }

$hostName = $env:DB_HOST ?? "127.0.0.1"
$port = $env:DB_PORT ?? "3306"
$user = $env:DB_USER ?? "root"
$pass = $env:DB_PASS ?? $env:DB_PASSWORD ?? ""
$db = $env:DB_NAME ?? "iims_school_system"

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$ts = Get-Date -Format "yyyyMMdd-HHmmss"
$out = Join-Path $BackupDir "imis-$ts.sql"

$env:MYSQL_PWD = $pass
& mysqldump --host=$hostName --port=$port --user=$user --single-transaction --routines --triggers --events --default-character-set=utf8mb4 $db | Out-File -Encoding utf8 $out
Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue

$gzip = Join-Path $BackupDir "imis-$ts.sql.gz"
if (Get-Command Compress-Archive -ErrorAction SilentlyContinue) {
  Compress-Archive -Path $out -DestinationPath ($gzip + ".zip") -Force
}
Remove-Item $out -Force -ErrorAction SilentlyContinue

Get-ChildItem $BackupDir -Filter "imis-*" | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$RetainDays) } | Remove-Item -Force
Write-Host "$(Get-Date -Format o) IMIS backup completed -> $BackupDir"
