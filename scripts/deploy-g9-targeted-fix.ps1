#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$Key = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$H = "root@46.202.135.220"
$Root = "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
$Remote = "/var/www/imis"
$Ssh = @("-i", $Key, "-o", "StrictHostKeyChecking=accept-new", "-o", "BatchMode=yes")

# Parse current zonal PDF into authority JSON
& node (Join-Path $Root "scripts\parse-g9-zonal-pdf-authority.js") "C:\Users\PSC-0013\Downloads\current Zonal Assessment Script — Grade 9.pdf"

$deployFiles = @(
  "public\js\imis-merit-list-report.js",
  "scripts\fix-g9-targeted-learners-batch56.js",
  "scripts\vps-deploy-g9-targeted-fix.sh",
  "scripts\data\g9-zonal-pdf-authority.json",
  "scripts\data\whole-school-marks-26-27-02-MT-ALL-001.csv"
)
foreach ($f in $deployFiles) {
  $local = Join-Path $Root $f
  if (-not (Test-Path $local)) { Write-Host "SKIP $f"; continue }
  if ($f -match '\\data\\') { $remote = "$Remote/scripts/data/" }
  elseif ($f -match '\\scripts\\') { $remote = "$Remote/scripts/" }
  elseif ($f -match '\\js\\') { $remote = "$Remote/public/js/" }
  else { $remote = "$Remote/public/" }
  & scp @Ssh $local "${H}:$remote"
  Write-Host "OK $f"
}

# Copy photo JSON files
Get-ChildItem (Join-Path $Root "scripts\data") -Filter "joel-handwritten-marks-batch83*.json" | ForEach-Object {
  & scp @Ssh $_.FullName "${H}:$Remote/scripts/data/"
  Write-Host "OK $($_.Name)"
}
Get-ChildItem (Join-Path $Root "scripts\data") -Filter "g9-english-*-from-wave11.json" -ErrorAction SilentlyContinue | ForEach-Object {
  & scp @Ssh $_.FullName "${H}:$Remote/scripts/data/"
  Write-Host "OK $($_.Name)"
}

& ssh @Ssh $H "cd /var/www/imis; sed -i 's/\r$//' scripts/vps-deploy-g9-targeted-fix.sh; bash scripts/vps-deploy-g9-targeted-fix.sh"
Write-Host "Targeted fix deployed — hard refresh Ctrl+Shift+R"
