# IMIS V281 — G9 marks reconcile, offline sync UI, wanyama staff, wizard ALL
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
$SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ConnectTimeout=60", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }

$Files = @(
  "public/dashboard.html",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-marks-entry-wizard.js",
  "public/js/imis-merit-list-report.js",
  "scripts/fix-g9-composite-from-photo-batch56.js",
  "scripts/dedupe-g9-batch56-complete.js",
  "scripts/merge-g9-name-variants-batch56.js",
  "scripts/infer-joel-g9-gender-from-names.js",
  "scripts/fix-wanyama-staff-login.js",
  "scripts/fix-wanyama-user-link.js",
  "scripts/report-g9-top10-batch56.js",
  "scripts/data/wanyama-staff.json",
  "scripts/vps-deploy-v281-comprehensive-fix.sh"
)

Write-Host "=== IMIS V281 comprehensive fix deploy ===" -ForegroundColor Cyan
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
  $remoteScript = "cd /var/www/imis && sed -i 's/\r$//' scripts/vps-deploy-v281-comprehensive-fix.sh && bash scripts/vps-deploy-v281-comprehensive-fix.sh"
  ssh @SshOpts $Remote $remoteScript
} finally {
  Pop-Location
}
Write-Host "Done. Hard refresh www.theimis.com (Ctrl+Shift+R)" -ForegroundColor Green
