# Integrated Learning Activities (Gr 1-3) + Curriculum Design UI (sub-strands, save icons)
# Usage: .\HOTFIX-ILA-CURRICULUM-TO-VPS.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = $PSScriptRoot

$files = @(
  "src\config\constants.js",
  "src\services\examWorkflowPipelineService.js",
  "routes\exam-workflow-pipeline.js",
  "public\js\imis-exam-curriculum-meta.js",
  "public\js\imis-exam-planning-curriculum.js",
  "public\js\imis-exam-workflow-pipeline.js",
  "public\css\imis-exam-planning-curriculum-rev307.css"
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
Write-Host "Optional: Curriculum Database -> Sync to pull ILA catalog rows for Grades 1-3."
