# IMIS v229 - presentation demo cache bust (dashboard-data.js)
param([string]$IdentityFile = "")
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$Files = @("public/dashboard.html", "public/js/imis-dashboard-asset-rev.js", "public/js/dashboard-data.js", "scripts/vps-deploy-v229-presentation-cache.sh")
$Staging = Join-Path $env:TEMP "imis-staging-v229"
$Archive = Join-Path $env:TEMP "imis-v229.tgz"
function Resolve-Key { foreach ($c in @("$env:USERPROFILE\.ssh\id_ed25519_imis", "$env:USERPROFILE\.ssh\id_ed25519")) { if (Test-Path $c) { return $c } }; return "" }
$Key = if ($IdentityFile) { $IdentityFile } else { Resolve-Key }
$Ssh = @("-o", "ConnectTimeout=30", "-o", "StrictHostKeyChecking=accept-new")
if ($Key) { $Ssh = @("-i", $Key) + $Ssh }
Push-Location $Root
try {
  if (Test-Path $Staging) { Remove-Item $Staging -Recurse -Force }
  New-Item -ItemType Directory -Path $Staging -Force | Out-Null
  foreach ($f in $Files) {
    $dest = Join-Path $Staging $f
    $destDir = Split-Path $dest -Parent
    if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
    Copy-Item (Join-Path $Root $f) $dest -Force
    if ($f -like "*.sh") {
      $text = [System.IO.File]::ReadAllText($dest) -replace "`r`n", "`n" -replace "`r", "`n"
      [System.IO.File]::WriteAllText($dest, $text, (New-Object System.Text.UTF8Encoding $false))
    }
  }
  tar -czf $Archive -C $Staging .
  if ($Key) { scp -i $Key $Archive "${Remote}:/tmp/imis-v229.tgz" } else { scp $Archive "${Remote}:/tmp/imis-v229.tgz" }
  ssh @Ssh $Remote "cd /var/www/imis && tar xzf /tmp/imis-v229.tgz && bash scripts/vps-deploy-v229-presentation-cache.sh"
} finally { Pop-Location }
