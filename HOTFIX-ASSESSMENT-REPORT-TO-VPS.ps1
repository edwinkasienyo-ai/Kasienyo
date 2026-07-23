# Assessment Report hotfix — Joel composite marks, band codes, class teachers, PDF export, HOI2 parity

# Usage: .\HOTFIX-ASSESSMENT-REPORT-TO-VPS.ps1



$VpsHost = "46.202.135.220"

$RemoteBase = "/var/www/imis"

$Root = $PSScriptRoot



$files = @(

  "sql\migrations\020_class_teacher_assignments.sql",

  "src\services\examPhaseTablesService.js",

  "src\services\classTeacherRegisterService.js",

  "src\services\joelOminoLearningAreaGroups.js",

  "src\services\institutionMeritReportService.js",

  "src\services\institutionExamScriptService.js",

  "src\services\assessmentReportHtmlRenderer.js",

  "src\services\assessmentReportPdfService.js",

  "src\utils\examRouteRoleGuard.js",

  "routes\exam-workflow-pipeline.js",

  "public\js\imis-exam-script-report.js",

  "public\js\imis-exam-workflow-pipeline.js",

  "public\js\imis-exam-engine-registry.js",

  "public\dashboard.js",

  "public\css\imis-exam-script-report.css",

  "EXAM-MARK-DISPLAY-RULES.md"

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

Write-Host "  cd /var/www/imis"

Write-Host "  mysql -u imis -p imis < sql/migrations/020_class_teacher_assignments.sql"

Write-Host "  pm2 restart imis && pm2 save"

Write-Host ""

Write-Host "Then hard-refresh dashboard (Ctrl+Shift+R)."

Write-Host "Verify:"

Write-Host "  - Assessment report English/Kiswahili show TOT/JUMLA composite marks"

Write-Host "  - Joel Grade 7-9 comments show EE1/ME1/AE1/BE1 (eight-level bands)"

Write-Host "  - Class Teachers Register saves for HOI2 (no Insufficient role error)"

Write-Host "  - Facilitator name on report matches assigned class teacher"

Write-Host "  - Header row shows Assessment No, UPI No, LIN separately"

Write-Host "  - Batch row shows Batch No, Date (DD/MM/YYYY), and Time (HH:MM)"

Write-Host "  - End Term / Mid Term / Head Start TOT=GRM+COMP, JUM=LUG+INS (not flat 100 from parent English/Kiswahili)"

Write-Host "  - Label reads Academic Year (not Year)"

Write-Host "  - Browser print uses minimal title (no long header); PDF download works"

Write-Host "  - HOI2 can access exam registry scope, delete exams, and modify marks entry"


