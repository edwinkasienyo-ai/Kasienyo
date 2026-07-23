# IMIS V159 - Admission documents, toolbars, entry window email, live alerts
param(
  [switch]$SkipUpload,
  [string]$IdentityFile = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$RemoteArchive = "/tmp/imis-deploy-v159-admission-exam.tgz"
$LocalArchive = Join-Path $env:TEMP "imis-deploy-v159-admission-exam.tgz"
$Staging = Join-Path $env:TEMP "imis-deploy-staging-v159"

function Resolve-ImisIdentityFile {
  param([string]$Explicit = "")
  if ($Explicit -and (Test-Path $Explicit)) { return $Explicit }
  $candidates = @(
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"),
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519"),
    (Join-Path $env:USERPROFILE ".ssh\id_rsa")
  )
  foreach ($c in $candidates) {
    if (Test-Path $c) { return $c }
  }
  return ""
}

function Convert-FileToUnixLf {
  param([string]$Path)
  if (-not (Test-Path $Path)) { return }
  $text = [System.IO.File]::ReadAllText($Path)
  $text = $text -replace "`r`n", "`n" -replace "`r", "`n"
  [System.IO.File]::WriteAllText($Path, $text, (New-Object System.Text.UTF8Encoding $false))
}

$DeployFiles = @(
  "routes/learners-progression.js",
  "routes/exam-workflow-pipeline.js",
  "src/services/emailTemplateService.js",
  "src/services/examWorkflowPipelineService.js",
  "public/dashboard.js",
  "public/dashboard.html",
  "public/js/imis-admission-documents.js",
  "public/js/imis-admission-ext.js",
  "public/js/dashboard-data.js",
  "public/js/dashboard-institution.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/css/imis-compact-toolbar-rev159.css",
  "public/css/imis-phase-next-rev295.css",
  "public/css/imis-admission-amendments-rev449.css",
  "scripts/vps-deploy-v159-admission-exam.sh"
)

$IdentityFile = Resolve-ImisIdentityFile -Explicit $IdentityFile
$RemoteCmd = 'cd /var/www/imis && tar xzf /tmp/imis-deploy-v159-admission-exam.tgz && sed -i ''s/\r$//'' scripts/vps-deploy-v159-admission-exam.sh && bash scripts/vps-deploy-v159-admission-exam.sh'
$SshOpts = @(
  "-o", "ServerAliveInterval=15",
  "-o", "ServerAliveCountMax=20",
  "-o", "ConnectTimeout=30",
  "-o", "BatchMode=no",
  "-o", "StrictHostKeyChecking=accept-new"
)
if ($IdentityFile) {
  $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes")
}

Write-Host ""
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host " IMIS V159 DEPLOY - ADMISSION + EXAM ENTRY FIXES" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "Deploy root: $Root" -ForegroundColor DarkGray
Write-Host "Target VPS:  $Remote (/var/www/imis)" -ForegroundColor DarkGray
if ($IdentityFile) {
  Write-Host "SSH key:     $IdentityFile" -ForegroundColor DarkGray
} else {
  Write-Host "SSH key:     (none - will prompt for password if configured)" -ForegroundColor Yellow
}
Write-Host ""

Push-Location $Root
try {
  if (-not $SkipUpload) {
    $existing = @($DeployFiles | Where-Object { Test-Path (Join-Path $Root $_) })
    if ($existing.Count -eq 0) { throw "No deploy files found in $Root" }

    if (Test-Path $Staging) { Remove-Item $Staging -Recurse -Force }
    New-Item -ItemType Directory -Path $Staging -Force | Out-Null

    foreach ($rel in $existing) {
      $src = Join-Path $Root $rel
      $dest = Join-Path $Staging $rel
      $destDir = Split-Path $dest -Parent
      if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
      Copy-Item $src $dest -Force
      if ($rel -like "*.sh") {
        Convert-FileToUnixLf -Path $dest
      }
    }

    if (Test-Path $LocalArchive) { Remove-Item $LocalArchive -Force }
    tar -czf $LocalArchive -C $Staging .
    $kb = [math]::Round((Get-Item $LocalArchive).Length / 1KB)
    Write-Host "Archive: $LocalArchive ($kb KB, $($existing.Count) files)" -ForegroundColor Green
    Write-Host "Uploading to VPS..." -ForegroundColor Yellow

    if ($IdentityFile) {
      scp @SshOpts $LocalArchive "${Remote}:${RemoteArchive}"
    } else {
      scp $LocalArchive "${Remote}:${RemoteArchive}"
    }
    if ($LASTEXITCODE -ne 0) { throw "SCP upload failed (exit $LASTEXITCODE)" }

    Write-Host "Running remote deploy..." -ForegroundColor Yellow
    if ($IdentityFile) {
      ssh @SshOpts $Remote $RemoteCmd
    } else {
      ssh $Remote $RemoteCmd
    }
    if ($LASTEXITCODE -ne 0) {
      throw "Remote deploy failed (exit $LASTEXITCODE). Retry: .\RUN-DEPLOY-V159-admission-exam.ps1 -SkipUpload"
    }
  } else {
    Write-Host "SkipUpload: running remote script only (archive must already be on VPS)." -ForegroundColor Yellow
    if ($IdentityFile) {
      ssh @SshOpts $Remote $RemoteCmd
    } else {
      ssh $Remote $RemoteCmd
    }
  }
} finally {
  Pop-Location
}

Write-Host ""
Write-Host "DONE V159. Hard refresh: Ctrl+Shift+R on https://www.theimis.com/" -ForegroundColor Green
Write-Host ""
