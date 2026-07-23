# Fast deploy — Progress Centre gold CSS only (~30 sec, no container restart)
param(
  [switch]$SkipUpload
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-v150-ui.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-v150-ui.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-v150-ui"

$DeployFiles = @(
  "public/css/imis-amendments-rev489.css",
  "public/dashboard.html",
  "public/js/imis-exam-workflow-pipeline.js",
  "routes/exam-workflow-pipeline.js",
  "src/services/examWorkflowPipelineService.js",
  "scripts/vps-deploy-v150-ui-only.sh"
)

function Convert-FileToUnixLf {
  param([string]$Path)
  if (-not (Test-Path $Path)) { return }
  $text = [System.IO.File]::ReadAllText($Path)
  $text = $text -replace "`r`n", "`n" -replace "`r", "`n"
  [System.IO.File]::WriteAllText($Path, $text, (New-Object System.Text.UTF8Encoding $false))
}

$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-v150-ui.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-v150-ui-only.sh && bash scripts/vps-deploy-v150-ui-only.sh'
$SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ConnectTimeout=30", "-o", "BatchMode=no")

Write-Host ""
Write-Host "=== IMIS v152 Entry Auth + UI deploy ===" -ForegroundColor Cyan
Write-Host ""

Push-Location $Root
try {
  if (-not $SkipUpload) {
    if (Test-Path $Staging) { Remove-Item $Staging -Recurse -Force }
    New-Item -ItemType Directory -Path $Staging -Force | Out-Null
    foreach ($rel in $DeployFiles) {
      $src = Join-Path $Root $rel
      if (-not (Test-Path $src)) { throw "Missing: $rel" }
      $dest = Join-Path $Staging $rel
      New-Item -ItemType Directory -Path (Split-Path $dest -Parent) -Force | Out-Null
      Copy-Item $src $dest -Force
      if ($rel -like "*.sh") { Convert-FileToUnixLf -Path $dest }
    }
    if (Test-Path $LocalArchive) { Remove-Item $LocalArchive -Force }
    tar -czf $LocalArchive -C $Staging .
    $kb = [math]::Round((Get-Item $LocalArchive).Length / 1KB)
    Write-Host "Archive: $kb KB - uploading..."
    scp $LocalArchive "${Remote}:${RemoteArchive}"
  }

  Write-Host "Applying on VPS..."
  ssh @SshOpts $Remote $RemoteCmd
  if ($LASTEXITCODE -ne 0) { throw "Remote failed (exit $LASTEXITCODE)" }
}
finally { Pop-Location }

Write-Host ''
Write-Host 'DONE. Open https://www.theimis.com/ then hard-refresh (Ctrl+Shift+R)' -ForegroundColor Green
Write-Host ''
