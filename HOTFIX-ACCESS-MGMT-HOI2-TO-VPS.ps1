# Enable Access Management for Principal/HOI 2 and institution leaders
# Usage: .\HOTFIX-ACCESS-MGMT-HOI2-TO-VPS.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = $PSScriptRoot

$files = @(
  "public\dashboard.js",
  "src\config\institutionModulePolicy.js",
  "src\app.js"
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
Write-Host "Done. On VPS run: pm2 restart imis --update-env"
Write-Host "Then hard-refresh dashboard (Ctrl+Shift+R) and log in as HOI 2."
