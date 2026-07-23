# Deploy company rebrand (Mwendegu Enterprise -> THE IMIS ENTERPRISE LIMITED) to Hostinger VPS
# Usage (PowerShell):
#   cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
#   .\HOTFIX-DEPLOY-REBRAND-TO-VPS.ps1
# Resume after a failed upload:
#   .\HOTFIX-DEPLOY-REBRAND-TO-VPS.ps1 -Resume -FromFile "src\constants\platformBrand.js"

param(
  [switch]$Resume,
  [string]$FromFile = "public\dashboard.js"
)

$VPS = "46.202.135.220"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$Root = $PSScriptRoot
$RemoteBase = "/var/www/imis"

$scpOpts = @(
  "-C",
  "-o", "StrictHostKeyChecking=accept-new",
  "-o", "ConnectTimeout=60",
  "-o", "ServerAliveInterval=10",
  "-o", "ServerAliveCountMax=12"
)
if (Test-Path $KEY) {
  $scpOpts += @("-i", $KEY)
}

$sshOpts = @(
  "-o", "StrictHostKeyChecking=accept-new",
  "-o", "ConnectTimeout=60",
  "-o", "ServerAliveInterval=10",
  "-o", "ServerAliveCountMax=12"
)
if (Test-Path $KEY) {
  $sshOpts += @("-i", $KEY)
}

$files = @(
  @{ Local = "public\dashboard.html"; Remote = "$RemoteBase/public/dashboard.html" },
  @{ Local = "public\index.html"; Remote = "$RemoteBase/public/index.html" },
  @{ Local = "public\dashboard.js"; Remote = "$RemoteBase/public/dashboard.js" },
  @{ Local = "public\main.js"; Remote = "$RemoteBase/public/main.js" },
  @{ Local = "public\humans.txt"; Remote = "$RemoteBase/public/humans.txt" },
  @{ Local = "public\contact.html"; Remote = "$RemoteBase/public/contact.html" },
  @{ Local = "public\support.html"; Remote = "$RemoteBase/public/support.html" },
  @{ Local = "public\support-compliance.html"; Remote = "$RemoteBase/public/support-compliance.html" },
  @{ Local = "public\admission-portal.js"; Remote = "$RemoteBase/public/admission-portal.js" },
  @{ Local = "public\vacancies-portal.js"; Remote = "$RemoteBase/public/vacancies-portal.js" },
  @{ Local = "public\js\dashboard-data.js"; Remote = "$RemoteBase/public/js/dashboard-data.js" },
  @{ Local = "public\js\imis-platform-brand.js"; Remote = "$RemoteBase/public/js/imis-platform-brand.js" },
  @{ Local = "public\js\imis-merit-list-report.js"; Remote = "$RemoteBase/public/js/imis-merit-list-report.js" },
  @{ Local = "public\js\imis-exam-workflow-pipeline.js"; Remote = "$RemoteBase/public/js/imis-exam-workflow-pipeline.js" },
  @{ Local = "public\js\imis-users-profile-hub.js"; Remote = "$RemoteBase/public/js/imis-users-profile-hub.js" },
  @{ Local = "src\constants\platformBrand.js"; Remote = "$RemoteBase/src/constants/platformBrand.js" },
  @{ Local = "src\services\publicPortalInstitutionFilter.js"; Remote = "$RemoteBase/src/services/publicPortalInstitutionFilter.js" },
  @{ Local = "src\services\meritReportHtmlRenderer.js"; Remote = "$RemoteBase/src/services/meritReportHtmlRenderer.js" },
  @{ Local = "src\server.js"; Remote = "$RemoteBase/src/server.js" },
  @{ Local = "routes\user-profile-registration.js"; Remote = "$RemoteBase/routes/user-profile-registration.js" }
)

function Ensure-RemoteDirs {
  param([string[]]$RemotePaths)
  $dirs = New-Object System.Collections.Generic.HashSet[string]
  foreach ($remotePath in $RemotePaths) {
    $dir = ($remotePath -replace '/[^/]+$', '').Trim()
    if ($dir) { [void]$dirs.Add($dir) }
  }
  [void]$dirs.Add("$RemoteBase/scripts")
  $mkdirCmd = ($dirs | Sort-Object | ForEach-Object { "mkdir -p '$_'" }) -join " && "
  Write-Host "Ensuring remote directories exist..."
  & ssh @sshOpts "root@$VPS" $mkdirCmd
  if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to create remote directories on VPS."
    exit 1
  }
}

function Send-FileToVps {
  param(
    [string]$LocalPath,
    [string]$RemotePath,
    [int]$MaxAttempts = 5
  )
  $sizeMb = [math]::Round((Get-Item $LocalPath).Length / 1MB, 2)
  for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
    if ($attempt -gt 1) {
      $wait = [Math]::Min(30, 6 * $attempt)
      Write-Host "    retry $attempt/$MaxAttempts in ${wait}s..." -ForegroundColor Yellow
      Start-Sleep -Seconds $wait
    }
    & scp @scpOpts $LocalPath "root@${VPS}:${RemotePath}"
    if ($LASTEXITCODE -eq 0) { return $true }
    Write-Host "    attempt $attempt failed ($sizeMb MB)" -ForegroundColor DarkYellow
  }
  return $false
}

$allRemotePaths = @($files | ForEach-Object { $_.Remote }) + @("$RemoteBase/scripts/rename-platform-institution.sql")
Ensure-RemoteDirs -RemotePaths $allRemotePaths

$resumeFrom = if ($Resume) { ($FromFile -replace '/', '\') } else { $null }
$started = [bool](-not $resumeFrom)

foreach ($item in $files) {
  if (-not $started) {
    if ($item.Local -eq $resumeFrom) { $started = $true }
    else {
      Write-Host "Skip (already uploaded): $($item.Local)" -ForegroundColor DarkGray
      continue
    }
  }

  $localPath = Join-Path $Root $item.Local
  if (-not (Test-Path $localPath)) {
    Write-Error "Missing file: $localPath"
    exit 1
  }

  $sizeMb = [math]::Round((Get-Item $localPath).Length / 1MB, 2)
  Write-Host "Uploading $($item.Local) ($sizeMb MB) -> $($item.Remote)"
  if (-not (Send-FileToVps -LocalPath $localPath -RemotePath $item.Remote)) {
    Write-Error "SCP failed for $($item.Local) after retries."
    Write-Host ""
    Write-Host "Resume with:" -ForegroundColor Yellow
    Write-Host ('  .\HOTFIX-DEPLOY-REBRAND-TO-VPS.ps1 -Resume -FromFile "' + $item.Local + '"')
    exit 1
  }
}

Write-Host "Uploading SQL migration script..."
$sqlLocal = Join-Path $Root "scripts\rename-platform-institution.sql"
if (-not (Send-FileToVps -LocalPath $sqlLocal -RemotePath "$RemoteBase/scripts/rename-platform-institution.sql")) {
  Write-Error "SCP failed for rename-platform-institution.sql"
  exit 1
}

Write-Host "Restarting app on VPS..."
& ssh @sshOpts "root@$VPS" "cd /var/www/imis && pm2 restart imis"
if ($LASTEXITCODE -ne 0) {
  Write-Warning "PM2 restart returned exit code $LASTEXITCODE - SSH in and run: pm2 restart imis"
}

Write-Host ""
Write-Host "DONE. Next steps on VPS (run once to update DB institution name):" -ForegroundColor Green
Write-Host ('  ssh -i ' + $KEY + ' root@' + $VPS)
Write-Host '  mysql -u root -p iims_school_system -e "source /var/www/imis/scripts/rename-platform-institution.sql"'
Write-Host ""
Write-Host "Optional: add to /var/www/imis/.env"
Write-Host "  SYSTEM_DEVELOPER_INSTITUTION_NAME=THE IMIS ENTERPRISE LIMITED"
Write-Host ""
Write-Host 'Hard-refresh: Ctrl+Shift+R on https://www.theimis.com/dashboard.html'
