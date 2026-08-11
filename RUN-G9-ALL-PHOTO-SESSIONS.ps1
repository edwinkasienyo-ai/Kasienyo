param([string]$IdentityFile = "")
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
foreach ($c in @((Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"), (Join-Path $env:USERPROFILE ".ssh\id_ed25519"))) {
  if (Test-Path $c) { $IdentityFile = $c; break }
}
$SshOpts = @("-o", "ConnectTimeout=60", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }
$files = @(
  "src/utils/markRounding.js",
  "src/utils/batchNumberFormat.js",
  "scripts/import-g9-composite-session.js",
  "scripts/import-g9-pdf-non-composite.js",
  "scripts/report-g9-comprehensive-merit.js",
  "scripts/report-g9-comprehensive-merit-table.js",
  "scripts/round-batch-marks-whole.js",
  "scripts/vps-imis-run.sh",
  "scripts/fix-frank-orange-batch56.js",
  "scripts/fix-g9-remaining-unmatched-batch56.js",
  "scripts/report-g9-unmatched-batch56.js",
  "scripts/data/g9-photo-name-aliases.json",
  "scripts/data/g9-english-session1-voy.json",
  "scripts/data/g9-kiswahili-session1-voy.json",
  "scripts/data/g9-integrated-science-session1-voy.json",
  "scripts/vps-g9-comprehensive-final.sh",
  "public/js/imis-merit-list-report.js"
)
$PdfLocal = "C:\Users\PSC-0013\Downloads\marks photo grade 9.pdf"
if (Test-Path $PdfLocal) {
  scp @SshOpts $PdfLocal "${Remote}:/var/www/imis/uploads/marks-photo-grade-9.pdf"
}
foreach ($rel in $files) {
  $local = Join-Path $Root $rel
  if (-not (Test-Path $local)) { Write-Error "Missing $local"; exit 1 }
  scp @SshOpts $local "${Remote}:/var/www/imis/$($rel -replace '\\','/')"
}
ssh @SshOpts $Remote "cd /var/www/imis; sed -i 's/\r$//' scripts/vps-g9-comprehensive-final.sh scripts/vps-imis-run.sh; bash scripts/vps-g9-comprehensive-final.sh 2>&1 | tail -300"
# Pull merit backup to local project folder
$BackupRemote = "/var/www/imis/scripts/data/merit-backups"
$BackupLocal = Join-Path $Root "scripts\data\merit-backups"
New-Item -ItemType Directory -Force -Path $BackupLocal | Out-Null
scp -r @SshOpts "${Remote}:${BackupRemote}/*" $BackupLocal 2>$null
if (-not (Test-Path (Join-Path $Root "scripts\data\g9-comprehensive-merit-table.json"))) {
  scp @SshOpts "${Remote}:/var/www/imis/scripts/data/g9-comprehensive-merit-table.json" (Join-Path $Root "scripts\data\") 2>$null
}
