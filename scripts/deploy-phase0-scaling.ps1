# Deploy Phase 0 scaling (Redis, ecosystem, phase0 script) + reload PM2
# *** WINDOWS ONLY — run in PowerShell on your PC, NOT on the Ubuntu VPS ***
# On VPS use instead:  cd /var/www/imis && bash scripts/vps-run-all.sh
$key = Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"
$root = Split-Path $PSScriptRoot -Parent
$vpsHost = "root@46.202.135.220"
$remote = "/var/www/imis"

$files = @(
  @{ Local = Join-Path $root "ecosystem.config.js"; Remote = "$remote/" },
  @{ Local = Join-Path $root "scripts\phase0-complete-vps.sh"; Remote = "$remote/scripts/" },
  @{ Local = Join-Path $root "scripts\vps-run-all.sh"; Remote = "$remote/scripts/" },
  @{ Local = Join-Path $root "scripts\vps-stability-check.sh"; Remote = "$remote/scripts/" },
  @{ Local = Join-Path $root "scripts\apply-tenant-isolation-schema.js"; Remote = "$remote/scripts/" },
  @{ Local = Join-Path $root "scripts\audit-tenant-isolation.js"; Remote = "$remote/scripts/" },
  @{ Local = Join-Path $root "scripts\apply-performance-indexes.js"; Remote = "$remote/scripts/" },
  @{ Local = Join-Path $root "src\server.js"; Remote = "$remote/src/" },
  @{ Local = Join-Path $root "src\app.js"; Remote = "$remote/src/" },
  @{ Local = Join-Path $root "src\services\documentTemplateService.js"; Remote = "$remote/src/services/" },
  @{ Local = Join-Path $root "deploy\health-check-cron.sh"; Remote = "$remote/deploy/" }
)

foreach ($f in $files) {
  Write-Host "Uploading $($f.Local) ..."
  & scp -i $key $f.Local "${vpsHost}:$($f.Remote)"
  if ($LASTEXITCODE -ne 0) { exit 1 }
}

Write-Host "Running VPS setup on server ..."
$fixAndRun = @'
perl -pi -e 's/\r\n/\n/g' /var/www/imis/scripts/phase0-complete-vps.sh /var/www/imis/scripts/vps-run-all.sh /var/www/imis/scripts/vps-stability-check.sh /var/www/imis/deploy/health-check-cron.sh
chmod +x /var/www/imis/scripts/*.sh /var/www/imis/deploy/*.sh
cd /var/www/imis && bash scripts/vps-run-all.sh
'@
& ssh -i $key $vpsHost $fixAndRun
exit $LASTEXITCODE
