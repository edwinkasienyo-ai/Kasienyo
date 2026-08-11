#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$Key = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$H = "root@46.202.135.220"
$Root = "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
$Remote = "/var/www/imis"
$Ssh = @("-i", $Key, "-o", "StrictHostKeyChecking=accept-new", "-o", "BatchMode=yes")

$pairs = @(
  @("public\js\imis-merit-list-report.js", "$Remote/public/js/"),
  @("public\dashboard.html", "$Remote/public/"),
  @("public\data\g9-zonal-pdf-authority.json", "$Remote/public/data/"),
  @("scripts\fix-g9-rutherford-imani-batch56.js", "$Remote/scripts/"),
  @("scripts\vps-deploy-g9-v295-rutherford.sh", "$Remote/scripts/")
)
foreach ($pair in $pairs) {
  $local = Join-Path $Root $pair[0]
  $remote = $pair[1]
  if (-not (Test-Path $local)) { Write-Host "SKIP $($pair[0])"; continue }
  & scp @Ssh $local "${H}:${remote}"
  Write-Host "OK $($pair[0]) -> $remote"
}

& ssh @Ssh $H "cd /var/www/imis; sed -i 's/\r$//' scripts/vps-deploy-g9-v295-rutherford.sh; bash scripts/vps-deploy-g9-v295-rutherford.sh"
Write-Host "Rutherford v295 deployed - hard refresh Ctrl+Shift+R"
