# Deploy entry-script print auth fix (v235)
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
  "public/js/imis-exam-workflow-pipeline.js",
  "public/dashboard.html",
  "src/services/examWorkflowPipelineService.js"
)

Write-Host "Deploy v235 — entry script print auth fix" -ForegroundColor Cyan
foreach ($rel in $Files) {
  $local = Join-Path $Root $rel
  if (-not (Test-Path $local)) { throw "Missing $rel" }
  scp @SshOpts $local "${Remote}:${RemoteDir}/$($rel -replace '\\','/')"
}
ssh @SshOpts $Remote "cd $RemoteDir && pm2 reload imis --update-env && curl -s https://www.theimis.com/api/health | head -c 120"
Write-Host "Done." -ForegroundColor Green
