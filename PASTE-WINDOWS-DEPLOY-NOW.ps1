#Requires -Version 5.1
# IMIS - Windows Part 1: mysqldump + tarball + upload to VPS
# Run: powershell -ExecutionPolicy Bypass -File "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\PASTE-WINDOWS-DEPLOY-NOW.ps1"
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ProjectRoot = "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
$VpsHost     = "46.202.135.220"
$VpsUser     = "root"
$RemoteHost  = "${VpsUser}@${VpsHost}"
$ArchiveName = "imis-full-replace.tar.gz"
$SqlRemote   = "/tmp/imis-deploy.sql"
$FallbackSql = "backups\imis-db-2026-06-25T19-02-51-770Z.sql"

Set-Location $ProjectRoot

function Write-Step([string]$Msg) {
  Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $Msg"
}

function Read-DotEnv {
  param([string]$Path)
  $vars = @{}
  if (-not (Test-Path $Path)) { return $vars }
  foreach ($line in Get-Content $Path -ErrorAction SilentlyContinue) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$' -and $line -notmatch '^\s*#') {
      $vars[$matches[1]] = $matches[2].Trim().Trim('"').Trim("'")
    }
  }
  return $vars
}

function Find-Mysqldump {
  param([hashtable]$EnvVars)
  if ($EnvVars["MYSQLDUMP_PATH"] -and (Test-Path $EnvVars["MYSQLDUMP_PATH"])) {
    return $EnvVars["MYSQLDUMP_PATH"]
  }
  $laragonRoot = if ($EnvVars["LARAGON_ROOT"]) { $EnvVars["LARAGON_ROOT"] } else { "C:\laragon" }
  if (Test-Path $laragonRoot) {
    $found = Get-ChildItem -Path (Join-Path $laragonRoot "bin\mysql") -Filter "mysqldump.exe" -Recurse -ErrorAction SilentlyContinue |
      Sort-Object FullName -Descending | Select-Object -First 1
    if ($found) { return $found.FullName }
  }
  foreach ($p in @("C:\xampp\mysql\bin\mysqldump.exe", "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe")) {
    if (Test-Path $p) { return $p }
  }
  $cmd = Get-Command mysqldump -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

function Invoke-Scp {
  param([string]$Local, [string]$Remote)
  Write-Step "Uploading $(Split-Path $Local -Leaf) -> ${RemoteHost}:${Remote}"
  & scp -o StrictHostKeyChecking=accept-new $Local "${RemoteHost}:${Remote}"
  if ($LASTEXITCODE -ne 0) { throw "scp failed (exit $LASTEXITCODE)" }
}

Write-Step "=== IMIS Windows Deploy Part 1 ==="
Write-Step "Project: $ProjectRoot"

foreach ($cmd in @("ssh", "scp", "tar")) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    throw "$cmd not found in PATH. Install OpenSSH Client and ensure tar is available (Windows 10+)."
  }
}

$envFile = Join-Path $ProjectRoot ".env"
$envVars = Read-DotEnv $envFile
$dbHost  = if ($envVars["DB_HOST"]) { $envVars["DB_HOST"] } else { "127.0.0.1" }
$dbPort  = if ($envVars["DB_PORT"]) { $envVars["DB_PORT"] } else { "3306" }
$dbUser  = if ($envVars["DB_USER"]) { $envVars["DB_USER"] } else { "root" }
$dbPass  = if ($envVars["DB_PASS"]) { $envVars["DB_PASS"] } elseif ($envVars["DB_PASSWORD"]) { $envVars["DB_PASSWORD"] } else { "" }
$dbName  = if ($envVars["DB_NAME"]) { $envVars["DB_NAME"] } else { "iims_school_system" }

Write-Step "DB target: ${dbUser}@${dbHost}:${dbPort}/${dbName}"

New-Item -ItemType Directory -Force -Path (Join-Path $ProjectRoot "backups") | Out-Null
$ts = Get-Date -Format "yyyy-MM-ddTHH-mm-ss"
$sqlLocal = Join-Path $ProjectRoot "backups\imis-db-$ts.sql"
$mysqldump = Find-Mysqldump $envVars
$dumpOk = $false

if ($mysqldump) {
  Write-Step "Trying fresh mysqldump: $mysqldump"
  try {
    $dumpArgs = @(
      "-h", $dbHost, "-P", $dbPort, "-u", $dbUser,
      "--single-transaction", "--routines", "--triggers", "--events",
      "--default-character-set=utf8mb4",
      $dbName
    )
    if ($dbPass) { $env:MYSQL_PWD = $dbPass }
    & $mysqldump @dumpArgs | Out-File -Encoding utf8 $sqlLocal
    Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
    if ((Test-Path $sqlLocal) -and (Get-Item $sqlLocal).Length -gt 1000000) {
      $dumpOk = $true
      $dumpSizeMb = [math]::Round((Get-Item $sqlLocal).Length / 1MB, 2)
      Write-Step ('Fresh dump OK: {0} ({1} MB)' -f $sqlLocal, $dumpSizeMb)
    }
    else {
      Write-Step "WARN: mysqldump output too small - will use fallback if available"
      Remove-Item $sqlLocal -Force -ErrorAction SilentlyContinue
    }
  }
  catch {
    Write-Step "WARN: mysqldump failed: $($_.Exception.Message)"
    Remove-Item $sqlLocal -Force -ErrorAction SilentlyContinue
  }
}
else {
  Write-Step "WARN: mysqldump.exe not found (Laragon/XAMPP/PATH)"
}

if (-not $dumpOk) {
  $fallbackPath = Join-Path $ProjectRoot $FallbackSql
  $latest = Get-ChildItem (Join-Path $ProjectRoot "backups\imis-db-*.sql") -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($latest) {
    Copy-Item $latest.FullName $sqlLocal -Force
    Write-Step "Using existing dump: $($latest.Name)"
    $dumpOk = $true
  }
  elseif (Test-Path $fallbackPath) {
    Copy-Item $fallbackPath $sqlLocal -Force
    Write-Step "Using fallback: $FallbackSql"
    $dumpOk = $true
  }
}

if (-not $dumpOk) {
  throw "No SQL dump available. Start Laragon/Docker MySQL and re-run, or ensure backups\imis-db-*.sql exists."
}

New-Item -ItemType Directory -Force -Path (Join-Path $ProjectRoot "deploy\seeds") | Out-Null
Copy-Item $sqlLocal (Join-Path $ProjectRoot "deploy\seeds\imis-full-production.sql") -Force

$archivePath = Join-Path $ProjectRoot $ArchiveName
if (Test-Path $archivePath) { Remove-Item $archivePath -Force }

Write-Step "Creating tarball (excludes node_modules, .git, backups)..."
$tarArgs = @(
  "-czf", $archivePath,
  "--exclude=node_modules",
  "--exclude=.git",
  "--exclude=.cursor",
  "--exclude=backups",
  "--exclude=*.log",
  "--exclude=.env",
  "--exclude=.env.local",
  "--exclude=.env.production",
  "--exclude=imis-*-deploy.zip",
  "--exclude=imis-*-deploy.tar.gz",
  "--exclude=imis-full-replace.tar.gz",
  "."
)
& tar @tarArgs
if ($LASTEXITCODE -ne 0) { throw "tar failed (exit $LASTEXITCODE)" }

$sizeMb = [math]::Round((Get-Item $archivePath).Length / 1MB, 2)
Write-Step ('Archive: {0} ({1} MB)' -f $ArchiveName, $sizeMb)

Write-Step "Uploading to VPS (enter root password when prompted)..."
Invoke-Scp -Local $archivePath -Remote "/tmp/$ArchiveName"
Invoke-Scp -Local $sqlLocal -Remote $SqlRemote

$vpsScript = Join-Path $ProjectRoot "PASTE-VPS-DEPLOY-NOW.sh"
if (Test-Path $vpsScript) {
  $vpsLf = Join-Path $env:TEMP "PASTE-VPS-DEPLOY-NOW.sh"
  $raw = [System.IO.File]::ReadAllText($vpsScript)
  $raw = $raw -replace "`r`n", "`n" -replace "`r", "`n"
  $utf8NoBom = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::WriteAllText($vpsLf, $raw, $utf8NoBom)
  Invoke-Scp -Local $vpsLf -Remote "/tmp/PASTE-VPS-DEPLOY-NOW.sh"
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host " Windows Part 1 DONE" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Now SSH to VPS and run Part 2:"
Write-Host "  ssh ${RemoteHost}"
Write-Host "  bash /tmp/PASTE-VPS-DEPLOY-NOW.sh"
Write-Host ""
Write-Host "Or paste the VPS block from PASTE-DEPLOY-QUICK.txt"
Write-Host ""
