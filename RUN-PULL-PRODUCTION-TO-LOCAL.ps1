#Requires -Version 5.1
<#
.SYNOPSIS
  Pull live www.theimis.com data into your local desktop folder (database + optional uploads).

.DESCRIPTION
  1. mysqldump full iims_school_system from VPS Docker MySQL (imis_db)
  2. Download dump to backups\ and deploy\seeds\imis-full-production.sql
  3. Import into your local MySQL (Laragon / XAMPP / Docker on 3307)
  4. Optionally rsync uploads from VPS

  Your local CODE stays as-is (you develop here, deploy once later).
  Only DATA is replaced to match production.

.EXAMPLE
  .\RUN-PULL-PRODUCTION-TO-LOCAL.ps1

.EXAMPLE
  .\RUN-PULL-PRODUCTION-TO-LOCAL.ps1 -SkipImport -IncludeUploads
#>
[CmdletBinding()]
param(
  [string]$Remote = "root@46.202.135.220",
  [string]$RemotePath = "/var/www/imis",
  [string]$IdentityFile,
  [switch]$SkipImport,
  [switch]$SkipUploads,
  [switch]$IncludeUploads,
  [switch]$DatabaseOnly
)

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
Set-Location $Root

function Write-Step([string]$Msg) {
  Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $Msg" -ForegroundColor Cyan
}

function Read-DotEnv([string]$Path) {
  $vars = @{}
  if (-not (Test-Path $Path)) { return $vars }
  foreach ($line in Get-Content $Path -ErrorAction SilentlyContinue) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$' -and $line -notmatch '^\s*#') {
      $vars[$matches[1]] = $matches[2].Trim().Trim('"').Trim("'")
    }
  }
  return $vars
}

function Resolve-IdentityFile {
  if ($IdentityFile -and (Test-Path $IdentityFile)) { return $IdentityFile }
  foreach ($p in @(
      (Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"),
      (Join-Path $env:USERPROFILE ".ssh\id_ed25519"),
      (Join-Path $env:USERPROFILE ".ssh\id_rsa")
    )) {
    if (Test-Path $p) { return $p }
  }
  return $null
}

function Find-MysqlTool([string]$Name, [hashtable]$EnvVars) {
  $key = if ($Name -eq "mysqldump") { "MYSQLDUMP_PATH" } else { "MYSQL_PATH" }
  if ($EnvVars[$key] -and (Test-Path $EnvVars[$key])) { return $EnvVars[$key] }
  $laragonRoot = if ($EnvVars["LARAGON_ROOT"]) { $EnvVars["LARAGON_ROOT"] } else { "C:\laragon" }
  if (Test-Path $laragonRoot) {
    $found = Get-ChildItem -Path (Join-Path $laragonRoot "bin\mysql") -Filter "$Name.exe" -Recurse -ErrorAction SilentlyContinue |
      Sort-Object FullName -Descending | Select-Object -First 1
    if ($found) { return $found.FullName }
  }
  foreach ($p in @(
      "C:\xampp\mysql\bin\$Name.exe",
      "C:\Program Files\MySQL\MySQL Server 8.4\bin\$Name.exe",
      "C:\Program Files\MySQL\MySQL Server 8.0\bin\$Name.exe"
    )) {
    if (Test-Path $p) { return $p }
  }
  $cmd = Get-Command $Name -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

function Get-SshArgs([string]$Key) {
  $sshOpts = @("-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new")
  if ($Key) { $sshOpts = @("-i", $Key) + $sshOpts }
  return $sshOpts
}

Write-Step "=== IMIS: Pull production data to localhost ==="
Write-Step "Project: $Root"

foreach ($cmd in @("ssh", "scp")) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    throw "$cmd not found. Install OpenSSH Client (Windows Settings -> Optional Features)."
  }
}

$key = Resolve-IdentityFile
$sshArgs = Get-SshArgs $key
$scpArgs = Get-SshArgs $key

# --- 1. Dump on VPS ---
$remoteSql = "/tmp/imis-pull-$(Get-Date -Format 'yyyyMMdd-HHmmss').sql"
Write-Step "Creating MySQL dump on VPS ($Remote) ..."

$remoteDumpScript = @'
set -eu
cd __REMOTE_PATH__
if ! docker ps --format "{{.Names}}" | grep -qx imis_db; then echo "ERROR: imis_db container not running"; exit 1; fi
ROOT_PASS=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
DB_NAME="iims_school_system"
if [ -z "$ROOT_PASS" ]; then echo "ERROR: MYSQL_ROOT_PASSWORD empty in imis_db container"; exit 1; fi
echo "[pull] Dumping $DB_NAME from imis_db ..."
docker exec imis_db mysqldump -uroot -p"$ROOT_PASS" \
  --single-transaction --routines --triggers --events \
  --default-character-set=utf8mb4 "$DB_NAME" > __REMOTE_SQL__
SIZE=$(stat -c%s __REMOTE_SQL__ 2>/dev/null || echo 0)
echo "[pull] Dump size: $SIZE bytes"
if [ "$SIZE" -lt 1000000 ]; then echo "ERROR: dump too small - check MySQL credentials"; exit 1; fi
echo "[pull] Done: __REMOTE_SQL__"
'@ -replace '__REMOTE_PATH__', $RemotePath -replace '__REMOTE_SQL__', $remoteSql
$remoteDumpScript = ($remoteDumpScript -replace "`r`n", "`n" -replace "`r", "`n")

$remoteDumpScript | & ssh @sshArgs $Remote "bash -s"
if ($LASTEXITCODE -ne 0) { throw "Remote mysqldump failed (exit $LASTEXITCODE)" }

# --- 2. Download dump ---
New-Item -ItemType Directory -Force -Path (Join-Path $Root "backups") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Root "deploy\seeds") | Out-Null
$ts = Get-Date -Format "yyyy-MM-ddTHH-mm-ss"
$localSql = Join-Path $Root "backups\imis-production-pull-$ts.sql"
$seedSql = Join-Path $Root "deploy\seeds\imis-full-production.sql"

Write-Step "Downloading dump -> $localSql"
& scp @scpArgs "${Remote}:${remoteSql}" $localSql
if ($LASTEXITCODE -ne 0) { throw "scp download failed (exit $LASTEXITCODE)" }

Copy-Item $localSql $seedSql -Force
$sizeMb = [math]::Round((Get-Item $localSql).Length / 1MB, 1)
Write-Step "Saved $sizeMb MB -> backups\ and deploy\seeds\imis-full-production.sql"

# Cleanup remote temp file
& ssh @sshArgs $Remote "rm -f '$remoteSql'" 2>$null | Out-Null

if ($DatabaseOnly) {
  Write-Host ""
  Write-Host "Database downloaded. Run again without -DatabaseOnly to import, or:" -ForegroundColor Yellow
  Write-Host "  mysql -h 127.0.0.1 -P 3306 -u root iims_school_system (pipe from $localSql)" -ForegroundColor Yellow
  exit 0
}

# --- 3. Import locally ---
if ($SkipImport) {
  Write-Step "SkipImport set - dump saved only."
} else {
  $envFile = Join-Path $Root ".env"
  if (-not (Test-Path $envFile)) {
    Write-Host "No .env found. Copy .env.local.example to .env first:" -ForegroundColor Yellow
    Write-Host "  copy .env.local.example .env" -ForegroundColor Yellow
    Write-Step "Dump saved at $localSql - import manually after creating .env"
    exit 0
  }

  $envVars = Read-DotEnv $envFile
  $dbHost = if ($envVars["DB_HOST"]) { $envVars["DB_HOST"] } else { "127.0.0.1" }
  $dbPort = if ($envVars["DB_PORT"]) { $envVars["DB_PORT"] } else { "3306" }
  $dbUser = if ($envVars["DB_USER"]) { $envVars["DB_USER"] } else { "root" }
  $dbPass = if ($envVars["DB_PASS"]) { $envVars["DB_PASS"] } elseif ($envVars["DB_PASSWORD"]) { $envVars["DB_PASSWORD"] } else { "" }
  $dbName = if ($envVars["DB_NAME"]) { $envVars["DB_NAME"] } else { "iims_school_system" }

  $mysql = Find-MysqlTool "mysql" $envVars
  if (-not $mysql) {
    Write-Host "mysql.exe not found (install Laragon/XAMPP or set MYSQL_PATH in .env)." -ForegroundColor Red
    Write-Host "Dump saved at: $localSql" -ForegroundColor Yellow
    exit 1
  }

  Write-Step "Importing into local MySQL ${dbUser}@${dbHost}:${dbPort}/${dbName} (5-15 min) ..."
  $env:MYSQL_PWD = $dbPass
  $createDb = ('DROP DATABASE IF EXISTS `{0}`; CREATE DATABASE `{0}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;' -f $dbName)
  & $mysql --host=$dbHost --port=$dbPort --user=$dbUser -e $createDb
  if ($LASTEXITCODE -ne 0) {
    Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
    throw "Could not recreate database. Is MySQL running? (Laragon Start All / docker compose up -d mysql)"
  }

  Get-Content $localSql -Raw | & $mysql --host=$dbHost --port=$dbPort --user=$dbUser $dbName
  Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
  if ($LASTEXITCODE -ne 0) { throw "Local import failed (exit $LASTEXITCODE)" }
  Write-Step "Local database import complete."
}

# --- 4. Optional uploads sync ---
if ($IncludeUploads -and -not $SkipUploads) {
  Write-Step "Syncing uploads from VPS (may take a while) ..."
  $uploadsLocal = Join-Path $Root "uploads"
  New-Item -ItemType Directory -Force -Path $uploadsLocal | Out-Null
  & scp @scpArgs -r "${Remote}:${RemotePath}/uploads/*" $uploadsLocal
  if ($LASTEXITCODE -ne 0) {
    Write-Host "WARN: uploads sync had errors (non-fatal)." -ForegroundColor Yellow
  } else {
    Write-Step "Uploads synced to $uploadsLocal"
  }
}

Write-Host ""
Write-Host "=== Production data is now in your local folder ===" -ForegroundColor Green
Write-Host "  Database dump : $localSql"
Write-Host "  Seed copy     : deploy\seeds\imis-full-production.sql"
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host "  1. npm start"
Write-Host "  2. Open http://localhost:5002"
Write-Host "  3. Log in (see LOCAL-WORKFLOW.txt or HOSTINGER-FULL-REPLACE-DEPLOY.md Part A1)"
Write-Host "  4. When ready: .\PASTE-WINDOWS-DEPLOY-NOW.ps1  (deploy once to VPS)"
