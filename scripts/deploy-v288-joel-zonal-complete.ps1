#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Key = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VpsHost = "46.202.135.220"
$RemotePath = "/var/www/imis"
$RemoteHost = "root@$VpsHost"
$Root = Split-Path $PSScriptRoot -Parent

$SshOpts = @("-i", $Key, "-o", "StrictHostKeyChecking=accept-new", "-o", "BatchMode=yes", "-o", "ConnectTimeout=45")

Write-Host "[v288] Uploading Joel G9 zonal complete files..."

& ssh @SshOpts $RemoteHost "mkdir -p '$RemotePath/public/js' '$RemotePath/public/data' '$RemotePath/scripts'"
if ($LASTEXITCODE -ne 0) { throw "mkdir failed" }

$files = @(
  @{ Local = "public\js\imis-merit-list-report.js"; Remote = "$RemotePath/public/js/" },
  @{ Local = "public\js\imis-exam-workflow-pipeline.js"; Remote = "$RemotePath/public/js/" },
  @{ Local = "public\js\imis-institution-letterhead.js"; Remote = "$RemotePath/public/js/" },
  @{ Local = "public\dashboard.html"; Remote = "$RemotePath/public/" },
  @{ Local = "public\data\g9-master-register-authority.json"; Remote = "$RemotePath/public/data/" },
  @{ Local = "public\data\g9-zonal-pdf-authority.json"; Remote = "$RemotePath/public/data/" },
  @{ Local = "scripts\vps-deploy-v288-joel-zonal-complete.sh"; Remote = "$RemotePath/scripts/" },
  @{ Local = "scripts\apply-g9-gender-fix-batch56.js"; Remote = "$RemotePath/scripts/" },
  @{ Local = "scripts\audit-g9-register-vs-merit-batch56.js"; Remote = "$RemotePath/scripts/" },
  @{ Local = "scripts\audit-g9-zonal-pp-gaps-batch56.js"; Remote = "$RemotePath/scripts/" },
  @{ Local = "scripts\fix-g9-composite-from-photo-batch56.js"; Remote = "$RemotePath/scripts/" },
  @{ Local = "scripts\parse-g9-zonal-pdf-authority.js"; Remote = "$RemotePath/scripts/" }
)

foreach ($f in $files) {
  $localPath = Join-Path $Root $f.Local
  if (-not (Test-Path $localPath)) {
    Write-Host "SKIP missing $localPath"
    continue
  }
  & scp @SshOpts $localPath "${RemoteHost}:$($f.Remote)"
  if ($LASTEXITCODE -ne 0) { throw "scp failed for $($f.Local)" }
  Write-Host "  OK $($f.Local)"
}

$cmd = @"
cd $RemotePath && sed -i 's/\r$//' scripts/vps-deploy-v288-joel-zonal-complete.sh && chmod +x scripts/vps-deploy-v288-joel-zonal-complete.sh && bash scripts/vps-deploy-v288-joel-zonal-complete.sh
"@

& ssh @SshOpts $RemoteHost $cmd
if ($LASTEXITCODE -ne 0) { throw "remote deploy failed" }

Write-Host "[v288] DEPLOY COMPLETE - hard refresh dashboard (Ctrl+Shift+R)"
