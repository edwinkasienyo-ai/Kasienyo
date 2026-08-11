# IMIS V249 — All 9 learning areas on merit list (English + Kiswahili for Wanyama)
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
  "public/js/imis-dashboard-asset-rev.js",
  "public/js/imis-merit-list-report.js",
  "src/services/institutionMeritReportService.js",
  "scripts/vps-deploy-v249-wanyama-all-las.sh"
)

Write-Host "=== IMIS V249 all learning areas deploy ===" -ForegroundColor Cyan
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
  $remoteScript = "cd /var/www/imis && sed -i 's/\r$//' scripts/vps-deploy-v249-wanyama-all-las.sh && bash scripts/vps-deploy-v249-wanyama-all-las.sh"
  ssh @SshOpts $Remote $remoteScript
} finally {
  Pop-Location
}
Write-Host "Done. Hard refresh www.theimis.com (Ctrl+Shift+R)" -ForegroundColor Green
