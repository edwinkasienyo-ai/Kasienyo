# Exam workflow: marks/moderation sync, entry auth dates, module rights, teacher routing
# Usage: .\HOTFIX-INTEGRATED-TO-VPS.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = $PSScriptRoot

$files = @(
  "src\services\examWorkflowPipelineService.js",
  "public\js\imis-exam-workflow-pipeline.js",
  "public\js\imis-merit-list-report.js",
  "public\dashboard.js",
  "public\css\imis-amendments-rev489.css",
  "public\css\imis-merit-list-report.css",
  "src\services\institutionMeritReportService.js",
  "src\services\meritReportHtmlRenderer.js"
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
Write-Host "  cd /var/www/imis && pm2 restart imis && pm2 save"
Write-Host ""
Write-Host "Then hard-refresh dashboard (Ctrl+Shift+R)."
Write-Host "Verify:"
Write-Host "  - Save marks -> Exam Moderation shows marks without manual Process"
Write-Host "  - Entry Authorization global dates apply to all rows/emails"
Write-Host "  - After close datetime: red 'deadline for marks entry has closed' blocks entry"
Write-Host "  - Red exam banner scrolls left-to-right continuously"
Write-Host "  - Single exam-entry or exam-moderation grant shows submodule immediately"
Write-Host "  - Teachers boot to Staff Dashboard (TSC); HOI to institution dashboard"
Write-Host "  - Mid-term and end-term batches use same marks entry/moderation tabs"
