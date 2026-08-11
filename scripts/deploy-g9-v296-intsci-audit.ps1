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
  @("scripts\fix-g9-intsci-photo-audit-batch56.js", "$Remote/scripts/"),
  @("scripts\data\g9-integrated-science-session1-voy.json", "$Remote/scripts/data/"),
  @("scripts\data\joel-handwritten-marks-batch83-wave11-batch1-intsci-kis.json", "$Remote/scripts/data/"),
  @("scripts\vps-deploy-g9-v296-intsci-audit.sh", "$Remote/scripts/")
)
foreach ($pair in $pairs) {
  $local = Join-Path $Root $pair[0]
  if (-not (Test-Path $local)) { Write-Host "SKIP $($pair[0])"; continue }
  & scp @Ssh $local "${H}:$($pair[1])"
  Write-Host "OK $($pair[0])"
}

& ssh @Ssh $H "cd /var/www/imis; sed -i 's/\r$//' scripts/vps-deploy-g9-v296-intsci-audit.sh; bash scripts/vps-deploy-g9-v296-intsci-audit.sh"
Write-Host "INT SCI audit v296 deployed - hard refresh Ctrl+Shift+R"
