# Fix enterprise registry edit routing (HOI -> Institution Administrators Registration)
# Usage: .\HOTFIX-REGISTRY-EDIT-TO-VPS.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = $PSScriptRoot

$files = @(
  "public\dashboard.js"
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
Write-Host "Done. Hard-refresh browser (Ctrl+Shift+R) at https://www.theimis.com/dashboard.html"
Write-Host "No PM2 restart needed - static dashboard.js only."
