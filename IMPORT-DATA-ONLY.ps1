#Requires -Version 5.1
# Upload DB seed and import on VPS (no CRLF shell scripts - inline bash on server).
param(
  [string]$VpsHost = "46.202.135.220",
  [string]$VpsUser = "root",
  [string]$RemotePath = "/var/www/imis",
  [string]$IdentityFile,
  [switch]$SkipUpload
)

$ErrorActionPreference = "Stop"
$ProjectRoot = $PSScriptRoot
$RemoteHost = "${VpsUser}@${VpsHost}"

function Get-SshBaseArgs {
  $sshArgs = @("-o", "StrictHostKeyChecking=accept-new")
  if ($IdentityFile) { $sshArgs = @("-i", $IdentityFile) + $sshArgs }
  return $sshArgs
}

function Write-UnixLfFile {
  param(
    [string]$SourcePath,
    [string]$DestPath
  )
  $bytes = [System.IO.File]::ReadAllBytes($SourcePath)
  $text = [System.Text.Encoding]::UTF8.GetString($bytes)
  $text = $text -replace "`r`n", "`n" -replace "`r", "`n"
  $utf8NoBom = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::WriteAllText($DestPath, $text, $utf8NoBom)
}

if (-not $SkipUpload) {
  $seedLocal = Join-Path $ProjectRoot "deploy\seeds\imis-full-production.sql"
  if (-not (Test-Path $seedLocal)) {
    $latest = Get-ChildItem (Join-Path $ProjectRoot "backups\imis-db-*.sql") -ErrorAction SilentlyContinue |
      Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $latest) { throw "No SQL seed found. Run backup first or copy to deploy\seeds\imis-full-production.sql" }
    New-Item -ItemType Directory -Force -Path (Split-Path $seedLocal) | Out-Null
    Copy-Item $latest.FullName $seedLocal -Force
  }

  Write-Host "Uploading database seed (~30 MB) ..."
  $scpArgs = Get-SshBaseArgs
  $scpArgs += @($seedLocal, "${RemoteHost}:${RemotePath}/deploy/seeds/imis-full-production.sql")
  & scp @scpArgs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# Inline import on VPS - avoids Windows CRLF breaking .sh files
$remoteImport = @'
set -eu
cd /var/www/imis
test -f .env || { echo "ERROR: .env missing"; exit 1; }
test -f deploy/seeds/imis-full-production.sql || { echo "ERROR: SQL seed missing"; exit 1; }
set -a
. ./.env
set +a
ROOT_PASS="${MYSQL_ROOT_PASSWORD:-}"
DB_NAME="${DB_NAME:-iims_school_system}"
DB_USER="${DB_USER:-imis_app}"
DB_PASS="${DB_PASS:-${IMIS_DB_PASS:-}}"
COMPOSE="docker compose -f docker-compose.prod.yml"
if [ -z "$ROOT_PASS" ]; then echo "ERROR: MYSQL_ROOT_PASSWORD empty"; exit 1; fi
echo "[import-db] Waiting for MySQL..."
i=0
while [ $i -lt 60 ]; do
  if $COMPOSE exec -T db mysqladmin ping -h localhost -uroot -p"$ROOT_PASS" --silent 2>/dev/null; then break; fi
  i=$((i+1)); sleep 2
  if [ $i -eq 60 ]; then echo "ERROR: MySQL not ready"; exit 1; fi
done
echo "[import-db] Dropping and recreating database..."
$COMPOSE exec -T db mysql -uroot -p"$ROOT_PASS" -e "DROP DATABASE IF EXISTS \`$DB_NAME\`; CREATE DATABASE \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
echo "[import-db] Importing SQL (this may take several minutes)..."
cat deploy/seeds/imis-full-production.sql | $COMPOSE exec -T db mysql -uroot -p"$ROOT_PASS" "$DB_NAME"
$COMPOSE exec -T db mysql -uroot -p"$ROOT_PASS" -e "CREATE USER IF NOT EXISTS '$DB_USER'@'%' IDENTIFIED BY '$DB_PASS'; GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'%'; FLUSH PRIVILEGES;" 2>/dev/null || true
JOEL=$($COMPOSE exec -T db mysql -uroot -p"$ROOT_PASS" -N -e "SELECT COUNT(*) FROM \`$DB_NAME\`.institutions WHERE institution_code='042/CS/001';" 2>/dev/null || echo 0)
USERS=$($COMPOSE exec -T db mysql -uroot -p"$ROOT_PASS" -N -e "SELECT COUNT(*) FROM \`$DB_NAME\`.users WHERE institution_id IN (SELECT id FROM \`$DB_NAME\`.institutions WHERE institution_code='042/CS/001');" 2>/dev/null || echo 0)
echo "[import-db] Joel Omino institutions: $JOEL, users: $USERS"
$COMPOSE restart app nginx 2>/dev/null || true
echo "[import-db] DONE - test https://www.theimis.com/api/health"
'@

$remoteImport = ($remoteImport -replace "`r`n", "`n" -replace "`r", "`n").Trim()

Write-Host "Running database import on VPS (5-15 min) ..."
$sshArgs = Get-SshBaseArgs
$sshArgs += @($RemoteHost, "bash -s")
$remoteImport | & ssh @sshArgs
exit $LASTEXITCODE
