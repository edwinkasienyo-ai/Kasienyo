# rev639 — dashboard cache unblock, security, PDF signatures, academic year filter, SSD ANYAMA254
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
if (-not (Test-Path $KEY)) { $KEY = "$env:USERPROFILE\.ssh\id_rsa" }
$VPS = "root@46.202.135.220"
$Root = $PSScriptRoot
$Stamp = "rev639-dash-cache-unblock"
$ts = Get-Date -Format "yyyyMMddHHmmss"
$tarName = "imis-rev639-code-$ts.tgz"
$tarLocal = Join-Path $env:TEMP $tarName

Write-Host "=== REV639 DASH CACHE UNBLOCK + SECURITY DEPLOY ===" -ForegroundColor Cyan
Push-Location $Root
try {
  npm run dev:sync-assets
  if ($LASTEXITCODE -ne 0) { throw "dev:sync-assets failed" }
  $dirs = @("public","src","routes","modules","config","services","jobs","sql","deploy","scripts","system-recovery","docs")
  $tarArgs = @("-czf", $tarLocal)
  foreach ($d in $dirs) {
    if (Test-Path $d) { $tarArgs += $d }
  }
  foreach ($f in @("package.json","package-lock.json","Dockerfile","docker-compose.prod.yml","ecosystem.config.js")) {
    if (Test-Path $f) { $tarArgs += $f }
  }
  & tar.exe @tarArgs
  if ($LASTEXITCODE -ne 0) { throw "tar failed" }
  $mb = [math]::Round((Get-Item $tarLocal).Length / 1MB, 1)
  Write-Host "Code bundle: $mb MB" -ForegroundColor Green
} finally { Pop-Location }

$remoteFiles = @(
  $tarLocal,
  (Join-Path $Root "scripts\vps-deploy-rev632-complete.sh"),
  (Join-Path $Root "scripts\vps-audit-rev632.sh"),
  (Join-Path $Root "scripts\sync-public-into-docker-on-vps.sh")
)
Write-Host "Uploading..." -ForegroundColor Cyan
$scpArgs = @("-o", "StrictHostKeyChecking=no")
if (Test-Path $KEY) { $scpArgs = @("-i", $KEY) + $scpArgs }
$scpArgs += $remoteFiles
$scpArgs += "${VPS}:/tmp/"
& scp.exe @scpArgs
if ($LASTEXITCODE -ne 0) { throw "scp failed" }

Write-Host "Running remote deploy..." -ForegroundColor Cyan
$sshArgs = @("-o", "StrictHostKeyChecking=no")
if (Test-Path $KEY) { $sshArgs = @("-i", $KEY) + $sshArgs }
$cmd = "sed -i 's/\r$//' /tmp/vps-deploy-rev632-complete.sh /tmp/vps-audit-rev632.sh /tmp/sync-public-into-docker-on-vps.sh; chmod +x /tmp/vps-deploy-rev632-complete.sh /tmp/vps-audit-rev632.sh; bash /tmp/vps-deploy-rev632-complete.sh $Stamp /tmp/$tarName"
$sshArgs += $VPS
$sshArgs += $cmd
& ssh.exe @sshArgs
$ec = $LASTEXITCODE
Remove-Item $tarLocal -Force -ErrorAction SilentlyContinue
if ($ec -ne 0) { exit $ec }
Write-Host "=== REV639 DEPLOY OK ===" -ForegroundColor Green
Write-Host "Hard refresh: Ctrl+Shift+R at https://www.theimis.com/dashboard.html"
Write-Host "Footer should show: rev639-dash-cache-unblock"
