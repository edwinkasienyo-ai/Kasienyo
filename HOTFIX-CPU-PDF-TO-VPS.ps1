# Push CPU + merit PDF fixes to production VPS (no full tarball)
# Usage: .\HOTFIX-CPU-PDF-TO-VPS.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = $PSScriptRoot

$files = @(
  "src\services\selfHealingService.js",
  "src\services\securityLiveHub.js",
  "src\services\dashboardLiveHub.js",
  "src\services\securityModuleService.js",
  "src\services\redisService.js",
  "src\services\aiQueueService.js",
  "src\services\htmlToPdfService.js",
  "src\services\meritReportPdfService.js",
  "routes\exam-workflow-pipeline.js",
  "routes\exam-result-database.js",
  "PASTE-FIX-CPU-PDF-VPS.sh"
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
Write-Host "  cd /var/www/imis && sed -i 's/\r$//' PASTE-FIX-CPU-PDF-VPS.sh && bash PASTE-FIX-CPU-PDF-VPS.sh"
