# IMIS REV550 Platform Amendments — deploy to VPS
# Usage: .\HOTFIX-REV550-PLATFORM.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = $PSScriptRoot

$files = @(
  "api\helpers\userPrivacy.js",
  "api\helpers\tenantQuery.js",
  "api\middleware\tenantScope.js",
  "routes\national-communication.js",
  "src\app.js",
  "src\config\institutionModulePolicy.js",
  "src\services\softDeleteService.js",
  "src\services\joelOminoLearningAreaGroups.js",
  "src\services\institutionMeritReportService.js",
  "src\services\institutionExamScriptService.js",
  "routes\exam-workflow-pipeline.js",
  "public\js\dashboard-enterprise.js",
  "public\js\dashboard-moe.js",
  "public\js\dashboard-tsc.js",
  "public\js\dashboard-data.js",
  "public\js\dashboard-v2-catalog.js",
  "public\js\imis-moe-communication-hub.js",
  "public\js\imis-tsc-communication-hub.js",
  "public\js\imis-exam-workflow-pipeline.js",
  "public\js\imis-exam-script-report.js",
  "public\js\imis-merit-list-report.js",
  "public\js\imis-professional-documents-shared.js",
  "public\css\imis-amendments-rev489.css",
  "public\css\imis-amendments-rev550.css",
  "public\dashboard.js",
  "public\dashboard.html",
  "EXAM-MARK-DISPLAY-RULES.md",
  "IMIS-REV550-PLATFORM-AMENDMENTS.md"
)

foreach ($f in $files) {
  $local = Join-Path $Root $f
  if (-not (Test-Path $local)) { Write-Warning "Skip missing $f"; continue }
  $remotePath = "$RemoteBase/" + ($f -replace '\\','/')
  Write-Host "Uploading $f -> $remotePath"
  scp -o StrictHostKeyChecking=accept-new $local "root@${VpsHost}:${remotePath}"
  if ($LASTEXITCODE -ne 0) { Write-Error "SCP failed for $f"; exit 1 }
}

Write-Host ""
Write-Host "Done. On VPS run:"
Write-Host "  cd /var/www/imis && pm2 restart imis && pm2 save"
Write-Host ""
Write-Host "Hard-refresh dashboard (Ctrl+Shift+R)."
