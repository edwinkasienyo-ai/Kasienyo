param(
  [ValidateSet("dry-run", "apply", "apply-no-mod")]
  [string]$Action = "dry-run",
  [int]$Grade = 0,
  [string]$VpsHost = "46.202.135.220",
  [string]$RemotePath = "/var/www/imis"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path $PSScriptRoot -Parent
$PdfDir = "C:\Users\PSC-0013\Downloads"
$RemotePdfDir = "/app/uploads/joel-pdf"

$files = @(
  "scripts/vps-audit-fix-learner-names.sh",
  "scripts/audit-fix-learner-names-g1-8-joel.js",
  "src/services/joelOminoPdfParser.js",
  "src/services/joelOminoLearnerMatch.js",
  "src/services/examWorkflowPipelineService.js"
)

$pdfNames = @(
  "GRADE ONE E T ONE 2026.pdf",
  "GRADE 2 E T ONE 2026.pdf",
  "GRADE 3 E T ONE 2026.pdf",
  "GRADE 4 E T ONE 2026.pdf",
  "GRADE FIVE 2026 E T0NE.pdf",
  "GRADE 6 END TERM 1_260405_191325.pdf",
  "GRADE 7 END TERM 1 2026_260405_191210.pdf",
  "Copy of GRADE_EIGHT_ET_ONE_2026(1)_260405_191411.pdf"
)

function Convert-ToLf([string]$Path) {
  $text = [System.IO.File]::ReadAllText($Path)
  $text = $text -replace "`r`n", "`n"
  $text = $text -replace "`r", ""
  $utf8 = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::WriteAllText($Path, $text, $utf8)
}

foreach ($rel in $files) {
  $local = Join-Path $Root ($rel -replace "/", "\\")
  if (-not (Test-Path $local)) { throw "Missing $local" }
  Convert-ToLf $local
  $remote = "$RemotePath/" + ($rel -replace "\\", "/")
  Write-Host "Uploading $rel"
  scp -o StrictHostKeyChecking=accept-new -o ConnectTimeout=30 $local "root@${VpsHost}:$remote"
  if ($LASTEXITCODE -ne 0) { exit 1 }
}

Write-Host "Uploading grade PDFs to VPS (for container mount)..."
ssh -o StrictHostKeyChecking=accept-new -o ConnectTimeout=30 "root@${VpsHost}" "mkdir -p $RemotePath/uploads/joel-pdf"
foreach ($pdf in $pdfNames) {
  $localPdf = Join-Path $PdfDir $pdf
  if (-not (Test-Path $localPdf)) {
    Write-Warning "Missing local PDF: $localPdf"
    continue
  }
  Write-Host "  $pdf"
  scp -o StrictHostKeyChecking=accept-new -o ConnectTimeout=60 $localPdf "root@${VpsHost}:$RemotePath/uploads/joel-pdf/"
  if ($LASTEXITCODE -ne 0) { exit 1 }
}

$gradeArg = if ($Grade -gt 0) { "--grade=$Grade" } else { "" }
Write-Host "Running learner name audit: $Action"
$remoteCmd = "cd $RemotePath && sed -i 's/\r$//' scripts/vps-audit-fix-learner-names.sh && bash scripts/vps-audit-fix-learner-names.sh $Action $gradeArg"
ssh -o StrictHostKeyChecking=accept-new -o ConnectTimeout=30 "root@${VpsHost}" $remoteCmd
if ($LASTEXITCODE -ne 0) { exit 1 }
Write-Host "Done. Report on VPS: /app/scripts/data/learner-name-audit-g1-8-report.json"
