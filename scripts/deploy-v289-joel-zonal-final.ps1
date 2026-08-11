#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$Key = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$H = "root@46.202.135.220"
$Root = "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
$Remote = "/var/www/imis"
$Ssh = @("-i", $Key, "-o", "StrictHostKeyChecking=accept-new", "-o", "BatchMode=yes")
$files = @(
  "public\js\imis-merit-list-report.js",
  "public\js\imis-exam-workflow-pipeline.js",
  "public\dashboard.html",
  "public\data\g9-master-register-authority.json",
  "scripts\vps-deploy-v289-joel-zonal-final.sh"
)
foreach ($f in $files) {
  $local = Join-Path $Root $f
  if (-not (Test-Path $local)) { continue }
  if ($f -match '\\data\\') { $remote = "$Remote/public/data/" }
  elseif ($f -match '\\scripts\\') { $remote = "$Remote/scripts/" }
  elseif ($f -match '\\js\\') { $remote = "$Remote/public/js/" }
  else { $remote = "$Remote/public/" }
  & scp @Ssh $local "${H}:$remote"
  Write-Host "OK $f"
}
& ssh @Ssh $H "cd /var/www/imis && sed -i 's/\r$//' scripts/vps-deploy-v289-joel-zonal-final.sh && bash scripts/vps-deploy-v289-joel-zonal-final.sh"
Write-Host "v289 deployed - hard refresh Ctrl+Shift+R"
