# Deploy v241 — learner save abort fix, active batch fallback, DOS exam access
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
  "public/js/imis-exam-engine-registry.js",
  "src/app.js",
  "src/config/institutionModulePolicy.js",
  "src/config/moduleKeys.js",
  "src/utils/examRouteRoleGuard.js",
  "routes/exam-workflow-pipeline.js",
  "scripts/vps-deploy-v241-save-batch-fix.sh"
)

Write-Host "Deploy v241 - save abort fix + batch fallback + DOS exam access" -ForegroundColor Cyan
Push-Location $Root
try {
  foreach ($rel in $Files) {
    $local = Join-Path $Root $rel
    if (-not (Test-Path $local)) { Write-Host "  SKIP missing $rel" -ForegroundColor Yellow; continue }
    $remotePath = "$RemoteDir/$($rel -replace '\\','/')"
    $remoteParent = Split-Path $remotePath -Parent
    ssh @SshOpts $Remote "mkdir -p '$remoteParent'"
    scp @SshOpts $local "${Remote}:${remotePath}"
    Write-Host "  uploaded $rel"
  }
  $remoteScript = "cd /var/www/imis && sed -i 's/\r$//' scripts/vps-deploy-v241-save-batch-fix.sh && bash scripts/vps-deploy-v241-save-batch-fix.sh && grep -o '241-save-batch-fix-v1' public/dashboard.html | head -1 && curl -s https://www.theimis.com/api/health | head -c 120 && echo"
  ssh @SshOpts $Remote $remoteScript
} finally {
  Pop-Location
}
Write-Host "Done. Hard refresh browser: Ctrl+Shift+R" -ForegroundColor Green
