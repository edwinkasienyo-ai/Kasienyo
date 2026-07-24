# Deploy v245 — OCR upload feature + G9 Violet Agriculture/SST wave6 import
param([string]$IdentityFile = "")

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteDir = "/var/www/imis"

function Resolve-ImisIdentityFile {
  param([string]$Explicit = "")
  if ($Explicit -and (Test-Path $Explicit)) { return $Explicit }
  foreach ($c in @(
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"),
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519")
  )) { if (Test-Path $c) { return $c } }
  return ""
}

$IdentityFile = Resolve-ImisIdentityFile -Explicit $IdentityFile
$SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ConnectTimeout=30", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }

$Files = @(
  "public/dashboard.html",
  "public/dashboard.js",
  "public/js/imis-dashboard-asset-rev.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-exam-ocr-upload.js",
  "public/js/imis-merit-list-report.js",
  "public/js/dashboard-data.js",
  "public/css/imis-exam-ocr-upload.css",
  "public/css/imis-merit-list-report.css",
  "routes/exam-workflow-pipeline.js",
  "routes/dashboard-api.js",
  "src/services/ocr/learnerMatcher.js",
  "src/services/ocr/tabularParser.js",
  "src/services/ocr/cloudOcrProvider.js",
  "src/services/ocr/extractionRouter.js",
  "src/services/ocr/markValidation.js",
  "src/services/ocr/ocrMarksUploadService.js",
  "src/services/institutionMeritReportService.js",
  "src/services/marksEntrySuspensionService.js",
  "scripts/import-joel-handwritten-marks-batch83.js",
  "scripts/build-wave6-g9-violet-agri-sst.js",
  "scripts/audit-joel-marks-coverage-all.js",
  "scripts/data/joel-handwritten-marks-batch83-wave6.json",
  "scripts/test-ocr-marks-upload.js",
  "scripts/vps-deploy-v245-ocr-violet-wave6.sh",
  "package.json"
)

Write-Host "Deploy v245 OCR + Violet wave6" -ForegroundColor Cyan
Push-Location $Root
try {
  foreach ($rel in $Files) {
    $local = Join-Path $Root $rel
    if (-not (Test-Path $local)) { Write-Host "  SKIP $rel" -ForegroundColor Yellow; continue }
    $remotePath = "$RemoteDir/$($rel -replace '\\','/')"
    $remoteParent = Split-Path $remotePath -Parent
    ssh @SshOpts $Remote "mkdir -p '$remoteParent'"
    scp @SshOpts $local "${Remote}:${remotePath}"
    Write-Host "  uploaded $rel"
  }
  $remoteScript = "cd /var/www/imis && sed -i 's/\r$//' scripts/vps-deploy-v245-ocr-violet-wave6.sh && bash scripts/vps-deploy-v245-ocr-violet-wave6.sh"
  ssh @SshOpts $Remote $remoteScript
} finally {
  Pop-Location
}
Write-Host "Done. Hard refresh: Ctrl+Shift+R" -ForegroundColor Green
