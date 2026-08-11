# Complete rev631 deploy — dashboards through governance modules
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
if (-not (Test-Path $KEY)) { $KEY = "$env:USERPROFILE\.ssh\id_rsa" }
$VPS = "root@46.202.135.220"
$Root = $PSScriptRoot
$Stamp = "rev631-unified-user-reg"
$ts = Get-Date -Format "yyyyMMddHHmmss"
$tarName = "imis-rev631-code-$ts.tgz"
$tarLocal = Join-Path $env:TEMP $tarName

Write-Host "=== REV631 COMPLETE DEPLOY ===" -ForegroundColor Cyan
Push-Location $Root
try {
  $dirs = @("public","src","routes","modules","config","services","jobs","sql","deploy","scripts")
  $tarArgs = @("-czf", $tarLocal)
  foreach ($d in $dirs) {
    if (Test-Path $d) { $tarArgs += $d }
  }
  & tar.exe @tarArgs
  if ($LASTEXITCODE -ne 0) { throw "tar failed" }
  $mb = [math]::Round((Get-Item $tarLocal).Length / 1MB, 1)
  Write-Host "Code bundle: $mb MB" -ForegroundColor Green
} finally { Pop-Location }

$remoteFiles = @(
  $tarLocal,
  (Join-Path $Root "scripts\vps-deploy-rev631-complete.sh"),
  (Join-Path $Root "scripts\vps-audit-rev631.sh"),
  (Join-Path $Root "scripts\sync-public-into-docker-on-vps.sh")
)
Write-Host "Uploading..." -ForegroundColor Cyan
& scp.exe -i $KEY -o StrictHostKeyChecking=no @remoteFiles "${VPS}:/tmp/"
if ($LASTEXITCODE -ne 0) { throw "scp failed" }

Write-Host "Running remote deploy..." -ForegroundColor Cyan
$cmd = "sed -i 's/\r$//' /tmp/vps-deploy-rev631-complete.sh /tmp/vps-audit-rev631.sh /tmp/sync-public-into-docker-on-vps.sh; chmod +x /tmp/vps-deploy-rev631-complete.sh /tmp/vps-audit-rev631.sh; bash /tmp/vps-deploy-rev631-complete.sh $Stamp /tmp/$tarName"
& ssh.exe -i $KEY -o StrictHostKeyChecking=no $VPS $cmd
$ec = $LASTEXITCODE
Remove-Item $tarLocal -Force -ErrorAction SilentlyContinue
if ($ec -ne 0) { exit $ec }
Write-Host "=== REV631 DEPLOY OK ===" -ForegroundColor Green
Write-Host "Hard refresh: Ctrl+Shift+R at https://www.theimis.com/dashboard.html"
