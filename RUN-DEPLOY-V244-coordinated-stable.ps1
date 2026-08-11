# Deploy v244 — coordinated stable: batch + access modules + rev alignment (1 PM2 worker)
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
  "public/js/dashboard-data.js",
  "routes/dashboard-api.js",
  "src/services/institutionMeritReportService.js",
  "ecosystem.config.js",
  "scripts/vps-deploy-v244-coordinated-stable.sh"
)

Write-Host "Deploy v244 coordinated stable (1 worker)" -ForegroundColor Cyan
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
  $remoteScript = "cd /var/www/imis && sed -i 's/\r$//' scripts/vps-deploy-v244-coordinated-stable.sh && bash scripts/vps-deploy-v244-coordinated-stable.sh"
  ssh @SshOpts $Remote $remoteScript
} finally {
  Pop-Location
}
Write-Host "Done. Hard refresh: Ctrl+Shift+R" -ForegroundColor Green
