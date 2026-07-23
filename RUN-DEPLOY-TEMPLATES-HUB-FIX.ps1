# Deploy document templates hub API fix
param([string]$IdentityFile = "")

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-templates-hub.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-templates-hub.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-templates-hub"

$DeployFiles = @(
  "routes/document-templates-hub.js",
  "routes/vacancies-hub.js",
  "src/app.js",
  "scripts/audit-hoi-module-clickthrough.js"
)

function Resolve-ImisIdentityFile {
  param([string]$Explicit = "")
  if ($Explicit -and (Test-Path $Explicit)) { return $Explicit }
  foreach ($c in @(
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"),
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519"),
    (Join-Path $env:USERPROFILE ".ssh\id_rsa")
  )) { if (Test-Path $c) { return $c } }
  return ""
}

$IdentityFile = Resolve-ImisIdentityFile -Explicit $IdentityFile
$SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ConnectTimeout=30", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-templates-hub.tgz && pm2 restart imis --update-env && sleep 4 && curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo OK'

Write-Host "Deploying templates hub API fix..."
Push-Location $Root
try {
  if (Test-Path $Staging) { Remove-Item $Staging -Recurse -Force }
  New-Item -ItemType Directory -Path $Staging -Force | Out-Null
  foreach ($rel in $DeployFiles) {
    $src = Join-Path $Root $rel
    if (-not (Test-Path $src)) { throw "Missing $rel" }
    $dest = Join-Path $Staging $rel
    $destDir = Split-Path $dest -Parent
    if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
    Copy-Item $src $dest -Force
  }
  if (Test-Path $LocalArchive) { Remove-Item $LocalArchive -Force }
  tar -czf $LocalArchive -C $Staging .
  if ($IdentityFile) { scp -i $IdentityFile $LocalArchive "${Remote}:${RemoteArchive}" }
  else { scp $LocalArchive "${Remote}:${RemoteArchive}" }
  ssh @SshOpts $Remote $RemoteCmd
  if ($LASTEXITCODE -ne 0) { throw "Remote deploy failed" }
}
finally { Pop-Location }
Write-Host "DONE"
