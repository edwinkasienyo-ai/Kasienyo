# Marks Entry dropdown fix (rev639) — keeps rev638 LA scope + merit fixes
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$Vps = "root@46.202.135.220"
$Remote = "/var/www/imis"

Write-Host "Uploading rev639 dropdown fix..."
scp public/js/imis-exam-workflow-pipeline.js "${Vps}:${Remote}/public/js/"
scp public/dashboard.html "${Vps}:${Remote}/public/"
scp scripts/sync-public-into-docker-on-vps.sh "${Vps}:${Remote}/scripts/"

ssh $Vps "cd $Remote && rm -f public/js/dashboard.html && sed -i 's/\r$//' scripts/sync-public-into-docker-on-vps.sh && bash scripts/sync-public-into-docker-on-vps.sh"

Write-Host ""
Write-Host "Done. Ctrl+Shift+R, then test Grade / Stream / Learning area dropdowns."
