# Start MySQL for IMIS local development (Docker)
# Run in PowerShell from the project folder:  .\START-MYSQL.ps1

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "Starting IMIS MySQL (Docker)..." -ForegroundColor Cyan
docker compose up -d mysql

if ($LASTEXITCODE -ne 0) {
  Write-Host "Docker failed. Install Docker Desktop, or start native MySQL on port 3306." -ForegroundColor Red
  exit 1
}

Write-Host ""
Write-Host "MySQL is mapped to host port 3307 (container 3306)." -ForegroundColor Green
Write-Host "Ensure .env has:" -ForegroundColor Yellow
Write-Host "  DB_HOST=127.0.0.1"
Write-Host "  DB_PORT=3307"
Write-Host "  DB_PASS=change-me   (or your MYSQL_ROOT_PASSWORD from docker-compose)"
Write-Host ""
Write-Host "Then restart the app:  npm start" -ForegroundColor Cyan
