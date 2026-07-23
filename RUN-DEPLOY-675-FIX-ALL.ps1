# IMIS production deploy - run from Windows PowerShell (NOT on VPS SSH)
# Strips CRLF from shell scripts before upload; remote deploy uses vps-deploy-rev683.sh on server
param(
  [switch]$SkipUpload
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-production.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-production.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging"

$DeployFiles = @(
  "routes/dashboard-api.js",
  "routes/exam-workflow-pipeline.js",
  "src/services/examWorkflowPipelineService.js",
  "src/services/institutionMeritReportService.js",
  "src/services/meritReportPdfService.js",
  "src/utils/gradeLabels.js",
  "public/js/dashboard-institution.js",
  "public/js/dashboard-data.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-merit-list-report.js",
  "public/js/imis-merit-grade-analytics.js",
  "public/dashboard.html",
  "public/css/dashboard-widgets.css",
  "public/css/imis-amendments-rev489.css",
  "public/css/imis-merit-list-report.css",
  "public/css/imis-merit-grade-analytics.css",
  "public/css/imis-exam-workflow-gold-rev340.css",
  "public/js/imis-offline-sync.js",
  "public/js/vendor/html2pdf.bundle.min.js",
  "src/app.js",
  "src/config/institutionModulePolicy.js",
  "scripts/vps-fix-production-once.sh",
  "scripts/vps-quick-copy-all.sh",
  "scripts/flush-moderation-cache.js",
  "scripts/audit-exam-batch-data.js",
  "scripts/sync-active-batch-roster.js",
  "scripts/restore-marks-from-moderation.js",
  "scripts/verify-moderation-batch.js",
  "scripts/fix-grade6-midterm-batch.js",
  "scripts/fix-merit-missing-marks-joel.js",
  "scripts/reconcile-csv-marks-joel.js",
  "scripts/rebuild-batch-moderation-joel.js",
  "scripts/import-grade6-endterm-joel.js",
  "src/services/joelOminoLearningAreaGroups.js",
  "src/services/meritReportHtmlRenderer.js",
  "scripts/data/grade6-endterm-marks.json",
  "scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv",
  "scripts/vps-deploy-rev683.sh"
)

function Convert-FileToUnixLf {
  param([string]$Path)
  if (-not (Test-Path $Path)) { return }
  $bytes = [System.IO.File]::ReadAllBytes($Path)
  $text = [System.Text.Encoding]::UTF8.GetString($bytes)
  $text = $text -replace "`r`n", "`n" -replace "`r", "`n"
  $utf8 = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::WriteAllText($Path, $text, $utf8)
}

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-production.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-rev683.sh 2>/dev/null; bash scripts/vps-deploy-rev683.sh'
$SshOpts = @(
  "-o", "ServerAliveInterval=15",
  "-o", "ServerAliveCountMax=20",
  "-o", "ConnectTimeout=30",
  "-o", "BatchMode=no"
)

Write-Host ""
Write-Host "=== IMIS production deploy (rev683) ===" -ForegroundColor Cyan
Write-Host "Deploy root: $Root" -ForegroundColor DarkGray
Write-Host ""

Push-Location $Root
try {
  if (-not $SkipUpload) {
    $existing = @($DeployFiles | Where-Object { Test-Path $_ })
    if ($existing.Count -eq 0) { throw "No deploy files found in $Root" }

    if (Test-Path $Staging) { Remove-Item $Staging -Recurse -Force }
    New-Item -ItemType Directory -Path $Staging -Force | Out-Null

    foreach ($rel in $existing) {
      $src = Join-Path $Root $rel
      $dest = Join-Path $Staging $rel
      $destDir = Split-Path $dest -Parent
      if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
      Copy-Item $src $dest -Force
      if ($rel -like "*.sh") {
        Convert-FileToUnixLf -Path $dest
        Write-Host "  LF: $rel"
      }
    }

    if (Test-Path $LocalArchive) { Remove-Item $LocalArchive -Force }
    & tar -czf $LocalArchive -C $Staging .
    $kb = [math]::Round((Get-Item $LocalArchive).Length / 1KB)
    Write-Host ""
    Write-Host "Archive: $LocalArchive ($kb KB, $($existing.Count) files)"
    Write-Host "Uploading (password 1)..."
    scp $LocalArchive "${Remote}:${RemoteArchive}"
  }
  else {
    Write-Host "SkipUpload: using existing $RemoteArchive on VPS"
  }

  Write-Host "Deploying on VPS (password 2 - may take 2-3 min)..."
  ssh @SshOpts $Remote $RemoteCmd
  if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "Remote SSH failed (exit $LASTEXITCODE). Upload may have succeeded." -ForegroundColor Yellow
    Write-Host "Option A - retry remote only:" -ForegroundColor Cyan
    Write-Host '  & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\RUN-DEPLOY-VPS-ONLY.ps1"' -ForegroundColor White
    Write-Host "Option B - on VPS (SSH in), paste one line:" -ForegroundColor Cyan
    Write-Host '  cd /var/www/imis && tar xzf /tmp/imis-deploy-production.tgz && bash scripts/vps-deploy-rev683.sh' -ForegroundColor White
    throw "Remote deploy failed (exit $LASTEXITCODE)"
  }
}
finally {
  Pop-Location
}

Write-Host ""
Write-Host 'DONE. In browser: Ctrl+Shift+R then sessionStorage.clear() and location.reload()' -ForegroundColor Green
Write-Host ""
