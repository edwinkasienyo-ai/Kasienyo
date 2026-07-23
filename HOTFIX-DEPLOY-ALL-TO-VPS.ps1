# Unified IMIS deploy — run ONCE (exam fixes, timezone EAT, governance sidebar, marks entry, marquee)

# Usage:

#   cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"

#   .\HOTFIX-DEPLOY-ALL-TO-VPS.ps1



$VpsHost = "46.202.135.220"

$RemoteBase = "/var/www/imis"

$Root = $PSScriptRoot



$files = @(

  "sql\migrations\020_class_teacher_assignments.sql",

  "api\helpers\userPrivacy.js",

  "api\helpers\tenantQuery.js",

  "api\middleware\tenantScope.js",

  "routes\national-communication.js",

  "routes\dashboard-api.js",

  "routes\exam-workflow-pipeline.js",

  "routes\security-users.js",

  "src\app.js",

  "src\utils\kenyaTime.js",

  "src\utils\batchScopeGuard.js",

  "src\config\institutionModulePolicy.js",

  "src\services\softDeleteService.js",

  "src\services\leaveRecoveryService.js",

  "src\services\examPhaseTablesService.js",

  "src\services\classTeacherRegisterService.js",

  "src\services\joelOminoLearningAreaGroups.js",

  "src\services\joelOminoPdfParser.js",

  "src\services\joelOminoExamImportService.js",

  "src\services\joelOminoBatchRegistry.js",

  "src\services\institutionMeritReportService.js",

  "src\services\institutionExamScriptService.js",

  "scripts\reconcile-joel-omino-merit.js",

  "scripts\data\joel-omino-parsed\end-term-2026-term1.json",

  "src\services\examWorkflowPipelineService.js",

  "src\services\emailTemplateService.js",

  "src\services\assessmentReportHtmlRenderer.js",

  "src\services\assessmentReportPdfService.js",

  "src\services\exportService.js",

  "src\utils\examRouteRoleGuard.js",

  "public\dashboard.js",

  "public\dashboard.html",

  "public\enterprise-shell.css",

  "public\js\dashboard-enterprise.js",

  "public\js\dashboard-moe.js",

  "public\js\dashboard-tsc.js",

  "public\js\dashboard-data.js",

  "public\js\dashboard-v2-catalog.js",

  "public\js\dashboard-v2-shared.js",

  "public\js\dashboard-institution.js",

  "public\js\imis-national-communication-shared.js",

  "public\js\imis-moe-communication-hub.js",

  "public\js\imis-tsc-communication-hub.js",

  "public\js\imis-leave-recovery-hub.js",

  "public\js\imis-exam-workflow-pipeline.js",

  "public\js\imis-exam-script-report.js",

  "public\js\imis-exam-engine-registry.js",

  "public\js\imis-merit-list-report.js",

  "public\js\imis-professional-documents-shared.js",

  "public\css\imis-exam-script-report.css",

  "public\css\imis-amendments-rev489.css",

  "public\css\imis-amendments-rev550.css",

  "EXAM-MARK-DISPLAY-RULES.md"

)



$seen = @{}

$unique = @()

foreach ($f in $files) {

  if (-not $seen.ContainsKey($f)) { $seen[$f] = $true; $unique += $f }

}



Write-Host "Uploading $($unique.Count) files to root@${VpsHost}:${RemoteBase}" -ForegroundColor Cyan

$KeyFile = Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"
$scpOpts = @(
  "-o", "StrictHostKeyChecking=accept-new",
  "-o", "ConnectTimeout=30",
  "-o", "ServerAliveInterval=15",
  "-o", "ServerAliveCountMax=6"
)
if (Test-Path $KeyFile) {
  $scpOpts += @("-i", $KeyFile)
  Write-Host "Using SSH key: $KeyFile" -ForegroundColor Green
} else {
  Write-Host 'No SSH key found - password required per file.' -ForegroundColor Yellow
  Write-Host 'Tip: run ssh-keygen once, then add .pub to VPS authorized_keys.' -ForegroundColor DarkYellow
}

function Send-FileToVps {
  param([string]$LocalPath, [string]$RemotePath, [int]$MaxAttempts = 4)
  for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
    if ($attempt -gt 1) {
      Write-Host "    retry $attempt/$MaxAttempts in 8s..." -ForegroundColor Yellow
      Start-Sleep -Seconds 8
    }
    & scp @scpOpts $LocalPath "root@${VpsHost}:${RemotePath}"
    if ($LASTEXITCODE -eq 0) { return $true }
  }
  return $false
}

foreach ($f in $unique) {

  $local = Join-Path $Root $f

  if (-not (Test-Path $local)) { Write-Warning "Skip missing $f"; continue }

  $remotePath = "$RemoteBase/" + ($f -replace '\\', '/')

  Write-Host "  -> $f"

  if (-not (Send-FileToVps -LocalPath $local -RemotePath $remotePath)) {
    Write-Error "SCP failed for $f after retries. Try: scp @scpOpts `"$local`" root@${VpsHost}:${remotePath}"
    exit 1
  }

}



Write-Host ""

Write-Host "Upload complete. On the VPS (Linux SSH), run these commands:" -ForegroundColor Green

Write-Host '  ssh root@46.202.135.220'

Write-Host '  cd /var/www/imis'

Write-Host '  export TZ=Africa/Nairobi'

Write-Host '  export $(grep -E "^DB_(USER|PASS|NAME)=" .env | xargs)'

Write-Host '  mysql -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" < sql/migrations/020_class_teacher_assignments.sql   # first time only'

Write-Host '  node scripts/reconcile-joel-omino-merit.js endterm --fix   # use uploaded JSON (NOT --reparse on VPS)'

Write-Host '  pm2 restart imis --update-env && pm2 save'

Write-Host ""

Write-Host 'Optional - set server timezone permanently:' -ForegroundColor Yellow

Write-Host '  timedatectl set-timezone Africa/Nairobi'

Write-Host ""

Write-Host 'Then hard-refresh the dashboard in your browser (press Ctrl+Shift+R).' -ForegroundColor Yellow

Write-Host ""

Write-Host 'NOTE: Do NOT run the VPS lines above in PowerShell. Paste them only after ssh root@46.202.135.220' -ForegroundColor Cyan


