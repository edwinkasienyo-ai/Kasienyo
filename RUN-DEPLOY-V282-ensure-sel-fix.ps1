# IMIS V282 — fix ensure-sel 404 console errors, moderation blank, Wanyama audit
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
  "public/dashboard.js",
  "public/js/imis-http-circuit.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-marks-entry-wizard.js",
  "routes/exam-workflow-pipeline.js",
  "scripts/ensure-sel-batch-and-timetable.js",
  "scripts/audit-system-state.js",
  "scripts/fix-wanyama-staff-login.js",
  "scripts/vps-deploy-v282-ensure-sel-fix.sh"
)
Write-Host "=== IMIS V282 deploy ===" -ForegroundColor Cyan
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
  ssh @SshOpts $Remote "cd /var/www/imis; sed -i 's/\r$//' scripts/vps-deploy-v282-ensure-sel-fix.sh; bash scripts/vps-deploy-v282-ensure-sel-fix.sh"
} finally { Pop-Location }
Write-Host "Done. Hard refresh (Ctrl+Shift+R)" -ForegroundColor Green
