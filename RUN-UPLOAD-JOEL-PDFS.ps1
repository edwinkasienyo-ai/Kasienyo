# Upload Grade 1-8 midterm PDFs to VPS (creates folder first).
$ErrorActionPreference = "Stop"
$VpsHost = "46.202.135.220"
$RemotePath = "/var/www/imis/uploads/joel-pdf"
$PdfDir = "C:\Users\PSC-0013\Downloads"

Write-Host "Creating remote folder $RemotePath ..."
ssh -o StrictHostKeyChecking=accept-new "root@${VpsHost}" "mkdir -p $RemotePath && chmod 755 $RemotePath"

$pdfs = @(
  "GRADE ONE E T ONE 2026.pdf",
  "GRADE 2 E T ONE 2026.pdf",
  "GRADE 3 E T ONE 2026.pdf",
  "GRADE 4 E T ONE 2026.pdf",
  "GRADE FIVE 2026 E T0NE.pdf",
  "GRADE 6 END TERM 1_260405_191325.pdf",
  "GRADE 7 END TERM 1 2026_260405_191210.pdf",
  "Copy of GRADE_EIGHT_ET_ONE_2026(1)_260405_191411.pdf"
)

foreach ($pdf in $pdfs) {
  $local = Join-Path $PdfDir $pdf
  if (-not (Test-Path $local)) { throw "Missing: $local" }
  Write-Host "Uploading $pdf ..."
  scp -o StrictHostKeyChecking=accept-new $local "root@${VpsHost}:${RemotePath}/"
  if ($LASTEXITCODE -ne 0) { exit 1 }
}

Write-Host "Done. On VPS run: cd /var/www/imis && bash scripts/vps-audit-fix-learner-names.sh dry-run"
