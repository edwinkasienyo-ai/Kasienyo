# DEPLOY 2 ONLY — Assessment & Academic feature code (run AFTER Deploy 1 stable 30-60 min).
# From Windows: cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
#               .\RUN-DEPLOY-V590-deploy2-aa.ps1
# Then on VPS:  cd /var/www/imis && bash scripts/vps-docker-db-backup.sh
#               bash scripts/vps-deploy-2-aa-features.sh
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
if (-not (Test-Path $KEY)) { $KEY = "$env:USERPROFILE\.ssh\id_rsa" }
$VPS = "root@46.202.135.220"
$Remote = "/var/www/imis"
$Root = $PSScriptRoot

# Do NOT upload .env — local copy may lack MYSQL_ROOT_PASSWORD / DB_PASS and breaks VPS backup + DB login.
$files = @(
  "public/dashboard.js",
  "public/dashboard.html",
  "public/js/module-loader.js",
  "public/js/imis-dashboard-asset-rev.js",
  "public/css/imis-assessment-academic.css",
  "public/js/modules/assessment-academic/aa-shared.js",
  "public/js/modules/assessment-academic/shell.js",
  "public/js/modules/assessment-academic/aa-subtab-host.js",
  "public/js/modules/assessment-academic/aa-empty-section.js",
  "public/js/modules/assessment-academic/aa-exam-focus-embed.js",
  "public/js/modules/assessment-academic/aa-legacy-workflow-bridge.js",
  "public/js/modules/assessment-academic/aa-institution-scope.js",
  "public/js/modules/assessment-academic/upcoming-assessments.js",
  "public/js/modules/assessment-academic/upcoming-assessments/performance-summary.js",
  "public/js/modules/assessment-academic/upcoming-assessments/exam-batch-generation.js",
  "public/js/modules/assessment-academic/upcoming-assessments/examination-planning.js",
  "public/js/modules/assessment-academic/upcoming-assessments/exam-generation.js",
  "public/js/modules/assessment-academic/upcoming-assessments/in-session-management.js",
  "public/js/modules/assessment-academic/result-processing/index.js",
  "public/js/modules/assessment-academic/reports-centre/index.js",
  "scripts/vps-deploy-2-aa-features.sh",
  "scripts/vps-docker-db-backup.sh",
  "scripts/sync-public-into-docker-on-vps.sh"
)

# Include all result-processing and reports-centre section files
Get-ChildItem "$Root\public\js\modules\assessment-academic\result-processing\*.js" | ForEach-Object {
  $rel = $_.FullName.Substring($Root.Length + 1) -replace '\\','/'
  if ($files -notcontains $rel) { $files += $rel }
}
Get-ChildItem "$Root\public\js\modules\assessment-academic\reports-centre\*.js" | ForEach-Object {
  $rel = $_.FullName.Substring($Root.Length + 1) -replace '\\','/'
  if ($files -notcontains $rel) { $files += $rel }
}

Write-Host "Uploading Deploy 2 AA files (${files.Count} files)..." -ForegroundColor Cyan
foreach ($rel in $files) {
  $local = Join-Path $Root $rel
  if (-not (Test-Path $local)) { Write-Host "SKIP $rel" -ForegroundColor Yellow; continue }
  $dir = Split-Path $rel -Parent
  if ($dir) { ssh -i $KEY -o StrictHostKeyChecking=no $VPS "mkdir -p ${Remote}/$($dir -replace '\\','/')" }
  scp -i $KEY -o StrictHostKeyChecking=no $local "${VPS}:${Remote}/$($rel -replace '\\','/')"
  Write-Host "  OK $rel"
}

Write-Host ""
Write-Host "=== On VPS (morning recommended) ===" -ForegroundColor Green
Write-Host @"
cd /var/www/imis
sed -i 's/\r$//' scripts/vps-deploy-2-aa-features.sh scripts/vps-docker-db-backup.sh
chmod +x scripts/vps-deploy-2-aa-features.sh scripts/vps-docker-db-backup.sh
bash scripts/vps-docker-db-backup.sh
bash scripts/vps-deploy-2-aa-features.sh
curl -s http://127.0.0.1:5002/api/build-info | head -c 400
"@
