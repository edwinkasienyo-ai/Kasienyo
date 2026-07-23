# Push user registration fix + memory tuning to VPS
# Usage: .\HOTFIX-REGISTRATION-TO-VPS.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = $PSScriptRoot

$files = @(
  "src\app.js",
  "src\services\redisService.js",
  "ecosystem.config.js"
)

foreach ($f in $files) {
  $local = Join-Path $Root $f
  if (-not (Test-Path $local)) { Write-Error "Missing $local"; exit 1 }
  $remotePath = "$RemoteBase/" + ($f -replace '\\','/')
  Write-Host "Uploading $f -> $remotePath"
  scp -o StrictHostKeyChecking=accept-new $local "root@${VpsHost}:${remotePath}"
  if ($LASTEXITCODE -ne 0) { Write-Error "SCP failed for $f"; exit 1 }
}

Write-Host ""
Write-Host "Done. On VPS run:"
Write-Host "  cd /var/www/imis && pm2 delete imis 2>/dev/null; pm2 start ecosystem.config.js --env production && pm2 save"
